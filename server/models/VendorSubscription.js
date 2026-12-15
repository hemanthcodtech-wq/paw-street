const mongoose = require('mongoose');

const vendorSubscriptionSchema = new mongoose.Schema({
  vendor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: true
  },
  storeName: { type: String, required: true },
  planId: {
    type: String,
    required: true
  },
  planRef: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SubscriptionPlan',
    default: null
  },
  planName: { type: String, required: true },
  price: { type: Number, required: true },
  interval: { type: String, default: 'months' },
  durationValue: { type: Number, default: 1 },
  durationUnit: { type: String, enum: ['days', 'months', 'manual'], default: 'months' },
  subscriptionType: {
    type: String,
    enum: ['pet_sale', 'general'],
    default: 'pet_sale'
  },
  commissionRate: { type: Number, default: 12 },
  maxProducts: { type: Number, default: 9999 },
  isVerifiedSellerBadge: { type: Boolean, default: false },
  priorityListing: { type: Boolean, default: false },
  features: [{ type: String }],
  startDate: { type: Date, default: Date.now },
  endDate: { type: Date, required: true },
  status: {
    type: String,
    enum: ['active', 'expired', 'cancelled'],
    default: 'active'
  },
  manuallySetByAdmin: { type: Boolean, default: false },
  paymentDetails: {
    razorpayOrderId: { type: String, default: '' },
    razorpayPaymentId: { type: String, default: '' },
    razorpaySignature: { type: String, default: '' },
    amountPaid: { type: Number, default: 0 },
    paidAt: { type: Date, default: Date.now }
  }
}, {
  timestamps: true
});

vendorSubscriptionSchema.index({ vendor: 1, subscriptionType: 1, status: 1, endDate: -1 });

module.exports = mongoose.model('VendorSubscription', vendorSubscriptionSchema);
