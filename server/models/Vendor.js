const mongoose = require('mongoose');
const { normalizeBusinessTypesList } = require('../utils/onboardingConfigDefaults');

const vendorSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  storeName: {
    type: String,
    required: [true, 'Please provide store name'],
    trim: true
  },
  fullName: {
    type: String,
    required: [true, 'Please provide primary manager name'],
    trim: true
  },
  email: {
    type: String,
    required: [true, 'Please provide store email'],
    lowercase: true,
    trim: true
  },
  phone: {
    type: String,
    required: [true, 'Please provide store contact phone']
  },
  category: {
    type: String,
    default: 'Pet Food, Accessories, Grooming & Healthcare'
  },
  businessTypes: [{
    type: String
  }],
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'suspended'],
    default: 'pending'
  },
  commissionRate: {
    type: Number,
    default: 12 // in %
  },
  onboardingFeePaid: {
    type: Boolean,
    default: true
  },
  onboardingFeeAmount: {
    type: Number,
    default: 2499
  },
  rating: {
    type: Number,
    default: 4.8
  },
  totalOrders: {
    type: Number,
    default: 0
  },
  totalRevenue: {
    type: Number,
    default: 0
  },
  // KYC Documents
  storeLicenceNumber: {
    type: String,
    default: ''
  },
  gstin: {
    type: String,
    default: ''
  },
  panNumber: {
    type: String,
    default: ''
  },
  aadhaarNumber: {
    type: String,
    default: ''
  },
  customOnboardingFields: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  kycDocs: {
    tradeLicenceUrl: { type: String, default: '' },
    panCardUrl: { type: String, default: '' },
    aadhaarUrl: { type: String, default: '' }
  },
  // Store Location & GPS Coordinates
  location: {
    address: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: 'Telangana' },
    pincode: { type: String, default: '' },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null }
  },
  // Cloudinary / Local Photos (no hardcoded dummy stock images)
  photos: {
    storeFront: { type: String, default: '' },
    interior: { type: String, default: '' },
    logo: { type: String, default: '' },
    profilePic: { type: String, default: '' }
  },
  // Service modes & fees
  serviceDeliveryModes: {
    homeServiceEnabled: { type: Boolean, default: true },
    clinicVisitEnabled: { type: Boolean, default: true },
    homeServiceFee: { type: Number, default: 99 },
    homeServiceRadiusKm: { type: Number, default: 5 }
  },
  // Checkout billing settings configured by vendor (0 = hidden on checkout)
  billingSettings: {
    deliveryCharge: { type: Number, default: 0, min: 0 },
    gstRate: { type: Number, default: 0, min: 0 }
  },
  bankDetails: {
    accountHolderName: { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    ifscCode: { type: String, default: '' },
    bankName: { type: String, default: '' },
    upiId: { type: String, default: '' }
  },
  reviewNotes: {
    type: String,
    default: ''
  },
  rejectionReason: {
    type: String,
    default: ''
  },
  isStoreOpen: {
    type: Boolean,
    default: true
  },
  operatingHours: {
    type: String,
    default: '9:00 AM - 9:00 PM'
  },
  petVanServices: [{
    subServiceId: { type: String },
    name: { type: String },
    category: { type: String, default: 'Baths' },
    description: { type: String, default: '' },
    pricingType: { type: String, enum: ['breed_tiers', 'flat'], default: 'breed_tiers' },
    isCustom: { type: Boolean, default: false },
    enabled: { type: Boolean, default: true },
    prices: {
      small: { type: Number, default: 0 },
      medium: { type: Number, default: 0 },
      large: { type: Number, default: 0 },
      extraLarge: { type: Number, default: 0 },
      flat: { type: Number, default: 0 }
    }
  }],
  deliveryTeam: [{
    name: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, default: '' },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    role: { type: String, default: 'delivery_rider' },
    roleTitle: { type: String, default: 'Quick Delivery Partner' },
    vehicleType: { type: String, default: 'Electric Bike' },
    vehicleNumber: { type: String, default: '' },
    drivingLicence: { type: String, default: '' },
    status: { type: String, enum: ['available', 'busy', 'offline'], default: 'available' },
    rating: { type: Number, default: 4.9 },
    totalDeliveries: { type: Number, default: 0 },
    joinedDate: { type: String, default: () => new Date().toISOString().split('T')[0] },
    avatar: { type: String, default: '' },
    // Bank / UPI details for payout reconciliation
    bankDetails: {
      accountHolderName: { type: String, default: '' },
      accountNumber: { type: String, default: '' },
      ifscCode: { type: String, default: '' },
      bankName: { type: String, default: '' },
      upiId: { type: String, default: '' }
    }
  }]
}, {
  timestamps: true
});

vendorSchema.pre('save', function (next) {
  if (Array.isArray(this.businessTypes) && this.businessTypes.length > 0) {
    this.businessTypes = normalizeBusinessTypesList(this.businessTypes);
  }
  if (typeof next === 'function') next();
});

module.exports = mongoose.model('Vendor', vendorSchema);
