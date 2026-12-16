const Razorpay = require('razorpay');

const keyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
const keySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();

let razorpayInstance = null;

if (keyId && keySecret) {
  try {
    razorpayInstance = new Razorpay({
      key_id: keyId,
      key_secret: keySecret
    });
  } catch (error) {
    console.warn('⚠️ Razorpay initialization warning:', error.message);
  }
} else {
  console.warn('⚠️ RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing in environment.');
}

module.exports = razorpayInstance;
