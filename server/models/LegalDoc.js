const mongoose = require('mongoose');

const legalPointSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  order: { type: Number, default: 0 }
}, { _id: true });

const legalDocSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['terms', 'privacy', 'refund', 'vendor_terms', 'vendor_privacy', 'vendor_refund'],
    required: true,
    unique: true
  },
  points: [legalPointSchema]
}, { timestamps: true });

module.exports = mongoose.model('LegalDoc', legalDocSchema);
