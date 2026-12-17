const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const mongoose = require('mongoose');
const razorpayInstance = require('../config/razorpay');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const VendorSubscription = require('../models/VendorSubscription');
const Vendor = require('../models/Vendor');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { dispatchNotification } = require('../utils/notify');
const { setRazorpayCheckoutHeaders } = require('../utils/razorpayCsp');
const {
  parseCalendarDateBoundary,
  calculateSubscriptionEndDate,
  syncExpiredPetSaleSubscriptions,
  getActivePetSaleSubscription
} = require('../utils/subscriptionHelpers');

const isMongoObjectId = (id) => typeof id === 'string' && /^[a-f\d]{24}$/i.test(String(id));

const resolveVendorForUser = async (user) => {
  if (!user) return null;
  let vendor = await Vendor.findOne({ $or: [{ owner: user._id }, { user: user._id }] });
  if (!vendor && user.email) {
    vendor = await Vendor.findOne({ email: new RegExp(`^${String(user.email).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
  }
  return vendor;
};

// =========================================================
// PUBLIC / VENDOR SUBSCRIPTION PLANS & STATUS
// =========================================================

// @route   GET /api/subscriptions/plans
// @desc    Get all active Admin-configured Pet-for-Sale subscription plans
router.get('/plans', async (req, res) => {
  try {
    const plans = await SubscriptionPlan.find({ isActive: true }).sort({ price: 1, durationUnit: 1, durationValue: 1 });
    res.json({ success: true, count: plans.length, plans });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/subscriptions/my-status
// @desc    Check current authenticated vendor's Pet-for-Sale subscription validity
router.get('/my-status', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = req.query.vendorId && req.user.role === 'admin'
      ? await Vendor.findById(req.query.vendorId)
      : await resolveVendorForUser(req.user);

    const plans = await SubscriptionPlan.find({ isActive: true }).sort({ price: 1, durationUnit: 1, durationValue: 1 });

    if (!vendor) {
      return res.json({
        success: true,
        hasActiveSubscription: false,
        subscription: null,
        latestSubscription: null,
        daysRemaining: 0,
        hoursRemaining: 0,
        plans
      });
    }

    const activeSub = await getActivePetSaleSubscription(vendor._id);
    const latestSub = activeSub || await VendorSubscription.findOne({ vendor: vendor._id, subscriptionType: 'pet_sale' }).sort({ endDate: -1 });

    const now = Date.now();
    const msLeft = activeSub ? Math.max(0, new Date(activeSub.endDate).getTime() - now) : 0;

    res.json({
      success: true,
      vendorId: vendor._id.toString(),
      hasActiveSubscription: Boolean(activeSub),
      subscription: activeSub,
      latestSubscription: latestSub,
      daysRemaining: Math.ceil(msLeft / (1000 * 60 * 60 * 24)),
      hoursRemaining: Math.ceil(msLeft / (1000 * 60 * 60)),
      plans
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/subscriptions/create-order
// @desc    Create Razorpay order for chosen Pet-for-Sale subscription plan
router.post('/create-order', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const { planId } = req.body;
    const vendor = await resolveVendorForUser(req.user);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor store profile not found.' });
    }
    if (!isMongoObjectId(planId)) {
      return res.status(400).json({ success: false, message: 'Please select a valid subscription plan.' });
    }
    const plan = await SubscriptionPlan.findById(planId);
    if (!plan || !plan.isActive) {
      return res.status(404).json({ success: false, message: 'Subscription plan is not available.' });
    }

    const keyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
    const isLiveKey = keyId.startsWith('rzp_live_');
    const amountPaise = Math.max(0, Math.round(Number(plan.price) * 100));

    if (amountPaise === 0) {
      return res.json({
        success: true,
        keyId,
        key: keyId,
        isFreePlan: true,
        isSimulated: true,
        plan,
        order: {
          id: `order_free_${Date.now()}`,
          amount: 0,
          currency: 'INR',
          receipt: `sub_${vendor._id.toString().slice(-6)}_${Date.now()}`
        }
      });
    }

    if (razorpayInstance && keyId) {
      try {
        const order = await razorpayInstance.orders.create({
          amount: amountPaise,
          currency: 'INR',
          receipt: `sub_${vendor._id.toString().slice(-6)}_${Date.now()}`,
          notes: {
            platform: 'PAW NEAR Pet-for-Sale Subscription',
            vendorId: vendor._id.toString(),
            planId: plan._id.toString(),
            planName: plan.name
          }
        });
        return res.json({ success: true, keyId, key: keyId, order, plan, isSimulated: false });
      } catch (rzpErr) {
        console.error('❌ Razorpay subscription order error:', rzpErr?.error?.description || rzpErr.message);
        if (isLiveKey || process.env.NODE_ENV === 'production') {
          return res.status(502).json({
            success: false,
            message: rzpErr?.error?.description || 'Unable to reach Razorpay live payment gateway.'
          });
        }
      }
    }

    if (isLiveKey || process.env.NODE_ENV === 'production') {
      return res.status(500).json({
        success: false,
        message: 'Razorpay live keys are missing on the server.'
      });
    }

    return res.json({
      success: true,
      keyId,
      key: keyId,
      isSimulated: true,
      plan,
      order: {
        id: `order_sim_sub_${Date.now()}`,
        amount: amountPaise,
        currency: 'INR',
        receipt: `sub_${vendor._id.toString().slice(-6)}_${Date.now()}`
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/subscriptions/verify-and-activate
// @desc    Verify Razorpay payment & immediately activate vendor Pet-for-Sale subscription
router.post('/verify-and-activate', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const { planId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
    const vendor = await resolveVendorForUser(req.user);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor store profile not found.' });
    }
    if (!isMongoObjectId(planId)) {
      return res.status(400).json({ success: false, message: 'Invalid planId.' });
    }
    const plan = await SubscriptionPlan.findById(planId);
    if (!plan) {
      return res.status(404).json({ success: false, message: 'Subscription plan not found.' });
    }

    const secret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
    const isLiveKey = String(process.env.RAZORPAY_KEY_ID || '').trim().startsWith('rzp_live_');
    const isFree = Number(plan.price) === 0 || String(razorpayOrderId || '').startsWith('order_free_');
    const isSim = !isLiveKey && process.env.NODE_ENV === 'development' && String(razorpayOrderId || '').startsWith('order_sim_');

    if (!isFree && !isSim) {
      if (!secret) {
        return res.status(500).json({ success: false, message: 'Razorpay secret key is not configured.' });
      }
      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        return res.status(400).json({ success: false, message: 'Incomplete Razorpay payment verification data.' });
      }
      const expected = crypto
        .createHmac('sha256', secret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest('hex');
      if (expected !== razorpaySignature) {
        return res.status(400).json({ success: false, message: 'Payment signature verification failed.' });
      }
    }

    const now = new Date();
    const startDate = now;
    const endDate = calculateSubscriptionEndDate(
      startDate,
      plan.durationValue,
      plan.durationUnit,
      null
    );

    if (endDate <= startDate) {
      return res.status(400).json({ success: false, message: 'Calculated subscription end date is in the past.' });
    }

    // Retire previous active pet_sale subscriptions cleanly
    await VendorSubscription.updateMany(
      { vendor: vendor._id, subscriptionType: 'pet_sale', status: 'active' },
      { $set: { status: 'expired' } }
    );

    const subscription = await VendorSubscription.create({
      vendor: vendor._id,
      storeName: vendor.storeName || 'My Pet Store',
      planId: plan._id.toString(),
      planRef: plan._id,
      planName: plan.name,
      price: Number(plan.price) || 0,
      interval: plan.durationUnit === 'days' ? 'days' : 'months',
      durationValue: plan.durationValue,
      durationUnit: plan.durationUnit === 'days' ? 'days' : 'months',
      subscriptionType: 'pet_sale',
      features: Array.isArray(plan.features) ? plan.features : [],
      startDate,
      endDate,
      status: 'active',
      manuallySetByAdmin: false,
      paymentDetails: {
        razorpayOrderId: razorpayOrderId || `sub_ord_${Date.now()}`,
        razorpayPaymentId: razorpayPaymentId || `pay_${Date.now()}`,
        razorpaySignature: razorpaySignature || 'verified',
        amountPaid: Number(plan.price) || 0,
        paidAt: now
      }
    });

    const io = req.app.get('io');
    const endLabel = endDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    dispatchNotification({
      io,
      recipientUserId: vendor.user || vendor.owner || req.user?._id || null,
      recipientEmail: vendor.email || req.user?.email || '',
      recipientRole: 'vendor',
      vendorId: vendor._id,
      title: 'Pet-for-Sale Subscription Activated!',
      body: `Your "${plan.name}" plan (₹${Number(plan.price) || 0}) is active until ${endLabel}. You can now add & list Pets for Sale.`,
      type: 'subscription_activated',
    }).catch(() => {});

    res.status(201).json({
      success: true,
      message: `Subscription "${plan.name}" activated until ${endLabel}!`,
      subscription
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/subscriptions/checkout-page
// @desc    Hosted Razorpay checkout bridge page for Partner Mobile App (expo-web-browser)
router.get('/checkout-page', (req, res) => {
  const { orderId = '', keyId = '', amount = '0', planId = '', planName = 'Pet-for-Sale Plan', token = '', storeName = 'Paw Near Partner', email = '', phone = '', returnUrl = '' } = req.query;
  const esc = (s) => String(s || '').replace(/[<>"'`\\]/g, '');
  const resolvedKey = String(keyId || process.env.RAZORPAY_KEY_ID || '').trim();
  setRazorpayCheckoutHeaders(res);
  res.send(`<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Paw Near Partner - Pet-for-Sale Subscription</title>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #FFFDF7; margin: 0; padding: 24px; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { background: #fff; border: 1px solid #FDE68A; border-radius: 20px; padding: 24px; max-width: 400px; width: 100%; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,0.06); }
    .btn { background: #F59E0B; color: #0F172A; font-weight: 800; border: none; padding: 14px 20px; border-radius: 12px; width: 100%; font-size: 15px; cursor: pointer; margin-top: 16px; }
    .ok { color: #059669; font-weight: 800; }
    .err { color: #DC2626; font-weight: 700; }
  </style>
</head>
<body>
  <div class="card">
    <h2 style="margin:0 0 6px;color:#0F172A;">Pet-for-Sale Subscription</h2>
    <p style="margin:0 0 16px;color:#475569;font-size:14px;">${esc(planName)} · ₹${Math.round(Number(amount) / 100)}</p>
    <div id="status" style="font-size:14px;color:#64748B;">Opening Razorpay Checkout...</div>
    <button id="payBtn" type="button" class="btn">Pay ₹${Math.round(Number(amount) / 100)} with Razorpay</button>
  </div>
  <script>
    const payloadToken = ${JSON.stringify(String(token || ''))};
    const resolvedKey = ${JSON.stringify(resolvedKey)};
    const planId = ${JSON.stringify(String(planId || ''))};
    const returnUrl = ${JSON.stringify(String(returnUrl || ''))};
    async function activateSub(rzpResp) {
      document.getElementById('status').innerText = 'Verifying payment & activating subscription...';
      const r = await fetch('/api/subscriptions/verify-and-activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + payloadToken },
        body: JSON.stringify({
          planId: planId,
          razorpayOrderId: rzpResp.razorpay_order_id,
          razorpayPaymentId: rzpResp.razorpay_payment_id,
          razorpaySignature: rzpResp.razorpay_signature
        })
      });
      const d = await r.json();
      if (d && d.success) {
        document.getElementById('status').innerHTML = '<span class="ok">✅ Subscription Activated! Returning to Paws Near Partner...</span>';
        document.getElementById('payBtn').style.display = 'none';
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            status: 'paid',
            subscription: d.subscription || null,
            razorpayOrderId: rzpResp.razorpay_order_id,
            razorpayPaymentId: rzpResp.razorpay_payment_id,
            razorpaySignature: rzpResp.razorpay_signature
          }));
        } else if (returnUrl) {
          setTimeout(() => { window.location.href = returnUrl; }, 500);
        }
      } else {
        document.getElementById('status').innerHTML = '<span class="err">' + ((d && d.message) || 'Activation failed') + '</span>';
      }
    }
    function openPay() {
      if (!resolvedKey) {
        document.getElementById('status').innerHTML = '<span class="err">Razorpay key is not configured on the server.</span>';
        return;
      }
      if (typeof Razorpay === 'undefined') {
        document.getElementById('status').innerHTML = '<span class="err">Failed to load Razorpay SDK. Check connection and tap Pay again.</span>';
        return;
      }
      try {
        const rzp = new Razorpay({
          key: resolvedKey,
          amount: ${Math.round(Number(amount) || 0)},
          currency: 'INR',
          name: 'PAWS NEAR Pet Care',
          description: ${JSON.stringify(String(planName || 'Pet-for-Sale Subscription'))},
          order_id: ${JSON.stringify(String(orderId || ''))},
          prefill: {
            name: ${JSON.stringify(String(storeName || 'Partner'))},
            email: ${JSON.stringify(String(email || ''))},
            contact: ${JSON.stringify(String(phone || ''))}
          },
          theme: { color: '#F59E0B' },
          handler: activateSub,
          modal: {
            ondismiss: function() {
              document.getElementById('status').innerText = 'Payment cancelled. Tap below to retry.';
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

// =========================================================
// ADMIN CRUD FOR PLANS & MANUAL VENDOR SUBSCRIPTIONS
// =========================================================

// @route   GET /api/subscriptions/admin/plans
router.get('/admin/plans', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const plans = await SubscriptionPlan.find().sort({ price: 1, createdAt: -1 });
    res.json({ success: true, plans });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/subscriptions/admin/plans
router.post('/admin/plans', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const {
      name,
      description,
      price,
      durationValue,
      durationUnit,
      validityMode,
      manualStartDate,
      manualEndDate,
      features,
      isActive
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Plan name is required.' });
    }

    const plan = await SubscriptionPlan.create({
      name: String(name).trim(),
      description: String(description || '').trim(),
      price: Math.max(0, Number(price) || 0),
      durationValue: Math.max(1, Math.floor(Number(durationValue) || 1)),
      durationUnit: durationUnit === 'days' ? 'days' : 'months',
      validityMode: 'duration',
      manualStartDate: null,
      manualEndDate: null,
      planCategory: 'pet_sale',
      features: Array.isArray(features) ? features.filter(Boolean) : [],
      isActive: isActive !== false
    });

    res.status(201).json({ success: true, message: 'Subscription plan created!', plan });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/subscriptions/admin/plans/:id
router.put('/admin/plans/:id', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const plan = await SubscriptionPlan.findById(req.params.id);
    if (!plan) {
      return res.status(404).json({ success: false, message: 'Subscription plan not found.' });
    }

    const {
      name,
      description,
      price,
      durationValue,
      durationUnit,
      validityMode,
      manualStartDate,
      manualEndDate,
      features,
      isActive
    } = req.body;

    if (name !== undefined) plan.name = String(name).trim();
    if (description !== undefined) plan.description = String(description || '').trim();
    if (price !== undefined) plan.price = Math.max(0, Number(price) || 0);
    if (durationValue !== undefined) plan.durationValue = Math.max(1, Math.floor(Number(durationValue) || 1));
    if (durationUnit !== undefined) plan.durationUnit = durationUnit === 'days' ? 'days' : 'months';
    plan.validityMode = 'duration';
    plan.manualStartDate = null;
    plan.manualEndDate = null;
    if (Array.isArray(features)) plan.features = features.filter(Boolean);
    if (isActive !== undefined) plan.isActive = Boolean(isActive);

    await plan.save();
    res.json({ success: true, message: 'Subscription plan updated!', plan });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/subscriptions/admin/plans/:id
router.delete('/admin/plans/:id', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const deleted = await SubscriptionPlan.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Subscription plan not found.' });
    }
    res.json({ success: true, message: 'Subscription plan deleted!' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/subscriptions/admin/vendor-subscriptions
router.get('/admin/vendor-subscriptions', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    await syncExpiredPetSaleSubscriptions(null);
    const subscriptions = await VendorSubscription.find({ subscriptionType: 'pet_sale' })
      .populate('vendor', 'storeName email phone status')
      .sort({ createdAt: -1 });
    const vendors = await Vendor.find({ status: 'approved' }).select('storeName email phone').sort({ storeName: 1 });
    res.json({ success: true, subscriptions, vendors });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/subscriptions/admin/assign
// @desc    Admin manually assigns / overrides Pet-for-Sale subscription dates for a vendor
router.post('/admin/assign', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const { vendorId, planId, planName, price, startDate, endDate, durationValue, durationUnit } = req.body;
    if (!isMongoObjectId(vendorId)) {
      return res.status(400).json({ success: false, message: 'Please select a valid vendor.' });
    }
    const vendor = await Vendor.findById(vendorId);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    let plan = null;
    if (planId && isMongoObjectId(planId)) {
      plan = await SubscriptionPlan.findById(planId);
    }

    const start = parseCalendarDateBoundary(startDate, false) || new Date();
    const resolvedUnit = endDate ? 'manual' : (durationUnit || plan?.durationUnit || 'months');
    const resolvedVal = Math.max(1, Math.floor(Number(durationValue || plan?.durationValue) || 1));
    const end = calculateSubscriptionEndDate(start, resolvedVal, resolvedUnit, endDate || null);

    await VendorSubscription.updateMany(
      { vendor: vendor._id, subscriptionType: 'pet_sale', status: 'active' },
      { $set: { status: 'expired' } }
    );

    const now = new Date();
    const subStatus = end > now ? 'active' : 'expired';
    const sub = await VendorSubscription.create({
      vendor: vendor._id,
      storeName: vendor.storeName || 'Pet Store',
      planId: plan ? plan._id.toString() : `admin_manual_${Date.now()}`,
      planRef: plan ? plan._id : null,
      planName: String(planName || plan?.name || 'Admin Assigned Pet-Sale Plan').trim(),
      price: price !== undefined && price !== '' ? Math.max(0, Number(price) || 0) : (plan?.price || 0),
      interval: resolvedUnit,
      durationValue: resolvedVal,
      durationUnit: resolvedUnit,
      subscriptionType: 'pet_sale',
      startDate: start,
      endDate: end,
      status: subStatus,
      manuallySetByAdmin: true,
      paymentDetails: {
        razorpayOrderId: `admin_grant_${Date.now()}`,
        razorpayPaymentId: `admin_${Date.now()}`,
        amountPaid: price !== undefined && price !== '' ? Math.max(0, Number(price) || 0) : (plan?.price || 0),
        paidAt: now
      }
    });

    if (subStatus === 'active') {
      const io = req.app.get('io');
      const endLabel = end.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      dispatchNotification({
        io,
        recipientUserId: vendor.user || vendor.owner || null,
        recipientEmail: vendor.email || '',
        recipientRole: 'vendor',
        vendorId: vendor._id,
        title: 'Pet-for-Sale Subscription Activated!',
        body: `Your "${sub.planName}" plan is active until ${endLabel}. You can now add & list Pets for Sale.`,
        type: 'subscription_activated',
      }).catch(() => {});
    }

    res.status(201).json({ success: true, message: `Subscription granted to ${vendor.storeName}!`, subscription: sub });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/subscriptions/admin/vendor-subscriptions/:id
router.put('/admin/vendor-subscriptions/:id', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const sub = await VendorSubscription.findById(req.params.id);
    if (!sub) {
      return res.status(404).json({ success: false, message: 'Vendor subscription record not found.' });
    }
    const { startDate, endDate, status, planName, price } = req.body;
    if (startDate) {
      const parsedStart = parseCalendarDateBoundary(startDate, false);
      if (parsedStart) sub.startDate = parsedStart;
    }
    if (endDate) {
      const parsedEnd = parseCalendarDateBoundary(endDate, true);
      if (parsedEnd) {
        sub.endDate = parsedEnd;
        sub.durationUnit = 'manual';
      }
    }
    if (planName !== undefined) sub.planName = String(planName).trim();
    if (price !== undefined) sub.price = Math.max(0, Number(price) || 0);
    if (status && ['active', 'expired', 'cancelled'].includes(status)) {
      sub.status = status;
    } else if (endDate) {
      sub.status = new Date(sub.endDate) > new Date() ? 'active' : 'expired';
    }
    sub.manuallySetByAdmin = true;
    await sub.save();
    res.json({ success: true, message: 'Vendor subscription updated!', subscription: sub });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/subscriptions/admin/vendor-subscriptions/:id
router.delete('/admin/vendor-subscriptions/:id', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const deleted = await VendorSubscription.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Vendor subscription not found.' });
    }
    res.json({ success: true, message: 'Vendor subscription removed!' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Legacy compatibility endpoint
router.get('/current', async (req, res) => {
  try {
    const vendorId = req.query.vendorId;
    if (!vendorId) return res.json({ success: true, subscription: null });
    const active = await getActivePetSaleSubscription(vendorId);
    res.json({ success: true, subscription: active });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
