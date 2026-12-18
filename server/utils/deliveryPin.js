const User = require('../models/User');

const isValidFourDigitPin = (val) => typeof val === 'string' && /^\d{4}$/.test(val.trim());

async function generateUniqueFourDigitPin() {
  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = Math.floor(1000 + Math.random() * 9000).toString();
    const exists = await User.exists({ deliveryOtp: candidate }).catch(() => false);
    if (!exists) return candidate;
  }
  return Math.floor(1000 + Math.random() * 9000).toString();
}

/**
 * Ensures a User document has a permanent, unique 4-digit delivery PIN (Rapido-style)
 * reused across all orders for the lifetime of that account.
 */
async function ensureUserDeliveryOtp(userDoc) {
  if (!userDoc) {
    return Math.floor(1000 + Math.random() * 9000).toString();
  }
  if (isValidFourDigitPin(userDoc.deliveryOtp)) {
    return userDoc.deliveryOtp.trim();
  }
  const candidate = await generateUniqueFourDigitPin();
  if (userDoc._id) {
    const updated = await User.findOneAndUpdate(
      {
        _id: userDoc._id,
        $or: [
          { deliveryOtp: '' },
          { deliveryOtp: { $exists: false } },
          { deliveryOtp: null },
        ],
      },
      { $set: { deliveryOtp: candidate } },
      { new: true }
    )
      .select('deliveryOtp')
      .lean()
      .catch(() => null);

    const finalPin = isValidFourDigitPin(updated?.deliveryOtp) ? updated.deliveryOtp.trim() : candidate;
    userDoc.deliveryOtp = finalPin;
    return finalPin;
  }
  userDoc.deliveryOtp = candidate;
  return candidate;
}

/**
 * Resolves a customer's permanent 4-digit delivery PIN by userId or email,
 * assigning and persisting one if they do not have one yet.
 */
async function getOrAssignUserDeliveryOtp({ userId = null, email = '' } = {}) {
  let userDoc = null;
  if (userId) {
    userDoc = await User.findById(userId).select('deliveryOtp email').catch(() => null);
  }
  if (!userDoc && email) {
    userDoc = await User.findOne({ email: String(email).trim().toLowerCase() })
      .select('deliveryOtp email')
      .catch(() => null);
  }
  return ensureUserDeliveryOtp(userDoc);
}

module.exports = {
  ensureUserDeliveryOtp,
  getOrAssignUserDeliveryOtp,
};
