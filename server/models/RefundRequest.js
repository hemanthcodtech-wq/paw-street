const mongoose = require('mongoose');

const refundRequestSchema = new mongoose.Schema(
  {
    requestType: {
      type: String,
      enum: ['order_refund', 'wallet_withdraw'],
      default: 'order_refund',
      index: true,
    },
    walletDebited: {
      type: Boolean,
      default: false,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: false,
      index: true,
    },
    orderCode: {
      type: String,
      default: 'WALLET',
      trim: true,
      index: true,
    },
    enteredOrderCode: {
      type: String,
      default: '',
      trim: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      index: true,
    },
    customerName: { type: String, default: '' },
    customerEmail: { type: String, default: '', lowercase: true, trim: true, index: true },
    customerPhone: { type: String, default: '' },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      required: false,
      index: true,
    },
    vendorName: { type: String, default: '' },
    itemsSummary: [
      {
        title: { type: String, default: '' },
        quantity: { type: Number, default: 1 },
        price: { type: Number, default: 0 },
      },
    ],
    refundMode: {
      type: String,
      enum: ['wallet', 'account'],
      required: true,
    },
    payoutMethod: {
      type: String,
      enum: ['upi', 'bank', 'qr', 'wallet', ''],
      default: '',
    },
    upiId: { type: String, default: '', trim: true },
    qrImage: { type: String, default: '' },
    bankDetails: {
      accountHolder: { type: String, default: '', trim: true },
      bankName: { type: String, default: '', trim: true },
      accountNumber: { type: String, default: '', trim: true },
      ifscCode: { type: String, default: '', trim: true },
    },
    paymentProofImage: { type: String, default: '' },
    paymentProofRef: { type: String, default: '', trim: true },
    reason: { type: String, default: '', trim: true },
    orderTotal: { type: Number, default: 0 },
    walletUsed: { type: Number, default: 0 },
    onlinePaid: { type: Number, default: 0 },
    vendorShareAmount: { type: Number, default: 0 },
    adminCommissionAmount: { type: Number, default: 0 },
    refundAmount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['refunded_to_wallet', 'pending_admin', 'approved_refunded', 'rejected'],
      default: 'pending_admin',
      index: true,
    },
    adminRefundProof: { type: String, default: '' },
    adminNote: { type: String, default: '' },
    processedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('RefundRequest', refundRequestSchema);
