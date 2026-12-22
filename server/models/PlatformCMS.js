const mongoose = require('mongoose');

const platformCmsSchema = new mongoose.Schema({
  // Announcement Top Bar
  topAnnouncement: {
    text: { type: String, default: '' },
    badge: { type: String, default: '' },
    linkText: { type: String, default: '' },
    link: { type: String, default: '/products' },
    isActive: { type: Boolean, default: false }
  },
  // Promotional Hero Banners
  heroBanners: [{
    id: { type: String, required: true },
    title: { type: String, required: true },
    subTitle: { type: String, default: '' },
    tag: { type: String, default: 'TRENDING' },
    image: { type: String, default: '/images/hero_pets.jpg' },
    link: { type: String, default: '/products' },
    ctaText: { type: String, default: 'Explore' },
    bgColor: { type: String, default: 'from-amber-400 to-amber-500' },
    isActive: { type: Boolean, default: true }
  }],
  featuredSections: {
    flashDealsEnabled: { type: Boolean, default: true },
    popularNearYouEnabled: { type: Boolean, default: true },
    homeServicesFeaturedEnabled: { type: Boolean, default: true },
    trendingCategoriesEnabled: { type: Boolean, default: true },
    emergencyVetBannerEnabled: { type: Boolean, default: true }
  },
  // Global Platform Commission % (applied to total store bill: subtotal + delivery + GST)
  globalCommissionRate: { type: Number, default: 15, min: 0, max: 80 },
  // Category Commissions Matrix (Section 3.2)
  categoryCommissions: {
    type: Map,
    of: Number,
    default: {
      'Pet Food & Nutrition': 10,
      'Pet Accessories & Toys': 15,
      'Pet Grooming & Spa': 18,
      'Veterinary Clinic & Health': 12,
      'Pet Boarding & Daycare': 15,
      'Pharmacy & Medicines': 8
    }
  },
  // Delivery Fee Rules
  deliveryPricing: {
    baseFee: { type: Number, default: 49 },
    freeDeliveryThreshold: { type: Number, default: 499 },
    perKmExtraFee: { type: Number, default: 12 },
    rainSurgeMultiplier: { type: Number, default: 1.2 }
  },
  // Onboarding Fees
  onboardingPricing: {
    vendorDepositFee: { type: Number, default: 2499 },
    verificationFee: { type: Number, default: 499 },
    waiveForFirstMonth: { type: Boolean, default: false }
  },
  // Active Coupons (managed by Admin)
  coupons: {
    type: [{
      code: { type: String, required: true, uppercase: true },
      discountPercent: { type: Number, required: true },
      minOrderValue: { type: Number, default: 299 },
      maxDiscount: { type: Number, default: 150 },
      description: { type: String, default: '' },
      isActive: { type: Boolean, default: true }
    }],
    default: []
  },
  petVanCategories: {
    type: [String],
    default: ['Baths', 'Trims', 'Add-Ons', 'Grooming Packages', 'Body Oiling']
  },
  petVanSubServices: [{
    name: { type: String, required: true, trim: true },
    category: { type: String, default: 'Baths' },
    description: { type: String, default: '' },
    pricingType: { type: String, enum: ['breed_tiers', 'flat'], default: 'breed_tiers' },
    defaultPrices: {
      small: { type: Number, default: 0 },
      medium: { type: Number, default: 0 },
      large: { type: Number, default: 0 },
      extraLarge: { type: Number, default: 0 },
      flat: { type: Number, default: 0 }
    }
  }],
  petVanCustomRequests: [{
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true },
    vendorName: { type: String, default: '' },
    vendorEmail: { type: String, default: '' },
    name: { type: String, required: true, trim: true },
    category: { type: String, default: 'Baths' },
    description: { type: String, default: '' },
    pricingType: { type: String, enum: ['breed_tiers', 'flat'], default: 'breed_tiers' },
    requestedPrices: {
      small: { type: Number, default: 0 },
      medium: { type: Number, default: 0 },
      large: { type: Number, default: 0 },
      extraLarge: { type: Number, default: 0 },
      flat: { type: Number, default: 0 }
    },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    rejectionReason: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
    reviewedAt: { type: Date, default: null }
  }],
  businessServices: {
    type: [String],
    default: [
      'Pet Store',
      'Veterinary Clinic',
      'Pet Grooming',
      'Pet Boarding',
      'Mobile Pet Van Services'
    ]
  },
  onboardingConfig: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },
  appPetCategories: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },
  appProductCategories: {
    type: [String],
    default: undefined
  },
  homeProductCategories: {
    type: [String],
    default: undefined
  },
  appBanners: {
    type: mongoose.Schema.Types.Mixed,
    default: undefined
  },
  shopByBreeds: {
    type: [{
      name: { type: String, required: true, trim: true },
      petType: { type: String, default: 'Dog' },
      image: { type: String, default: '' },
      isActive: { type: Boolean, default: true }
    }],
    default: []
  },
  productSubCategories: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  withdrawLimits: {
    minAmount: { type: Number, default: 100 },
    deliveryMinAmount: { type: Number, default: 10 },
    userMinAmount: { type: Number, default: 10 }
  },
  adminHiddenRevenueTxIds: {
    type: [String],
    default: []
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('PlatformCMS', platformCmsSchema);
