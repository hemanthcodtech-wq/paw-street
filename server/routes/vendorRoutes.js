const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Vendor = require('../models/Vendor');
const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');
const PlatformCMS = require('../models/PlatformCMS');
const WalletTransaction = require('../models/WalletTransaction');
const RefundRequest = require('../models/RefundRequest');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { isPetSaleCategory, getActivePetSaleSubscription } = require('../utils/subscriptionHelpers');
const { dispatchNotification, resolveOrderVendorAndRider } = require('../utils/notify');
const { recordPaidOrderWalletCredits, computeOrderVendorSplit } = require('../utils/walletHelpers');
const {
  buildNormalizedOnboardingConfig,
  doesBusinessTypeMatchService,
  normalizeBusinessTypesList
} = require('../utils/onboardingConfigDefaults');

const escapeRegex = (str) => (str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isMongoObjectId = (id) => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id);

/**
 * Deducts stock for each physical product in an order.
 */
const deductStockForOrder = async (order, vendorId) => {
  if (!order || !order.items || !Array.isArray(order.items)) return;

  for (const item of order.items) {
    if (item.type === 'service') continue;
    const qty = Math.max(1, Number(item.quantity) || 1);

    let productDoc = null;

    // 1. Match by item.product ObjectId if present and valid
    if (item.product && mongoose.Types.ObjectId.isValid(item.product)) {
      productDoc = await Product.findById(item.product);
    }

    // 2. Fallback: match by title / cleanTitle and vendor
    if (!productDoc && item.title) {
      const cleanTitle = item.title.replace(/\s*\([^)]*\)$/, '').trim();
      const escapedClean = escapeRegex(cleanTitle);
      const query = {
        $or: [
          { title: item.title },
          { title: cleanTitle },
          { title: { $regex: new RegExp(`^${escapedClean}$`, 'i') } }
        ]
      };
      if (vendorId) {
        query.vendor = vendorId;
      }
      productDoc = await Product.findOne(query);

      // If not found with vendor filter, try without vendor filter
      if (!productDoc) {
        delete query.vendor;
        productDoc = await Product.findOne(query);
      }
    }

    if (productDoc && productDoc.type !== 'service') {
      const variantLabel = String(
        item.serviceMode || item.weight || item.selectedSize || (/\(([^)]+)\)$/.exec(item.title || '')?.[1]) || ''
      ).trim().toLowerCase();
      if (Array.isArray(productDoc.variants) && productDoc.variants.length > 0) {
        let matchIdx = -1;
        if (variantLabel && variantLabel !== 'standard') {
          matchIdx = productDoc.variants.findIndex(
            (v) => String(v.label || '').trim().toLowerCase() === variantLabel
          );
        }
        if (matchIdx < 0 && Number(item.price) > 0) {
          matchIdx = productDoc.variants.findIndex(
            (v) => Number(v.price) === Number(item.price) && (Number(v.stock) || 0) > 0
          );
          if (matchIdx < 0) {
            matchIdx = productDoc.variants.findIndex((v) => Number(v.price) === Number(item.price));
          }
        }
        if (matchIdx < 0) {
          matchIdx = productDoc.variants.findIndex((v) => (Number(v.stock) || 0) > 0);
        }
        if (matchIdx < 0) matchIdx = 0;

        const curVarStock = typeof productDoc.variants[matchIdx].stock === 'number'
          ? productDoc.variants[matchIdx].stock
          : (Number(productDoc.variants[matchIdx].stock) || (typeof productDoc.stock === 'number' ? productDoc.stock : 0));
        productDoc.variants[matchIdx].stock = Math.max(0, curVarStock - qty);
        productDoc.markModified('variants');
        productDoc.stock = productDoc.variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0);
      } else {
        const currentStock = typeof productDoc.stock === 'number' ? productDoc.stock : (Number(productDoc.stock) || 0);
        productDoc.stock = Math.max(0, currentStock - qty);
      }
      await productDoc.save();
    }
  }
};

/**
 * Restores stock for each physical product in an order on cancellation.
 */
const restoreStockForOrder = async (order, vendorId) => {
  if (!order || !order.items || !Array.isArray(order.items)) return;

  for (const item of order.items) {
    if (item.type === 'service') continue;
    const qty = Math.max(1, Number(item.quantity) || 1);

    let productDoc = null;

    if (item.product && mongoose.Types.ObjectId.isValid(item.product)) {
      productDoc = await Product.findById(item.product);
    }

    if (!productDoc && item.title) {
      const cleanTitle = item.title.replace(/\s*\([^)]*\)$/, '').trim();
      const escapedClean = escapeRegex(cleanTitle);
      const query = {
        $or: [
          { title: item.title },
          { title: cleanTitle },
          { title: { $regex: new RegExp(`^${escapedClean}$`, 'i') } }
        ]
      };
      if (vendorId) {
        query.vendor = vendorId;
      }
      productDoc = await Product.findOne(query);

      if (!productDoc) {
        delete query.vendor;
        productDoc = await Product.findOne(query);
      }
    }

    if (productDoc && productDoc.type !== 'service') {
      const variantLabel = String(
        item.serviceMode || item.weight || item.selectedSize || (/\(([^)]+)\)$/.exec(item.title || '')?.[1]) || ''
      ).trim().toLowerCase();
      if (Array.isArray(productDoc.variants) && productDoc.variants.length > 0 && variantLabel) {
        const matchIdx = productDoc.variants.findIndex(
          (v) => String(v.label || '').trim().toLowerCase() === variantLabel
        );
        if (matchIdx >= 0) {
          const curVarStock = typeof productDoc.variants[matchIdx].stock === 'number' ? productDoc.variants[matchIdx].stock : 0;
          productDoc.variants[matchIdx].stock = curVarStock + qty;
          productDoc.markModified('variants');
          productDoc.stock = productDoc.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
        } else {
          const currentStock = typeof productDoc.stock === 'number' ? productDoc.stock : 0;
          productDoc.stock = currentStock + qty;
        }
      } else {
        const currentStock = typeof productDoc.stock === 'number' ? productDoc.stock : 0;
        productDoc.stock = currentStock + qty;
      }
      await productDoc.save();
    }
  }
};

/**
 * Securely resolve the authenticated Vendor for the current user.
 * Guarantees strict multi-tenant vendor isolation.
 */
const getAuthenticatedVendor = async (req) => {
  if (!req.user) return null;
  const userEmail = (req.user.email || '').trim().toLowerCase();

  let vendor = null;
  const userOr = [];
  if (req.user._id && isMongoObjectId(req.user._id)) {
    userOr.push({ user: req.user._id });
  }
  if (userEmail) {
    userOr.push({ email: userEmail });
  }

  if (userOr.length > 0) {
    try {
      vendor = await Vendor.findOne({ $or: userOr });
    } catch (e) { }
  }

  if (!vendor && req.user.role === 'admin') {
    vendor = await Vendor.findOne({ status: 'approved' }) || await Vendor.findOne();
  }

  if (vendor && !vendor.user && req.user._id && /^[a-f\d]{24}$/i.test(req.user._id)) {
    vendor.user = req.user._id;
    await vendor.save().catch(() => { });
  }

  return vendor;
};

// =========================================================
// 1. PUBLIC VENDOR ROUTES
// =========================================================

// @route   POST /api/vendors/onboarding
// @desc    Submit new vendor application
router.post('/onboarding', async (req, res) => {
  try {
    const {
      storeName,
      fullName,
      email,
      phone,
      category,
      businessTypes,
      location,
      photos,
      storeLicenceNumber,
      gstin,
      panNumber,
      aadhaarNumber,
      kycDocs,
      serviceDeliveryModes,
      bankDetails,
      customOnboardingFields
    } = req.body;

    // Respect Admin-configured onboarding form visibility & required rules
    let obCfg = null;
    try {
      const cmsDoc = await PlatformCMS.findOne();
      obCfg = buildNormalizedOnboardingConfig(cmsDoc);
    } catch (_) {
      obCfg = buildNormalizedOnboardingConfig(null);
    }
    const deletedFields = Array.isArray(obCfg?.deletedFields) ? obCfg.deletedFields : [];
    const deletedSecs = Array.isArray(obCfg?.deletedSections) ? obCfg.deletedSections : [];
    const isFieldReq = (key, fallbackReq) => {
      if (deletedFields.includes(key)) return false;
      const f = (obCfg?.fields || []).find((x) => x.key === key);
      if (!f) {
        if (Array.isArray(obCfg?.fields) && obCfg.fields.length > 0) return false;
        return fallbackReq;
      }
      if (f.enabled === false) return false;
      if (deletedSecs.includes(f.section)) return false;
      const sec = obCfg?.sections?.[f.section];
      if (sec && sec.enabled === false) return false;
      return Boolean(f.required);
    };

    const missingFields = [];
    if (isFieldReq('fullName', true) && !fullName) missingFields.push('fullName');
    if (isFieldReq('email', true) && !email) missingFields.push('email');
    if (isFieldReq('phone', true) && !phone) missingFields.push('phone');
    if (isFieldReq('storeName', true) && !storeName) missingFields.push('storeName');
    if (isFieldReq('businessTypes', true) && (!Array.isArray(businessTypes) || businessTypes.length === 0)) missingFields.push('businessTypes');
    if (isFieldReq('storeLicenceNumber', true) && !storeLicenceNumber) missingFields.push('storeLicenceNumber');
    if (isFieldReq('gstin', false) && !gstin) missingFields.push('gstin');
    if (isFieldReq('panNumber', true) && !panNumber) missingFields.push('panNumber');
    if (isFieldReq('aadhaarNumber', true) && !aadhaarNumber) missingFields.push('aadhaarNumber');
    if (isFieldReq('kycDocs.tradeLicenceUrl', true) && !kycDocs?.tradeLicenceUrl) missingFields.push('kycDocs.tradeLicenceUrl');
    if (isFieldReq('kycDocs.panCardUrl', true) && !kycDocs?.panCardUrl) missingFields.push('kycDocs.panCardUrl');
    if (isFieldReq('kycDocs.aadhaarUrl', true) && !kycDocs?.aadhaarUrl) missingFields.push('kycDocs.aadhaarUrl');
    if (isFieldReq('bankDetails.accountHolderName', true) && !bankDetails?.accountHolderName) missingFields.push('bankDetails.accountHolderName');
    if (isFieldReq('bankDetails.bankName', true) && !bankDetails?.bankName) missingFields.push('bankDetails.bankName');
    if (isFieldReq('bankDetails.accountNumber', true) && !bankDetails?.accountNumber) missingFields.push('bankDetails.accountNumber');
    if (isFieldReq('bankDetails.ifscCode', true) && !bankDetails?.ifscCode) missingFields.push('bankDetails.ifscCode');
    if (isFieldReq('bankDetails.upiId', false) && !bankDetails?.upiId) missingFields.push('bankDetails.upiId');
    if (isFieldReq('location.address', true) && !location?.address) missingFields.push('location.address');
    if (isFieldReq('location.city', true) && !location?.city) missingFields.push('location.city');
    if (isFieldReq('location.pincode', true) && !location?.pincode) missingFields.push('location.pincode');
    if (isFieldReq('photos.storeFront', true) && !photos?.storeFront) missingFields.push('photos.storeFront');
    if (isFieldReq('photos.interior', true) && !photos?.interior) missingFields.push('photos.interior');
    if (isFieldReq('photos.logo', false) && !photos?.logo) missingFields.push('photos.logo');

    for (const cf of (obCfg?.customFields || [])) {
      if (cf.section && (deletedSecs.includes(cf.section) || obCfg?.sections?.[cf.section]?.enabled === false)) {
        continue;
      }
      if (cf.enabled !== false && cf.required) {
        const val = customOnboardingFields?.[cf.id];
        if (!val || (typeof val === 'string' && !val.trim())) {
          missingFields.push(cf.label || cf.id);
        }
      }
    }

    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Please complete all required onboarding fields: ${missingFields.join(', ')}.`
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingVendor = await Vendor.findOne({ email: normalizedEmail });
    if (existingVendor) {
      return res.status(400).json({
        success: false,
        message: 'A vendor application already exists for this email address.'
      });
    }

    let user = await User.findOne({ email: normalizedEmail }).select('+password +tempPassword');
    const initialPassword = req.body.password || 'Paw123!2026';

    const onboardingAvatar =
      photos?.profilePic || photos?.logo || photos?.storeFront || '';
    if (!user) {
      user = await User.create({
        name: fullName,
        email: normalizedEmail,
        password: initialPassword,
        tempPassword: initialPassword,
        phone,
        role: 'vendor',
        ...(onboardingAvatar ? { avatar: onboardingAvatar, storeImage: onboardingAvatar } : {})
      });
    } else {
      user.name = user.name || fullName;
      user.phone = user.phone || phone;
      user.role = 'vendor';
      if (onboardingAvatar) {
        user.avatar = onboardingAvatar;
        user.storeImage = onboardingAvatar;
      }
      if (req.body.password && String(req.body.password).trim().length >= 6) {
        user.password = String(req.body.password);
        user.tempPassword = String(req.body.password);
      } else if (!user.password) {
        user.password = initialPassword;
        user.tempPassword = initialPassword;
      }
      await user.save();
    }

    let finalLat = (location?.lat !== undefined && location?.lat !== null && location?.lat !== '' && !isNaN(Number(location?.lat))) ? Number(location.lat) : null;
    let finalLng = (location?.lng !== undefined && location?.lng !== null && location?.lng !== '' && !isNaN(Number(location?.lng))) ? Number(location.lng) : null;
    if (finalLat !== null && finalLng !== null && Math.abs(finalLat - 17.4156) < 0.0005 && Math.abs(finalLng - 78.435) < 0.0005) {
      finalLat = null;
      finalLng = null;
    }

    if ((finalLat === null || finalLng === null) && (location?.address || location?.city || location?.pincode)) {
      const qParts = [location?.address, location?.city, location?.pincode, 'India']
        .filter(Boolean)
        .join(', ')
        .split(',')
        .map((s) => s.replace(/\bmandal\b/gi, '').trim())
        .filter(Boolean);
      for (let i = 0; i < qParts.length; i++) {
        try {
          const q = qParts.slice(i).join(', ');
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
            { headers: { 'User-Agent': 'PawNearApp/1.0' } }
          );
          const geoData = await geoRes.json();
          if (Array.isArray(geoData) && geoData[0]) {
            finalLat = Number(parseFloat(geoData[0].lat).toFixed(6));
            finalLng = Number(parseFloat(geoData[0].lon).toFixed(6));
            break;
          }
        } catch (_) { }
      }
    }

    const vendorLocation = {
      address: location?.address || '',
      city: location?.city || '',
      state: location?.state || 'Telangana',
      pincode: location?.pincode || '',
      lat: finalLat,
      lng: finalLng
    };

    const vendor = await Vendor.create({
      user: user._id,
      storeName: storeName || `${fullName || 'Vendor'} Pet Store`,
      fullName: fullName || 'Store Owner',
      email: normalizedEmail,
      phone: phone || '',
      category: category || 'Pet Store & Services',
      businessTypes: Array.isArray(businessTypes) && businessTypes.length ? businessTypes : ['Pet Store'],
      location: vendorLocation,
      photos: photos || {},
      storeLicenceNumber: storeLicenceNumber || '',
      gstin: gstin || '',
      panNumber: panNumber || '',
      aadhaarNumber: aadhaarNumber || '',
      kycDocs: kycDocs || {},
      serviceDeliveryModes: serviceDeliveryModes || {},
      bankDetails: bankDetails || {},
      customOnboardingFields: customOnboardingFields || {},
      onboardingFeeAmount: obCfg?.onboardingFeeAmount !== undefined ? Number(obCfg.onboardingFeeAmount) : 2499,
      status: 'pending',
      isStoreOpen: false,
      deliveryTeam: []
    });

    res.status(201).json({
      success: true,
      message: 'Vendor onboarding submitted successfully! Admin will review your KYC. You can log in with your email and onboarding password.',
      vendor
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Helper: Haversine distance in kilometers
const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  const p1 = Number(lat1);
  const l1 = Number(lon1);
  const p2 = Number(lat2);
  const l2 = Number(lon2);
  if (isNaN(p1) || isNaN(l1) || isNaN(p2) || isNaN(l2)) return 3.5;
  const R = 6371; // Earth radius in km
  const dLat = (p2 - p1) * (Math.PI / 180);
  const dLon = (l2 - l1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(p1 * (Math.PI / 180)) * Math.cos(p2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
};

// @route   GET /api/vendors/nearby
// @desc    Get stores sorted by proximity to user coordinates
router.get('/nearby', async (req, res) => {
  try {
    const userLat = Number(req.query.lat) || 17.4156;
    const userLng = Number(req.query.lng) || 78.4350;
    const maxKm = Number(req.query.maxDistance) || 100;

    let vendors = await Vendor.find({
      status: { $in: ['approved', 'pending'] }
    })
      .populate('user', 'lat lng address city')
      .select('-bankDetails -kycDocs')
      .lean();

    const enriched = vendors.map(v => {
      const hasCustomVendorCoords =
        v.location?.lat &&
        v.location?.lng &&
        !(Math.abs(Number(v.location.lat) - 17.4156) < 0.0005 && Math.abs(Number(v.location.lng) - 78.435) < 0.0005);
      const vLat = hasCustomVendorCoords
        ? Number(v.location.lat)
        : Number(v.user?.lat || v.location?.lat || 17.4156);
      const vLng = hasCustomVendorCoords
        ? Number(v.location.lng)
        : Number(v.user?.lng || v.location?.lng || 78.4350);
      const dist = calculateDistanceKm(userLat, userLng, vLat, vLng);
      const eta = Math.max(15, Math.round(15 + dist * 3));
      return {
        ...v,
        location: {
          ...(v.location || {}),
          lat: vLat,
          lng: vLng,
          address: v.location?.address || v.user?.address || '',
          city: v.location?.city || v.user?.city || '',
        },
        distanceKm: dist,
        distanceText: `${dist} km away`,
        etaMinutes: eta,
        etaText: `${eta}-${eta + 5} mins`
      };
    })
      .filter(v => v.distanceKm <= maxKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    res.json({
      success: true,
      count: enriched.length,
      userLocation: { lat: userLat, lng: userLng },
      vendors: enriched
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/vendors
// @desc    Get all active/approved stores for directory (optionally sorted by distance if lat/lng passed)
router.get('/', async (req, res) => {
  try {
    let vendors = await Vendor.find({
      status: { $in: ['approved', 'pending'] }
    }).select('-bankDetails -kycDocs').lean();

    if (req.query.lat && req.query.lng) {
      const userLat = Number(req.query.lat);
      const userLng = Number(req.query.lng);
      vendors = vendors.map(v => {
        const vLat = v.location?.lat || 17.4156;
        const vLng = v.location?.lng || 78.4350;
        const dist = calculateDistanceKm(userLat, userLng, vLat, vLng);
        const eta = Math.max(15, Math.round(15 + dist * 3));
        return {
          ...v,
          distanceKm: dist,
          distanceText: `${dist} km away`,
          etaMinutes: eta,
          etaText: `${eta}-${eta + 5} mins`
        };
      }).sort((a, b) => a.distanceKm - b.distanceKm);
    }

    res.json({
      success: true,
      count: vendors.length,
      vendors
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/vendors/billing-batch
// @desc    Public batch checkout billing settings (deliveryCharge, gstRate) per vendor
router.post('/billing-batch', async (req, res) => {
  try {
    const rawIds = Array.isArray(req.body?.vendorIds) ? req.body.vendorIds : [];
    const rawNames = Array.isArray(req.body?.storeNames) ? req.body.storeNames : [];

    const validIds = [...new Set(rawIds.map((id) => String(id || '').trim()).filter((id) => isMongoObjectId(id)))];
    const cleanNames = [...new Set(rawNames.map((n) => String(n || '').trim()).filter(Boolean))];

    if (validIds.length === 0 && cleanNames.length === 0) {
      return res.json({ success: true, byVendorId: {}, byStoreName: {} });
    }

    const orClauses = [];
    if (validIds.length > 0) {
      orClauses.push({ _id: { $in: validIds } });
    }
    if (cleanNames.length > 0) {
      orClauses.push({
        storeName: {
          $in: cleanNames.map((n) => new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'))
        }
      });
    }

    const vendors = await Vendor.find({ $or: orClauses })
      .select('storeName billingSettings')
      .lean();

    const byVendorId = {};
    const byStoreName = {};
    for (const v of vendors) {
      const entry = {
        vendorId: String(v._id),
        storeName: v.storeName || '',
        deliveryCharge: Math.max(0, Number(v.billingSettings?.deliveryCharge) || 0),
        gstRate: Math.max(0, Number(v.billingSettings?.gstRate) || 0)
      };
      byVendorId[entry.vendorId] = entry;
      if (entry.storeName) {
        byStoreName[entry.storeName.trim().toLowerCase()] = entry;
      }
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, byVendorId, byStoreName });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/vendors/billing/:id
// @desc    Public store checkout billing settings (deliveryCharge, gstRate)
router.get('/billing/:id([a-fA-F\\d]{24})', async (req, res) => {
  try {
    const vendor = await Vendor.findById(req.params.id)
      .select('storeName billingSettings')
      .lean();
    if (!vendor) {
      return res.json({
        success: true,
        billingSettings: { deliveryCharge: 0, gstRate: 0 }
      });
    }
    res.json({
      success: true,
      storeName: vendor.storeName || '',
      billingSettings: {
        deliveryCharge: Math.max(0, Number(vendor.billingSettings?.deliveryCharge) || 0),
        gstRate: Math.max(0, Number(vendor.billingSettings?.gstRate) || 0)
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/vendors/:id
// @desc    Get a single approved vendor/store profile for storefront pages
router.get('/:id([a-fA-F\\d]{24})', async (req, res) => {
  try {
    if (!isMongoObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid vendor id.' });
    }

    const vendor = await Vendor.findOne({ _id: req.params.id, status: 'approved' }).select('-bankDetails -kycDocs');
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor store not found.' });
    }

    res.json({ success: true, vendor });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// =========================================================
// 2. AUTHENTICATED VENDOR PROFILE & DASHBOARD
// =========================================================

// @route   GET /api/vendors/profile
// @desc    Get current vendor's own store profile
router.get('/profile', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor store profile not found.' });
    }
    if (Array.isArray(vendor.businessTypes) && vendor.businessTypes.length > 0) {
      const cleanTypes = normalizeBusinessTypesList(vendor.businessTypes);
      if (JSON.stringify(cleanTypes) !== JSON.stringify(vendor.businessTypes)) {
        vendor.businessTypes = cleanTypes;
        await vendor.save().catch(() => { });
      }
    }
    res.json({ success: true, vendor });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/vendors/profile
// @desc    Update current vendor's own store profile
router.put('/profile', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor store profile not found.' });
    }

    // Disallow altering security/status fields directly
    const { status, commissionRate, user, _id, email, ...allowedUpdates } = req.body;

    if (allowedUpdates.billingSettings && typeof allowedUpdates.billingSettings === 'object') {
      allowedUpdates.billingSettings = {
        deliveryCharge: Math.max(0, Number(allowedUpdates.billingSettings.deliveryCharge) || 0),
        gstRate: Math.max(0, Math.min(100, Number(allowedUpdates.billingSettings.gstRate) || 0))
      };
    }

    const updatedVendor = await Vendor.findByIdAndUpdate(
      vendor._id,
      { $set: allowedUpdates },
      { new: true }
    );

    if (allowedUpdates.operatingHours !== undefined && req.user?._id) {
      await User.findByIdAndUpdate(req.user._id, {
        $set: { operatingHours: allowedUpdates.operatingHours }
      }).catch(() => { });
    }

    res.json({
      success: true,
      message: 'Store profile updated successfully!',
      vendor: updatedVendor
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/vendors/toggle-open
// @desc    Toggle open/closed status for current vendor
router.put('/toggle-open', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }

    vendor.isStoreOpen = !vendor.isStoreOpen;
    await vendor.save();

    res.json({
      success: true,
      message: `Store is now ${vendor.isStoreOpen ? 'Open & accepting orders' : 'Closed'}`,
      isStoreOpen: vendor.isStoreOpen
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/vendors/dashboard-stats
// @desc    Get real-time KPI metrics isolated to current vendor
router.get('/dashboard-stats', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }

    const [products, orders] = await Promise.all([
      Product.find({ vendor: vendor._id }),
      Order.find({
        $or: [
          { 'items.vendorId': vendor._id.toString() },
          { vendor: vendor._id }
        ]
      })
    ]);

    const activeOrders = orders.filter(o => !['delivered', 'cancelled'].includes(o.status));
    const today = new Date().toDateString();
    const todayRevenue = orders
      .filter(o => o.payment?.status === 'paid' && o.status !== 'cancelled' && new Date(o.createdAt).toDateString() === today)
      .reduce((sum, o) => sum + Number(o.settlement?.vendorNetAmount || 0), 0);

    res.json({
      success: true,
      stats: {
        todayRevenue,
        activeOrdersCount: activeOrders.length,
        totalOrdersCount: orders.length,
        totalProductsCount: products.filter(p => p.type === 'product').length,
        activeProductsCount: products.filter(p => p.type === 'product' && p.status === 'approved').length,
        totalServicesCount: products.filter(p => p.type === 'service').length,
        deliveryTeamCount: vendor.deliveryTeam?.length || 0,
        activeDeliveryBoysCount: vendor.deliveryTeam?.filter(b => b.status === 'available').length || 0,
        isStoreOpen: vendor.isStoreOpen
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// =========================================================
// 3. VENDOR PRODUCTS & SERVICES (STRICTLY ISOLATED)
// =========================================================

const normalizeBoardingConfig = (rawCfg, existingCfg = null) => {
  if (!rawCfg || typeof rawCfg !== 'object') return undefined;
  const legacySlots = Array.isArray(rawCfg.slots)
    ? rawCfg.slots.map((s, idx) => ({
      id: s.id || `bslot-${Date.now()}-${idx}`,
      name: String(s.name || `Slot #${idx + 1}`).trim(),
      roomType: s.roomType === 'AC' ? 'AC' : 'Non-AC',
      isOccupied: Boolean(s.isOccupied),
      activeOrderId: s.activeOrderId || '',
      occupiedByPet: s.occupiedByPet || ''
    }))
    : [];

  const nonAcCap = rawCfg.capacity?.nonAc !== undefined
    ? Math.max(0, Math.floor(Number(rawCfg.capacity.nonAc) || 0))
    : (existingCfg?.capacity?.nonAc !== undefined ? Math.max(0, Math.floor(Number(existingCfg.capacity.nonAc) || 0)) : legacySlots.filter((s) => s.roomType !== 'AC').length);
  const acCap = rawCfg.capacity?.ac !== undefined
    ? Math.max(0, Math.floor(Number(rawCfg.capacity.ac) || 0))
    : (existingCfg?.capacity?.ac !== undefined ? Math.max(0, Math.floor(Number(existingCfg.capacity.ac) || 0)) : legacySlots.filter((s) => s.roomType === 'AC').length);

  const nonAcOcc = rawCfg.occupied?.nonAc !== undefined
    ? Math.max(0, Math.floor(Number(rawCfg.occupied.nonAc) || 0))
    : (existingCfg?.occupied?.nonAc !== undefined ? Math.max(0, Math.floor(Number(existingCfg.occupied.nonAc) || 0)) : legacySlots.filter((s) => s.roomType !== 'AC' && s.isOccupied).length);
  const acOcc = rawCfg.occupied?.ac !== undefined
    ? Math.max(0, Math.floor(Number(rawCfg.occupied.ac) || 0))
    : (existingCfg?.occupied?.ac !== undefined ? Math.max(0, Math.floor(Number(existingCfg.occupied.ac) || 0)) : legacySlots.filter((s) => s.roomType === 'AC' && s.isOccupied).length);

  return {
    pricing: {
      ac: {
        hour: Number(rawCfg?.pricing?.ac?.hour) || 0,
        day: Number(rawCfg?.pricing?.ac?.day) || 0,
        month: Number(rawCfg?.pricing?.ac?.month) || 0
      },
      nonAc: {
        hour: Number(rawCfg?.pricing?.nonAc?.hour) || 0,
        day: Number(rawCfg?.pricing?.nonAc?.day) || 0,
        month: Number(rawCfg?.pricing?.nonAc?.month) || 0
      }
    },
    capacity: {
      nonAc: nonAcCap,
      ac: acCap
    },
    occupied: {
      nonAc: nonAcOcc,
      ac: acOcc
    },
    slots: legacySlots
  };
};

// @route   GET /api/vendors/products
// @desc    Get all products and services belonging ONLY to this vendor
router.get('/products', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }

    const products = await Product.find({ vendor: vendor._id }).sort({ createdAt: -1 });

    // Format products for frontend compatibility
    const formatted = products.map(p => ({
      _id: p._id,
      id: p._id.toString(),
      name: p.title,
      title: p.title,
      shortName: p.title.slice(0, 28),
      category: p.category,
      serviceCategory: p.serviceCategory || '',
      deliveryChannel: p.deliveryChannel || 'home',
      brand: p.brand || '',
      variants: Array.isArray(p.variants) ? p.variants : [],
      features: Array.isArray(p.features) ? p.features : [],
      subcategory: p.subCategory,
      petType: p.petType,
      breed: p.breed || '',
      ageYears: p.ageYears,
      type: p.type || 'product',
      price: p.price,
      mrp: p.mrp || p.price,
      stockCount: typeof p.stock === 'number' ? p.stock : (p.type === 'service' ? 999 : 0),
      isPaused: Boolean(p.isPaused),
      inStock: p.type === 'service'
        ? (!p.isPaused && (typeof p.stock !== 'number' || p.stock > 0))
        : ((p.stock || 0) > 0),
      isActive: p.type === 'service'
        ? (p.status === 'approved' && !p.isPaused && (typeof p.stock !== 'number' || p.stock > 0))
        : p.status === 'approved',
      isPopularEssential: Boolean(p.isPopularEssential),
      popularEssentialAddedAt: p.popularEssentialAddedAt || null,
      status: p.status,
      image: p.primaryImage || (p.images && p.images[0]) || '',
      primaryImage: p.primaryImage || '',
      description: p.description,
      durationMinutes: p.durationMinutes,
      serviceModes: p.serviceModes || [],
      visitingFee: p.visitingFee || 0,
      deliveryMode: p.serviceModes?.length === 2
        ? 'both'
        : p.serviceModes?.includes('At-Home Service') ? 'home_service' : 'clinic_visit',
      consultationContact: p.consultationContact || { name: '', phone: '', email: '' },
      availableSlots: Array.isArray(p.availableSlots) ? p.availableSlots : [],
      boardingConfig: p.boardingConfig || null,
      serviceLocation: p.serviceLocation || null,
      vendor: vendor._id,
      vendorName: vendor.storeName
    }));

    res.json({
      success: true,
      count: formatted.length,
      products: formatted
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/vendors/products
// @desc    Create a product or service attached strictly to this vendor
router.post('/products', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }

    const {
      name,
      title,
      description,
      category,
      subcategory,
      petType,
      breed,
      ageYears,
      type,
      price,
      mrp,
      stockCount,
      image,
      primaryImage,
      durationMinutes,
      deliveryMode,
      serviceModes,
      visitingFee
    } = req.body;

    const finalTitle = title || name || 'New Pet Item';
    const isService = type === 'service';
    if (!isService && req.user.role === 'vendor' && isPetSaleCategory(category, subcategory)) {
      const activeSub = await getActivePetSaleSubscription(vendor._id);
      if (!activeSub) {
        return res.status(402).json({
          success: false,
          requiresSubscription: true,
          message: 'Active Pet-for-Sale subscription required. Please recharge/subscribe to add Pets for Sale.'
        });
      }
    }
    const rawDeliveryMode = deliveryMode || req.body.deliveryChannel;
    const normalizedServiceModes = isService
      ? (Array.isArray(serviceModes) && serviceModes.length > 0
        ? serviceModes
        : rawDeliveryMode === 'both'
          ? ['At-Home Service', 'Clinic / Spa Visit']
          : (rawDeliveryMode === 'home_service' || rawDeliveryMode === 'home')
            ? ['At-Home Service']
            : ['Clinic / Spa Visit'])
      : [];

    const cleanedVariants = Array.isArray(req.body.variants)
      ? req.body.variants
        .filter((v) => v && v.label && Number(v.price) > 0)
        .map((v) => ({
          label: String(v.label).trim(),
          price: Number(v.price),
          mrp: Number(v.mrp) || Number(v.price),
          stock: isService ? 99 : (v.stock !== undefined && v.stock !== '' ? Math.max(0, Number(v.stock) || 0) : 0)
        }))
      : [];
    const rawStockInput = stockCount !== undefined && stockCount !== '' ? stockCount : req.body.stock;
    const resolvedStock = isService
      ? (req.body.isPaused ? 0 : (rawStockInput !== undefined && rawStockInput !== '' ? Math.max(0, Number(rawStockInput) || 0) : 99))
      : cleanedVariants.length > 0
        ? cleanedVariants.reduce((sum, v) => sum + v.stock, 0)
        : (rawStockInput !== undefined && rawStockInput !== '' ? Math.max(0, Number(rawStockInput) || 0) : 10);

    const showInPopular = !isService && Boolean(req.body.isPopularEssential);

    const newProduct = await Product.create({
      title: finalTitle,
      brand: req.body.brand || '',
      weight: req.body.weight || '',
      description: description || '',
      category: category || (isService ? 'Grooming' : 'food'),
      isPopularEssential: showInPopular,
      popularEssentialAddedAt: showInPopular ? new Date() : null,
      serviceCategory: req.body.serviceCategory || '',
      deliveryChannel: req.body.deliveryChannel || 'home',
      features: Array.isArray(req.body.features) ? req.body.features : [],
      subCategory: subcategory || 'General',
      petType: petType || 'Dog',
      breed: breed || '',
      age: ageYears !== undefined && ageYears !== null ? String(ageYears) : (req.body.age || ''),
      ageYears: ageYears === '' || ageYears === undefined ? null : Number(ageYears),
      type: isService ? 'service' : 'product',
      price: Number(price) || 0,
      mrp: Number(mrp) || Number(price) || 0,
      stock: resolvedStock,
      variants: cleanedVariants,
      primaryImage: primaryImage || image || '',
      images: (primaryImage || image) ? [primaryImage || image] : [],
      serviceModes: normalizedServiceModes,
      visitingFee: normalizedServiceModes.includes('At-Home Service') ? Number(visitingFee) || 0 : 0,
      durationMinutes: Number(durationMinutes) || 45,
      consultationContact: req.body.consultationContact && typeof req.body.consultationContact === 'object'
        ? {
          name: String(req.body.consultationContact.name || '').trim(),
          phone: String(req.body.consultationContact.phone || '').trim(),
          email: String(req.body.consultationContact.email || '').trim()
        }
        : undefined,
      availableSlots: Array.isArray(req.body.availableSlots)
        ? req.body.availableSlots.map((s, idx) => ({
          id: s.id || `slot-${Date.now()}-${idx}`,
          fromTime: String(s.fromTime || '').trim(),
          toTime: String(s.toTime || '').trim(),
          label: s.label || `${s.fromTime || ''} - ${s.toTime || ''}`.trim()
        })).filter((s) => s.fromTime || s.label)
        : [],
      boardingConfig: normalizeBoardingConfig(req.body.boardingConfig),
      serviceLocation: req.body.serviceLocation && typeof req.body.serviceLocation === 'object'
        ? {
          address: String(req.body.serviceLocation.address || '').trim(),
          city: String(req.body.serviceLocation.city || '').trim(),
          lat: req.body.serviceLocation.lat !== undefined && req.body.serviceLocation.lat !== '' ? Number(req.body.serviceLocation.lat) : null,
          lng: req.body.serviceLocation.lng !== undefined && req.body.serviceLocation.lng !== '' ? Number(req.body.serviceLocation.lng) : null,
          mapLink: String(req.body.serviceLocation.mapLink || '').trim()
        }
        : undefined,
      vendor: vendor._id,
      vendorName: vendor.storeName,
      status: req.body.isCustomCategory && req.user.role !== 'admin' ? 'pending_approval' : 'approved'
    });

    res.status(201).json({
      success: true,
      message: `${isService ? 'Service' : 'Product'} added successfully!`,
      product: {
        ...newProduct.toObject(),
        id: newProduct._id.toString(),
        name: newProduct.title,
        stockCount: newProduct.stock,
        inStock: newProduct.stock > 0,
        isActive: true,
        image: newProduct.primaryImage
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/vendors/products/:id
// @desc    Update product strictly checking ownership
router.put('/products/:id', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }

    const product = await Product.findOne({ _id: req.params.id, vendor: vendor._id });
    if (!product) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized: Product does not exist or does not belong to your store.'
      });
    }

    const updates = { ...req.body };
    const effectiveCategory = updates.category !== undefined ? updates.category : product.category;
    const effectiveSubCat = updates.subCategory !== undefined ? updates.subCategory : product.subCategory;
    if (product.type !== 'service' && req.user.role === 'vendor' && isPetSaleCategory(effectiveCategory, effectiveSubCat)) {
      const activeSub = await getActivePetSaleSubscription(vendor._id);
      if (!activeSub) {
        return res.status(402).json({
          success: false,
          requiresSubscription: true,
          message: 'Your Pet-for-Sale subscription has expired. Please renew your plan to manage Pets for Sale.'
        });
      }
    }
    delete updates.vendor;
    delete updates.vendorName;
    delete updates._id;
    if (updates.name && !updates.title) updates.title = updates.name;
    if (updates.stockCount !== undefined) updates.stock = Math.max(0, Number(updates.stockCount) || 0);
    if (Array.isArray(updates.variants)) {
      updates.variants = updates.variants
        .filter((v) => v && v.label && Number(v.price) > 0)
        .map((v) => ({
          label: String(v.label).trim(),
          price: Number(v.price),
          mrp: Number(v.mrp) || Number(v.price),
          stock: product.type === 'service'
            ? 99
            : (v.stock !== undefined && v.stock !== '' ? Math.max(0, Number(v.stock) || 0) : 0)
        }));
      if (updates.variants.length > 0 && product.type !== 'service') {
        updates.stock = updates.variants.reduce((sum, v) => sum + v.stock, 0);
      }
    }
    if (updates.image && !updates.primaryImage) updates.primaryImage = updates.image;
    if (updates.boardingConfig && typeof updates.boardingConfig === 'object') {
      updates.boardingConfig = normalizeBoardingConfig(updates.boardingConfig, product.boardingConfig);
    }
    const updDelivery = updates.deliveryMode || updates.deliveryChannel;
    if (product.type === 'service' && updDelivery) {
      updates.serviceModes = updDelivery === 'both'
        ? ['At-Home Service', 'Clinic / Spa Visit']
        : (updDelivery === 'home_service' || updDelivery === 'home')
          ? ['At-Home Service']
          : ['Clinic / Spa Visit'];
      if (updDelivery === 'clinic_visit' || updDelivery === 'clinic') updates.visitingFee = 0;
      delete updates.deliveryMode;
    }
    if (product.type === 'service') {
      // Keep services visible on storefront while marking bookings paused instead of unapproving
      if (updates.isPaused !== undefined) {
        const paused = Boolean(updates.isPaused);
        updates.isPaused = paused;
        updates.status = 'approved';
        updates.stock = paused ? 0 : Math.max(1, Number(updates.stock || product.stock || 99));
      } else if (updates.isActive !== undefined) {
        const active = Boolean(updates.isActive);
        updates.isPaused = !active;
        updates.status = 'approved';
        updates.stock = active ? Math.max(1, Number(updates.stock || product.stock || 99)) : 0;
      } else if (updates.stock !== undefined) {
        updates.isPaused = Number(updates.stock) <= 0;
        updates.status = 'approved';
      }
      delete updates.isActive;
    } else if (updates.isActive !== undefined) {
      updates.status = updates.isActive ? 'approved' : 'pending_approval';
    }
    if (updates.isPopularEssential !== undefined) {
      const nextPopular = Boolean(updates.isPopularEssential);
      updates.isPopularEssential = nextPopular;
      if (nextPopular) {
        if (!product.isPopularEssential || !product.popularEssentialAddedAt) {
          updates.popularEssentialAddedAt = new Date();
        }
      } else {
        updates.popularEssentialAddedAt = null;
      }
    }

    const updated = await Product.findByIdAndUpdate(product._id, { $set: updates }, { new: true });

    res.json({
      success: true,
      message: 'Product updated successfully!',
      product: {
        ...updated.toObject(),
        id: updated._id.toString(),
        name: updated.title,
        stockCount: typeof updated.stock === 'number' ? updated.stock : (updated.type === 'service' ? 999 : 0),
        isPaused: Boolean(updated.isPaused),
        inStock: updated.type === 'service'
          ? (!updated.isPaused && (typeof updated.stock !== 'number' || updated.stock > 0))
          : (updated.stock > 0),
        isActive: updated.type === 'service'
          ? (updated.status === 'approved' && !updated.isPaused && (typeof updated.stock !== 'number' || updated.stock > 0))
          : updated.status === 'approved',
        image: updated.primaryImage
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   DELETE /api/vendors/products/:id
// @desc    Delete product strictly checking ownership
router.delete('/products/:id', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }

    const deleted = await Product.findOneAndDelete({ _id: req.params.id, vendor: vendor._id });
    if (!deleted) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized: Product does not exist or does not belong to your store.'
      });
    }

    res.json({ success: true, message: 'Product deleted from store catalog.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// =========================================================
// 4. VENDOR ORDERS (STRICTLY ISOLATED)
// =========================================================

// @route   GET /api/vendors/orders
// @desc    Get orders belonging ONLY to this vendor
router.get('/orders', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    let vendor = null;
    let query = {};

    if (req.user.role === 'vendor') {
      vendor = await getAuthenticatedVendor(req);
      if (!vendor) {
        return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
      }

      // Get all product IDs belonging to this vendor so we can match orders by product ref too
      const vendorProductIds = await Product.find({ vendor: vendor._id }).distinct('_id');
      const vendorIdStr = vendor._id.toString();

      query = {
        $or: [
          { 'items.vendorId': vendorIdStr },
          { vendor: vendor._id },
          // Match orders that contain any product owned by this vendor
          { 'items.product': { $in: vendorProductIds } }
        ]
      };
    }

    const rawOrders = await Order.find(query).sort({ createdAt: -1 });

    // Build a Set of this vendor's product IDs for O(1) lookup during item filtering
    const vendorProductIdSet = vendor
      ? new Set((await Product.find({ vendor: vendor._id }).distinct('_id')).map(id => id.toString()))
      : null;
    const vendorIdStr = vendor ? vendor._id.toString() : null;

    // Map into rich client structure
    const orders = rawOrders.map(o => {
      // Find items belonging to this vendor:
      // 1. vendorId string matches this vendor's _id
      // 2. OR item.product ObjectId is one of this vendor's products
      // 3. OR all items if admin view (no vendor filter)
      const vendorItems = vendor
        ? o.items.filter(i => {
          const byVendorId = i.vendorId && i.vendorId === vendorIdStr;
          const byProductRef = i.product && vendorProductIdSet?.has(i.product.toString());
          return byVendorId || byProductRef;
        })
        : o.items;

      // Fallback: if no items matched (order was pulled in by a different $or clause),
      // show all items so vendor can see what was ordered
      const displayItems = vendorItems.length > 0 ? vendorItems : o.items;

      const isVanOrder =
        /^VAN-/i.test(String(o.orderId || '')) ||
        /pet van/i.test(String(o.appointment?.serviceCategory || '')) ||
        displayItems.some(i => /mobile pet van/i.test(String(i.title || '')));
      const isService =
        displayItems.some(i => i.type === 'service') ||
        isVanOrder ||
        Boolean(o.appointment?.scheduledSlot);
      const serviceItem = displayItems.find(i => i.type === 'service') || (isVanOrder ? displayItems[0] : null);
      const appointmentMode = o.appointment?.mode || (serviceItem?.serviceMode === 'Clinic Visit' ? 'clinic_visit' : 'home_service');

      // Status mapping
      const mappedStatus =
        o.status === 'placed' || o.status === 'pending' ? 'new' :
          o.status === 'confirmed' || o.status === 'store_preparing' ? 'preparing' :
            o.status === 'assigned_rider' || o.status === 'accepted' ? 'assigned' :
              o.status === 'picked_up' || o.status === 'out_for_delivery' ? 'out_for_delivery' :
                o.status === 'arrived' ? 'arrived' :
                  o.status === 'delivered' ? 'delivered' : 'cancelled';

      return {
        _id: o._id,
        id: o.orderId || o._id.toString(),
        rawStatus: o.status,
        isVanOrder,
        orderType: isService ? appointmentMode : 'product_delivery',
        serviceCategory: isService ? (o.appointment?.serviceCategory || (isVanOrder ? 'Mobile Pet Van' : 'Veterinary & Grooming')) : 'Retail Pet Care',
        serviceName: isService ? (o.appointment?.serviceName || serviceItem?.title || 'Pet Service') : null,
        petName: o.appointment?.petName || (isService ? 'Pet Parent Request' : ''),
        customerName: o.customerName || 'Pet Parent',
        customerPhone: o.customerPhone || '+91 98451 22334',
        customerAddress: o.shippingAddress?.street ? `${o.shippingAddress.street}, ${o.shippingAddress.city}` : 'Hyderabad Delivery Area',
        deliveryAddress: o.shippingAddress?.street ? `${o.shippingAddress.street}, ${o.shippingAddress.city}` : 'Hyderabad Delivery Area',
        scheduledSlot: isService ? (o.appointment?.scheduledSlot || 'Today, Immediate Slot') : 'Instant 15-Min Delivery',
        bookingDate: o.appointment?.bookingDate || '',
        slotLabel: o.appointment?.slotLabel || '',
        items: displayItems.map(i => ({
          id: i.product?.toString() || 'item-1',
          product: i.product?.toString() || null,
          type: i.type || 'product',
          name: i.title,
          quantity: i.quantity,
          price: i.price
        })),
        total: o.pricing?.total || 0,
        totalAmount: o.pricing?.total || 0,
        paymentMethod: o.payment?.method || 'UPI Prepaid',
        paymentStatus: o.payment?.status === 'paid' ? 'Paid' : 'Pending Payment',
        orderStatus: mappedStatus,
        status:
          o.status === 'placed' || o.status === 'pending'
            ? 'Pending'
            : o.status === 'confirmed'
              ? 'Confirmed'
              : o.status === 'store_preparing'
                ? 'Preparing'
                : o.status === 'assigned_rider' || o.status === 'accepted'
                  ? 'Rider Assigned'
                  : o.status === 'picked_up' || o.status === 'out_for_delivery'
                    ? 'Out for Delivery'
                    : o.status === 'arrived'
                      ? 'Arrived'
                      : o.status === 'delivered'
                        ? 'Delivered'
                        : 'Cancelled',
        stockDeducted: !!o.stockDeducted,
        assignedDeliveryBoyId: o.assignedDeliveryBoyId || null,
        deliveryPartnerAssigned: o.riderName && o.riderName !== 'Assigned Captain' ? o.riderName : '',
        riderName: o.riderName && o.riderName !== 'Assigned Captain' ? o.riderName : '',
        riderPhone: o.riderPhone || '',
        placedAt: o.createdAt || new Date().toISOString(),
        orderTime: o.createdAt
          ? new Date(o.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })
          : 'Just Now',
        notes: o.appointment?.notes || '',
        boardingDetails: o.appointment?.boardingDetails || null,
        serviceLocation: o.appointment?.serviceLocation || null
      };
    });

    res.json({
      success: true,
      count: orders.length,
      orders
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/vendors/orders/:id/status
// @desc    Update status of an order belonging to this vendor
router.put('/orders/:id/status', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }

    const { status } = req.body;
    const vendorProductIds = await Product.find({ vendor: vendor._id }).distinct('_id');
    const vendorIdStr = vendor._id.toString();

    const idQuery = isMongoObjectId(req.params.id)
      ? { $or: [{ _id: req.params.id }, { orderId: req.params.id }] }
      : { orderId: req.params.id };

    const order = await Order.findOne({
      $and: [
        idQuery,
        {
          $or: [
            { 'items.vendorId': vendorIdStr },
            { vendor: vendor._id },
            { 'items.product': { $in: vendorProductIds } }
          ]
        }
      ]
    });

    if (!order) {
      return res.status(403).json({
        success: false,
        message: 'Order not found or does not belong to your store.'
      });
    }

    // Map vendor UI status to backend DB status
    const statusMap = {
      new: 'placed',
      confirmed: 'confirmed',
      Confirmed: 'confirmed',
      preparing: 'store_preparing',
      ready: 'assigned_rider',
      'Ready for Pickup': 'assigned_rider',
      out_for_delivery: 'out_for_delivery',
      delivered: 'delivered',
      Delivered: 'delivered',
      cancelled: 'cancelled'
    };

    const targetStatus = statusMap[status] || status;
    order.status = targetStatus;
    order.statusTimeline.push({
      status: order.status,
      timestamp: new Date(),
      notes: `Order status updated by vendor ${vendor.storeName} to ${status}`
    });

    const bDet = order.appointment?.boardingDetails;
    const alreadyCheckedOut = Boolean(bDet?.checkedOut);

    if (status === 'delivered') {
      if (order.payment) order.payment.status = 'paid';
    }

    // Release boarding slot / decrement occupied count when order is checked out (delivered) or cancelled
    if (['delivered', 'cancelled'].includes(targetStatus) && !alreadyCheckedOut) {
      const firstSvcItem = order.items?.find((i) => i.type === 'service');
      const bServiceId = bDet?.serviceId || (order.appointment?.mode === 'pet_boarding' ? firstSvcItem?.product?.toString() : '');
      if (bServiceId && isMongoObjectId(String(bServiceId))) {
        const srvProd = await Product.findOne({ _id: bServiceId, vendor: vendor._id });
        if (srvProd?.boardingConfig) {
          let changed = false;
          if (bDet?.roomType || order.appointment?.mode === 'pet_boarding') {
            const rtKey = String(bDet?.roomType || '').toLowerCase() === 'ac' ? 'ac' : 'nonAc';
            if (!srvProd.boardingConfig.occupied) srvProd.boardingConfig.occupied = { nonAc: 0, ac: 0 };
            const curOcc = Math.max(0, Math.floor(Number(srvProd.boardingConfig.occupied[rtKey] || 0)));
            if (curOcc > 0) {
              srvProd.boardingConfig.occupied[rtKey] = curOcc - 1;
              changed = true;
            }
          }
          if (bDet?.slotId && Array.isArray(srvProd.boardingConfig.slots)) {
            srvProd.boardingConfig.slots = srvProd.boardingConfig.slots.map((sl) => {
              if (sl.id === bDet.slotId || String(sl._id) === String(bDet.slotId)) {
                changed = true;
                return { ...(sl.toObject ? sl.toObject() : sl), isOccupied: false, activeOrderId: '', occupiedByPet: '' };
              }
              return sl;
            });
          }
          if (changed) {
            srvProd.markModified('boardingConfig');
            await srvProd.save().catch(() => { });
          }
        }
      }
      if (order.appointment?.boardingDetails || order.appointment?.mode === 'pet_boarding') {
        order.appointment.boardingDetails = {
          ...(order.appointment.boardingDetails || {}),
          checkedOut: true,
          checkedOutAt: new Date()
        };
        order.markModified('appointment');
      }
    }

    // Deduct stock when order is accepted / preparing (or advanced) if not already deducted
    const isAcceptedOrAdvancing = ['confirmed', 'store_preparing', 'assigned_rider', 'accepted', 'picked_up', 'out_for_delivery', 'arrived', 'delivered'].includes(targetStatus);
    if (isAcceptedOrAdvancing && !order.stockDeducted) {
      await deductStockForOrder(order, vendor._id);
      order.stockDeducted = true;
    } else if (targetStatus === 'cancelled' && order.stockDeducted) {
      // If order is cancelled after being accepted, restore stock
      await restoreStockForOrder(order, vendor._id);
      order.stockDeducted = false;
    }

    // Automatically unassign delivery captain & free them in the fleet when order is cancelled
    if (targetStatus === 'cancelled') {
      const prevDeliveryBoyId = order.assignedDeliveryBoyId;
      if (prevDeliveryBoyId) {
        await Vendor.updateOne(
          { _id: vendor._id, 'deliveryTeam._id': prevDeliveryBoyId },
          { $set: { 'deliveryTeam.$.status': 'available' } }
        ).catch(() => {});
      }
      order.assignedRider = null;
      order.assignedDeliveryBoyId = null;
      order.riderName = '';
      order.riderPhone = '';
    }

    await order.save();

    if (targetStatus === 'delivered') {
      await recordPaidOrderWalletCredits(order).catch(() => { });
    }

    if (targetStatus === 'cancelled') {
      const wasPaid = String(order.payment?.status || '').toLowerCase() === 'paid' || Number(order.pricing?.walletUsed || 0) > 0;
      const refundAmt = String(order.payment?.status || '').toLowerCase() === 'paid'
        ? Number(order.pricing?.total || 0)
        : Number(order.pricing?.walletUsed || 0);
      if (wasPaid && refundAmt > 0) {
        const existingRef = await RefundRequest.findOne({ order: order._id }).lean();
        if (!existingRef) {
          const split = computeOrderVendorSplit(order, vendor?.commissionRate ?? 12);
          await Order.findByIdAndUpdate(order._id, {
            $set: {
              'payment.status': 'refunded',
              'payment.refundMode': 'wallet',
              'payment.refundStatus': 'refunded',
              'payment.refundedAmount': refundAmt,
            },
          }).catch(() => { });
          await RefundRequest.create({
            order: order._id,
            orderCode: order.orderId,
            enteredOrderCode: order.orderId,
            user: order.user || undefined,
            customerName: order.customerName || 'Pet Parent',
            customerEmail: (order.customerEmail || '').toLowerCase(),
            customerPhone: order.customerPhone || '',
            vendor: vendor._id,
            vendorName: vendor.storeName || 'Pet Store',
            itemsSummary: (order.items || []).map((i) => ({ title: i.title || 'Item', quantity: i.quantity || 1, price: i.price || 0 })),
            refundMode: 'wallet',
            payoutMethod: 'wallet',
            paymentProofRef: order.payment?.razorpayPaymentId || 'Vendor-Cancel Auto-Refund',
            reason: 'Cancelled by Store Vendor',
            orderTotal: Number(order.pricing?.total || 0),
            walletUsed: Number(order.pricing?.walletUsed || 0),
            onlinePaid: Number(order.pricing?.onlinePaidAmount || 0),
            vendorShareAmount: split.vendorNetAmount,
            adminCommissionAmount: split.platformCommission,
            refundAmount: refundAmt,
            status: 'refunded_to_wallet',
            adminRefundProof: 'Auto-credited to Wallet',
            adminNote: 'Credited to Customer Wallet upon vendor cancellation',
            processedAt: new Date(),
          }).catch(() => { });

          if (order.user) {
            await User.findByIdAndUpdate(order.user, { $inc: { walletBalance: refundAmt } }).catch(() => { });
            await WalletTransaction.create({
              ownerRole: 'customer',
              user: order.user,
              order: order._id,
              orderCode: order.orderId,
              type: 'credit',
              amount: refundAmt,
              category: 'refund_credit',
              title: `Refund Credited - ${order.orderId}`,
              description: `Cancelled by store • ₹${refundAmt} credited to Wallet`,
            }).catch(() => { });
          }
          if (split.vendorNetAmount > 0) {
            await WalletTransaction.create({
              ownerRole: 'vendor',
              vendor: vendor._id,
              order: order._id,
              orderCode: order.orderId,
              type: 'debit',
              amount: split.vendorNetAmount,
              category: 'refund_debit',
              title: 'Order Cancelled - Refunded',
              description: `${order.orderId} • Debited from Vendor Wallet`,
            }).catch(() => { });
          }
          if (split.platformCommission > 0) {
            await WalletTransaction.create({
              ownerRole: 'admin',
              vendor: vendor._id,
              order: order._id,
              orderCode: order.orderId,
              type: 'debit',
              amount: split.platformCommission,
              category: 'commission_reversal',
              title: `Commission Reversed - ${order.orderId}`,
              description: `Reversed ${split.commissionRate}% commission on vendor cancel`,
            }).catch(() => { });
          }
        }
      }
    }

    const io = req.app.get('io');
    if (io) {
      const statusPayload = {
        orderId: order._id.toString(),
        code: order.orderId,
        status: order.status,
        riderName: order.riderName,
        riderPhone: order.riderPhone,
        updatedAt: new Date().toISOString()
      };
      io.to(`order_${order._id.toString()}`).emit('order_status_changed', statusPayload);
      if (order.orderId) {
        io.to(`order_${order.orderId}`).emit('order_status_changed', statusPayload);
      }
    }

    // Dispatch notifications for vendor order acceptance, cancellation, or transit updates
    if (['confirmed', 'accepted', 'store_preparing'].includes(targetStatus)) {
      dispatchNotification({
        io,
        recipientRole: 'vendor',
        vendorId: vendor._id,
        orderId: order._id,
        orderCode: order.orderId,
        title: 'Order Accepted',
        body: `Order ${order.orderId} accepted and confirmed.`,
        type: 'order_accepted'
      }).catch(() => { });
      dispatchNotification({
        io,
        recipientUserId: order.user || null,
        recipientEmail: order.customerEmail || '',
        recipientRole: 'customer',
        vendorId: vendor._id,
        orderId: order._id,
        orderCode: order.orderId,
        title: 'Order Confirmed',
        body: `${vendor.storeName || 'The store'} accepted your order ${order.orderId}.`,
        type: 'order_confirmed'
      }).catch(() => { });
    } else if (targetStatus === 'cancelled') {
      if (order.assignedDeliveryBoyId) {
        await Vendor.updateOne(
          { _id: vendor._id, 'deliveryTeam._id': order.assignedDeliveryBoyId },
          { $set: { 'deliveryTeam.$.status': 'available' } }
        ).catch(() => { });
      }
      dispatchNotification({
        io,
        recipientUserId: order.user || null,
        recipientEmail: order.customerEmail || '',
        recipientRole: 'customer',
        vendorId: vendor._id,
        orderId: order._id,
        orderCode: order.orderId,
        title: 'Order Cancelled',
        body: `Your order ${order.orderId} was cancelled by ${vendor.storeName || 'the store'}.`,
        type: 'order_cancelled'
      }).catch(() => { });
      const { riderUserId, riderEmail } = await resolveOrderVendorAndRider(order);
      if (riderUserId || riderEmail) {
        dispatchNotification({
          io,
          recipientUserId: riderUserId || null,
          recipientEmail: riderEmail || '',
          recipientRole: 'delivery',
          vendorId: vendor._id,
          orderId: order._id,
          orderCode: order.orderId,
          title: 'Order Cancelled',
          body: `Order ${order.orderId} was cancelled by ${vendor.storeName || 'the store'}.`,
          type: 'order_cancelled'
        }).catch(() => { });
      }
    }

    res.json({
      success: true,
      message: `Order status updated to ${status}`,
      order
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/vendors/products/:productId/boarding-checkout
// @desc    Vendor Check-Out / Manually free 1 occupied Pet Boarding slot by roomType
router.post('/products/:productId/boarding-checkout', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }
    const product = await Product.findOne({ _id: req.params.productId, vendor: vendor._id });
    if (!product || !product.boardingConfig) {
      return res.status(404).json({ success: false, message: 'Boarding service not found.' });
    }
    const rtKey = String(req.body?.roomType || '').toLowerCase() === 'ac' ? 'ac' : 'nonAc';
    if (!product.boardingConfig.occupied) product.boardingConfig.occupied = { nonAc: 0, ac: 0 };
    const curOcc = Math.max(0, Math.floor(Number(product.boardingConfig.occupied[rtKey] || 0)));
    if (curOcc > 0) {
      product.boardingConfig.occupied[rtKey] = curOcc - 1;
      product.markModified('boardingConfig');
      await product.save();
    }
    res.json({ success: true, message: 'Boarding slot checked out & freed for new bookings!', product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/vendors/products/:productId/boarding-slots/:slotId/release
// @desc    Vendor Check-Out / Manually free a Pet Boarding hostel slot
router.post('/products/:productId/boarding-slots/:slotId/release', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }
    const product = await Product.findOne({ _id: req.params.productId, vendor: vendor._id });
    if (!product || !product.boardingConfig?.slots) {
      return res.status(404).json({ success: false, message: 'Boarding service not found.' });
    }
    let releasedOrderId = '';
    product.boardingConfig.slots = product.boardingConfig.slots.map((sl) => {
      if (sl.id === req.params.slotId || String(sl._id) === String(req.params.slotId)) {
        releasedOrderId = sl.activeOrderId || '';
        return { ...(sl.toObject ? sl.toObject() : sl), isOccupied: false, activeOrderId: '', occupiedByPet: '' };
      }
      return sl;
    });
    product.markModified('boardingConfig');
    await product.save();

    if (releasedOrderId) {
      await Order.updateMany(
        { $or: [{ orderId: releasedOrderId }, ...(isMongoObjectId(releasedOrderId) ? [{ _id: releasedOrderId }] : [])] },
        { $set: { status: 'delivered', 'appointment.boardingDetails.checkedOut': true, 'appointment.boardingDetails.checkedOutAt': new Date() } }
      ).catch(() => { });
    }

    res.json({ success: true, message: 'Boarding slot checked out & freed for new bookings!', product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/vendors/orders/:id/assign
// @desc    Assign delivery partner from this vendor's team
router.put('/orders/:id/assign', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }

    const { deliveryBoyId } = req.body;
    const vendorProductIds = await Product.find({ vendor: vendor._id }).distinct('_id');
    const vendorIdStr = vendor._id.toString();

    const idQuery = isMongoObjectId(req.params.id)
      ? { $or: [{ _id: req.params.id }, { orderId: req.params.id }] }
      : { orderId: req.params.id };

    const order = await Order.findOne({
      $and: [
        idQuery,
        {
          $or: [
            { 'items.vendorId': vendorIdStr },
            { vendor: vendor._id },
            { 'items.product': { $in: vendorProductIds } }
          ]
        }
      ]
    });

    if (!order) {
      return res.status(403).json({
        success: false,
        message: 'Order not found or does not belong to your store.'
      });
    }

    // Look up the rider in vendor's deliveryTeam subdoc
    const riderSubdoc = vendor.deliveryTeam && deliveryBoyId ? vendor.deliveryTeam.id(deliveryBoyId) : null;

    order.assignedDeliveryBoyId = deliveryBoyId;

    // Save rider name + phone for customer-facing tracking
    if (riderSubdoc) {
      order.riderName = riderSubdoc.name;
      order.riderPhone = riderSubdoc.phone;

      // If rider has a linked DeliveryPartner doc, set assignedRider ObjectId
      if (riderSubdoc.userId) {
        const DeliveryPartner = require('../models/DeliveryPartner');
        const partnerDoc = await DeliveryPartner.findOne({ user: riderSubdoc.userId });
        if (partnerDoc) {
          order.assignedRider = partnerDoc._id;
        }
      }
    }

    order.status = 'assigned_rider';
    order.statusTimeline.push({
      status: 'assigned_rider',
      timestamp: new Date(),
      notes: `Assigned to ${riderSubdoc ? riderSubdoc.name : 'delivery team partner'} (ID: ${deliveryBoyId})`
    });

    await order.save();

    // Mark rider busy in vendor delivery team
    if (riderSubdoc) {
      riderSubdoc.status = 'busy';
      await vendor.save();
    }

    const io = req.app.get('io');
    if (io) {
      const statusPayload = {
        orderId: order._id.toString(),
        code: order.orderId,
        status: order.status,
        riderName: order.riderName,
        riderPhone: order.riderPhone,
        updatedAt: new Date().toISOString()
      };
      io.to(`order_${order._id.toString()}`).emit('order_status_changed', statusPayload);
      if (order.orderId) {
        io.to(`order_${order.orderId}`).emit('order_status_changed', statusPayload);
      }
    }

    // Notify Vendor, Delivery Captain, and Customer on captain assignment
    const riderLabel = riderSubdoc?.name || order.riderName || 'Delivery Captain';
    dispatchNotification({
      io,
      recipientRole: 'vendor',
      vendorId: vendor._id,
      orderId: order._id,
      orderCode: order.orderId,
      title: 'Assigned to Delivery Captain',
      body: `Order ${order.orderId} assigned to ${riderLabel}.`,
      type: 'assigned_rider'
    }).catch(() => { });

    dispatchNotification({
      io,
      recipientUserId: riderSubdoc?.userId || null,
      recipientEmail: riderSubdoc?.email || '',
      recipientRole: 'delivery',
      vendorId: vendor._id,
      orderId: order._id,
      orderCode: order.orderId,
      title: 'New order has been assigned to you',
      body: `Order ${order.orderId} from ${vendor.storeName || 'Store'} has been assigned to you.`,
      type: 'assigned_rider'
    }).catch(() => { });

    dispatchNotification({
      io,
      recipientUserId: order.user || null,
      recipientEmail: order.customerEmail || '',
      recipientRole: 'customer',
      vendorId: vendor._id,
      orderId: order._id,
      orderCode: order.orderId,
      title: 'Rider Assigned',
      body: `Your order has been assigned to a rider and is on the way. (Order ${order.orderId})`,
      type: 'assigned_rider'
    }).catch(() => { });

    res.json({
      success: true,
      message: `Order assigned to ${riderSubdoc ? riderSubdoc.name : 'delivery partner'} successfully!`,
      order,
      assignedRiderName: riderSubdoc ? riderSubdoc.name : null
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// =========================================================
// 5. VENDOR DELIVERY TEAM (STRICTLY ISOLATED PER STORE)
// =========================================================

// @route   GET /api/vendors/delivery-team
// @desc    Get delivery team fleet belonging ONLY to this store
router.get('/delivery-team', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }

    const team = (vendor.deliveryTeam || []).map(b => ({
      id: b._id.toString(),
      _id: b._id,
      name: b.name,
      phone: b.phone,
      email: b.email || '',
      userId: b.userId ? b.userId.toString() : null,
      canLogin: !!(b.email),
      role: b.role,
      roleTitle: b.roleTitle,
      vehicleType: b.vehicleType,
      vehicleNumber: b.vehicleNumber,
      drivingLicence: b.drivingLicence,
      status: b.status,
      rating: b.rating,
      totalDeliveries: b.totalDeliveries,
      joinedDate: b.joinedDate,
      avatar: b.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(b.name)}`
    }));

    res.json({
      success: true,
      count: team.length,
      deliveryBoys: team,
      deliveryTeam: team
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/vendors/delivery-team
// @desc    Add a rider to THIS vendor's fleet (optionally creates login credentials)
router.post('/delivery-team', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }

    const {
      name,
      phone,
      email,
      password,
      role,
      roleTitle,
      vehicleType,
      vehicleNumber,
      drivingLicence,
      avatar,
      bankDetails
    } = req.body;

    const normalizedEmail = email ? email.trim().toLowerCase() : '';

    // Enforce unique email: one email can only create one delivery captain
    if (normalizedEmail) {
      const existsInStore = (vendor.deliveryTeam || []).some(
        (b) => (b.email || '').trim().toLowerCase() === normalizedEmail
      );
      if (existsInStore) {
        return res.status(400).json({
          success: false,
          message: `A delivery captain with email "${normalizedEmail}" already exists in your store.`
        });
      }

      const DeliveryPartner = require('../models/DeliveryPartner');
      const existsGlobally = await DeliveryPartner.findOne({ email: normalizedEmail });
      if (existsGlobally) {
        return res.status(400).json({
          success: false,
          message: `Email "${normalizedEmail}" is already registered to another delivery captain.`
        });
      }
    }

    let linkedUserId = null;
    let deliveryPartnerId = null;

    // If email + password are provided, create a User account so the rider can log in
    if (normalizedEmail && password) {

      // Create or reuse User account with role 'delivery'
      let riderUser = await User.findOne({ email: normalizedEmail }).select('+password');
      if (!riderUser) {
        riderUser = await User.create({
          name,
          email: normalizedEmail,
          password,
          phone: phone || '',
          storeName: vendor.storeName || '',
          role: 'delivery'
        });
      } else {
        // Update role to delivery & storeName if needed
        let changed = false;
        if (riderUser.role !== 'delivery') { riderUser.role = 'delivery'; changed = true; }
        if (vendor.storeName && riderUser.storeName !== vendor.storeName) { riderUser.storeName = vendor.storeName; changed = true; }
        if (changed) await riderUser.save();
      }
      linkedUserId = riderUser._id;

      // Create or link a DeliveryPartner doc scoped to this vendor
      const DeliveryPartner = require('../models/DeliveryPartner');
      let partnerDoc = await DeliveryPartner.findOne({ $or: [{ user: riderUser._id }, { email: normalizedEmail }] });
      if (!partnerDoc) {
        partnerDoc = await DeliveryPartner.create({
          user: riderUser._id,
          vendorId: vendor._id,
          name,
          email: normalizedEmail,
          phone: phone || `+91 ${Math.floor(9000000000 + Math.random() * 999999999)}`,
          vehicleType: vehicleType || 'Electric Bike',
          vehicleNumber: vehicleNumber || 'Pending KYC'
        });
      } else {
        // Update vendorId if not set
        if (!partnerDoc.vendorId) {
          partnerDoc.vendorId = vendor._id;
          await partnerDoc.save();
        }
      }
      deliveryPartnerId = partnerDoc._id;
    }

    const newBoy = {
      name,
      phone,
      email: email ? email.trim().toLowerCase() : '',
      userId: linkedUserId,
      role: role || 'delivery_rider',
      roleTitle: roleTitle || 'Quick Delivery Partner',
      vehicleType: vehicleType || 'Electric Bike',
      vehicleNumber: vehicleNumber || '',
      drivingLicence: drivingLicence || 'DL-VERIFIED',
      status: 'available',
      rating: 5.0,
      totalDeliveries: 0,
      joinedDate: new Date().toISOString().split('T')[0],
      avatar: avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`,
      bankDetails: {
        accountHolderName: bankDetails?.accountHolderName || name || '',
        accountNumber: bankDetails?.accountNumber || '',
        ifscCode: bankDetails?.ifscCode || '',
        bankName: bankDetails?.bankName || '',
        upiId: bankDetails?.upiId || ''
      }
    };

    vendor.deliveryTeam.push(newBoy);
    await vendor.save();

    const created = vendor.deliveryTeam[vendor.deliveryTeam.length - 1];

    // Save vendorTeamMemberId on the DeliveryPartner doc for cross-reference
    if (deliveryPartnerId) {
      const DeliveryPartner = require('../models/DeliveryPartner');
      await DeliveryPartner.findByIdAndUpdate(deliveryPartnerId, {
        vendorTeamMemberId: created._id.toString()
      });
    }

    res.status(201).json({
      success: true,
      message: email && password
        ? `Delivery partner added! They can log in at /delivery/login with email: ${email}`
        : 'Delivery partner added to your fleet!',
      deliveryBoy: {
        ...created.toObject(),
        id: created._id.toString(),
        canLogin: !!(email && password)
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/vendors/delivery-team/:id
// @desc    Update status/details of a rider in THIS vendor's fleet
router.put('/delivery-team/:id', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }

    const boy = vendor.deliveryTeam.id(req.params.id);
    if (!boy) {
      return res.status(404).json({ success: false, message: 'Delivery partner not found in your team.' });
    }

    const prevEmail = (boy.email || '').trim().toLowerCase();
    const nextEmail = req.body.email !== undefined ? String(req.body.email || '').trim().toLowerCase() : prevEmail;
    const DeliveryPartner = require('../models/DeliveryPartner');

    if (nextEmail && nextEmail !== prevEmail) {
      const existsInStore = (vendor.deliveryTeam || []).some(
        (b) => String(b._id) !== String(boy._id) && (b.email || '').trim().toLowerCase() === nextEmail
      );
      if (existsInStore) {
        return res.status(400).json({
          success: false,
          message: `A delivery captain with email "${nextEmail}" already exists in your store.`
        });
      }
      const existingDP = await DeliveryPartner.findOne({ email: nextEmail });
      if (existingDP && String(existingDP.user || '') !== String(boy.userId || '')) {
        return res.status(400).json({
          success: false,
          message: `Email "${nextEmail}" is already registered to another delivery captain.`
        });
      }
    }

    if (req.body.status) boy.status = req.body.status;
    if (req.body.name) boy.name = req.body.name;
    if (req.body.phone) boy.phone = req.body.phone;
    if (req.body.vehicleNumber !== undefined) boy.vehicleNumber = req.body.vehicleNumber;
    if (req.body.email !== undefined) boy.email = nextEmail;

    let riderUser = null;
    if (boy.userId) {
      riderUser = await User.findById(boy.userId).select('+password');
    }
    if (!riderUser && (prevEmail || nextEmail)) {
      riderUser = await User.findOne({ email: prevEmail || nextEmail, role: 'delivery' }).select('+password');
    }

    if (riderUser) {
      if (req.body.name) riderUser.name = req.body.name;
      if (req.body.phone) riderUser.phone = req.body.phone;
      if (nextEmail && nextEmail !== riderUser.email) {
        const emailOwner = await User.findOne({ email: nextEmail, _id: { $ne: riderUser._id } }).select('_id');
        if (emailOwner) {
          return res.status(400).json({
            success: false,
            message: `Email "${nextEmail}" is already in use by another account.`
          });
        }
        riderUser.email = nextEmail;
      }
      if (req.body.password && req.body.password.length >= 6) {
        riderUser.password = req.body.password;
      }
      await riderUser.save();
      if (!boy.userId) boy.userId = riderUser._id;
    } else if (nextEmail && req.body.password && req.body.password.length >= 6) {
      const existingAcc = await User.findOne({ email: nextEmail });
      if (existingAcc) {
        return res.status(400).json({
          success: false,
          message: `Email "${nextEmail}" is already registered.`
        });
      }
      riderUser = await User.create({
        name: boy.name,
        email: nextEmail,
        password: req.body.password,
        phone: boy.phone || '',
        storeName: vendor.storeName || '',
        role: 'delivery'
      });
      boy.userId = riderUser._id;
    }

    if (boy.userId || prevEmail) {
      await DeliveryPartner.findOneAndUpdate(
        boy.userId ? { user: boy.userId } : { email: prevEmail },
        {
          $set: {
            ...(boy.name ? { name: boy.name } : {}),
            ...(boy.phone ? { phone: boy.phone } : {}),
            ...(nextEmail ? { email: nextEmail } : {}),
          }
        }
      ).catch(() => { });
    }

    await vendor.save();

    res.json({
      success: true,
      message: 'Delivery partner updated!',
      deliveryBoy: {
        ...boy.toObject(),
        id: boy._id.toString()
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   DELETE /api/vendors/delivery-team/:id
// @desc    Remove a rider from THIS vendor's fleet
router.delete('/delivery-team/:id', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }

    const boy = vendor.deliveryTeam.id(req.params.id);
    if (!boy) {
      return res.status(404).json({ success: false, message: 'Delivery partner not found in your team.' });
    }

    const boyEmail = (boy.email || '').trim().toLowerCase();
    const boyUserId = boy.userId;

    vendor.deliveryTeam.pull(req.params.id);
    await vendor.save();

    // Cascade delete from DeliveryPartner & delivery User collections so email can be reused cleanly
    const DeliveryPartner = require('../models/DeliveryPartner');
    const dpFilter = [{ vendorTeamMemberId: req.params.id }];
    if (boyEmail) dpFilter.push({ email: boyEmail });
    if (boyUserId) dpFilter.push({ user: boyUserId });
    await DeliveryPartner.deleteMany({ $or: dpFilter }).catch(() => { });

    if (boyEmail) {
      await User.deleteMany({ email: boyEmail, role: 'delivery' }).catch(() => { });
    } else if (boyUserId) {
      await User.deleteOne({ _id: boyUserId, role: 'delivery' }).catch(() => { });
    }

    res.json({ success: true, message: 'Delivery partner permanently removed from store & database.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// =========================================================
// 6. VENDOR NEW SERVICE / EXPANSION APPROVAL REQUESTS
// =========================================================
const ServiceRequest = require('../models/ServiceRequest');

// @route   GET /api/vendors/service-requests
// @desc    Get live onboarding-configured platform services + vendor's current businessTypes + request history
router.get('/service-requests', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }
    const cms = await PlatformCMS.findOne();
    const config = buildNormalizedOnboardingConfig(cms);
    const enabledServices = (config.services || []).filter((s) => s.enabled !== false);
    const availableServiceItems = enabledServices.map((s) => ({
      id: s.id,
      name: s.name || s.id,
      description: s.description || '',
      supportsDeliveryChannels: Boolean(s.supportsDeliveryChannels)
    }));
    const availableServices = availableServiceItems.map((s) => s.name);
    const requests = await ServiceRequest.find({ vendor: vendor._id }).sort({ createdAt: -1 });
    res.json({
      success: true,
      availableServices,
      availableServiceItems,
      myBusinessTypes: normalizeBusinessTypesList(vendor.businessTypes || []),
      requests
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/vendors/service-requests
// @desc    Submit request to Admin to unlock/add a new service for this store
router.post('/service-requests', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await getAuthenticatedVendor(req);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }
    const rawServiceName = (req.body?.serviceName || '').trim();
    const note = (req.body?.note || '').trim();
    if (!rawServiceName) {
      return res.status(400).json({ success: false, message: 'Please select or enter a service name.' });
    }

    const cms = await PlatformCMS.findOne();
    const config = buildNormalizedOnboardingConfig(cms);
    const matchedConfigService = (config.services || []).find(
      (s) =>
        s.name.toLowerCase() === rawServiceName.toLowerCase() ||
        s.id.toLowerCase() === rawServiceName.toLowerCase()
    );
    const serviceName = matchedConfigService ? matchedConfigService.name : rawServiceName;

    const alreadyEnabled = (vendor.businessTypes || []).some((b) =>
      doesBusinessTypeMatchService(b, matchedConfigService || serviceName)
    );
    if (alreadyEnabled) {
      return res.status(400).json({ success: false, message: `${serviceName} is already enabled in your store.` });
    }

    const pendingRequests = await ServiceRequest.find({
      vendor: vendor._id,
      status: 'pending'
    });
    const existingPending = pendingRequests.find((r) =>
      doesBusinessTypeMatchService(r.serviceName, matchedConfigService || serviceName)
    );
    if (existingPending) {
      return res.status(400).json({ success: false, message: `A request for ${serviceName} is already pending admin approval.` });
    }

    const created = await ServiceRequest.create({
      vendor: vendor._id,
      vendorName: vendor.storeName || vendor.fullName || 'Vendor Store',
      vendorEmail: vendor.email || '',
      serviceName,
      note,
      status: 'pending'
    });

    res.status(201).json({
      success: true,
      message: `Approval request for "${serviceName}" sent to Admin!`,
      request: created
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
