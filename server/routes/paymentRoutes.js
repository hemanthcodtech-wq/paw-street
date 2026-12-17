const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const razorpayInstance = require('../config/razorpay');
const Order = require('../models/Order');
const Vendor = require('../models/Vendor');
const DeliveryPartner = require('../models/DeliveryPartner');
const PaymentSession = require('../models/PaymentSession');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { setRazorpayCheckoutHeaders } = require('../utils/razorpayCsp');

const isMongoObjectId = (id) => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id);
const isLiveRazorpay = () => String(process.env.RAZORPAY_KEY_ID || '').trim().startsWith('rzp_live_');

// @route   POST /api/payments/razorpay/create-order
// @desc    Create Razorpay Order in INR currency
router.post('/razorpay/create-order', protect, async (req, res) => {
  try {
    const { amount, receipt, notes } = req.body;

    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid payment amount.' });
    }

    const options = {
      amount: Math.round(Number(amount) * 100), // in paise (e.g. ₹499 = 49900 paise)
      currency: 'INR',
      receipt: receipt || `rcpt_${Date.now()}`,
      notes: notes || { platform: 'PAW NEAR Pet Care' }
    };

    const keyId = String(process.env.RAZORPAY_KEY_ID || '').trim();

    if (razorpayInstance && keyId) {
      try {
        const order = await razorpayInstance.orders.create(options);
        await PaymentSession.findOneAndUpdate(
          { orderId: order.id },
          {
            orderId: order.id,
            user: req.user?._id || null,
            amountPaise: options.amount,
            currency: 'INR',
            status: 'pending'
          },
          { upsert: true, new: true }
        ).catch(() => {});

        return res.json({
          success: true,
          keyId,
          key: keyId,
          order
        });
      } catch (rzpErr) {
        console.error('❌ Razorpay order creation error:', rzpErr?.error?.description || rzpErr.message);
        if (isLiveRazorpay() || process.env.NODE_ENV === 'production') {
          return res.status(502).json({
            success: false,
            message: rzpErr?.error?.description || 'Unable to connect to Razorpay live gateway. Please try again.'
          });
        }
      }
    }

    if (isLiveRazorpay() || process.env.NODE_ENV === 'production') {
      return res.status(500).json({
        success: false,
        message: 'Razorpay payment gateway is not configured on the server.'
      });
    }

    // Dev-only fallback
    const simulatedOrder = {
      id: `order_sim_${Date.now()}`,
      entity: 'order',
      amount: options.amount,
      amount_paid: 0,
      amount_due: options.amount,
      currency: 'INR',
      receipt: options.receipt,
      status: 'created',
      attempts: 0
    };

    res.json({
      success: true,
      keyId,
      key: keyId,
      order: simulatedOrder,
      isSimulated: true
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/payments/razorpay/checkout-page
// @desc    Hosted Razorpay Standard Checkout page for User Mobile App (expo-web-browser)
router.get('/razorpay/checkout-page', (req, res) => {
  const {
    orderId = '',
    keyId = process.env.RAZORPAY_KEY_ID || '',
    amount = '0',
    description = 'PAWS NEAR Order Payment',
    name = 'Pet Parent',
    email = '',
    phone = '',
    returnUrl = 'pawnearuser://payment-done'
  } = req.query;

  const esc = (s) => String(s || '').replace(/[<>"'`\\]/g, '');
  const resolvedKey = String(keyId || process.env.RAZORPAY_KEY_ID || '').trim();
  const displayRupees = (Number(amount) / 100).toFixed(Number(amount) % 100 === 0 ? 0 : 2);

  setRazorpayCheckoutHeaders(res);
  res.send(`<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PAWS NEAR - Secure Razorpay Payment</title>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #FAF7F2; margin: 0; padding: 24px; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { background: #fff; border: 1px solid #FDE68A; border-radius: 20px; padding: 24px; max-width: 400px; width: 100%; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,0.06); }
    .btn { background: #FFB703; color: #0F172A; font-weight: 800; border: none; padding: 14px 20px; border-radius: 12px; width: 100%; font-size: 15px; cursor: pointer; margin-top: 16px; }
    .ok { color: #059669; font-weight: 800; }
    .err { color: #DC2626; font-weight: 700; }
  </style>
</head>
<body>
  <div class="card">
    <h2 style="margin:0 0 6px;color:#0F172A;">PAWS NEAR Secure Checkout</h2>
    <p style="margin:0 0 16px;color:#475569;font-size:14px;">${esc(description)} · ₹${esc(displayRupees)}</p>
    <div id="status" style="font-size:14px;color:#64748B;">Opening Razorpay Checkout...</div>
    <button id="payBtn" type="button" class="btn">Pay ₹${esc(displayRupees)} with Razorpay</button>
  </div>
  <script>
    const orderId = ${JSON.stringify(String(orderId || ''))};
    const resolvedKey = ${JSON.stringify(resolvedKey)};
    const returnUrl = ${JSON.stringify(String(returnUrl || 'pawnearuser://payment-done'))};
    async function verifyAndComplete(rzpResp) {
      document.getElementById('status').innerText = 'Verifying live payment...';
      try {
        const r = await fetch('/api/payments/razorpay/verify-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            razorpayOrderId: rzpResp.razorpay_order_id,
            razorpayPaymentId: rzpResp.razorpay_payment_id,
            razorpaySignature: rzpResp.razorpay_signature
          })
        });
        const d = await r.json();
        if (d && d.success) {
          document.getElementById('status').innerHTML = '<span class="ok">✅ Payment Verified! Returning to PAWS NEAR App...</span>';
          document.getElementById('payBtn').style.display = 'none';
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              status: 'paid',
              razorpayOrderId: rzpResp.razorpay_order_id,
              razorpayPaymentId: rzpResp.razorpay_payment_id,
              razorpaySignature: rzpResp.razorpay_signature
            }));
          } else if (returnUrl) {
            setTimeout(() => {
              const sep = returnUrl.includes('?') ? '&' : '?';
              window.location.href = returnUrl + sep + 'status=paid&orderId=' + encodeURIComponent(orderId);
            }, 400);
          }
        } else {
          document.getElementById('status').innerHTML = '<span class="err">' + ((d && d.message) || 'Payment verification failed') + '</span>';
        }
      } catch (e) {
        document.getElementById('status').innerHTML = '<span class="err">Network error verifying payment. Tap Close to re-check inside the app.</span>';
      }
    }
    function openPay() {
      if (!resolvedKey) {
        document.getElementById('status').innerHTML = '<span class="err">Razorpay key is not configured on the server.</span>';
        return;
      }
      if (typeof Razorpay === 'undefined') {
        document.getElementById('status').innerHTML = '<span class="err">Failed to load Razorpay SDK. Check internet and tap Pay again.</span>';
        return;
      }
      try {
        const rzp = new Razorpay({
          key: resolvedKey,
          amount: ${Math.round(Number(amount) || 0)},
          currency: 'INR',
          name: 'PAWS NEAR Pet Care',
          description: ${JSON.stringify(String(description || 'PAWS NEAR Payment'))},
          order_id: orderId,
          prefill: {
            name: ${JSON.stringify(String(name || 'Pet Parent'))},
            email: ${JSON.stringify(String(email || ''))},
            contact: ${JSON.stringify(String(phone || ''))}
          },
          theme: { color: '#FFB703' },
          handler: verifyAndComplete,
          modal: {
            ondismiss: function() {
              document.getElementById('status').innerText = 'Payment cancelled. Tap below to pay or close this window.';
              if (window.ReactNativeWebView) {
                window.ReactNativeWebView.postMessage(JSON.stringify({ status: 'dismissed' }));
              }
            }
          }
        });
        rzp.on('payment.failed', function(resp) {
          const msg = (resp && resp.error && resp.error.description) || 'Payment failed. Please retry.';
          document.getElementById('status').innerHTML = '<span class="err">' + msg + '</span>';
        });
        rzp.open();
      } catch (err) {
        document.getElementById('status').innerHTML = '<span class="err">' + ((err && err.message) || 'Could not launch Razorpay checkout.') + '</span>';
      }
    }
    var payBtnEl = document.getElementById('payBtn');
    if (payBtnEl) payBtnEl.addEventListener('click', openPay);
    if (document.readyState === 'complete') {
      openPay();
    } else {
      window.addEventListener('load', openPay);
    }
  </script>
</body>
</html>`);
});

// @route   POST /api/payments/razorpay/verify-session
// @desc    Verify HMAC SHA256 signature from hosted mobile checkout & mark PaymentSession paid
router.post('/razorpay/verify-session', async (req, res) => {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({ success: false, message: 'Missing Razorpay verification fields.' });
    }

    const secret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!secret) {
      return res.status(500).json({ success: false, message: 'Razorpay key secret missing on server.' });
    }

    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (expectedSignature !== razorpaySignature) {
      await PaymentSession.findOneAndUpdate(
        { orderId: razorpayOrderId },
        { status: 'failed' }
      ).catch(() => {});
      return res.status(400).json({ success: false, message: 'Payment signature verification failed.' });
    }

    await PaymentSession.findOneAndUpdate(
      { orderId: razorpayOrderId },
      {
        status: 'paid',
        razorpayPaymentId,
        razorpaySignature,
        paidAt: new Date()
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, message: 'Payment verified successfully!' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/payments/razorpay/session-status/:orderId
// @desc    App polls/reads verified payment status after closing hosted Razorpay checkout
router.get('/razorpay/session-status/:orderId', protect, async (req, res) => {
  try {
    const { orderId } = req.params;
    const session = await PaymentSession.findOne({ orderId }).lean();
    if (!session) {
      return res.json({ success: true, status: 'pending', razorpayOrderId: orderId });
    }
    res.json({
      success: true,
      status: session.status,
      razorpayOrderId: session.orderId,
      razorpayPaymentId: session.razorpayPaymentId || '',
      razorpaySignature: session.razorpaySignature || ''
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/payments/razorpay/verify-payment
// @desc    Verify Razorpay HMAC SHA256 Signature
router.post('/razorpay/verify-payment', protect, async (req, res) => {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature, localOrderId } = req.body;

    if (!razorpayOrderId || !razorpayPaymentId) {
      return res.status(400).json({ success: false, message: 'Missing Razorpay payment parameters.' });
    }

    const secret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!secret && isLiveRazorpay()) {
      return res.status(500).json({ success: false, message: 'Razorpay key secret missing on server.' });
    }

    const body = `${razorpayOrderId}|${razorpayPaymentId}`;
    const expectedSignature = crypto
      .createHmac('sha256', secret || 'dev_secret')
      .update(body.toString())
      .digest('hex');

    const allowDevSim = !isLiveRazorpay() && process.env.NODE_ENV === 'development';
    const isAuthentic =
      expectedSignature === razorpaySignature ||
      (allowDevSim && String(razorpayOrderId).startsWith('order_sim_'));

    if (isAuthentic) {
      await PaymentSession.findOneAndUpdate(
        { orderId: razorpayOrderId },
        { status: 'paid', razorpayPaymentId, razorpaySignature: razorpaySignature || 'verified', paidAt: new Date() },
        { upsert: true }
      ).catch(() => {});

      if (localOrderId) {
        const query = isMongoObjectId(localOrderId)
          ? { $or: [{ orderId: localOrderId }, { _id: localOrderId }] }
          : { orderId: localOrderId };
        await Order.findOneAndUpdate(
          query,
          {
            'payment.status': 'paid',
            'payment.razorpayOrderId': razorpayOrderId,
            'payment.razorpayPaymentId': razorpayPaymentId,
            'payment.razorpaySignature': razorpaySignature || 'verified',
            status: 'confirmed'
          }
        );
      }

      return res.json({
        success: true,
        message: 'Payment verified and captured successfully!',
        paymentId: razorpayPaymentId
      });
    } else {
      return res.status(400).json({
        success: false,
        message: 'Payment signature verification failed. Possible tampering.'
      });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/payments/cod/collect
// @desc    Record cash collection on delivery
router.post('/cod/collect', protect, authorizeRoles('delivery', 'admin'), async (req, res) => {
  try {
    const { orderId, amountCollected, paymentMethod = 'Cash' } = req.body;
    const numericAmount = Number(amountCollected);

    const query = isMongoObjectId(orderId)
      ? { $or: [{ orderId }, { _id: orderId }] }
      : { orderId };

    const order = await Order.findOne(query);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (order.payment?.method !== 'COD') return res.status(400).json({ success: false, message: 'This order is not COD.' });
    if (order.payment?.isCodCollected) return res.status(409).json({ success: false, message: 'COD payment is already collected.' });

    const expectedAmount = Number(order.pricing?.total || 0);
    if (!Number.isFinite(numericAmount) || Math.round(numericAmount * 100) !== Math.round(expectedAmount * 100)) {
      return res.status(400).json({ success: false, message: `Collect the exact order amount of ₹${expectedAmount}.` });
    }

    let collectionRider = null;
    if (req.user.role === 'delivery') {
      const rider = await DeliveryPartner.findOne({
        $or: [
          { user: req.user._id },
          { email: String(req.user.email || '').toLowerCase() }
        ]
      });
      const ownsOrder = rider && (
        (order.assignedRider && order.assignedRider.toString() === rider._id.toString()) ||
        (order.assignedDeliveryBoyId && order.assignedDeliveryBoyId === rider.vendorTeamMemberId) ||
        (order.riderPhone && order.riderPhone === rider.phone)
      );
      if (!ownsOrder) return res.status(403).json({ success: false, message: 'This order is not assigned to you.' });
      collectionRider = rider;
    }

    let vendor = null;
    const vendorId = order.vendor?.toString() || order.items?.find(item => item.vendorId)?.vendorId;
    if (vendorId && isMongoObjectId(vendorId)) vendor = await Vendor.findById(vendorId);
    const vendorGrossAmount = (order.items || [])
      .filter(item => !vendorId || !item.vendorId || item.vendorId.toString() === vendorId)
      .reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);
    const grossAmount = vendorGrossAmount || Number(order.pricing?.subtotal || 0);
    const commissionRate = vendorId
      ? Number(vendor?.commissionRate ?? order.settlement?.commissionRate ?? 12)
      : 0;
    const platformCommission = Math.round((grossAmount * commissionRate) / 100);
    const riderPayoutRate = 0.6;
    const riderPayoutAmount = Math.round(Number(order.pricing?.deliveryFee || 0) * riderPayoutRate);

    order.payment.isCodCollected = true;
    order.payment.status = 'paid';
    order.payment.codTenderedAmount = numericAmount;
    order.status = 'delivered';
    order.settlement = {
      ...(order.settlement?.toObject ? order.settlement.toObject() : order.settlement),
      vendorGrossAmount: grossAmount,
      platformCommission,
      vendorNetAmount: Math.max(0, grossAmount - platformCommission),
      commissionRate,
      riderPayoutAmount,
      riderPayoutRate
    };
    await order.save();
    if (collectionRider) {
      collectionRider.cashInHand = Number(collectionRider.cashInHand || 0) + numericAmount;
      await collectionRider.save();
    }

    res.json({
      success: true,
      message: `Cash of ₹${numericAmount} collected and recorded. Order marked Delivered!`,
      order
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
