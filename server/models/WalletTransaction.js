const mongoose = require('mongoose');

const walletTransactionSchema = new mongoose.Schema(
  {
    ownerRole: {
      type: String,
      enum: ['customer', 'vendor', 'delivery', 'admin'],
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      index: true,
    },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      required: false,
      index: true,
    },
    deliveryPartner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DeliveryPartner',
      required: false,
      index: true,
    },
    deliveryEmail: {
      type: String,
      default: '',
      lowercase: true,
      trim: true,
      index: true,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: false,
    },
    orderCode: {
      type: String,
      default: '',
      index: true,
    },
    type: {
      type: String,
      enum: ['credit', 'debit'],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    commissionRate: {
      type: Number,
      default: 0,
    },
    commissionAmount: {
      type: Number,
      default: 0,
    },
    vendorShareAmount: {
      type: Number,
      default: 0,
    },
    category: {
      type: String,
      enum: [
        'order_credit',
        'tip_credit',
        'platform_commission',
        'commission_debit',
        'refund_credit',
        'refund_debit',
        'commission_reversal',
        'checkout_debit',
        'withdrawal_debit',
        'adjustment',
      ],
      default: 'adjustment',
    },
    proofReceipt: {
      type: String,
      default: '',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

walletTransactionSchema.index({ ownerRole: 1, user: 1, createdAt: -1 });
walletTransactionSchema.index({ ownerRole: 1, vendor: 1, createdAt: -1 });
walletTransactionSchema.index({ ownerRole: 1, deliveryPartner: 1, createdAt: -1 });

module.exports = mongoose.model('WalletTransaction', walletTransactionSchema);
