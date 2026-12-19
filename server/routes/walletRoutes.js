const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Vendor = require('../models/Vendor');
const PlatformCMS = require('../models/PlatformCMS');
const WalletTransaction = require('../models/WalletTransaction');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const {
  computeVendorWalletData,
  computeAdminWalletData,
  resolveDeliveryPartnerForUser,
  computeDeliveryWalletData,
} = require('../utils/walletHelpers');

const isObjId = (id) => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id);

// @route   GET /api/wallets/user
// @desc    Get logged-in customer wallet balance and transaction history
router.get('/user', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('walletBalance name email').lean();
    const transactions = await WalletTransaction.find({
      ownerRole: 'customer',
      user: req.user._id,
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({
      success: true,
      walletBalance: Number(user?.walletBalance || 0),
      transactions,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/wallets/vendor
// @desc    Get logged-in vendor's wallet summary, remaining balance & transactions
router.get('/vendor', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const email = String(req.user?.email || '').toLowerCase().trim();
    const orQ = [];
    if (req.user?._id && isObjId(String(req.user._id))) {
      orQ.push({ user: req.user._id }, { owner: req.user._id });
    }
    if (email) orQ.push({ email });
    const vendor = orQ.length ? await Vendor.findOne({ $or: orQ }) : null;
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor profile not found.' });
    }
    const wallet = await computeVendorWalletData(vendor);
    res.json({ success: true, ...wallet });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/wallets/delivery
// @desc    Get logged-in Delivery Captain's tip wallet summary, withdrawable balance & transactions
router.get('/delivery', protect, authorizeRoles('delivery', 'admin'), async (req, res) => {
  try {
    const rider = await resolveDeliveryPartnerForUser(req.user);
    if (!rider) {
      return res.json({
        success: true,
        availableBalance: 0,
        withdrawableBalance: 0,
        totalTipsCredited: 0,
        withdrawnAmount: 0,
        pendingWithdrawals: 0,
        totalTipsOrdersCount: 0,
        transactions: [],
        payouts: [],
      });
    }
    const wallet = await computeDeliveryWalletData(rider);
    res.json({
      success: true,
      riderName: rider.name || req.user.name || 'Delivery Captain',
      riderEmail: rider.email || req.user.email || '',
      ...wallet,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/wallets/admin
// @desc    Get Admin Wallet summary, per-vendor breakdown & transactions
router.get('/admin', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const data = await computeAdminWalletData();
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/wallets/admin/commission/:vendorId
// @desc    Admin sets commission rate for a specific vendor or all vendors ('all')
router.put('/admin/commission/:vendorId', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const rate = Number(req.body?.commissionRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 80) {
      return res.status(400).json({ success: false, message: 'Commission rate must be between 0 and 80%' });
    }
    if (req.params.vendorId === 'all') {
      await Promise.all([
        Vendor.updateMany({}, { $set: { commissionRate: rate } }),
        PlatformCMS.findOneAndUpdate(
          { key: 'main' },
          { $set: { globalCommissionRate: rate } },
          { upsert: true, new: true }
        ),
      ]);
      return res.json({ success: true, message: `Platform commission updated to ${rate}% for all vendors.`, commissionRate: rate });
    }
    if (!isObjId(req.params.vendorId)) {
      return res.status(400).json({ success: false, message: 'Invalid vendor ID.' });
    }
    const updated = await Vendor.findByIdAndUpdate(req.params.vendorId, { $set: { commissionRate: rate } }, { new: true });
    if (!updated) return res.status(404).json({ success: false, message: 'Vendor not found.' });
    res.json({ success: true, message: `Commission for ${updated.storeName} set to ${rate}%.`, vendor: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
