const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');
const Vendor = require('../models/Vendor');
const RefundRequest = require('../models/RefundRequest');
const WalletTransaction = require('../models/WalletTransaction');
const Notification = require('../models/Notification');
const PlatformCMS = require('../models/PlatformCMS');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { dispatchNotification } = require('../utils/notify');
const { computeOrderVendorSplit, resolveVendorForOrder } = require('../utils/walletHelpers');

const isObjId = (id) => Boolean(id && mongoose.Types.ObjectId.isValid(String(id)));
const escapeRegex = (str) => (str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function releaseOrderInventoryAndSlots(order) {
  if (!order) return;

  // Release boarding room/slot if booked
  const bDet = order.appointment?.boardingDetails;
  if ((bDet || order.appointment?.mode === 'pet_boarding') && !bDet?.checkedOut) {
    const firstSvcItem = order.items?.find((i) => i.type === 'service');
    const bServiceId = bDet?.serviceId || firstSvcItem?.product?.toString() || '';
    if (bServiceId && isObjId(String(bServiceId))) {
      const srvProd = await Product.findById(bServiceId).catch(() => null);
      if (srvProd?.boardingConfig) {
        let changed = false;
        if (bDet?.roomType || order.appointment?.mode === 'pet_boarding') {
          const rtKey = String(bDet?.roomType || '').toLowerCase() === 'ac' ? 'ac' : 'nonAc';
          if (!srvProd.boardingConfig.occupied) srvProd.boardingConfig.occupied = { nonAc: 0, ac: 0 };
          const curOcc = Math.max(0, Math.floor(Number(srvProd.boardingConfig.occupied[rtKey] || 0)));
          if (curOcc > 0) {
            srvProd.boardingConfig.occupied[rtKey] = curOcc - 1;
            changed = true;
          }
        }
        if (bDet?.slotId && Array.isArray(srvProd.boardingConfig.slots)) {
          srvProd.boardingConfig.slots = srvProd.boardingConfig.slots.map((sl) => {
            if (sl.id === bDet.slotId || String(sl._id) === String(bDet.slotId)) {
              changed = true;
              return { ...(sl.toObject ? sl.toObject() : sl), isOccupied: false, activeOrderId: '', occupiedByPet: '' };
            }
            return sl;
          });
        }
        if (changed) {
          srvProd.markModified('boardingConfig');
          await srvProd.save().catch(() => {});
        }
      }
    }
    order.appointment.boardingDetails = {
      ...(order.appointment.boardingDetails || {}),
      checkedOut: true,
      checkedOutAt: new Date(),
    };
    order.markModified('appointment');
  }

  // Restore physical stock if previously deducted
  if (order.stockDeducted && Array.isArray(order.items)) {
    for (const item of order.items) {
      if (item.type === 'service') continue;
      const qty = Math.max(1, Number(item.quantity) || 1);
      let productDoc = null;
      if (item.product && isObjId(item.product)) {
        productDoc = await Product.findById(item.product).catch(() => null);
      }
      if (!productDoc && item.title) {
        const cleanTitle = item.title.replace(/\s*\([^)]*\)$/, '').trim();
        const escapedClean = escapeRegex(cleanTitle);
        productDoc = await Product.findOne({
          $or: [
            { title: item.title },
            { title: cleanTitle },
            { title: { $regex: new RegExp(`^${escapedClean}$`, 'i') } },
          ],
        }).catch(() => null);
      }
      if (productDoc && productDoc.type !== 'service') {
        const variantLabel = String(item.serviceMode || '').trim().toLowerCase();
        if (Array.isArray(productDoc.variants) && productDoc.variants.length > 0 && variantLabel) {
          const idx = productDoc.variants.findIndex((v) => String(v.label || '').trim().toLowerCase() === variantLabel);
          if (idx >= 0) {
            productDoc.variants[idx].stock = (Number(productDoc.variants[idx].stock) || 0) + qty;
            productDoc.markModified('variants');
            productDoc.stock = productDoc.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0);
          } else {
            productDoc.stock = (Number(productDoc.stock) || 0) + qty;
          }
        } else {
          productDoc.stock = (Number(productDoc.stock) || 0) + qty;
        }
        await productDoc.save().catch(() => {});
      }
    }
    order.stockDeducted = false;
  }
}

// @route   POST /api/refunds/request
// @desc    Cancel paid order with dual refund option: Instant Wallet Credit OR To Bank/UPI/QR Account (Admin Approval)
router.post('/request', protect, async (req, res) => {
  try {
    const {
      orderId,
      enteredOrderCode,
      refundMode, // 'wallet' | 'account'
      payoutMethod = '', // 'upi' | 'bank' | 'qr'
      upiId = '',
      qrImage = '',
      bankDetails = {},
      paymentProofImage = '',
      paymentProofRef = '',
      reason = '',
      customerEmail = '',
    } = req.body;

    if (!orderId) {
      return res.status(400).json({ success: false, message: 'Order ID is required.' });
    }
    if (!['wallet', 'account'].includes(refundMode)) {
      return res.status(400).json({ success: false, message: 'Select refund mode: Wallet or Account.' });
    }

    const idQuery = isObjId(orderId)
      ? { $or: [{ _id: orderId }, { orderId }] }
      : { orderId };
    const order = await Order.findOne(idQuery);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const ownerIdMatch = order.user && req.user?._id && String(order.user) === String(req.user._id);
    const ownerEmailMatch =
      order.customerEmail &&
      req.user?.email &&
      String(order.customerEmail).toLowerCase() === String(req.user.email).toLowerCase();
    if (!ownerIdMatch && !ownerEmailMatch && req.user?.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to cancel this order.' });
    }

    const currentStatus = String(order.status || '').toLowerCase();
    if (currentStatus === 'cancelled') {
      return res.status(409).json({ success: false, message: 'This order has already been cancelled.' });
    }
    if (currentStatus === 'delivered') {
      return res.status(409).json({ success: false, message: 'Delivered orders cannot be cancelled.' });
    }

    const riderAssignedStatuses = ['assigned_rider', 'accepted', 'picked_up', 'out_for_delivery', 'arrived'];
    if (order.assignedRider || order.assignedDeliveryBoyId || riderAssignedStatuses.includes(currentStatus)) {
      return res.status(409).json({
        success: false,
        message: 'Order cannot be cancelled after a delivery captain has been assigned.',
      });
    }

    // Swiggy-style Order ID verification when submitting refund
    const expectedCode = String(order.orderId || '').trim();
    const typedCode = String(enteredOrderCode || '').trim().replace(/^#/, '');
    if (!typedCode || typedCode.toLowerCase() !== expectedCode.replace(/^#/, '').toLowerCase()) {
      return res.status(400).json({
        success: false,
        message: `Please enter the exact Order ID (${expectedCode}) to confirm cancellation & refund.`,
      });
    }

    const walletUsed = Math.max(0, Number(order.pricing?.walletUsed || 0));
    const totalAmt = Math.max(0, Number(order.pricing?.total || 0));
    const payStatus = String(order.payment?.status || '').toLowerCase();
    const payMethod = String(order.payment?.method || '').toUpperCase();
    const isPaidOrder = payStatus === 'paid' || payMethod === 'RAZORPAY_ONLINE' || payMethod === 'WALLET' || walletUsed > 0;
    const refundableAmt = payStatus === 'paid' ? totalAmt : walletUsed;

    if (!isPaidOrder || refundableAmt <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Only prepaid/wallet orders qualify for a refund. Cash on Delivery orders can be cancelled directly.',
      });
    }

    const existingReq = await RefundRequest.findOne({ order: order._id });
    if (existingReq) {
      return res.status(409).json({ success: false, message: 'A refund request already exists for this order.' });
    }

    if (refundMode === 'account') {
      if (!String(paymentProofImage || '').trim() && !String(paymentProofRef || order.payment?.razorpayPaymentId || '').trim()) {
        return res.status(400).json({
          success: false,
          message: 'Please attach payment proof screenshot or enter Payment Reference / UTR ID.',
        });
      }
      if (!['upi', 'bank', 'qr'].includes(payoutMethod)) {
        return res.status(400).json({
          success: false,
          message: 'Select a payout method: UPI ID, Bank Details, or QR Code.',
        });
      }
      if (payoutMethod === 'upi' && !String(upiId || '').trim()) {
        return res.status(400).json({ success: false, message: 'Please enter your UPI ID.' });
      }
      if (payoutMethod === 'qr' && !String(qrImage || '').trim()) {
        return res.status(400).json({ success: false, message: 'Please upload your payment QR code image.' });
      }
      if (
        payoutMethod === 'bank' &&
        (!String(bankDetails?.accountHolder || '').trim() ||
          !String(bankDetails?.bankName || '').trim() ||
          !String(bankDetails?.accountNumber || '').trim() ||
          !String(bankDetails?.ifscCode || '').trim())
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please fill Account Holder, Bank Name, Account Number, and IFSC Code.',
        });
      }
    }

    const vendor = await resolveVendorForOrder(order);
    const split = computeOrderVendorSplit(order, vendor?.commissionRate ?? 15);
    const onlinePaid = Math.max(0, refundableAmt - walletUsed);

    // 1. For instant Wallet refund: cancel order & restore stock immediately.
    //    For Account refund (Admin verification): keep order ACTIVE & DO NOT debit vendor/admin until Admin approves!
    if (refundMode === 'wallet') {
      await releaseOrderInventoryAndSlots(order);
      order.status = 'cancelled';
      order.payment.refundMode = 'wallet';
      order.payment.refundedAmount = refundableAmt;
      order.payment.refundStatus = 'refunded';
      order.payment.status = 'refunded';
      order.statusTimeline.push({
        status: 'cancelled',
        timestamp: new Date(),
        notes: `Cancelled by customer • ₹${refundableAmt} credited to Paws Near Wallet`,
      });
    } else {
      order.payment.refundMode = 'account';
      order.payment.refundStatus = 'pending_admin';
      order.statusTimeline.push({
        status: order.status,
        timestamp: new Date(),
        notes: `Account refund requested (${String(payoutMethod).toUpperCase()}) • Awaiting Admin approval (order stays active until approved)`,
      });
    }
    await order.save();

    // 2. Create RefundRequest record
    const refundDoc = await RefundRequest.create({
      order: order._id,
      orderCode: order.orderId,
      enteredOrderCode: typedCode,
      user: req.user._id,
      customerName: order.customerName || req.user?.name || 'Pet Parent',
      customerEmail: (customerEmail || order.customerEmail || req.user?.email || '').toLowerCase(),
      customerPhone: order.customerPhone || req.user?.phone || '',
      vendor: vendor?._id || undefined,
      vendorName: vendor?.storeName || order.items?.[0]?.vendorName || 'Pet Store',
      itemsSummary: (order.items || []).map((i) => ({
        title: i.title || 'Item',
        quantity: Number(i.quantity || 1),
        price: Number(i.price || 0),
      })),
      refundMode,
      payoutMethod: refundMode === 'wallet' ? 'wallet' : payoutMethod,
      upiId: String(upiId || '').trim(),
      qrImage: String(qrImage || ''),
      bankDetails: {
        accountHolder: String(bankDetails?.accountHolder || '').trim(),
        bankName: String(bankDetails?.bankName || '').trim(),
        accountNumber: String(bankDetails?.accountNumber || '').trim(),
        ifscCode: String(bankDetails?.ifscCode || '').trim().toUpperCase(),
      },
      paymentProofImage: String(paymentProofImage || ''),
      paymentProofRef: String(paymentProofRef || order.payment?.razorpayPaymentId || '').trim(),
      reason: String(reason || 'Cancelled by customer').trim(),
      orderTotal: totalAmt,
      walletUsed,
      onlinePaid,
      vendorShareAmount: split.vendorNetAmount,
      adminCommissionAmount: split.platformCommission,
      refundAmount: refundableAmt,
      status: refundMode === 'wallet' ? 'refunded_to_wallet' : 'pending_admin',
      adminRefundProof: refundMode === 'wallet' ? 'Instant Wallet Credit' : '',
      adminNote:
        refundMode === 'wallet'
          ? 'Instant credit to Paws Near Wallet upon order cancellation'
          : 'Submitted for Admin verification & bank/UPI transfer',
      processedAt: refundMode === 'wallet' ? new Date() : null,
    });

    // 3. Debit Vendor Wallet immediately ONLY for instant Wallet refund.
    //    For Account refund, Vendor Wallet is debited ONLY when Admin approves.
    if (refundMode === 'wallet' && vendor && split.vendorNetAmount > 0) {
      await WalletTransaction.create({
        ownerRole: 'vendor',
        vendor: vendor._id,
        order: order._id,
        orderCode: order.orderId,
        type: 'debit',
        amount: split.vendorNetAmount,
        commissionRate: split.commissionRate,
        commissionAmount: split.platformCommission,
        vendorShareAmount: split.vendorNetAmount,
        category: 'refund_debit',
        title: 'Order Cancelled - Refunded',
        description: `${order.orderId} • Deducted from Vendor Wallet`,
      }).catch(() => {});
    }

    const io = req.app.get('io');
    if (io && refundMode === 'wallet') {
      const statusPayload = {
        orderId: order._id.toString(),
        code: order.orderId,
        status: 'cancelled',
        updatedAt: new Date().toISOString(),
      };
      io.to(`order_${order._id.toString()}`).emit('order_status_changed', statusPayload);
      if (order.orderId) io.to(`order_${order.orderId}`).emit('order_status_changed', statusPayload);
    }

    let updatedWalletBalance = null;

    if (refundMode === 'wallet') {
      // Credit full 100% refundable amount (vendor share + admin commission) to User Wallet instantly
      const updatedUser = await User.findByIdAndUpdate(
        req.user._id,
        { $inc: { walletBalance: refundableAmt } },
        { new: true }
      );
      updatedWalletBalance = Number(updatedUser?.walletBalance || refundableAmt);

      await WalletTransaction.create({
        ownerRole: 'customer',
        user: req.user._id,
        order: order._id,
        orderCode: order.orderId,
        type: 'credit',
        amount: refundableAmt,
        commissionAmount: split.platformCommission,
        vendorShareAmount: split.vendorNetAmount,
        category: 'refund_credit',
        title: `Refund Credited - ${order.orderId}`,
        description: `Order cancelled • 100% instant refund to Paws Near Wallet`,
      }).catch(() => {});

      if (split.platformCommission > 0) {
        await WalletTransaction.create({
          ownerRole: 'admin',
          vendor: vendor?._id || undefined,
          order: order._id,
          orderCode: order.orderId,
          type: 'debit',
          amount: split.platformCommission,
          commissionRate: split.commissionRate,
          commissionAmount: split.platformCommission,
          vendorShareAmount: split.vendorNetAmount,
          category: 'commission_reversal',
          title: `Commission Reversed - ${order.orderId}`,
          description: `Refunded ${split.commissionRate}% fee (₹${split.platformCommission}) to customer wallet`,
        }).catch(() => {});
      }

      dispatchNotification({
        io,
        recipientUserId: req.user._id,
        recipientEmail: order.customerEmail || req.user.email || '',
        recipientRole: 'customer',
        vendorId: vendor?._id || null,
        orderId: order._id,
        orderCode: order.orderId,
        title: 'Amount Refunded to Wallet',
        body: `₹${refundableAmt} for cancelled order ${order.orderId} is added to your Wallet.`,
        type: 'order_cancelled',
      }).catch(() => {});
    } else {
      dispatchNotification({
        io,
        recipientUserId: req.user._id,
        recipientEmail: order.customerEmail || req.user.email || '',
        recipientRole: 'customer',
        vendorId: vendor?._id || null,
        orderId: order._id,
        orderCode: order.orderId,
        title: 'Refund Request Submitted',
        body: `Your ₹${refundableAmt} account refund request for ${order.orderId} was sent to Admin. Order stays active until approved.`,
        type: 'order_cancelled',
      }).catch(() => {});
    }

    if (vendor?._id && refundMode === 'wallet') {
      dispatchNotification({
        io,
        recipientRole: 'vendor',
        vendorId: vendor._id,
        orderId: order._id,
        orderCode: order.orderId,
        title: 'Order Cancelled',
        body: `Order ${order.orderId} cancelled by customer • ₹${split.vendorNetAmount} debited from wallet.`,
        type: 'order_cancelled',
      }).catch(() => {});
    }

    res.status(201).json({
      success: true,
      message:
        refundMode === 'wallet'
          ? `Order ${order.orderId} cancelled and ₹${refundableAmt} credited to your Wallet!`
          : `Refund request for ${order.orderId} sent to Admin! Order will be cancelled once approved.`,
      refundRequest: refundDoc,
      order,
      walletBalance: updatedWalletBalance,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/refunds/wallet-withdraw
// @desc    Customer requests withdrawal from existing Paws Near Wallet balance (Bank/UPI/QR -> Admin verification & proof)
router.post('/wallet-withdraw', protect, async (req, res) => {
  try {
    const {
      amount,
      payoutMethod = 'upi',
      upiId = '',
      qrImage = '',
      bankDetails = {},
      reason = '',
    } = req.body;

    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ success: false, message: 'Please enter a valid withdrawal amount.' });
    }
    const cms = await PlatformCMS.findOne().select('withdrawLimits').lean().catch(() => null);
    const userMinLimit = Number(cms?.withdrawLimits?.userMinAmount ?? 10);
    if (amt < userMinLimit) {
      return res.status(400).json({
        success: false,
        message: `Minimum withdrawal amount is ₹${userMinLimit}.`,
      });
    }
    if (!['upi', 'bank', 'qr'].includes(payoutMethod)) {
      return res.status(400).json({ success: false, message: 'Select UPI ID, Bank Account, or QR Code.' });
    }
    if (payoutMethod === 'upi' && !String(upiId || '').trim() && !String(qrImage || '').trim()) {
      return res.status(400).json({ success: false, message: 'Please enter your UPI ID.' });
    }
    if (payoutMethod === 'qr' && !String(qrImage || '').trim()) {
      return res.status(400).json({ success: false, message: 'Please upload your QR code image.' });
    }
    if (
      payoutMethod === 'bank' &&
      (!String(bankDetails?.accountHolder || '').trim() ||
        !String(bankDetails?.bankName || '').trim() ||
        !String(bankDetails?.accountNumber || '').trim() ||
        !String(bankDetails?.ifscCode || '').trim())
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please fill Account Holder Name, Bank Name, Account Number, and IFSC Code.',
      });
    }

    const userDoc = await User.findById(req.user._id).select('walletBalance name email phone').lean();
    const walletBal = Number(userDoc?.walletBalance || 0);
    if (amt > walletBal) {
      return res.status(400).json({
        success: false,
        message: `Requested amount (₹${amt}) exceeds your Wallet balance (₹${walletBal}).`,
      });
    }

    const pendingReqs = await RefundRequest.find({
      user: req.user._id,
      requestType: 'wallet_withdraw',
      status: 'pending_admin',
    })
      .select('refundAmount')
      .lean();
    const pendingSum = pendingReqs.reduce((s, r) => s + Number(r.refundAmount || 0), 0);
    if (amt > Math.max(0, walletBal - pendingSum)) {
      return res.status(400).json({
        success: false,
        message: `You already have ₹${pendingSum} pending withdrawal. Available to request: ₹${Math.max(0, walletBal - pendingSum)}.`,
      });
    }

    // Attach latest refunded-to-wallet order(s) for Admin verification context
    const recentWalletRefunds = await RefundRequest.find({
      user: req.user._id,
      refundMode: 'wallet',
      status: 'refunded_to_wallet',
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();

    const latestOrderId = recentWalletRefunds[0]?.order || undefined;
    const latestOrderCode = recentWalletRefunds[0]?.orderCode || `WALLET-${Date.now().toString().slice(-6)}`;
    const itemsSummary = recentWalletRefunds.map((rw) => ({
      title: `Refund from #${rw.orderCode} (${rw.vendorName || 'Store'})`,
      quantity: 1,
      price: Number(rw.refundAmount || 0),
    }));

    const withdrawDoc = await RefundRequest.create({
      requestType: 'wallet_withdraw',
      walletDebited: false,
      order: latestOrderId,
      orderCode: latestOrderCode,
      enteredOrderCode: latestOrderCode,
      user: req.user._id,
      customerName: userDoc?.name || req.user?.name || 'Pet Parent',
      customerEmail: String(userDoc?.email || req.user?.email || '').toLowerCase(),
      customerPhone: userDoc?.phone || req.user?.phone || '',
      vendorName: 'Paws Near Wallet Withdrawal',
      itemsSummary,
      refundMode: 'account',
      payoutMethod,
      upiId: String(upiId || '').trim(),
      qrImage: String(qrImage || ''),
      bankDetails: {
        accountHolder: String(bankDetails?.accountHolder || '').trim(),
        bankName: String(bankDetails?.bankName || '').trim(),
        accountNumber: String(bankDetails?.accountNumber || '').trim(),
        ifscCode: String(bankDetails?.ifscCode || '').trim().toUpperCase(),
      },
      reason: String(reason || 'User Wallet Balance Withdrawal').trim(),
      orderTotal: walletBal,
      walletUsed: amt,
      refundAmount: amt,
      status: 'pending_admin',
      adminNote: 'Wallet withdrawal submitted for Admin verification & manual payout',
    });

    await Notification.create({
      recipientRole: 'admin',
      orderId: latestOrderId,
      orderCode: latestOrderCode,
      title: `User Wallet Withdrawal Request (₹${amt})`,
      body: `${withdrawDoc.customerName} requested ₹${amt} wallet withdrawal via ${String(payoutMethod).toUpperCase()}.`,
      type: 'refund_request',
    }).catch(() => {});

    res.status(201).json({
      success: true,
      message: `₹${amt} withdrawal request submitted to Admin! Your wallet will be debited once Admin transfers & approves.`,
      refundRequest: withdrawDoc,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/refunds/my
// @desc    Get customer's refund requests & refunded orders for "Refund Orders" tab
router.get('/my', protect, async (req, res) => {
  try {
    const email = String(req.user?.email || '').toLowerCase().trim();
    const orQ = [{ user: req.user._id }];
    if (email) orQ.push({ customerEmail: email });

    const refunds = await RefundRequest.find({ $or: orQ })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({ success: true, refunds });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/refunds/admin
// @desc    Get all user refund requests for Admin "User Refund Requests" tab
router.get('/admin', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const refunds = await RefundRequest.find({})
      .populate('order', 'orderId pricing payment status createdAt items')
      .populate('vendor', 'storeName email phone commissionRate')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, refunds });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/refunds/admin/:id/approve
// @desc    Admin approves account refund request after transferring amount
router.put('/admin/:id/approve', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const refund = await RefundRequest.findById(req.params.id);
    if (!refund) {
      return res.status(404).json({ success: false, message: 'Refund request not found.' });
    }
    if (refund.status === 'approved_refunded' || refund.status === 'refunded_to_wallet') {
      return res.json({ success: true, message: 'Refund already completed.', refund });
    }

    const { adminRefundProof = '', adminNote = '' } = req.body;

    if (refund.requestType === 'wallet_withdraw' && !refund.walletDebited) {
      const debitedUser = await User.findOneAndUpdate(
        { _id: refund.user, walletBalance: { $gte: refund.refundAmount } },
        { $inc: { walletBalance: -refund.refundAmount } },
        { new: true }
      );
      if (!debitedUser) {
        return res.status(409).json({
          success: false,
          message: `User does not have sufficient Wallet balance (needs ₹${refund.refundAmount}).`,
        });
      }
      refund.walletDebited = true;

      await WalletTransaction.create({
        ownerRole: 'customer',
        user: refund.user,
        order: refund.order || undefined,
        orderCode: refund.orderCode || '',
        type: 'debit',
        amount: refund.refundAmount,
        category: 'withdrawal_debit',
        proofReceipt: String(adminRefundProof || '').trim(),
        title: `Wallet Withdrawal Paid (${String(refund.payoutMethod || 'UPI').toUpperCase()})`,
        description: String(adminNote || `Transferred to ${String(refund.payoutMethod || 'account').toUpperCase()} • Approved by Admin`).trim(),
      }).catch(() => {});
    }

    refund.status = 'approved_refunded';
    refund.adminRefundProof = String(adminRefundProof || 'Transferred by Admin').trim();
    refund.adminNote = String(adminNote || 'Refund approved & transferred to user account.').trim();
    refund.processedAt = new Date();
    await refund.save();

    const io = req.app.get('io');

    if (refund.requestType !== 'wallet_withdraw' && refund.order) {
      const orderDoc = await Order.findById(refund.order).catch(() => null);
      if (orderDoc) {
        if (orderDoc.status !== 'cancelled') {
          await releaseOrderInventoryAndSlots(orderDoc).catch(() => {});
          orderDoc.status = 'cancelled';
          orderDoc.statusTimeline.push({
            status: 'cancelled',
            timestamp: new Date(),
            notes: `Account refund approved by Admin (₹${refund.refundAmount})`,
          });
        }
        orderDoc.payment.status = 'refunded';
        orderDoc.payment.refundStatus = 'refunded';
        orderDoc.payment.refundedAmount = refund.refundAmount;
        await orderDoc.save().catch(() => {});

        if (io) {
          const statusPayload = {
            orderId: orderDoc._id.toString(),
            code: orderDoc.orderId,
            status: 'cancelled',
            updatedAt: new Date().toISOString(),
          };
          io.to(`order_${orderDoc._id.toString()}`).emit('order_status_changed', statusPayload);
          if (orderDoc.orderId) io.to(`order_${orderDoc.orderId}`).emit('order_status_changed', statusPayload);
        }
      }

      if (refund.vendor && refund.vendorShareAmount > 0) {
        const existingVendorDebit = await WalletTransaction.findOne({
          ownerRole: 'vendor',
          orderCode: refund.orderCode,
          category: 'refund_debit',
        }).lean();
        if (!existingVendorDebit) {
          await WalletTransaction.create({
            ownerRole: 'vendor',
            vendor: refund.vendor,
            order: refund.order,
            orderCode: refund.orderCode,
            type: 'debit',
            amount: refund.vendorShareAmount,
            commissionAmount: refund.adminCommissionAmount,
            vendorShareAmount: refund.vendorShareAmount,
            category: 'refund_debit',
            title: 'Order Cancelled - Refunded',
            description: `${refund.orderCode} • Deducted on Admin refund approval`,
          }).catch(() => {});
        }
      }

      if (refund.adminCommissionAmount > 0) {
        const existingRev = await WalletTransaction.findOne({
          ownerRole: 'admin',
          orderCode: refund.orderCode,
          category: 'commission_reversal',
        }).lean();
        if (!existingRev) {
          await WalletTransaction.create({
            ownerRole: 'admin',
            vendor: refund.vendor || undefined,
            order: refund.order,
            orderCode: refund.orderCode,
            type: 'debit',
            amount: refund.adminCommissionAmount,
            commissionAmount: refund.adminCommissionAmount,
            vendorShareAmount: refund.vendorShareAmount,
            category: 'commission_reversal',
            title: `Commission Reversed - ${refund.orderCode}`,
            description: `Account refund approved (Admin ₹${refund.adminCommissionAmount} + Vendor ₹${refund.vendorShareAmount})`,
          }).catch(() => {});
        }
      }

      if (refund.vendor) {
        dispatchNotification({
          io,
          recipientRole: 'vendor',
          vendorId: refund.vendor,
          orderId: refund.order,
          orderCode: refund.orderCode,
          title: 'Order Refund Approved',
          body: `Order ${refund.orderCode} refund approved by Admin • ₹${refund.vendorShareAmount} debited from wallet.`,
          type: 'order_cancelled',
        }).catch(() => {});
      }
    }

    dispatchNotification({
      io,
      recipientUserId: refund.user || null,
      recipientEmail: refund.customerEmail || '',
      recipientRole: 'customer',
      vendorId: refund.vendor || null,
      orderId: refund.order || undefined,
      orderCode: refund.orderCode,
      title: refund.requestType === 'wallet_withdraw' ? 'Wallet Withdrawal Paid' : 'Amount Refunded',
      body:
        refund.requestType === 'wallet_withdraw'
          ? `₹${refund.refundAmount} has been transferred to your account and debited from your Wallet.`
          : `₹${refund.refundAmount} for Order ${refund.orderCode} has been refunded to your account.`,
      type: 'order_cancelled',
    }).catch(() => {});

    res.json({ success: true, message: `Refund for ${refund.orderCode} approved & marked Refunded!`, refund });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/refunds/admin/:id/reject
// @desc    Admin rejects refund request with note
router.put('/admin/:id/reject', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const refund = await RefundRequest.findById(req.params.id);
    if (!refund) {
      return res.status(404).json({ success: false, message: 'Refund request not found.' });
    }
    refund.status = 'rejected';
    refund.adminNote = String(req.body?.adminNote || 'Rejected by Admin after verification').trim();
    refund.processedAt = new Date();
    await refund.save();

    if (refund.requestType !== 'wallet_withdraw' && refund.order) {
      const orderDoc = await Order.findById(refund.order).catch(() => null);
      if (orderDoc) {
        orderDoc.payment.refundStatus = 'rejected';
        // If an older request had prematurely cancelled the order before Admin rejected, restore it so
        // Vendor & Admin keep their rightful shares and order stays active.
        if (orderDoc.status === 'cancelled' && String(orderDoc.payment?.status || '').toLowerCase() === 'paid') {
          orderDoc.status = 'confirmed';
          orderDoc.statusTimeline.push({
            status: 'confirmed',
            timestamp: new Date(),
            notes: `Refund request rejected by Admin — order restored & remains active.`,
          });
        }
        await orderDoc.save().catch(() => {});
      }

      // Remove any premature refund_debit / commission_reversal so Vendor & Admin keep their exact shares
      if (refund.orderCode) {
        await WalletTransaction.deleteMany({
          orderCode: refund.orderCode,
          category: { $in: ['refund_debit', 'commission_reversal'] },
        }).catch(() => {});
      }
    }

    const io = req.app.get('io');
    dispatchNotification({
      io,
      recipientUserId: refund.user || null,
      recipientEmail: refund.customerEmail || '',
      recipientRole: 'customer',
      vendorId: refund.vendor || null,
      orderId: refund.order,
      orderCode: refund.orderCode,
      title: 'Refund Request Rejected',
      body: `Refund request for ${refund.orderCode} was rejected (${refund.adminNote}). Your order remains active.`,
      type: 'order_cancelled',
    }).catch(() => {});

    res.json({ success: true, refund });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/refunds/admin/:id
// @desc    Delete a single refund / user withdrawal record
router.delete('/admin/:id', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const refund = await RefundRequest.findByIdAndDelete(req.params.id);
    if (!refund) return res.status(404).json({ success: false, message: 'Refund request not found.' });
    res.json({ success: true, message: 'Refund / withdrawal record deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
