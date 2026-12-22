const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Vendor = require('../models/Vendor');
const PlatformCMS = require('../models/PlatformCMS');
const Order = require('../models/Order');
const RefundRequest = require('../models/RefundRequest');
const PayoutRequest = require('../models/PayoutRequest');
const VendorSubscription = require('../models/VendorSubscription');
const WalletTransaction = require('../models/WalletTransaction');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const {
  computeOrderVendorSplit,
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
    const [user, walletTxs, rejectedWithdraws] = await Promise.all([
      User.findById(req.user._id).select('walletBalance name email').lean(),
      WalletTransaction.find({
        ownerRole: 'customer',
        user: req.user._id,
      })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      RefundRequest.find({
        user: req.user._id,
        requestType: 'wallet_withdraw',
        status: 'rejected',
      })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
    ]);

    const rejectedEntries = rejectedWithdraws.map((rw) => ({
      _id: `rej-withdraw-${rw._id}`,
      orderCode: rw.orderCode || '',
      type: 'debit',
      category: 'withdrawal_debit',
      status: 'rejected',
      amount: Number(rw.refundAmount || 0),
      title: `Wallet Withdrawal Rejected (${String(rw.payoutMethod || 'UPI').toUpperCase()})`,
      description: `Not Debited • ${rw.adminNote || 'Rejected by Admin after verification'}`,
      proofReceipt: '',
      createdAt: rw.processedAt || rw.updatedAt || rw.createdAt,
    }));

    const transactions = [...walletTxs, ...rejectedEntries]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 60);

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

// @route   GET /api/wallets/admin/platform-orders
// @desc    Clear per-order breakdown of Vendor, Admin commission, credits & refund debits
router.get('/admin/platform-orders', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const round2 = (n) => Number(Number(n || 0).toFixed(2));
    const [orders, vendors, refunds] = await Promise.all([
      Order.find({}).sort({ createdAt: -1 }).limit(500).lean(),
      Vendor.find({}).select('storeName email phone commissionRate').lean(),
      RefundRequest.find({}).sort({ createdAt: -1 }).lean(),
    ]);

    const vendorById = new Map();
    vendors.forEach((v) => vendorById.set(String(v._id), v));

    const refundByOrderCode = new Map();
    refunds.forEach((r) => {
      if (r.orderCode && !refundByOrderCode.has(String(r.orderCode))) {
        refundByOrderCode.set(String(r.orderCode), r);
      }
    });

    let totalGrossVolume = 0;
    let totalAdminCredited = 0;
    let totalAdminDebited = 0;
    let totalVendorCredited = 0;
    let totalVendorDebited = 0;
    let totalRefundedToUsers = 0;

    const rows = orders.map((ord) => {
      let vId = ord.vendor ? String(ord.vendor) : '';
      if (!vId && Array.isArray(ord.items)) {
        const itWithVendor = ord.items.find((i) => i.vendorId && isObjId(String(i.vendorId)));
        if (itWithVendor) vId = String(itWithVendor.vendorId);
      }
      const vendorDoc = vId ? vendorById.get(vId) : null;
      const vendorRate = vendorDoc?.commissionRate ?? 15;
      const split = computeOrderVendorSplit(ord, vendorRate);

      const refReq = refundByOrderCode.get(String(ord.orderId)) || null;
      const payStatus = String(ord?.payment?.status || '').toLowerCase();
      const ordStatus = String(ord?.status || '').toLowerCase();

      const isPaid =
        payStatus === 'paid' ||
        payStatus === 'refunded' ||
        ordStatus === 'delivered' ||
        Number(ord?.pricing?.walletUsed || 0) > 0;

      const isRefunded =
        payStatus === 'refunded' ||
        (ordStatus === 'cancelled' && isPaid) ||
        Boolean(refReq && ['approved_refunded', 'refunded_to_wallet'].includes(refReq.status));

      const isRefundPending = Boolean(refReq && refReq.status === 'pending_admin' && !isRefunded);
      const isRefundRejected = Boolean(refReq && refReq.status === 'rejected');

      const adminCredit = isPaid ? round2(split.platformCommission) : 0;
      const vendorCredit = isPaid ? round2(split.vendorNetAmount) : 0;
      const adminDebit = isRefunded ? round2(refReq?.adminCommissionAmount ?? split.platformCommission) : 0;
      const vendorDebit = isRefunded ? round2(refReq?.vendorShareAmount ?? split.vendorNetAmount) : 0;
      const refundedAmt = isRefunded
        ? round2(refReq?.refundAmount ?? ord?.payment?.refundedAmount ?? split.grossAmount)
        : 0;

      if (isPaid) {
        totalGrossVolume += split.grossAmount;
        totalAdminCredited += adminCredit;
        totalVendorCredited += vendorCredit;
      }
      if (isRefunded) {
        totalAdminDebited += adminDebit;
        totalVendorDebited += vendorDebit;
        totalRefundedToUsers += refundedAmt;
      }

      const ledger = [];
      if (isPaid) {
        ledger.push({
          role: 'admin',
          type: 'credit',
          amount: adminCredit,
          label: `Admin Commission (${split.commissionRate}%) Credited`,
          note: `From ${vendorDoc?.storeName || ord.items?.[0]?.vendorName || 'Store'} order`,
          at: ord.createdAt,
        });
        ledger.push({
          role: 'vendor',
          type: 'credit',
          amount: vendorCredit,
          label: `Vendor Earnings (${round2(100 - split.commissionRate)}%) Credited`,
          note: `${vendorDoc?.storeName || ord.items?.[0]?.vendorName || 'Store'}`,
          at: ord.createdAt,
        });
      }
      if (isRefunded) {
        ledger.push({
          role: 'admin',
          type: 'debit',
          amount: adminDebit,
          label: `Admin Commission (${split.commissionRate}%) Debited`,
          note: `Reversed for customer refund`,
          at: refReq?.processedAt || ord.updatedAt || ord.createdAt,
        });
        ledger.push({
          role: 'vendor',
          type: 'debit',
          amount: vendorDebit,
          label: `Vendor Share Debited`,
          note: `Deducted from ${vendorDoc?.storeName || ord.items?.[0]?.vendorName || 'Store'} wallet`,
          at: refReq?.processedAt || ord.updatedAt || ord.createdAt,
        });
        ledger.push({
          role: 'customer',
          type: 'credit',
          amount: refundedAmt,
          label: `100% Refunded to Customer (${refReq?.refundMode === 'account' ? String(refReq?.payoutMethod || 'Account').toUpperCase() : 'Wallet'})`,
          note: ord.customerName || 'Pet Parent',
          at: refReq?.processedAt || ord.updatedAt || ord.createdAt,
        });
      }

      return {
        _id: ord._id,
        orderId: ord.orderId,
        createdAt: ord.createdAt,
        status: ord.status,
        paymentMethod: ord.payment?.method || 'RAZORPAY_ONLINE',
        paymentStatus: ord.payment?.status || 'pending',
        customerName: ord.customerName || 'Pet Parent',
        customerEmail: ord.customerEmail || '',
        customerPhone: ord.customerPhone || '',
        vendorId: vId,
        vendorName: vendorDoc?.storeName || ord.items?.[0]?.vendorName || 'Unassigned Store',
        vendorEmail: vendorDoc?.email || '',
        vendorPhone: vendorDoc?.phone || '',
        items: (ord.items || []).map((i) => ({
          title: i.title || i.name || 'Item',
          quantity: Number(i.quantity || 1),
          price: Number(i.price || 0),
          type: i.type || 'product',
        })),
        grossAmount: round2(split.grossAmount),
        commissionRate: split.commissionRate,
        isPaid,
        isRefunded,
        isRefundPending,
        isRefundRejected,
        refundStatus: refReq?.status || ord.payment?.refundStatus || '',
        refundMode: refReq?.refundMode || ord.payment?.refundMode || '',
        refundAmount: refundedAmt,
        adminCredit,
        adminDebit,
        adminNet: round2(adminCredit - adminDebit),
        vendorCredit,
        vendorDebit,
        vendorNet: round2(vendorCredit - vendorDebit),
        ledger,
      };
    });

    res.json({
      success: true,
      summary: {
        totalOrders: rows.length,
        totalGrossVolume: round2(totalGrossVolume),
        totalAdminCredited: round2(totalAdminCredited),
        totalAdminDebited: round2(totalAdminDebited),
        netAdminKept: round2(totalAdminCredited - totalAdminDebited),
        totalVendorCredited: round2(totalVendorCredited),
        totalVendorDebited: round2(totalVendorDebited),
        netVendorKept: round2(totalVendorCredited - totalVendorDebited),
        totalRefundedToUsers: round2(totalRefundedToUsers),
      },
      orders: rows,
    });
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

// @route   DELETE /api/wallets/admin/revenue-tx/:txId
// @desc    Hide a single transaction from Admin Panel Revenue ledger ONLY (never deletes User/Vendor data)
router.delete('/admin/revenue-tx/:txId', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const txId = String(req.params.txId || '').trim();
    if (!txId) {
      return res.status(400).json({ success: false, message: 'Transaction ID is required.' });
    }
    let cms = await PlatformCMS.findOne({ key: 'main' });
    if (!cms) cms = await PlatformCMS.findOne();
    if (!cms) cms = new PlatformCMS({ key: 'main' });
    const existing = Array.isArray(cms.adminHiddenRevenueTxIds) ? cms.adminHiddenRevenueTxIds : [];
    if (!existing.includes(txId)) {
      cms.adminHiddenRevenueTxIds = [...existing, txId];
      cms.markModified('adminHiddenRevenueTxIds');
      await cms.save();
    }
    res.json({ success: true, message: 'Transaction removed from Admin panel only.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/wallets/admin/platform-orders/:id
// @desc    Delete a single test order & its linked wallet/refund transactions
router.delete('/admin/platform-orders/:id', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const id = req.params.id;
    const ord = isObjId(id) ? await Order.findById(id) : await Order.findOne({ orderId: id });
    if (!ord) return res.status(404).json({ success: false, message: 'Order not found.' });

    const code = ord.orderId;
    await Promise.all([
      Order.deleteOne({ _id: ord._id }),
      WalletTransaction.deleteMany({ $or: [{ order: ord._id }, ...(code ? [{ orderCode: code }] : [])] }),
      RefundRequest.deleteMany({ $or: [{ order: ord._id }, ...(code ? [{ orderCode: code }] : [])] }),
    ]);

    res.json({ success: true, message: `Order ${code || id} and its wallet ledger entries deleted.` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/wallets/admin/clear-test-data
// @desc    Safely bulk-clear selected testing history collections (keeps accounts, products, plans & settings)
router.post('/admin/clear-test-data', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const {
      clearOrders = false,
      clearPayouts = false,
      clearRefunds = false,
      resetUserWallets = false,
      clearSubscriptions = false,
      confirmText = '',
    } = req.body || {};

    if (String(confirmText).trim().toUpperCase() !== 'CLEAR') {
      return res.status(400).json({
        success: false,
        message: 'Please type CLEAR to confirm deleting selected testing data.',
      });
    }

    if (!clearOrders && !clearPayouts && !clearRefunds && !resetUserWallets && !clearSubscriptions) {
      return res.status(400).json({
        success: false,
        message: 'Please select at least one data type to clear.',
      });
    }

    const result = {};

    if (clearOrders) {
      const [ordDel, txDel] = await Promise.all([
        Order.deleteMany({}),
        WalletTransaction.deleteMany({
          category: { $ne: 'withdrawal_debit' },
        }),
      ]);
      result.ordersDeleted = ordDel.deletedCount || 0;
      result.orderTransactionsDeleted = txDel.deletedCount || 0;
    }

    if (clearPayouts) {
      const [payDel, payTxDel] = await Promise.all([
        PayoutRequest.deleteMany({}),
        WalletTransaction.deleteMany({
          ownerRole: { $in: ['vendor', 'delivery'] },
          category: 'withdrawal_debit',
        }),
      ]);
      result.payoutsDeleted = payDel.deletedCount || 0;
      result.payoutTransactionsDeleted = payTxDel.deletedCount || 0;
    }

    if (clearRefunds) {
      const [refDel, refTxDel] = await Promise.all([
        RefundRequest.deleteMany({}),
        WalletTransaction.deleteMany({
          ownerRole: 'customer',
          category: 'withdrawal_debit',
        }),
      ]);
      result.refundsDeleted = refDel.deletedCount || 0;
      result.customerWithdrawTransactionsDeleted = refTxDel.deletedCount || 0;
    }

    if (resetUserWallets) {
      const uRes = await User.updateMany({}, { $set: { walletBalance: 0 } });
      result.userWalletsReset = uRes.modifiedCount ?? uRes.nModified ?? 0;
    }

    if (clearSubscriptions) {
      const subDel = await VendorSubscription.deleteMany({});
      result.subscriptionsDeleted = subDel.deletedCount || 0;
    }

    res.json({
      success: true,
      message: 'Selected testing data cleared successfully.',
      result,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
