const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: false
  },
  title: { type: String, required: true },
  image: { type: String, default: '/images/prod_drools.jpg' },
  price: { type: Number, required: true },
  quantity: { type: Number, default: 1 },
  vendorId: { type: String, default: '' },
  vendorName: { type: String, default: '' },
  type: { type: String, enum: ['product', 'service'], default: 'product' },
  serviceMode: { type: String, default: '' } // 'At-Home Service', 'Clinic Visit'
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderId: {
    type: String,
    unique: true,
    required: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  customerName: { type: String, required: true },
  customerEmail: { type: String, default: '' },
  customerPhone: { type: String, required: true },
  items: [orderItemSchema],
  shippingAddress: {
    label: { type: String, default: 'Home' },
    street: { type: String, required: true },
    city: { type: String, default: 'Hyderabad' },
    pincode: { type: String, required: true },
    lat: { type: Number, default: 17.4319 },
    lng: { type: Number, default: 78.4073 },
    instructions: { type: String, default: '' }
  },
  pricing: {
    subtotal: { type: Number, required: true },
    deliveryFee: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    tax: { type: Number, default: 0 },
    gstRate: { type: Number, default: 0 },
    gstAmount: { type: Number, default: 0 },
    tip: { type: Number, default: 0 },
    walletUsed: { type: Number, default: 0 },
    onlinePaidAmount: { type: Number, default: 0 },
    total: { type: Number, required: true }
  },
  payment: {
    method: {
      type: String,
      enum: ['COD', 'RAZORPAY_ONLINE', 'UPI', 'WALLET'],
      default: 'RAZORPAY_ONLINE'
    },
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending'
    },
    razorpayOrderId: { type: String, default: '' },
    razorpayPaymentId: { type: String, default: '' },
    razorpaySignature: { type: String, default: '' },
    isCodCollected: { type: Boolean, default: false },
    codTenderedAmount: { type: Number, default: 0 },
    paymentCollectedMethod: { type: String, enum: ['ONLINE', 'COD', ''], default: '' },
    refundMode: { type: String, enum: ['', 'wallet', 'account'], default: '' },
    refundStatus: { type: String, enum: ['', 'none', 'pending_admin', 'refunded', 'rejected'], default: '' },
    refundedAmount: { type: Number, default: 0 }
  },
  settlement: {
    status: {
      type: String,
      enum: ['pending', 'processed'],
      default: 'pending'
    },
    vendorGrossAmount: { type: Number, default: 0 },
    platformCommission: { type: Number, default: 0 },
    vendorNetAmount: { type: Number, default: 0 },
    commissionRate: { type: Number, default: 0 },
    riderPayoutAmount: { type: Number, default: 0 },
    riderTipAmount: { type: Number, default: 0 },
    riderPayoutRate: { type: Number, default: 0.6 },
    payoutReference: { type: String, default: '' },
    paidAt: { type: Date, default: null },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false }
  },
  status: {
    type: String,
    enum: ['placed', 'confirmed', 'store_preparing', 'assigned_rider', 'accepted', 'picked_up', 'out_for_delivery', 'arrived', 'delivered', 'cancelled'],
    default: 'placed'
  },
  stockDeducted: {
    type: Boolean,
    default: false
  },
  appointment: {
    mode: {
      type: String,
      enum: ['product_delivery', 'home_service', 'clinic_visit', 'pet_boarding', 'vet_consultation', ''],
      default: ''
    },
    scheduledSlot: { type: String, default: '' },
    bookingDate: { type: String, default: '' },
    slotLabel: { type: String, default: '' },
    petName: { type: String, default: '' },
    serviceCategory: { type: String, default: '' },
    serviceName: { type: String, default: '' },
    notes: { type: String, default: '' },
    serviceLocation: {
      address: { type: String, default: '' },
      city: { type: String, default: '' },
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      mapLink: { type: String, default: '' }
    },
    boardingDetails: {
      serviceId: { type: String, default: '' },
      slotId: { type: String, default: '' },
      slotName: { type: String, default: '' },
      roomType: { type: String, default: '' },
      durationUnit: { type: String, default: '' },
      durationCount: { type: Number, default: 1 },
      checkedOut: { type: Boolean, default: false },
      checkedOutAt: { type: Date, default: null }
    }
  },
  deliveryOtp: {
    type: String,
    default: '4821'
  },
  vendor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: false
  },
  assignedDeliveryBoyId: {
    type: String,
    default: null
  },
  assignedRider: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'DeliveryPartner',
    required: false
  },
  riderName: { type: String, default: 'Assigned Captain' },
  riderPhone: { type: String, default: '' },
  captainLat: { type: Number, default: null },
  captainLon: { type: Number, default: null },
  captainHeading: { type: Number, default: 0 },
  captainSpeed: { type: Number, default: 0 },
  lastLocationUpdate: { type: Date, default: null },
  statusTimeline: [{
    status: { type: String },
    timestamp: { type: Date, default: Date.now },
    notes: { type: String, default: '' }
  }]
}, {
  timestamps: true
});

module.exports = mongoose.model('Order', orderSchema);
