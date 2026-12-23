const express = require('express');
const router = express.Router();
const PayoutRequest = require('../models/PayoutRequest');
const Vendor = require('../models/Vendor');
const DeliveryPartner = require('../models/DeliveryPartner');
const WalletTransaction = require('../models/WalletTransaction');
const Notification = require('../models/Notification');
const PlatformCMS = require('../models/PlatformCMS');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const {
  computeVendorWalletData,
  resolveDeliveryPartnerForUser,
  computeDeliveryWalletData,
} = require('../utils/walletHelpers');
const { dispatchNotification } = require('../utils/notify');

const DEFAULT_WITHDRAW_LIMITS = { minAmount: 100, deliveryMinAmount: 10, userMinAmount: 10 };

async function getPersistedWithdrawLimits() {
  const cms = await PlatformCMS.findOne().select('withdrawLimits').lean().catch(() => null);
  const stored = cms?.withdrawLimits || {};
  return {
    minAmount: stored.minAmount != null && Number.isFinite(Number(stored.minAmount)) ? Number(stored.minAmount) : DEFAULT_WITHDRAW_LIMITS.minAmount,
    deliveryMinAmount: stored.deliveryMinAmount != null && Number.isFinite(Number(stored.deliveryMinAmount)) ? Number(stored.deliveryMinAmount) : DEFAULT_WITHDRAW_LIMITS.deliveryMinAmount,
    userMinAmount: stored.userMinAmount != null && Number.isFinite(Number(stored.userMinAmount)) ? Number(stored.userMinAmount) : DEFAULT_WITHDRAW_LIMITS.userMinAmount,
  };
}

// GET /api/payouts/limits
router.get('/limits', async (req, res) => {
  const withdrawLimits = await getPersistedWithdrawLimits();
  res.json({
    success: true,
    limits: withdrawLimits,
    deliveryLimits: {
      minAmount: withdrawLimits.deliveryMinAmount,
    },
    userLimits: {
      minAmount: withdrawLimits.userMinAmount,
    },
  });
});

// PUT /api/payouts/limits (Admin)
router.put('/limits', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const { minAmount, deliveryMinAmount, userMinAmount } = req.body;
    let cms = await PlatformCMS.findOne();
    if (!cms) cms = new PlatformCMS();
    const current = cms.withdrawLimits || {};
    const next = {
      minAmount: minAmount != null && Number.isFinite(Number(minAmount)) ? Math.max(1, Number(minAmount)) : (Number(current.minAmount) || DEFAULT_WITHDRAW_LIMITS.minAmount),
      deliveryMinAmount: deliveryMinAmount != null && Number.isFinite(Number(deliveryMinAmount)) ? Math.max(1, Number(deliveryMinAmount)) : (Number(current.deliveryMinAmount) || DEFAULT_WITHDRAW_LIMITS.deliveryMinAmount),
      userMinAmount: userMinAmount != null && Number.isFinite(Number(userMinAmount)) ? Math.max(1, Number(userMinAmount)) : (Number(current.userMinAmount) || DEFAULT_WITHDRAW_LIMITS.userMinAmount),
    };
    cms.withdrawLimits = next;
    cms.markModified('withdrawLimits');
    await cms.save();
    res.json({ success: true, limits: next });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/payouts/request (Vendor OR Delivery Captain)
router.post('/request', protect, async (req, res) => {
  try {
    const { amount, method, upiId, qrImage, bankDetails, vendorName } = req.body;
    const amt = Number(amount);
    const isDelivery = req.user?.role === 'delivery';
    const withdrawLimits = await getPersistedWithdrawLimits();
    const minLimit = isDelivery ? withdrawLimits.deliveryMinAmount : withdrawLimits.minAmount;

    if (!amt || amt < minLimit) {
      return res.status(400).json({
        success: false,
        message: `Minimum withdrawal amount is ₹${minLimit}.`
      });
    }

    const io = req.app.get('io');

    if (isDelivery) {
      const rider = await resolveDeliveryPartnerForUser(req.user);
      if (!rider) {
        return res.status(404).json({
          success: false,
          message: 'Delivery partner profile not found.'
        });
      }
      const wallet = await computeDeliveryWalletData(rider);
      const maxWithdrawable = Math.max(0, wallet.availableBalance - wallet.pendingWithdrawals);
      if (amt > maxWithdrawable) {
        return res.status(400).json({
          success: false,
          message: `Withdrawal amount (₹${amt}) exceeds your withdrawable tip balance (₹${maxWithdrawable}).`
        });
      }

      const linkedVendor = rider.vendorId ? await Vendor.findById(rider.vendorId).select('storeName').lean().catch(() => null) : null;
      const riderEmail = String(rider.email || req.user.email || '').toLowerCase().trim();
      const riderName = rider.name || req.user.name || 'Delivery Captain';

      const payout = await PayoutRequest.create({
        ownerRole: 'delivery',
        deliveryPartner: rider._id,
        storeName: linkedVendor?.storeName || '',
        vendorEmail: riderEmail,
        vendorName: riderName,
        amount: amt,
        method: method || (bankDetails?.accountNumber ? 'bank' : qrImage ? 'qr' : 'upi'),
        upiId: upiId || '',
        qrImage: qrImage || '',
        bankDetails: bankDetails || {},
        status: 'pending'
      });

      await dispatchNotification({
        io,
        recipientRole: 'admin',
        title: `New Captain Tip Withdrawal (₹${amt})`,
        body: `${riderName}${linkedVendor?.storeName ? ` (${linkedVendor.storeName})` : ''} requested ₹${amt} tip payout.`,
        type: 'payout_request',
      }).catch(() => {});

      await dispatchNotification({
        io,
        recipientUserId: rider?.user || req.user?._id || null,
        recipientEmail: riderEmail,
        recipientRole: 'delivery',
        title: `Withdrawal Request Sent (₹${amt})`,
        body: `Your ₹${amt} tip withdrawal request was sent to Admin for verification.`,
        type: 'payout_request',
      }).catch(() => {});

      if (io) {
        io.emit('admin_payout_request', { payout });
      }

      return res.json({ success: true, payout });
    }

    const vendorEmail = String(req.user?.email || '').toLowerCase().trim();
    const vendor = vendorEmail ? await Vendor.findOne({ email: vendorEmail }) : null;
    if (vendor) {
      const wallet = await computeVendorWalletData(vendor);
      const maxWithdrawable = Math.max(0, wallet.availableBalance - wallet.pendingWithdrawals);
      if (amt > maxWithdrawable) {
        return res.status(400).json({
          success: false,
          message: `Withdrawal amount (₹${amt}) exceeds your verified available wallet balance (₹${maxWithdrawable}).`
        });
      }
    }
    const payout = await PayoutRequest.create({
      ownerRole: 'vendor',
      vendorEmail: req.user.email,
      vendorName: vendorName || req.user.name || 'Vendor',
      storeName: vendor?.storeName || '',
      amount: amt,
      method: method || 'upi',
      upiId: upiId || '',
      qrImage: qrImage || '',
      bankDetails: bankDetails || {},
      status: 'pending'
    });

    await dispatchNotification({
      io,
      recipientRole: 'admin',
      vendorId: vendor?._id || null,
      title: `New Vendor Payout Request (₹${amt})`,
      body: `${vendor?.storeName || payout.vendorName} requested ₹${amt} withdrawal.`,
      type: 'payout_request',
    }).catch(() => {});

    await dispatchNotification({
      io,
      recipientUserId: vendor?.user || req.user?._id || null,
      recipientEmail: req.user.email || '',
      recipientRole: 'vendor',
      vendorId: vendor?._id || null,
      title: `Payout Request Sent (₹${amt})`,
      body: `Your ₹${amt} withdrawal request was sent to Admin for approval.`,
      type: 'payout_request',
    }).catch(() => {});

    if (io) {
      io.emit('admin_payout_request', { payout });
    }

    res.json({ success: true, payout });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/payouts/my (Vendor OR Delivery Captain)
router.get('/my', protect, async (req, res) => {
  try {
    if (req.user?.role === 'delivery') {
      const rider = await resolveDeliveryPartnerForUser(req.user);
      const em = String(rider?.email || req.user?.email || '').toLowerCase().trim();
      const orQ = [];
      if (rider?._id) orQ.push({ deliveryPartner: rider._id });
      if (em) orQ.push({ vendorEmail: em });
      const payouts = orQ.length
        ? await PayoutRequest.find({ ownerRole: 'delivery', $or: orQ }).sort({ createdAt: -1 })
        : [];
      return res.json({ success: true, payouts });
    }

    const payouts = await PayoutRequest.find({
      vendorEmail: req.user.email,
      ownerRole: { $ne: 'delivery' }
    }).sort({ createdAt: -1 });
    res.json({ success: true, payouts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/payouts/admin (Admin)
router.get('/admin', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const [payouts, vendors, riders] = await Promise.all([
      PayoutRequest.find({}).sort({ createdAt: -1 }).lean(),
      Vendor.find({}).lean(),
      DeliveryPartner.find({}).lean(),
    ]);

    const vendorByEmail = new Map();
    vendors.forEach((v) => {
      if (v.email) vendorByEmail.set(String(v.email).toLowerCase().trim(), v);
    });

    const riderById = new Map();
    const riderByEmail = new Map();
    riders.forEach((r) => {
      riderById.set(String(r._id), r);
      if (r.email) riderByEmail.set(String(r.email).toLowerCase().trim(), r);
    });

    const vendorWalletCache = new Map();
    const deliveryWalletCache = new Map();

    const enrichedPayouts = await Promise.all(
      payouts.map(async (p) => {
        const role = p.ownerRole === 'delivery' ? 'delivery' : 'vendor';
        const em = String(p.vendorEmail || '').toLowerCase().trim();
        let verifiedBalance = null;
        let commissionRate = null;

        if (role === 'delivery') {
          const rDoc = (p.deliveryPartner && riderById.get(String(p.deliveryPartner))) || riderByEmail.get(em);
          if (rDoc) {
            const rk = String(rDoc._id);
            if (!deliveryWalletCache.has(rk)) {
              const dw = await computeDeliveryWalletData(rDoc);
              deliveryWalletCache.set(rk, dw.availableBalance);
            }
            verifiedBalance = deliveryWalletCache.get(rk);
          }
        } else {
          const vDoc = vendorByEmail.get(em);
          if (vDoc) {
            if (!vendorWalletCache.has(em)) {
              const w = await computeVendorWalletData(vDoc);
              vendorWalletCache.set(em, { availableBalance: w.availableBalance, commissionRate: w.commissionRate });
            }
            verifiedBalance = vendorWalletCache.get(em).availableBalance;
            commissionRate = vendorWalletCache.get(em).commissionRate;
          }
        }

        return {
          ...p,
          ownerRole: role,
          verifiedWalletBalance: verifiedBalance,
          commissionRate,
        };
      })
    );

    const withdrawLimits = await getPersistedWithdrawLimits();
    res.json({ success: true, payouts: enrichedPayouts, limits: withdrawLimits });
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

    const io = req.app.get('io');

    if (payout.ownerRole === 'delivery') {
      const rider = payout.deliveryPartner
        ? await DeliveryPartner.findById(payout.deliveryPartner).lean().catch(() => null)
        : (payout.vendorEmail ? await DeliveryPartner.findOne({ email: payout.vendorEmail }).lean().catch(() => null) : null);

      const existingDebit = await WalletTransaction.findOne({
        ownerRole: 'delivery',
        category: 'withdrawal_debit',
        orderCode: String(payout._id),
      }).lean();

      if (!existingDebit) {
        await WalletTransaction.create({
          ownerRole: 'delivery',
          deliveryPartner: rider?._id || payout.deliveryPartner || undefined,
          deliveryEmail: String(payout.vendorEmail || '').toLowerCase(),
          user: rider?.user || undefined,
          orderCode: String(payout._id),
          type: 'debit',
          amount: Number(payout.amount || 0),
          category: 'withdrawal_debit',
          proofReceipt: proofReceipt || '',
          title: `Tip Withdrawal Approved (${String(payout.method || 'UPI').toUpperCase()})`,
          description: payout.adminNote || 'Approved & Paid by Admin',
        }).catch(() => {});
      }

      await dispatchNotification({
        io,
        recipientUserId: rider?.user || null,
        recipientEmail: payout.vendorEmail || '',
        recipientRole: 'delivery',
        title: `Tip Payout Approved (₹${payout.amount})`,
        body: proofReceipt
          ? 'Admin transferred your tip payout and uploaded payment proof receipt.'
          : 'Admin approved and processed your tip withdrawal request.',
        type: 'payout_approved',
      }).catch(() => {});
    } else {
      const vEmail = String(payout.vendorEmail || '').toLowerCase().trim();
      const vendor = vEmail ? await Vendor.findOne({ email: vEmail }).lean().catch(() => null) : null;

      await dispatchNotification({
        io,
        recipientUserId: vendor?.user || null,
        recipientEmail: payout.vendorEmail || '',
        recipientRole: 'vendor',
        vendorId: vendor?._id || null,
        title: `Payout Approved (₹${payout.amount})`,
        body: proofReceipt
          ? `Admin approved and transferred ₹${payout.amount} to your account with payment proof.`
          : `Admin approved and processed your ₹${payout.amount} withdrawal request.`,
        type: 'payout_approved',
      }).catch(() => {});
    }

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

    if (payout.ownerRole === 'delivery') {
      const io = req.app.get('io');
      const rider = payout.deliveryPartner
        ? await DeliveryPartner.findById(payout.deliveryPartner).lean().catch(() => null)
        : null;
      await dispatchNotification({
        io,
        recipientUserId: rider?.user || null,
        recipientEmail: payout.vendorEmail || '',
        recipientRole: 'delivery',
        title: `Tip Payout Rejected (₹${payout.amount})`,
        body: payout.adminNote || 'Your tip withdrawal request was rejected by Admin.',
        type: 'payout_rejected',
      }).catch(() => {});
    } else {
      const io = req.app.get('io');
      const vEmail = String(payout.vendorEmail || '').toLowerCase().trim();
      const vendor = vEmail ? await Vendor.findOne({ email: vEmail }).lean().catch(() => null) : null;
      await dispatchNotification({
        io,
        recipientUserId: vendor?.user || null,
        recipientEmail: payout.vendorEmail || '',
        recipientRole: 'vendor',
        vendorId: vendor?._id || null,
        title: `Payout Rejected (₹${payout.amount})`,
        body: `Not Debited • ${payout.adminNote || 'Your withdrawal request was rejected by Admin.'}`,
        type: 'payout_rejected',
      }).catch(() => {});
    }

    res.json({ success: true, payout });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/payouts/admin/:id (Admin)
router.delete('/admin/:id', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const payout = await PayoutRequest.findByIdAndDelete(req.params.id);
    if (!payout) return res.status(404).json({ success: false, message: 'Payout request not found' });
    await WalletTransaction.deleteMany({
      ownerRole: { $in: ['vendor', 'delivery'] },
      category: 'withdrawal_debit',
      orderCode: String(payout._id),
    }).catch(() => {});
    res.json({ success: true, message: 'Payout record deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
