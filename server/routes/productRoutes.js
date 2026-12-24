const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const Vendor = require('../models/Vendor');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { sendImageValue, getRequestApiBase } = require('../utils/imageResponse');
const {
  isPetSaleCategory,
  getActivePetSaleSubscription,
  getActivePetSaleVendorIds
} = require('../utils/subscriptionHelpers');

// Initial seed sample products if DB is empty
const defaultProducts = [
  {
    title: 'Royal Canin Maxi Adult Dog Food (15kg)',
    description: 'Complete nutrition tailored for large breed adult dogs (26 to 44 kg). Promotes optimal digestive health and joint support.',
    type: 'product',
    category: 'Dog Food',
    petType: 'Dog',
    price: 6899,
    mrp: 7500,
    stock: 45,
    primaryImage: '/images/prod_drools.jpg',
    images: ['/images/prod_drools.jpg'],
    vendorName: 'Paws & Whiskers Supermart',
    status: 'approved',
    rating: 4.8,
    isFeatured: true
  },
  {
    title: 'Pedigree Pro High Protein Puppy Dry Food (10kg)',
    description: 'Professional nutrition designed for active growing puppies. Contains 32% high quality protein.',
    type: 'product',
    category: 'Dog Food',
    petType: 'Dog',
    price: 3299,
    mrp: 3800,
    stock: 28,
    primaryImage: '/images/prod_pedigree.jpg',
    images: ['/images/prod_pedigree.jpg'],
    vendorName: 'Paws & Whiskers Supermart',
    status: 'approved',
    rating: 4.7,
    isFlashDeal: true
  },
  {
    title: 'Full Body Hydrotherapy & Medicated Herbal Spa for Dogs',
    description: 'Therapeutic warm hydro-bath with natural neem and tea tree extract for skin relief and anti-flea protection.',
    type: 'service',
    category: 'Pet Grooming & Spa',
    petType: 'Dog',
    price: 1899,
    mrp: 2400,
    stock: 999,
    primaryImage: '/images/cat_grooming.jpg',
    images: ['/images/cat_grooming.jpg'],
    vendorName: 'Royal Pet Grooming & Spa Hub',
    status: 'approved',
    serviceModes: ['At-Home Service', 'Clinic / Spa Visit'],
    durationMinutes: 60,
    rating: 4.9,
    isFeatured: true
  },
  {
    title: 'Comprehensive Veterinary Health Checkup & Consultation',
    description: 'Complete physical evaluation, vitals checking, deworming assessment, and tailored dietary planning with senior veterinarians.',
    type: 'service',
    category: 'Veterinary Clinic & Hospital',
    petType: 'All Pets',
    price: 699,
    mrp: 999,
    stock: 999,
    primaryImage: '/images/cat_clinic.jpg',
    images: ['/images/cat_clinic.jpg'],
    vendorName: 'CityCare Animal Hospital & Clinic',
    status: 'approved',
    serviceModes: ['Clinic / Spa Visit', 'At-Home Service'],
    durationMinutes: 30,
    rating: 4.95,
    isFeatured: true
  }
];

function normalizeProductDoc(doc, apiBase) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  const prodId = String(obj._id || '');
  const ver = new Date(obj.updatedAt || obj.createdAt || 0).getTime() || 1;

  const normalizeImg = (url, idx = null) => {
    if (!url || typeof url !== 'string') return '';
    if (url.includes('/images/prod_drools.jpg') || url.includes('/images/prod_pedigree.jpg') || url.includes('/images/store_grooming.jpg')) {
      return '';
    }
    if (url.startsWith('data:')) {
      const suffix = idx !== null ? `?idx=${idx}&v=${ver}` : `?v=${ver}`;
      return `${apiBase}/api/products/${prodId}/image${suffix}`;
    }
    if (url.startsWith('/')) return `${apiBase}${url}`;
    return url;
  };

  const normalizeVendorPhoto = (url, vendorId, field, vVer) => {
    if (!url || typeof url !== 'string') return '';
    if (url.startsWith('data:')) {
      return `${apiBase}/api/media/vendor/${vendorId}/${field}?v=${vVer}`;
    }
    if (url.startsWith('/')) return `${apiBase}${url}`;
    return url;
  };

  const img = normalizeImg(obj.primaryImage || obj.image || (Array.isArray(obj.images) ? obj.images[0] : ''));
  const cleanImages = Array.isArray(obj.images)
    ? obj.images.map((im, i) => normalizeImg(im, i)).filter(Boolean)
    : [];

  let cleanVendor = obj.vendor;
  if (cleanVendor && typeof cleanVendor === 'object' && cleanVendor.photos) {
    const vId = String(cleanVendor._id || '');
    const vVer = new Date(cleanVendor.updatedAt || obj.updatedAt || 0).getTime() || ver;
    cleanVendor = {
      ...cleanVendor,
      photos: {
        storeFront: normalizeVendorPhoto(cleanVendor.photos.storeFront, vId, 'storeFront', vVer),
        interior: normalizeVendorPhoto(cleanVendor.photos.interior, vId, 'interior', vVer),
        logo: normalizeVendorPhoto(cleanVendor.photos.logo, vId, 'logo', vVer),
        profilePic: normalizeVendorPhoto(cleanVendor.photos.profilePic, vId, 'profilePic', vVer),
      }
    };
  }

  const svcLoc = obj.serviceLocation && (obj.serviceLocation.lat != null || obj.serviceLocation.address)
    ? obj.serviceLocation
    : (obj.vendor?.location || {});
  const isSvcPaused = obj.type === 'service' && (Boolean(obj.isPaused) || (typeof obj.stock === 'number' && obj.stock <= 0));
  const resolvedServiceModes = obj.type === 'service'
    ? (obj.deliveryChannel === 'both'
        ? ['At-Home Service', 'Clinic / Spa Visit']
        : obj.deliveryChannel === 'home'
          ? ['At-Home Service']
          : obj.deliveryChannel === 'clinic'
            ? ['Clinic / Spa Visit']
            : (Array.isArray(obj.serviceModes) && obj.serviceModes.length > 0 ? obj.serviceModes : ['At-Home Service']))
    : obj.serviceModes;

  const hasVarStock =
    Array.isArray(obj.variants) &&
    obj.variants.length > 0 &&
    obj.variants.some((v) => v && v.stock !== undefined && v.stock !== null && v.stock !== '');
  const effectiveStock = hasVarStock
    ? obj.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
    : (typeof obj.stock === 'number' ? obj.stock : 0);
  const resolvedInStock = obj.type === 'service'
    ? !isSvcPaused
    : effectiveStock > 0;

  return {
    ...obj,
    vendor: cleanVendor,
    name: obj.name || obj.title,
    title: obj.title || obj.name,
    stock: obj.type === 'service' ? obj.stock : effectiveStock,
    stockCount: obj.type === 'service' ? obj.stock : effectiveStock,
    inStock: resolvedInStock,
    primaryImage: img,
    image: img,
    images: cleanImages.length > 0 ? cleanImages : (img ? [img] : []),
    serviceModes: resolvedServiceModes,
    isPaused: isSvcPaused,
    isAcceptingBookings: !isSvcPaused,
    isPopularEssential: Boolean(obj.isPopularEssential),
    popularEssentialAddedAt: obj.popularEssentialAddedAt || obj.createdAt || null,
    effectiveLocation: svcLoc
  };
}

// @route   GET /api/products
// @desc    Get all products with flexible filtering and search
router.get('/', async (req, res) => {
  try {
    const { category, petType, type, search, vendorId, isFeatured, isFlashDeal } = req.query;

    let query = { status: 'approved', isPaused: { $ne: true } };

    if (category) query.category = category;
    if (petType && petType !== 'All') query.petType = { $in: [petType, 'All Pets'] };
    if (type) query.type = type;
    if (isFeatured) query.isFeatured = isFeatured === 'true';
    if (isFlashDeal) query.isFlashDeal = isFlashDeal === 'true';
    if (vendorId) query.vendor = vendorId;

    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } },
        { breed: { $regex: search, $options: 'i' } },
        { vendorName: { $regex: search, $options: 'i' } }
      ];
    }

    let products = [];
    try {
      const [rawProducts, activePetSaleVendors] = await Promise.all([
        Product.find(query)
          .populate('vendor', 'storeName email phone location photos serviceDeliveryModes status isStoreOpen operatingHours rating')
          .sort({ createdAt: -1 }),
        getActivePetSaleVendorIds()
      ]);
      products = rawProducts.filter(product => {
        if (product.vendor) {
          if (product.vendor.status !== 'approved' || product.vendor.isStoreOpen === false) return false;
          if (isPetSaleCategory(product.category, product.subCategory) && !activePetSaleVendors.has(String(product.vendor._id))) {
            return false;
          }
          return true;
        }
        return true;
      });
    } catch (dbErr) {
      products = [];
    }

    const apiBase = getRequestApiBase(req);
    const normalizedProducts = products.map((doc) => normalizeProductDoc(doc, apiBase));

    res.json({
      success: true,
      count: normalizedProducts.length,
      products: normalizedProducts
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/products/:id/image
// @desc    Serve cached binary image for a product (converts stored base64 into lightweight HTTP URLs)
router.get('/:id/image', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id).select('primaryImage images').lean();
    if (!product) return res.status(404).end();
    const idx = req.query.idx !== undefined ? Number(req.query.idx) : null;
    const raw = idx !== null && Number.isInteger(idx) && Array.isArray(product.images)
      ? product.images[idx]
      : (product.primaryImage || (Array.isArray(product.images) ? product.images[0] : ''));
    return sendImageValue(res, raw);
  } catch (error) {
    return res.status(404).end();
  }
});

// @route   GET /api/products/:id
// @desc    Get single product by ID
router.get('/:id', async (req, res) => {
  try {
    let product = null;
    try {
      product = await Product.findById(req.params.id)
        .populate('vendor', 'storeName email phone location photos serviceDeliveryModes status isStoreOpen operatingHours rating');
    } catch (e) {}

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    if (product.vendor && (product.vendor.status !== 'approved' || product.vendor.isStoreOpen === false)) {
      return res.status(404).json({
        success: false,
        message: 'This product or service is temporarily unavailable because the store is deactivated or closed.'
      });
    }

    if (product.category === 'pet-sale' && (product.stock || 0) <= 0) {
      return res.status(404).json({ success: false, message: 'This pet has already been sold.' });
    }
    if (product.vendor?._id && isPetSaleCategory(product.category, product.subCategory)) {
      const activeSub = await getActivePetSaleSubscription(product.vendor._id);
      if (!activeSub) {
        return res.status(404).json({ success: false, message: 'This Pet for Sale listing is currently unavailable.' });
      }
    }

    const apiBase = getRequestApiBase(req);
    res.json({
      success: true,
      product: normalizeProductDoc(product, apiBase)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/products
// @desc    Create a new product or service (Vendor or Admin)
router.post('/', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    let vendorId = req.body.vendor;
    let vendorName = req.body.vendorName || 'PAW NEAR Direct';

    if (req.user.role === 'vendor') {
      const vendorProfile = await Vendor.findOne({
        $or: [
          { user: req.user._id },
          { email: req.user.email?.toLowerCase() }
        ]
      });
      if (!vendorProfile) {
        return res.status(403).json({ success: false, message: 'Vendor profile not found for this user.' });
      }
      vendorId = vendorProfile._id;
      vendorName = vendorProfile.storeName;
      if (req.body.type !== 'service' && isPetSaleCategory(req.body.category, req.body.subCategory)) {
        const activeSub = await getActivePetSaleSubscription(vendorProfile._id);
        if (!activeSub) {
          return res.status(402).json({
            success: false,
            requiresSubscription: true,
            message: 'Active Pet-for-Sale subscription required. Please subscribe or renew your plan.'
          });
        }
      }
    }

    const title = req.body.title || req.body.name || 'Pet Item';
    const resolvedImage =
      req.body.primaryImage ||
      req.body.image ||
      (Array.isArray(req.body.images) && req.body.images[0]) ||
      '';
    const isCustom = Boolean(req.body.isCustomCategory);
    const productStatus =
      req.user.role === 'admin' ? 'approved' : isCustom ? 'pending_approval' : 'approved';

    const product = await Product.create({
      ...req.body,
      title,
      primaryImage: resolvedImage,
      images: Array.isArray(req.body.images) && req.body.images.length > 0 ? req.body.images : [resolvedImage],
      vendor: vendorId,
      vendorName,
      status: productStatus
    });

    res.status(201).json({
      success: true,
      message:
        productStatus === 'pending_approval'
          ? 'Product submitted for Admin approval (Custom Category).'
          : 'Product submitted successfully!',
      product
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/products/:id
// @desc    Update an existing product
router.put('/:id', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

    if (req.user.role === 'vendor') {
      const vendorProfile = await Vendor.findOne({
        $or: [
          { user: req.user._id },
          { email: req.user.email?.toLowerCase() }
        ]
      });
      if (!vendorProfile || (product.vendor && product.vendor.toString() !== vendorProfile._id.toString())) {
        return res.status(403).json({ success: false, message: 'Not authorized to update this product.' });
      }
    }

    const updates = { ...req.body };
    if (updates.name && !updates.title) updates.title = updates.name;
    if (updates.image && !updates.primaryImage) {
      updates.primaryImage = updates.image;
      updates.images = [updates.image];
    } else if (updates.primaryImage && (!updates.images || updates.images.length === 0)) {
      updates.images = [updates.primaryImage];
    }

    const updatedProduct = await Product.findByIdAndUpdate(req.params.id, updates, { new: true });
    res.json({ success: true, message: 'Product updated successfully!', product: updatedProduct });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   DELETE /api/products/:id
// @desc    Delete a product
router.delete('/:id', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

    if (req.user.role === 'vendor') {
      const vendorProfile = await Vendor.findOne({
        $or: [
          { user: req.user._id },
          { email: req.user.email?.toLowerCase() }
        ]
      });
      if (!vendorProfile || (product.vendor && product.vendor.toString() !== vendorProfile._id.toString())) {
        return res.status(403).json({ success: false, message: 'Not authorized to delete this product.' });
      }
    }

    await Product.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Product deleted successfully!' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
