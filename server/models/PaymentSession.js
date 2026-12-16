const mongoose = require('mongoose');

const paymentSessionSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, unique: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false },
    amountPaise: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: { type: String, enum: ['pending', 'paid', 'failed'], default: 'pending' },
    razorpayPaymentId: { type: String, default: '' },
    razorpaySignature: { type: String, default: '' },
    paidAt: { type: Date, default: null },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 2 * 60 * 60 * 1000), index: { expires: 0 } }
  },
  { timestamps: true }
);

module.exports = mongoose.model('PaymentSession', paymentSessionSchema);
