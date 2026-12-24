const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Notification = require('../models/Notification');
const Vendor = require('../models/Vendor');
const DeliveryPartner = require('../models/DeliveryPartner');
const { protect } = require('../middleware/authMiddleware');

const isObjId = (v) => Boolean(v && mongoose.Types.ObjectId.isValid(String(v)));

async function buildRecipientFilter(req) {
  const userId = req.user?._id;
  const email = req.user?.email ? String(req.user.email).toLowerCase().trim() : '';
  const role = String(req.query.role || req.user?.role || '').toLowerCase();

  if (role === 'admin' || req.user?.role === 'admin') {
    return { recipientRole: 'admin' };
  }

  const orConds = [];
  if (isObjId(userId)) {
    orConds.push({ recipientUser: userId });
  }
  if (email) {
    orConds.push({ recipientEmail: email });
  }

  if (role === 'vendor' || req.user?.role === 'vendor') {
    const vQuery = [];
    if (isObjId(userId)) {
      vQuery.push({ user: userId }, { owner: userId });
    }
    if (email) {
      vQuery.push({ email });
    }
    if (vQuery.length > 0) {
      const vendor = await Vendor.findOne({ $or: vQuery }).select('_id').lean().catch(() => null);
      if (vendor?._id) {
        orConds.push({ vendorId: vendor._id, recipientRole: 'vendor' });
      }
    }
  }

  if (role === 'delivery' || req.user?.role === 'delivery') {
    const dQuery = [];
    if (isObjId(userId)) dQuery.push({ user: userId }, { _id: userId });
    if (email) dQuery.push({ email });
    if (dQuery.length > 0) {
      const rider = await DeliveryPartner.findOne({ $or: dQuery })
        .select('_id user email')
        .lean()
        .catch(() => null);
      if (rider?._id) orConds.push({ recipientUser: rider._id });
      if (rider?.user && isObjId(rider.user)) orConds.push({ recipientUser: rider.user });
      if (rider?.email) orConds.push({ recipientEmail: String(rider.email).toLowerCase().trim() });
    }
  }

  if (orConds.length === 0) return null;

  const filter = { $or: orConds };
  if (role && ['customer', 'vendor', 'delivery', 'admin'].includes(role)) {
    filter.recipientRole = role;
  }
  return filter;
}

// @route   GET /api/notifications
// @desc    Fetch current user's notifications
router.get('/', protect, async (req, res) => {
  try {
    const filter = await buildRecipientFilter(req);
    if (!filter) {
      return res.json({ success: true, unreadCount: 0, notifications: [] });
    }
    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    const unreadCount = notifications.reduce((sum, n) => sum + (n.read ? 0 : 1), 0);
    res.json({ success: true, unreadCount, notifications });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/notifications/read-all
// @desc    Mark all notifications as read for current user
router.put('/read-all', protect, async (req, res) => {
  try {
    const filter = await buildRecipientFilter(req);
    if (!filter) {
      return res.json({ success: true });
    }
    await Notification.updateMany({ ...filter, read: false }, { $set: { read: true } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/notifications/:id/read
// @desc    Mark a single notification as read
router.put('/:id/read', protect, async (req, res) => {
  try {
    const filter = await buildRecipientFilter(req);
    if (!filter || !isObjId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid notification request' });
    }
    await Notification.updateOne({ _id: req.params.id, ...filter }, { $set: { read: true } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/notifications/:id
// @desc    Delete a single notification for current user
router.delete('/:id', protect, async (req, res) => {
  try {
    const filter = await buildRecipientFilter(req);
    if (!filter || !isObjId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid notification delete request' });
    }
    await Notification.deleteOne({ _id: req.params.id, ...filter });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/notifications
// @desc    Clear all notifications for current user
router.delete('/', protect, async (req, res) => {
  try {
    const filter = await buildRecipientFilter(req);
    if (!filter) {
      return res.json({ success: true });
    }
    await Notification.deleteMany(filter);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
