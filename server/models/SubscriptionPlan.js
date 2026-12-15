const mongoose = require('mongoose');

const subscriptionPlanSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Plan name is required'],
    trim: true
  },
  description: {
    type: String,
    default: '',
    trim: true
  },
  price: {
    type: Number,
    required: [true, 'Plan price is required'],
    min: 0
  },
  durationValue: {
    type: Number,
    default: 1,
    min: 1
  },
  durationUnit: {
    type: String,
    enum: ['days', 'months'],
    default: 'months'
  },
  // 'duration' calculates calendar endDate from payment date; 'fixed_dates' uses Admin-selected From/End dates
  validityMode: {
    type: String,
    enum: ['duration', 'fixed_dates'],
    default: 'duration'
  },
  manualStartDate: {
    type: Date,
    default: null
  },
  manualEndDate: {
    type: Date,
    default: null
  },
  planCategory: {
    type: String,
    enum: ['pet_sale'],
    default: 'pet_sale'
  },
  features: [{
    type: String
  }],
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('SubscriptionPlan', subscriptionPlanSchema);
