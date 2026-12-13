const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Please provide product/service title'],
    trim: true
  },
  brand: {
    type: String,
    default: '',
    trim: true
  },
  weight: {
    type: String,
    default: '',
    trim: true
  },
  description: {
    type: String,
    default: ''
  },
  type: {
    type: String,
    enum: ['product', 'service'],
    default: 'product'
  },
  category: {
    type: String,
    required: [true, 'Please select a category']
  },
  serviceCategory: {
    type: String,
    default: ''
  },
  deliveryChannel: {
    type: String,
    default: 'home'
  },
  features: [{
    type: String
  }],
  subCategory: {
    type: String,
    default: ''
  },
  petType: {
    type: String,
    default: 'Dog'
  },
  breed: {
    type: String,
    default: ''
  },
  age: {
    type: String,
    default: ''
  },
  ageYears: {
    type: Number,
    min: 0,
    default: null
  },
  vendor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: false
  },
  vendorName: {
    type: String,
    default: 'PAW NEAR Direct'
  },
  price: {
    type: Number,
    required: [true, 'Please provide sale price']
  },
  mrp: {
    type: Number,
    required: [true, 'Please provide MRP']
  },
  stock: {
    type: Number,
    default: 100
  },
  variants: [{
    label: { type: String, trim: true },
    price: { type: Number },
    mrp: { type: Number }
  }],
  images: [{
    type: String
  }],
  primaryImage: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['pending_approval', 'approved', 'rejected'],
    default: 'approved'
  },
  rating: {
    type: Number,
    default: 4.8
  },
  reviewsCount: {
    type: Number,
    default: 0
  },
  isFeatured: {
    type: Boolean,
    default: false
  },
  isFlashDeal: {
    type: Boolean,
    default: false
  },
  tags: [{
    type: String,
    enum: ['new', 'top_pick', 'trending']
  }],
  // Specific for Services
  serviceModes: [{
    type: String,
    enum: ['At-Home Service', 'Clinic / Spa Visit']
  }],
  visitingFee: {
    type: Number,
    default: 0
  },
  durationMinutes: {
    type: Number,
    default: 45
  },
  // Specific location override for Veterinary Clinics and Pet Boarding Hostels
  serviceLocation: {
    address: { type: String, default: '' },
    city: { type: String, default: '' },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    googleMapsUrl: { type: String, default: '' }
  },
  // Veterinary Clinic consultation slot configuration (vendor-managed fees & slots)
  vetConfig: {
    clinicName: { type: String, default: '' },
    doctorName: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    slotFee: { type: Number, default: 0 },
    slots: [{
      id: { type: String },
      fromTime: { type: String, default: '' },
      toTime: { type: String, default: '' },
      label: { type: String, default: '' },
      isAvailable: { type: Boolean, default: true }
    }]
  },
  // Pet Boarding hostel AC / Non-AC room slots & hourly/daily/monthly pricing
  boardingConfig: {
    acRates: {
      hourly: { type: Number, default: 0 },
      daily: { type: Number, default: 0 },
      monthly: { type: Number, default: 0 }
    },
    nonAcRates: {
      hourly: { type: Number, default: 0 },
      daily: { type: Number, default: 0 },
      monthly: { type: Number, default: 0 }
    },
    slots: [{
      id: { type: String },
      name: { type: String, default: '' },
      roomType: { type: String, enum: ['AC', 'Non-AC'], default: 'Non-AC' },
      status: { type: String, enum: ['available', 'occupied'], default: 'available' },
      currentOrderId: { type: String, default: '' },
      occupiedByPet: { type: String, default: '' }
    }]
  },
  rejectionReason: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Product', productSchema);
