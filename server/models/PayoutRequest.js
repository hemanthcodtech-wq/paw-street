const mongoose = require('mongoose');

const payoutRequestSchema = new mongoose.Schema({
  ownerRole: { type: String, enum: ['vendor', 'delivery'], default: 'vendor', index: true },
  deliveryPartner: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryPartner', required: false, index: true },
  storeName: { type: String, default: '' },
  vendorEmail: { type: String, default: '', lowercase: true, trim: true },
  vendorName: { type: String, default: '' },
  amount: { type: Number, required: true },
  method: { type: String, enum: ['upi', 'qr', 'bank'], required: true },
  upiId: { type: String, default: '' },
  qrImage: { type: String, default: '' },
  bankDetails: {
    accountHolder: { type: String, default: '' },
    bankName: { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    ifscCode: { type: String, default: '' }
  },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  proofReceipt: { type: String, default: '' },
  adminNote: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('PayoutRequest', payoutRequestSchema);
