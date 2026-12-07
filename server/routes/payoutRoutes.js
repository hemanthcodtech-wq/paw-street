const express = require('express');
const router = express.Router();
const PayoutRequest = require('../models/PayoutRequest');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

// In-memory / configurable withdraw limits (persisted per server lifetime or env)
let withdrawLimits = { minAmount: 100, maxAmount: 50000 };

// GET /api/payouts/limits
router.get('/limits', (req, res) => {
  res.json({ success: true, limits: withdrawLimits });
});

// PUT /api/payouts/limits (Admin)
router.put('/limits', protect, authorizeRoles('admin'), (req, res) => {
  const { minAmount, maxAmount } = req.body;
  if (minAmount != null) withdrawLimits.minAmount = Number(minAmount);
  if (maxAmount != null) withdrawLimits.maxAmount = Number(maxAmount);
  res.json({ success: true, limits: withdrawLimits });
});

// POST /api/payouts/request (Vendor)
router.post('/request', protect, async (req, res) => {
  try {
    const { amount, method, upiId, qrImage, bankDetails, vendorName } = req.body;
    const amt = Number(amount);
    if (!amt || amt < withdrawLimits.minAmount || amt > withdrawLimits.maxAmount) {
      return res.status(400).json({
        success: false,
        message: `Withdrawal amount must be between ₹${withdrawLimits.minAmount} and ₹${withdrawLimits.maxAmount}.`
      });
    }
    const payout = await PayoutRequest.create({
      vendorEmail: req.user.email,
      vendorName: vendorName || req.user.name || 'Vendor',
      amount: amt,
      method: method || 'upi',
      upiId: upiId || '',
      qrImage: qrImage || '',
      bankDetails: bankDetails || {},
      status: 'pending'
    });
    res.json({ success: true, payout });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/payouts/my (Vendor)
router.get('/my', protect, async (req, res) => {
  try {
    const payouts = await PayoutRequest.find({ vendorEmail: req.user.email }).sort({ createdAt: -1 });
    res.json({ success: true, payouts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/payouts/admin (Admin)
router.get('/admin', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const payouts = await PayoutRequest.find({}).sort({ createdAt: -1 });
    res.json({ success: true, payouts, limits: withdrawLimits });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/payouts/:id/approve (Admin)
router.put('/:id/approve', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const { proofReceipt, adminNote } = req.body;
    const payout = await PayoutRequest.findByIdAndUpdate(
      req.params.id,
      { status: 'approved', proofReceipt: proofReceipt || '', adminNote: adminNote || 'Approved & Transferred' },
      { new: true }
    );
    if (!payout) return res.status(404).json({ success: false, message: 'Payout request not found' });
    res.json({ success: true, payout });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/payouts/:id/reject (Admin)
router.put('/:id/reject', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const { adminNote } = req.body;
    const payout = await PayoutRequest.findByIdAndUpdate(
      req.params.id,
      { status: 'rejected', adminNote: adminNote || 'Rejected by Admin' },
      { new: true }
    );
    if (!payout) return res.status(404).json({ success: false, message: 'Payout request not found' });
    res.json({ success: true, payout });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
