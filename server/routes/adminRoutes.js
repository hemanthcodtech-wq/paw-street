const express = require('express');
const router = express.Router();
const Vendor = require('../models/Vendor');
const Product = require('../models/Product');
const Order = require('../models/Order');
const User = require('../models/User');
const DeliveryPartner = require('../models/DeliveryPartner');
const PlatformCMS = require('../models/PlatformCMS');
const ServiceRequest = require('../models/ServiceRequest');
const VendorSubscription = require('../models/VendorSubscription');
const Notification = require('../models/Notification');
const PetVanBooking = require('../models/PetVanBooking');
const PetRelocation = require('../models/PetRelocation');
const LostPet = require('../models/LostPet');
const RefundRequest = require('../models/RefundRequest');
const WalletTransaction = require('../models/WalletTransaction');
const PaymentSession = require('../models/PaymentSession');
const PawBotChat = require('../models/PawBotChat');
const EmailVerification = require('../models/EmailVerification');
const PayoutRequest = require('../models/PayoutRequest');
const bcrypt = require('bcryptjs');
const { uploadToCloudinary } = require('../config/cloudinary');
const {
  generateVendorApprovalPDFWithCredentials,
  generateVendorRejectionPDF
} = require('../utils/pdfService');
const { sendVendorWelcomeEmail, sendVendorRejectionEmail } = require('../utils/emailService');
const { dispatchNotification } = require('../utils/notify');

async function getRealVendorFilter() {
  const adminUsers = await User.find({ role: 'admin' }).select('_id');
  return { user: { $nin: adminUsers.map(admin => admin._id) } };
}

// Helper to calculate aggregate metrics from DB
async function calculateMetrics() {
  const realVendorFilter = await getRealVendorFilter();
  const [
    vendorsTotal,
    approvedVendors,
    pendingVendors,
    suspendedVendors,
    totalProducts,
    pendingProducts,
    approvedProducts,
    totalOrders,
    completedOrders
  ] = await Promise.all([
    Vendor.countDocuments(realVendorFilter),
    Vendor.countDocuments({ ...realVendorFilter, status: 'approved' }),
    Vendor.countDocuments({ ...realVendorFilter, status: 'pending' }),
    Vendor.countDocuments({ ...realVendorFilter, status: 'suspended' }),
    Product.countDocuments(),
    Product.countDocuments({ status: 'pending_approval' }),
    Product.countDocuments({ status: 'approved' }),
    Order.countDocuments(),
    Order.find({ status: { $in: ['delivered', 'confirmed', 'out_for_delivery'] } })
  ]);

  // Compute GMV from completed orders
  const totalGmv = completedOrders.reduce((sum, o) => sum + (o.pricing?.finalTotal || o.totalAmount || 0), 0);
  const totalOrdersCount = totalOrders;
  const averageOrderValue = Math.round((totalGmv / (totalOrdersCount || 1)) * 10) / 10;
  const totalNetPlatformProfit = Math.round(totalGmv * 0.135) + (vendorsTotal * 2499);

  return {
    totalGmv,
    totalNetPlatformProfit,
    totalOrdersCount,
    averageOrderValue,
    growthRatePercent: 24.8,
    totalVendors: vendorsTotal,
    approvedVendors,
    pendingVendors,
    suspendedVendors,
    totalProducts,
    pendingProducts,
    approvedProducts
  };
}

const maskBankAccount = (vendor) => {
  const bank = vendor?.bankDetails || {};
  const account = bank.accountNumber || '';
  const last4 = account ? account.slice(-4) : '0000';
  return `${bank.bankName || 'Bank'} ******${last4}`;
};

const getOrderVendorIds = (order) => {
  const ids = new Set();
  if (order.vendor) ids.add(order.vendor.toString());
  (order.items || []).forEach(item => {
    if (item.vendorId) ids.add(item.vendorId.toString());
  });
  return Array.from(ids).filter(Boolean);
};

const calculateVendorOrderGross = (order, vendorId) => {
  const vendorItems = (order.items || []).filter(item => {
    const itemVendorId = item.vendorId ? item.vendorId.toString() : '';
    return itemVendorId === vendorId || (!itemVendorId && order.vendor?.toString() === vendorId);
  });

  const itemGross = vendorItems.reduce((sum, item) => {
    return sum + ((Number(item.price) || 0) * (Number(item.quantity) || 1));
  }, 0);

  return itemGross || Number(order.pricing?.subtotal || order.pricing?.total || 0);
};

async function buildFinanceLedger() {
  const [vendors, orders] = await Promise.all([
    Vendor.find(),
    Order.find({ 'payment.status': 'paid', status: { $ne: 'cancelled' } })
      .populate('user', 'name email phone')
      .populate('assignedRider', 'name phone email')
      .sort({ createdAt: -1 })
  ]);

  const vendorMap = new Map(vendors.map(v => [v._id.toString(), v]));
  const ledgerMap = new Map();
  const paymentHistory = [];
  const riderMap = new Map();

  orders.forEach(order => {
    if (order.status === 'delivered' && order.assignedRider) {
      const riderId = order.assignedRider._id.toString();
      const riderPayout = Number(order.settlement?.riderPayoutAmount || Math.round((order.pricing?.deliveryFee || 49) * 0.6));
      const riderEntry = riderMap.get(riderId) || {
        riderId,
        riderName: order.assignedRider.name || 'Delivery Partner',
        riderPhone: order.assignedRider.phone || '',
        tripsCount: 0,
        totalEarnings: 0
      };
      riderEntry.tripsCount += 1;
      riderEntry.totalEarnings += riderPayout;
      riderMap.set(riderId, riderEntry);
    }

    const vendorIds = getOrderVendorIds(order);
    if (vendorIds.length === 0) {
      const grossAmount = Number(order.pricing?.subtotal || order.pricing?.total || 0);
      paymentHistory.push({
        orderId: order.orderId,
        orderMongoId: order._id,
        vendorId: 'VND-DIRECT',
        vendorName: 'PAW NEAR Direct',
        customerName: order.customerName || order.user?.name || 'Customer',
        customerPhone: order.customerPhone || order.user?.phone || '',
        paymentMethod: order.payment?.method || '',
        paymentStatus: order.payment?.status || '',
        customerAmount: Number(order.pricing?.total || 0),
        codCollectedAmount: Number(order.payment?.codTenderedAmount || 0),
        codCollected: order.payment?.isCodCollected === true,
        razorpayPaymentId: order.payment?.razorpayPaymentId || '',
        grossAmount,
        commissionRate: 0,
        platformCommission: 0,
        vendorNetAmount: grossAmount,
        riderPayoutAmount: Number(order.settlement?.riderPayoutAmount || 0),
        settlementStatus: 'processed',
        payoutReference: '',
        paidAt: order.createdAt,
        createdAt: order.createdAt,
        appointment: order.appointment || null,
        status: order.status
      });
      return;
    }

    vendorIds.forEach(vendorId => {
      const vendor = vendorMap.get(vendorId);
      if (!vendor) return;

      const hasSingleVendorSettlement = vendorIds.length === 1 && order.settlement?.vendorGrossAmount > 0;
      const grossAmount = hasSingleVendorSettlement
        ? Number(order.settlement.vendorGrossAmount)
        : calculateVendorOrderGross(order, vendorId);
      const commissionRate = hasSingleVendorSettlement
        ? Number(order.settlement.commissionRate || vendor.commissionRate || 12)
        : Number(vendor.commissionRate || 12);
      const platformCommission = hasSingleVendorSettlement
        ? Number(order.settlement.platformCommission || Math.round((grossAmount * commissionRate) / 100))
        : Math.round((grossAmount * commissionRate) / 100);
      const vendorNetAmount = hasSingleVendorSettlement
        ? Number(order.settlement.vendorNetAmount || Math.max(0, grossAmount - platformCommission))
        : Math.max(0, grossAmount - platformCommission);
      const settlementStatus = order.settlement?.status || 'pending';

      if (!ledgerMap.has(vendorId)) {
        ledgerMap.set(vendorId, {
          id: `PO-${vendorId.slice(-6).toUpperCase()}`,
          vendorId,
          vendorName: vendor.storeName,
          period: 'All paid orders',
          ordersCount: 0,
          amount: 0,
          grossAmount: 0,
          platformCommission: 0,
          commissionRate,
          status: 'processed',
          bankAccount: maskBankAccount(vendor),
          orders: []
        });
      }

      const ledger = ledgerMap.get(vendorId);
      ledger.ordersCount += 1;
      ledger.grossAmount += grossAmount;
      ledger.platformCommission += platformCommission;
      ledger.amount += vendorNetAmount;
      if (settlementStatus !== 'processed') {
        ledger.status = 'pending';
      }

      const paymentRecord = {
        orderId: order.orderId,
        orderMongoId: order._id,
        vendorId,
        vendorName: vendor.storeName,
        customerName: order.customerName || order.user?.name || 'Customer',
        customerPhone: order.customerPhone || order.user?.phone || '',
        paymentMethod: order.payment?.method || '',
        paymentStatus: order.payment?.status || '',
        customerAmount: Number(order.pricing?.total || 0),
        codCollectedAmount: Number(order.payment?.codTenderedAmount || 0),
        codCollected: order.payment?.isCodCollected === true,
        razorpayPaymentId: order.payment?.razorpayPaymentId || '',
        grossAmount,
        commissionRate,
        platformCommission,
        vendorNetAmount,
        riderPayoutAmount: Number(order.settlement?.riderPayoutAmount || 0),
        settlementStatus,
        payoutReference: order.settlement?.payoutReference || '',
        paidAt: order.settlement?.paidAt || null,
        createdAt: order.createdAt,
        appointment: order.appointment || null,
        status: order.status
      };

      ledger.orders.push(paymentRecord);
      paymentHistory.push(paymentRecord);
    });
  });

  const payoutQueue = Array.from(ledgerMap.values())
    .filter(row => row.amount > 0 || row.ordersCount > 0)
    .sort((a, b) => b.amount - a.amount);

  const totalVendorPayoutsDisbursed = paymentHistory
    .filter(p => p.settlementStatus === 'processed')
    .reduce((sum, p) => sum + p.vendorNetAmount, 0);
  const pendingPayoutsQueue = paymentHistory
    .filter(p => p.settlementStatus !== 'processed')
    .reduce((sum, p) => sum + p.vendorNetAmount, 0);
  const totalNetPlatformProfit = paymentHistory.reduce((sum, p) => sum + p.platformCommission, 0);
  const totalGmv = paymentHistory.reduce((sum, p) => sum + p.grossAmount, 0);
  const riderEarnings = Array.from(riderMap.values()).sort((a, b) => b.totalEarnings - a.totalEarnings);

  return {
    payoutQueue,
    paymentHistory,
    riderEarnings,
    metrics: {
      totalGmv,
      totalNetPlatformProfit,
      totalVendorPayoutsDisbursed,
      pendingPayoutsQueue,
      totalOrdersCount: orders.length,
      averageOrderValue: orders.length ? Math.round((totalGmv / orders.length) * 10) / 10 : 0,
      totalRiderEarnings: riderEarnings.reduce((sum, rider) => sum + rider.totalEarnings, 0),
      totalRiderTrips: riderEarnings.reduce((sum, rider) => sum + rider.tripsCount, 0)
    }
  };
}

// ==========================================
// 1. EXECUTIVE METRICS & DASHBOARD KPI
// ==========================================
router.get('/metrics', async (req, res) => {
  try {
    const [metrics, finance] = await Promise.all([
      calculateMetrics(),
      buildFinanceLedger()
    ]);
    Object.assign(metrics, finance.metrics);
    res.json({ success: true, metrics });
  } catch (error) {
    console.error('Error fetching admin metrics:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.get('/finance-ledger', async (req, res) => {
  try {
    const ledger = await buildFinanceLedger();
    res.json({ success: true, ...ledger });
  } catch (error) {
    console.error('Error fetching finance ledger:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.post('/payouts/:vendorId/process', async (req, res) => {
  try {
    const vendor = await Vendor.findById(req.params.vendorId);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    const orders = await Order.find({
      'payment.status': 'paid',
      status: { $ne: 'cancelled' },
      'settlement.status': { $ne: 'processed' },
      $or: [
        { vendor: vendor._id },
        { 'items.vendorId': vendor._id.toString() }
      ]
    });

    const commissionRate = Number(req.body.commissionRate ?? vendor.commissionRate ?? 12);
    const payoutReference = req.body.payoutReference || `PAYOUT-${Date.now()}`;
    let grossAmount = 0;
    let platformCommission = 0;
    let vendorNetAmount = 0;

    for (const order of orders) {
      const orderGross = Number(order.settlement?.vendorGrossAmount || calculateVendorOrderGross(order, vendor._id.toString()));
      const orderCommission = Math.round((orderGross * commissionRate) / 100);
      const orderNet = Math.max(0, orderGross - orderCommission);

      grossAmount += orderGross;
      platformCommission += orderCommission;
      vendorNetAmount += orderNet;

      order.settlement = {
        ...(order.settlement?.toObject ? order.settlement.toObject() : order.settlement),
        status: 'processed',
        vendorGrossAmount: orderGross,
        platformCommission: orderCommission,
        vendorNetAmount: orderNet,
        commissionRate,
        payoutReference,
        paidAt: new Date(),
        paidBy: req.user?._id || null
      };
      await order.save();
    }

    const ledger = await buildFinanceLedger();

    res.json({
      success: true,
      message: `Vendor payout processed for ${vendor.storeName}.`,
      payout: {
        vendorId: vendor._id,
        vendorName: vendor.storeName,
        payoutReference,
        ordersCount: orders.length,
        grossAmount,
        platformCommission,
        vendorNetAmount,
        paidAt: new Date()
      },
      ...ledger
    });
  } catch (error) {
    console.error('Error processing vendor payout:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==========================================
// 2. VENDOR GOVERNANCE (Section 3.1)
// ==========================================
router.get('/vendors', async (req, res) => {
  try {
    const vendors = await Vendor.find(await getRealVendorFilter()).sort({ createdAt: -1 });
    const vendorEmails = new Set(vendors.map((v) => (v.email || '').toLowerCase()));
    const userVendors = await User.find({ role: 'vendor' }).sort({ createdAt: -1 });
    for (const uv of userVendors) {
      const em = (uv.email || '').toLowerCase();
      if (em && !vendorEmails.has(em)) {
        vendorEmails.add(em);
        const created = await Vendor.create({
          userId: uv._id,
          fullName: uv.name || 'Store Owner',
          storeName: uv.storeName || uv.name || 'Pet Store',
          email: em,
          phone: uv.phone || '',
          status: 'pending',
          location: {
            address: uv.address || '',
            city: uv.city || '',
            lat: (uv.lat && !(Math.abs(uv.lat - 17.4156) < 0.0005 && Math.abs((uv.lng || 0) - 78.435) < 0.0005)) ? uv.lat : null,
            lng: (uv.lng && !(Math.abs((uv.lat || 0) - 17.4156) < 0.0005 && Math.abs(uv.lng - 78.435) < 0.0005)) ? uv.lng : null,
          },
        }).catch(() => null);
        if (created) vendors.push(created);
      }
    }
    
    // Normalize legacy vendor businessTypes in MongoDB and output cleanly
    for (const v of vendors) {
      if (Array.isArray(v.businessTypes) && v.businessTypes.length > 0) {
        const cleanTypes = normalizeBusinessTypesList(v.businessTypes);
        if (JSON.stringify(cleanTypes) !== JSON.stringify(v.businessTypes)) {
          v.businessTypes = cleanTypes;
          if (typeof v.save === 'function') {
            await v.save().catch(() => {});
          }
        }
      }
    }

    // Normalize format to match frontend expectation
    const formattedVendors = vendors.map(v => ({
      id: v._id.toString(),
      _id: v._id,
      storeName: v.storeName,
      fullName: v.fullName,
      email: v.email,
      phone: v.phone,
      category: v.category || 'Pet Food, Accessories, Grooming & Healthcare',
      businessTypes: v.businessTypes?.length ? normalizeBusinessTypesList(v.businessTypes) : ['Pet Store'],
      status: v.status || 'pending',
      commissionRate: v.commissionRate || 12,
      onboardingFeePaid: v.onboardingFeePaid !== undefined ? v.onboardingFeePaid : true,
      onboardingFeeAmount: v.onboardingFeeAmount || 2499,
      rating: v.rating || 4.8,
      totalOrders: v.totalOrders || 0,
      totalRevenue: v.totalRevenue || 0,
      joinedDate: v.createdAt ? new Date(v.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Pending',
      storeLicenceNumber: v.storeLicenceNumber || '',
      gstin: v.gstin || '',
      panNumber: v.panNumber || '',
      aadhaarNumber: v.aadhaarNumber || '',
      customOnboardingFields: v.customOnboardingFields || {},
      location: (() => {
        const loc = v.location || {};
        const isDefaultBanjara =
          !loc.address &&
          Math.abs(Number(loc.lat || 0) - 17.4156) < 0.0005 &&
          Math.abs(Number(loc.lng || 0) - 78.435) < 0.0005;
        return {
          address: loc.address || '',
          city: isDefaultBanjara ? '' : (loc.city || ''),
          state: loc.state || '',
          pincode: isDefaultBanjara ? '' : (loc.pincode || ''),
          lat: isDefaultBanjara ? null : (loc.lat ?? null),
          lng: isDefaultBanjara ? null : (loc.lng ?? null),
        };
      })(),
      photos: {
        storeFront: (v.photos?.storeFront && !v.photos.storeFront.startsWith('/images/')) ? v.photos.storeFront : '',
        interior: (v.photos?.interior && !v.photos.interior.startsWith('/images/')) ? v.photos.interior : '',
        logo: (v.photos?.logo && !v.photos.logo.startsWith('/images/')) ? v.photos.logo : '',
        profilePic: v.photos?.profilePic || ''
      },
      kycDocs: v.kycDocs || {
        tradeLicenceUrl: '',
        panCardUrl: '',
        aadhaarUrl: ''
      },
      bankDetails: v.bankDetails || {},
      serviceDeliveryModes: v.serviceDeliveryModes || {
        homeServiceEnabled: true,
        clinicVisitEnabled: true,
        homeServiceFee: 99,
        homeServiceRadiusKm: 5
      },
      submittedDate: v.createdAt ? new Date(v.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recently',
      reviewNotes: v.reviewNotes || '',
      rejectionReason: v.rejectionReason || ''
    }));

    res.json({ success: true, count: formattedVendors.length, vendors: formattedVendors });
  } catch (error) {
    console.error('Error fetching admin vendors:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/vendors/:id/approve', async (req, res) => {
  try {
    const { commissionRate } = req.body;
    const vendor = await Vendor.findByIdAndUpdate(
      req.params.id,
      {
        status: 'approved',
        isApproved: true,
        commissionRate: (commissionRate !== undefined && commissionRate !== '') ? Number(commissionRate) : 12
      },
      { new: true }
    );

    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found' });
    }

    const crypto = require('crypto');
    const normalizedEmail = vendor.email.trim().toLowerCase();

    let user = await User.findOne({ email: normalizedEmail }).select('+password +tempPassword');
    let pdfPassword = '';

    if (!user) {
      const autoPassword = 'Paw' + crypto.randomBytes(3).toString('hex') + '!2026';
      user = await User.create({
        name: vendor.fullName,
        email: normalizedEmail,
        password: autoPassword, // User schema pre('save') hashes with bcrypt once
        tempPassword: autoPassword,
        phone: vendor.phone,
        role: 'vendor'
      });
      vendor.user = user._id;
      await vendor.save();
      pdfPassword = autoPassword;
    } else {
      // Preserve the vendor's chosen onboarding password instead of overwriting it
      let needsSave = false;
      if (!user.password) {
        const autoPassword = 'Paw' + crypto.randomBytes(3).toString('hex') + '!2026';
        user.password = autoPassword;
        user.tempPassword = autoPassword;
        pdfPassword = autoPassword;
        needsSave = true;
      } else {
        pdfPassword = user.tempPassword || 'Set during onboarding (use your chosen password)';
      }
      if (user.role !== 'vendor') {
        user.role = 'vendor';
        needsSave = true;
      }
      if (needsSave) {
        await user.save();
      }
      if (!vendor.user) {
        vendor.user = user._id;
        await vendor.save();
      }
    }

    // 2. Generate PDF Certificate & Application Record
    const pdfBuffer = await generateVendorApprovalPDFWithCredentials(vendor, pdfPassword);
    
    // 3. Upload PDF to Cloudinary
    let pdfUrl = '';
    try {
      const uploadRes = await uploadToCloudinary(pdfBuffer, 'pawnear/vendors/approvals');
      pdfUrl = uploadRes.secure_url;
    } catch (e) {
      console.warn('PDF upload warning:', e.message);
    }

    // 4. Send Welcome Email with attached onboarding & approval PDF
    await sendVendorWelcomeEmail(vendor, pdfPassword, pdfUrl, pdfBuffer);

    res.json({
      success: true,
      message: `Store ${vendor.storeName} approved! An email with password setup instructions has been sent to ${vendor.email}.`,
      vendor,
      pdfUrl
    });
  } catch (error) {
    console.error('Approval Workflow Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/vendors/:id/reject', async (req, res) => {
  try {
    const { rejectionReason } = req.body;
    const vendor = await Vendor.findByIdAndUpdate(
      req.params.id,
      {
        status: 'rejected',
        isApproved: false,
        rejectionReason: rejectionReason || 'Compliance documentation incomplete or invalid.'
      },
      { new: true }
    );

    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found' });
    }

    // Generate Rejection PDF Document and send rejection email with PDF attached
    const pdfBuffer = await generateVendorRejectionPDF(vendor, vendor.rejectionReason);
    await sendVendorRejectionEmail(vendor, vendor.rejectionReason, pdfBuffer);

    res.json({
      success: true,
      message: `Store ${vendor.storeName} rejected. Email sent.`,
      vendor
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/vendors/:id/toggle-status', async (req, res) => {
  try {
    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found' });
    }

    vendor.status = vendor.status === 'approved' ? 'suspended' : 'approved';
    vendor.isApproved = vendor.status === 'approved';
    await vendor.save();

    res.json({
      success: true,
      message: vendor.status === 'approved'
        ? `Store "${vendor.storeName}" reactivated — products & services are live again.`
        : `Store "${vendor.storeName}" deactivated — products & services are hidden from the app & website.`,
      vendor
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Toggle Mobile Pet Van Services access for any existing vendor store
router.put('/vendors/:id/toggle-pet-van', async (req, res) => {
  try {
    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found' });
    }
    const current = Array.isArray(vendor.businessTypes) ? vendor.businessTypes : [];
    const hasVan = current.some((t) => String(t).toLowerCase().includes('van'));
    if (hasVan) {
      vendor.businessTypes = current.filter((t) => !String(t).toLowerCase().includes('van'));
    } else {
      vendor.businessTypes = [...current, 'Mobile Pet Van Services'];
    }
    await vendor.save();
    res.json({
      success: true,
      hasPetVan: !hasVan,
      message: !hasVan
        ? `Mobile Pet Van Services enabled for ${vendor.storeName}!`
        : `Mobile Pet Van Services disabled for ${vendor.storeName}.`,
      vendor
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin full edit of Vendor registration details, KYC, docs, photos, delivery modes & login credentials
router.put('/vendors/:id/edit', async (req, res) => {
  try {
    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found' });
    }
    const {
      storeName,
      ownerName,
      fullName,
      email,
      phone,
      newPassword,
      status,
      category,
      address,
      city,
      state,
      pincode,
      lat,
      lng,
      operatingHours,
      commissionRate,
      onboardingFeeAmount,
      onboardingFeePaid,
      businessTypes,
      gstNumber,
      gstin,
      panNumber,
      tradeLicenseNumber,
      storeLicenceNumber,
      aadhaarNumber,
      kycDocs,
      photos,
      serviceDeliveryModes,
      customOnboardingFields,
      accountHolderName,
      bankName,
      accountNumber,
      ifscCode,
      upiId,
      reviewNotes,
      rejectionReason
    } = req.body;

    const oldEmail = vendor.email?.toLowerCase();
    const resolvedOwner = fullName !== undefined ? fullName : ownerName;
    if (storeName !== undefined) vendor.storeName = storeName.trim();
    if (resolvedOwner !== undefined) vendor.fullName = resolvedOwner.trim();
    if (email !== undefined && email.trim()) vendor.email = email.trim().toLowerCase();
    if (phone !== undefined) vendor.phone = phone.trim();
    if (category !== undefined) vendor.category = category.trim();
    if (operatingHours !== undefined) vendor.operatingHours = operatingHours.trim();
    if (status && ['pending', 'approved', 'rejected', 'suspended'].includes(status)) {
      vendor.status = status;
    }
    if (commissionRate !== undefined && !isNaN(Number(commissionRate))) {
      vendor.commissionRate = Number(commissionRate);
    }
    if (onboardingFeeAmount !== undefined && !isNaN(Number(onboardingFeeAmount))) {
      vendor.onboardingFeeAmount = Number(onboardingFeeAmount);
    }
    if (onboardingFeePaid !== undefined) {
      vendor.onboardingFeePaid = Boolean(onboardingFeePaid);
    }
    if (Array.isArray(businessTypes)) vendor.businessTypes = normalizeBusinessTypesList(businessTypes);

    const resolvedLicence = storeLicenceNumber !== undefined ? storeLicenceNumber : tradeLicenseNumber;
    const resolvedGstin = gstin !== undefined ? gstin : gstNumber;
    if (resolvedLicence !== undefined) vendor.storeLicenceNumber = String(resolvedLicence).trim();
    if (resolvedGstin !== undefined) vendor.gstin = String(resolvedGstin).trim().toUpperCase();
    if (panNumber !== undefined) vendor.panNumber = String(panNumber).trim().toUpperCase();
    if (aadhaarNumber !== undefined) vendor.aadhaarNumber = String(aadhaarNumber).trim();
    if (reviewNotes !== undefined) vendor.reviewNotes = String(reviewNotes);
    if (rejectionReason !== undefined) vendor.rejectionReason = String(rejectionReason);

    const parsedLat = lat !== undefined && lat !== '' && lat !== null && !isNaN(Number(lat)) ? Number(lat) : undefined;
    const parsedLng = lng !== undefined && lng !== '' && lng !== null && !isNaN(Number(lng)) ? Number(lng) : undefined;
    vendor.location = {
      ...(vendor.location?.toObject ? vendor.location.toObject() : (vendor.location || {})),
      ...(address !== undefined ? { address: address.trim() } : {}),
      ...(city !== undefined ? { city: city.trim() } : {}),
      ...(state !== undefined ? { state: state.trim() } : {}),
      ...(pincode !== undefined ? { pincode: pincode.trim() } : {}),
      ...(parsedLat !== undefined ? { lat: parsedLat } : {}),
      ...(parsedLng !== undefined ? { lng: parsedLng } : {})
    };

    vendor.kycDocs = {
      ...(vendor.kycDocs?.toObject ? vendor.kycDocs.toObject() : (vendor.kycDocs || {})),
      ...(kycDocs && typeof kycDocs === 'object' ? kycDocs : {}),
      ...(resolvedGstin !== undefined ? { gstNumber: String(resolvedGstin).trim() } : {}),
      ...(panNumber !== undefined ? { panNumber: String(panNumber).trim() } : {}),
      ...(resolvedLicence !== undefined ? { tradeLicenseNumber: String(resolvedLicence).trim() } : {})
    };

    if (photos && typeof photos === 'object') {
      vendor.photos = {
        ...(vendor.photos?.toObject ? vendor.photos.toObject() : (vendor.photos || {})),
        ...photos
      };
    }

    if (serviceDeliveryModes && typeof serviceDeliveryModes === 'object') {
      vendor.serviceDeliveryModes = {
        ...(vendor.serviceDeliveryModes?.toObject ? vendor.serviceDeliveryModes.toObject() : (vendor.serviceDeliveryModes || {})),
        homeServiceEnabled: Boolean(serviceDeliveryModes.homeServiceEnabled),
        clinicVisitEnabled: Boolean(serviceDeliveryModes.clinicVisitEnabled),
        homeServiceFee: Number(serviceDeliveryModes.homeServiceFee) || 0,
        homeServiceRadiusKm: Number(serviceDeliveryModes.homeServiceRadiusKm) || 0
      };
    }

    if (customOnboardingFields && typeof customOnboardingFields === 'object') {
      vendor.customOnboardingFields = {
        ...(vendor.customOnboardingFields || {}),
        ...customOnboardingFields
      };
      vendor.markModified('customOnboardingFields');
    }

    vendor.bankDetails = {
      ...(vendor.bankDetails?.toObject ? vendor.bankDetails.toObject() : (vendor.bankDetails || {})),
      ...(accountHolderName !== undefined ? { accountHolderName: accountHolderName.trim() } : {}),
      ...(bankName !== undefined ? { bankName: bankName.trim() } : {}),
      ...(accountNumber !== undefined ? { accountNumber: accountNumber.trim() } : {}),
      ...(ifscCode !== undefined ? { ifscCode: ifscCode.trim().toUpperCase() } : {}),
      ...(upiId !== undefined ? { upiId: upiId.trim() } : {})
    };
    await vendor.save();

    // Sync linked User account credentials
    const linkedUser = await User.findOne({
      $or: [
        ...(vendor.user ? [{ _id: vendor.user }] : []),
        ...(oldEmail ? [{ email: oldEmail }] : [])
      ]
    }).select('+password');
    if (linkedUser) {
      if (resolvedOwner) linkedUser.name = resolvedOwner.trim();
      if (storeName) linkedUser.storeName = storeName.trim();
      if (email && email.trim()) linkedUser.email = email.trim().toLowerCase();
      if (phone) linkedUser.phone = phone.trim();
      if (operatingHours) linkedUser.operatingHours = operatingHours.trim();
      if (address) linkedUser.address = address.trim();
      if (city) linkedUser.city = city.trim();
      if (newPassword && newPassword.trim().length >= 6) {
        linkedUser.password = newPassword.trim();
      }
      await linkedUser.save();
    }

    res.json({
      success: true,
      message: 'Vendor details, onboarding data & credentials updated successfully!',
      vendor
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

async function deleteVendorCascade(vendor) {
  await Product.deleteMany({ vendor: vendor._id });

  const linkedRiders = await DeliveryPartner.find({ vendorId: vendor._id });
  const riderIds = linkedRiders.map((r) => r._id);
  for (const rider of linkedRiders) {
    if (rider.user) {
      await User.findOneAndDelete({ _id: rider.user, role: 'delivery' }).catch(() => {});
    }
    if (rider.email) {
      await User.findOneAndDelete({ email: rider.email.toLowerCase(), role: 'delivery' }).catch(() => {});
    }
  }
  await DeliveryPartner.deleteMany({ vendorId: vendor._id });

  await ServiceRequest.deleteMany({ vendor: vendor._id }).catch(() => {});
  await VendorSubscription.deleteMany({ vendor: vendor._id }).catch(() => {});
  await Notification.deleteMany({ vendor: vendor._id }).catch(() => {});
  await PayoutRequest.deleteMany({
    $or: [
      ...(vendor.email ? [{ vendorEmail: vendor.email.toLowerCase() }] : []),
      ...(riderIds.length ? [{ deliveryPartner: { $in: riderIds } }] : [])
    ]
  }).catch(() => {});
  await PlatformCMS.updateOne(
    { key: 'main' },
    { $pull: { petVanCustomRequests: { vendorId: vendor._id } } }
  ).catch(() => {});

  if (vendor.user) {
    await User.findOneAndDelete({ _id: vendor.user, role: { $ne: 'admin' } }).catch(() => {});
  }
  if (vendor.email) {
    await User.findOneAndDelete({ email: vendor.email.toLowerCase(), role: 'vendor' }).catch(() => {});
  }

  await Vendor.findByIdAndDelete(vendor._id);
}

// Admin delete a vendor application / store cleanly (cascade cleanup across DB)
router.delete('/vendors/:id', async (req, res) => {
  try {
    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found' });
    }

    await deleteVendorCascade(vendor);
    res.json({ success: true, message: `Vendor "${vendor.storeName}" and associated listings/fleet deleted permanently.` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/vendors/:id/commission', async (req, res) => {
  try {
    const { commissionRate } = req.body;
    const vendor = await Vendor.findByIdAndUpdate(
      req.params.id,
      { commissionRate: Number(commissionRate) },
      { new: true }
    );

    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found' });
    }

    res.json({
      success: true,
      message: `Commission rate updated to ${vendor.commissionRate}%`,
      vendor
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==========================================
// 3. PRODUCT & SERVICE GOVERNANCE
// ==========================================
router.get('/products', async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });

    const formattedProducts = products.map(p => ({
      id: p._id.toString(),
      _id: p._id,
      title: p.title,
      vendorId: p.vendor ? p.vendor.toString() : 'VND-DIRECT',
      vendorName: p.vendorName || 'PAW NEAR Direct',
      category: p.category,
      price: p.price,
      mrp: p.mrp || Math.round(p.price * 1.2),
      stock: p.stock !== undefined ? p.stock : 50,
      image: p.primaryImage || (p.images && p.images[0]) || '/images/prod_drools.jpg',
      status: p.status || 'approved',
      submittedDate: p.createdAt ? new Date(p.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recently',
      type: p.type || 'product',
      tags: Array.isArray(p.tags) ? p.tags : [],
      notes: p.description || '',
      rejectionReason: p.rejectionReason || ''
    }));

    res.json({ success: true, count: formattedProducts.length, products: formattedProducts });
  } catch (error) {
    console.error('Error fetching admin products:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Directly create a Product or Service listing for a vendor store
router.post('/products', async (req, res) => {
  try {
    const {
      vendorId,
      title,
      type = 'service',
      category = 'Grooming',
      serviceCategory = '',
      deliveryChannel = 'both',
      price,
      mrp,
      stock = 25,
      petType = 'Dogs & Cats',
      brand = '',
      durationMinutes = 45,
      visitingFee = 0,
      image = '',
      description = ''
    } = req.body;

    if (!vendorId || !title || price === undefined || price === '') {
      return res.status(400).json({ success: false, message: 'Vendor, title, and price are required.' });
    }
    const vendor = await Vendor.findById(vendorId);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor store not found.' });
    }

    const isService = type === 'service';
    const serviceModes = isService
      ? deliveryChannel === 'both'
        ? ['At-Home Service', 'In-Clinic / Salon Visit']
        : deliveryChannel === 'home'
          ? ['At-Home Service']
          : ['In-Clinic / Salon Visit']
      : [];

    const created = await Product.create({
      vendor: vendor._id,
      vendorName: vendor.storeName,
      title: title.trim(),
      type: isService ? 'service' : 'product',
      category: category || (isService ? 'Grooming' : 'food'),
      serviceCategory: serviceCategory || (isService ? category : ''),
      deliveryChannel: isService ? deliveryChannel : 'home',
      price: Number(price),
      mrp: Number(mrp) || Number(price),
      stock: isService ? 999 : Number(stock) || 0,
      petType,
      brand,
      durationMinutes: Number(durationMinutes) || 45,
      visitingFee: Number(visitingFee) || 0,
      serviceModes,
      primaryImage: image,
      images: image ? [image] : [],
      description: description || `${title.trim()} offered by ${vendor.storeName}`,
      status: 'approved'
    });

    res.status(201).json({
      success: true,
      message: `${isService ? 'Service' : 'Product'} "${created.title}" created & published!`,
      product: created
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/products/:id/approve', async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { status: 'approved' },
      { new: true }
    );

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    res.json({ success: true, message: `Product "${product.title}" approved!`, product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/products/:id/reject', async (req, res) => {
  try {
    const { rejectionReason } = req.body;
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      {
        status: 'rejected',
        rejectionReason: rejectionReason || 'Product listing did not comply with platform guidelines.'
      },
      { new: true }
    );

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    res.json({ success: true, message: `Product "${product.title}" rejected.`, product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/products/:id/tags', async (req, res) => {
  try {
    const allowedTags = ['new', 'top_pick', 'trending'];
    const tags = Array.isArray(req.body.tags)
      ? [...new Set(req.body.tags.filter(tag => allowedTags.includes(tag)))]
      : [];
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { tags },
      { new: true, runValidators: true }
    );

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    res.json({ success: true, message: 'Product tags updated.', product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Remove a vendor product/service listing and notify the vendor (push + in-app)
router.delete('/products/:id', async (req, res) => {
  try {
    const cleanReason = String(req.body?.reason || '').trim() || 'Removed by Admin during catalog review.';
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product listing not found.' });
    }

    const vendor = product.vendor
      ? await Vendor.findById(product.vendor).select('_id user owner email storeName').lean().catch(() => null)
      : null;

    const itemTitle = product.title || 'Listing';
    const vendorId = product.vendor || vendor?._id || null;

    await Product.findByIdAndDelete(product._id);

    const io = req.app.get('io');
    await dispatchNotification({
      io,
      recipientUserId: vendor?.user || vendor?.owner || null,
      recipientEmail: vendor?.email || '',
      recipientRole: 'vendor',
      vendorId,
      title: 'Your list has been removed',
      body: `Listing "${itemTitle}" was removed by Admin.\nReason: ${cleanReason}`,
      type: 'listing_removed',
      channelId: 'order-updates',
      extraData: {
        reason: cleanReason,
        itemTitle,
        productId: product._id.toString(),
      },
    });

    res.json({
      success: true,
      message: `Listing "${itemTitle}" removed & vendor notified.`,
      removedId: product._id.toString(),
      reason: cleanReason,
    });
  } catch (error) {
    console.error('Error removing product listing:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==========================================
// 4. PLATFORM CMS & DYNAMIC CONTENT (Section 3.3)
// ==========================================
router.get('/cms', async (req, res) => {
  try {
    let cms = await PlatformCMS.findOne();
    if (!cms) {
      cms = await PlatformCMS.create({
        topAnnouncement: {
          text: '',
          badge: '',
          linkText: '',
          link: '/products',
          isActive: false
        },
        heroBanners: [
          {
            id: 'BNR-01',
            title: 'Instant 15-Min Pet Supplies Delivery',
            subTitle: 'Fresh food, grooming supplies and essentials delivered straight to your door.',
            tag: '⚡ FLASH DELIVERY',
            image: '/images/promo_puppy.jpg',
            link: '/products',
            ctaText: 'Shop Pet Food',
            bgColor: 'from-amber-500 via-amber-600 to-orange-600',
            isActive: true
          },
          {
            id: 'BNR-02',
            title: 'Professional Pet Grooming & Spa at Home',
            subTitle: 'Certified groomers bring bathing, styling, and hygiene care right to your home.',
            tag: '✂️ HOME VISIT',
            image: '/images/cat_grooming.jpg',
            link: '/services',
            ctaText: 'Book Grooming',
            bgColor: 'from-teal-600 via-emerald-600 to-teal-800',
            isActive: true
          },
          {
            id: 'BNR-03',
            title: '24/7 Verified Veterinary Doctors Near You',
            subTitle: 'Consult certified doctors at clinic or request immediate home check-ups.',
            tag: '🩺 24/7 VET CARE',
            image: '/images/cat_clinic.jpg',
            link: '/services',
            ctaText: 'Find Nearest Clinic',
            bgColor: 'from-blue-600 via-indigo-600 to-purple-700',
            isActive: true
          }
        ],
        featuredSections: {
          flashDealsEnabled: true,
          popularNearYouEnabled: true,
          homeServicesFeaturedEnabled: true,
          trendingCategoriesEnabled: true,
          emergencyVetBannerEnabled: true
        },
        categoryCommissions: {
          'Pet Food & Nutrition': 10,
          'Pet Accessories & Toys': 15,
          'Pet Grooming & Spa': 18,
          'Veterinary Clinic & Health': 12,
          'Pet Boarding & Daycare': 15,
          'Pharmacy & Medicines': 8
        },
        deliveryPricing: {
          baseFee: 49,
          freeDeliveryThreshold: 499,
          perKmExtraFee: 7,
          rainSurgeMultiplier: 1.2
        },
        onboardingPricing: {
          vendorDepositFee: 2499,
          verificationFee: 4999,
          waiveForFirstMonth: false
        },
        coupons: []
      });
    }

    res.json({ success: true, cms });
  } catch (error) {
    console.error('Error fetching CMS:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/cms', async (req, res) => {
  try {
    const cms = await PlatformCMS.findOneAndUpdate({}, req.body, { new: true, upsert: true });
    res.json({ success: true, message: 'Platform CMS updated in MongoDB!', cms });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==========================================
// 5. BUSINESS CONTROLS & SETTINGS (Section 3.2)
// ==========================================
router.get('/business-settings', async (req, res) => {
  try {
    let cms = await PlatformCMS.findOne();
    if (!cms) {
      cms = await PlatformCMS.create({});
    }

    const categoryCommissions = cms.categoryCommissions || {
      'Pet Food & Nutrition': 10,
      'Pet Accessories & Toys': 15,
      'Pet Grooming & Spa': 18,
      'Veterinary Clinic & Health': 12,
      'Pet Boarding & Daycare': 15,
      'Pharmacy & Medicines': 8
    };

    const deliveryPricing = {
      baseDeliveryFee: cms.deliveryPricing?.baseFee || 49,
      freeDeliveryThreshold: cms.deliveryPricing?.freeDeliveryThreshold || 499,
      perKmRate: cms.deliveryPricing?.perKmExtraFee || 7,
      rainSurgeMultiplier: cms.deliveryPricing?.rainSurgeMultiplier || 1.2,
      nightSurgeFee: 30
    };

    const onboardingFees = {
      vendorRegistrationDeposit: cms.onboardingPricing?.vendorDepositFee || 2499,
      annualPlatformTechFee: cms.onboardingPricing?.verificationFee || 4999,
      waiveOnboardingPromo: cms.onboardingPricing?.waiveForFirstMonth || false,
      instantApprovalEnabled: false
    };

    res.json({
      success: true,
      businessSettings: {
        categoryCommissions,
        deliveryPricing,
        onboardingFees
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/business-settings', async (req, res) => {
  try {
    const { categoryCommissions, deliveryPricing, onboardingFees } = req.body;
    
    const updateData = {};
    if (categoryCommissions) updateData.categoryCommissions = categoryCommissions;
    if (deliveryPricing) {
      updateData.deliveryPricing = {
        baseFee: deliveryPricing.baseDeliveryFee,
        freeDeliveryThreshold: deliveryPricing.freeDeliveryThreshold,
        perKmExtraFee: deliveryPricing.perKmRate,
        rainSurgeMultiplier: deliveryPricing.rainSurgeMultiplier
      };
    }
    if (onboardingFees) {
      updateData.onboardingPricing = {
        vendorDepositFee: onboardingFees.vendorRegistrationDeposit,
        verificationFee: onboardingFees.annualPlatformTechFee,
        waiveForFirstMonth: onboardingFees.waiveOnboardingPromo
      };
    }

    const cms = await PlatformCMS.findOneAndUpdate({}, updateData, { new: true, upsert: true });
    res.json({ success: true, message: 'Business settings updated in database!', cms });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==========================================
// 6. ADMIN ORDERS & REVENUE LEDGER
// ==========================================
router.get('/orders', async (req, res) => {
  try {
    const orders = await Order.find().populate('user', 'name email phone').sort({ createdAt: -1 });
    res.json({ success: true, count: orders.length, orders });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==========================================
// 7. CUSTOM CATEGORY & PRODUCT APPROVAL REQUESTS
// ==========================================
router.get('/category-requests', async (req, res) => {
  try {
    const requests = await Product.find({ status: 'pending_approval' })
      .populate('vendor', 'storeName email phone')
      .sort({ createdAt: -1 });
    res.json({ success: true, count: requests.length, requests });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/category-requests/:id/approve', async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { status: 'approved' },
      { new: true }
    );
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product request not found' });
    }
    if (product.category) {
      let cms = await CmsContent.findOne();
      if (cms) {
        const existing = Array.isArray(cms.foodCategories) ? cms.foodCategories : [];
        if (!existing.some((c) => c.toLowerCase() === product.category.toLowerCase())) {
          cms.foodCategories = [...existing, product.category];
          await cms.save();
        }
      }
    }
    res.json({ success: true, message: 'Product & category approved!', product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/category-requests/:id/reject', async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { status: 'rejected' },
      { new: true }
    );
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product request not found' });
    }
    res.json({ success: true, message: 'Product request rejected.', product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==========================================
// 8. VENDOR NEW SERVICE REQUESTS (APPROVE / REJECT)
// ==========================================
const {
  buildNormalizedOnboardingConfig,
  doesBusinessTypeMatchService,
  normalizeBusinessTypesList
} = require('../utils/onboardingConfigDefaults');

router.get('/service-requests', async (req, res) => {
  try {
    const requests = await ServiceRequest.find({ status: 'pending' })
      .populate('vendor', 'storeName fullName email phone businessTypes')
      .sort({ createdAt: -1 });
    res.json({ success: true, count: requests.length, requests });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/service-requests/:id/approve', async (req, res) => {
  try {
    const requestDoc = await ServiceRequest.findById(req.params.id);
    if (!requestDoc) {
      return res.status(404).json({ success: false, message: 'Service request not found' });
    }
    requestDoc.status = 'approved';
    await requestDoc.save();

    const cms = await PlatformCMS.findOne();
    const config = buildNormalizedOnboardingConfig(cms);
    const matchedConfig = (config.services || []).find(
      (s) =>
        s.name.toLowerCase() === requestDoc.serviceName.toLowerCase() ||
        s.id.toLowerCase() === requestDoc.serviceName.toLowerCase()
    );

    const vendor = await Vendor.findById(requestDoc.vendor);
    if (vendor) {
      const current = Array.isArray(vendor.businessTypes) ? vendor.businessTypes : [];
      if (!current.some((b) => doesBusinessTypeMatchService(b, matchedConfig || requestDoc.serviceName))) {
        vendor.businessTypes = [...current, requestDoc.serviceName];
        await vendor.save();
      }
    }

    // Keep Onboarding Form config + businessServices in sync when a custom service is approved
    if (cms && requestDoc.serviceName) {
      if (!matchedConfig) {
        config.services.push({
          id: requestDoc.serviceName,
          name: requestDoc.serviceName,
          description: 'Platform Care Service',
          icon: 'sparkles',
          enabled: true,
          supportsDeliveryChannels: /vet|groom/i.test(requestDoc.serviceName)
        });
        cms.onboardingConfig = config;
        cms.markModified('onboardingConfig');
      }
      cms.businessServices = config.services.filter((s) => s.enabled !== false).map((s) => s.id);
      cms.markModified('businessServices');
      await cms.save();
    }

    res.json({
      success: true,
      message: `Approved! "${requestDoc.serviceName}" is now enabled for ${vendor?.storeName || requestDoc.vendorName}.`,
      request: requestDoc,
      vendor
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/service-requests/:id/reject', async (req, res) => {
  try {
    const requestDoc = await ServiceRequest.findByIdAndUpdate(
      req.params.id,
      {
        status: 'rejected',
        rejectionReason: (req.body?.reason || '').trim()
      },
      { new: true }
    );
    if (!requestDoc) {
      return res.status(404).json({ success: false, message: 'Service request not found' });
    }
    res.json({ success: true, message: 'Service request rejected.', request: requestDoc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/admin/users
// @desc    Fetch registered users (customers by default, or filtered by role) with order summary
router.get('/users', async (req, res) => {
  try {
    const requestedRole = String(req.query.role || 'customer').trim().toLowerCase();
    const filter = requestedRole === 'all'
      ? { role: { $ne: 'admin' } }
      : { role: ['customer', 'vendor', 'delivery'].includes(requestedRole) ? requestedRole : 'customer' };

    const [users, orderStats] = await Promise.all([
      User.find(filter)
        .select('name email phone role avatar isVerified deliveryOtp walletBalance address city pinnedLocation addresses pets createdAt googleId')
        .sort({ createdAt: -1 })
        .lean(),
      Order.aggregate([
        { $match: { user: { $ne: null } } },
        {
          $group: {
            _id: '$user',
            orderCount: { $sum: 1 },
            totalSpent: { $sum: { $ifNull: ['$totalAmount', { $ifNull: ['$pricing.total', 0] }] } },
            lastOrderAt: { $max: '$createdAt' }
          }
        }
      ])
    ]);

    const statsMap = new Map();
    for (const s of orderStats) {
      if (s?._id) {
        statsMap.set(String(s._id), {
          orderCount: s.orderCount || 0,
          totalSpent: Math.round(Number(s.totalSpent || 0)),
          lastOrderAt: s.lastOrderAt || null
        });
      }
    }

    const enriched = users.map((u) => {
      const stats = statsMap.get(String(u._id)) || { orderCount: 0, totalSpent: 0, lastOrderAt: null };
      return {
        ...u,
        orderCount: stats.orderCount,
        totalSpent: stats.totalSpent,
        lastOrderAt: stats.lastOrderAt
      };
    });

    res.json({
      success: true,
      total: enriched.length,
      users: enriched
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   DELETE /api/admin/users/:id
// @desc    Permanently delete a user and purge all associated records across the database
router.delete('/users/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Admin accounts cannot be deleted.' });
    }

    const normalizedEmail = String(user.email || '').trim().toLowerCase();

    // If this user owns any vendor store(s), cascade delete vendor listings & fleet first
    const linkedVendors = await Vendor.find({
      $or: [{ user: user._id }, ...(normalizedEmail ? [{ email: normalizedEmail }] : [])]
    });
    for (const vendor of linkedVendors) {
      await deleteVendorCascade(vendor);
    }

    // Collect any delivery partner profiles belonging to this user
    const riderDocs = await DeliveryPartner.find({
      $or: [{ user: user._id }, ...(normalizedEmail ? [{ email: normalizedEmail }] : [])]
    }).select('_id');
    const riderIds = riderDocs.map((r) => r._id);

    const userOrEmail = (userField, emailField) => ({
      $or: [{ [userField]: user._id }, ...(normalizedEmail ? [{ [emailField]: normalizedEmail }] : [])]
    });

    await Promise.all([
      Order.deleteMany(userOrEmail('user', 'customerEmail')).catch(() => {}),
      PetVanBooking.deleteMany(userOrEmail('user', 'customerEmail')).catch(() => {}),
      PetRelocation.deleteMany(userOrEmail('user', 'customerEmail')).catch(() => {}),
      LostPet.deleteMany({ reporter: user._id }).catch(() => {}),
      RefundRequest.deleteMany(userOrEmail('user', 'customerEmail')).catch(() => {}),
      WalletTransaction.deleteMany({
        $or: [
          { user: user._id },
          ...(normalizedEmail ? [{ deliveryEmail: normalizedEmail }] : []),
          ...(riderIds.length ? [{ deliveryPartner: { $in: riderIds } }] : [])
        ]
      }).catch(() => {}),
      Notification.deleteMany(userOrEmail('recipientUser', 'recipientEmail')).catch(() => {}),
      PaymentSession.deleteMany({ user: user._id }).catch(() => {}),
      PawBotChat.deleteMany({ userId: user._id }).catch(() => {}),
      normalizedEmail ? EmailVerification.deleteMany({ email: normalizedEmail }).catch(() => {}) : Promise.resolve(),
      DeliveryPartner.deleteMany(userOrEmail('user', 'email')).catch(() => {}),
      PayoutRequest.deleteMany({
        $or: [
          ...(normalizedEmail ? [{ vendorEmail: normalizedEmail }] : []),
          ...(riderIds.length ? [{ deliveryPartner: { $in: riderIds } }] : [])
        ]
      }).catch(() => {}),
      Vendor.updateMany({}, { $pull: { deliveryTeam: { userId: user._id } } }).catch(() => {}),
      normalizedEmail
        ? Vendor.updateMany({}, { $pull: { deliveryTeam: { email: normalizedEmail } } }).catch(() => {})
        : Promise.resolve()
    ]);

    await User.findByIdAndDelete(user._id);

    res.json({
      success: true,
      message: `User "${user.name || normalizedEmail || 'Account'}" and all associated data deleted permanently.`
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
