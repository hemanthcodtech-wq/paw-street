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
  rejectionReason: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Product', productSchema);
