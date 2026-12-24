const mongoose = require('mongoose');
const Vendor = require('../models/Vendor');
const Order = require('../models/Order');
const Product = require('../models/Product');
const PayoutRequest = require('../models/PayoutRequest');
const RefundRequest = require('../models/RefundRequest');
const WalletTransaction = require('../models/WalletTransaction');
const DeliveryPartner = require('../models/DeliveryPartner');
const PlatformCMS = require('../models/PlatformCMS');

const isObjId = (v) => Boolean(v && mongoose.Types.ObjectId.isValid(String(v)));

function computeOrderVendorSplit(order, vendorCommissionRate = 15) {
  const tipAmt = Math.max(0, Number(order?.pricing?.tip || 0));
  const rawFromPricing =
    Number(order?.pricing?.subtotal || 0) +
    Number(order?.pricing?.deliveryFee || 0) +
    Number(order?.pricing?.gstAmount ?? order?.pricing?.tax ?? 0) -
    Number(order?.pricing?.discount || 0);
  const grossFromTotal = Math.max(0, Number(order?.pricing?.total || 0) - tipAmt);
  const gross = Math.max(
    0,
    rawFromPricing > 0 ? rawFromPricing : grossFromTotal || Number(order?.settlement?.vendorGrossAmount || 0)
  );
  const commissionRate =
    order?.settlement?.commissionRate != null && order.settlement.commissionRate >= 0 && order?.settlement?.vendorGrossAmount > 0
      ? Number(order.settlement.commissionRate)
      : Number(vendorCommissionRate ?? 15);
  const platformCommission = Number(((gross * commissionRate) / 100).toFixed(2));
  const vendorNetAmount = Number(Math.max(0, gross - platformCommission).toFixed(2));

  return {
    grossAmount: Number(Math.max(0, gross).toFixed(2)),
    commissionRate,
    platformCommission: Math.max(0, platformCommission),
    vendorNetAmount: Math.max(0, vendorNetAmount),
  };
}

async function resolveVendorForOrder(order) {
  let vendorId = order?.vendor ? String(order.vendor) : '';
  if (!vendorId && Array.isArray(order?.items)) {
    const foundItem = order.items.find((i) => i.vendorId && isObjId(i.vendorId));
    if (foundItem) vendorId = String(foundItem.vendorId);
  }
  if (!vendorId || !isObjId(vendorId)) return null;
  return Vendor.findById(vendorId);
}

async function recordPaidOrderWalletCredits(order) {
  if (!order) return;
  const payStatus = String(order?.payment?.status || '').toLowerCase();
  const normStatus = String(order.status || '').toLowerCase();
  const isCodOrder =
    String(order?.payment?.method || '').toUpperCase() === 'COD' ||
    String(order?.payment?.paymentCollectedMethod || '').toUpperCase() === 'COD';
  const isDelivered = normStatus === 'delivered' || normStatus === 'completed';

  // For COD orders, only record wallet commission debit/credit ONCE the order is delivered with cash collected
  if (isCodOrder) {
    if (!isDelivered) return;
  } else {
    const isPaid = payStatus === 'paid' || isDelivered;
    if (!isPaid) return;
  }

  const vendor = await resolveVendorForOrder(order);
  const split = computeOrderVendorSplit(order, vendor?.commissionRate ?? 15);

  if (isCodOrder) {
    // Vendor collected full cash via Delivery Captain -> DEBIT only Admin Commission from Vendor Wallet (allows negative balance)
    if (vendor && split.platformCommission > 0) {
      const existingCodDebit = await WalletTransaction.findOne({
        ownerRole: 'vendor',
        vendor: vendor._id,
        orderCode: order.orderId,
        category: 'commission_debit',
      }).lean();

      if (!existingCodDebit) {
        await WalletTransaction.create({
          ownerRole: 'vendor',
          vendor: vendor._id,
          order: order._id,
          orderCode: order.orderId,
          type: 'debit',
          amount: split.platformCommission,
          commissionRate: split.commissionRate,
          commissionAmount: split.platformCommission,
          vendorShareAmount: split.vendorNetAmount,
          category: 'commission_debit',
          title: `COD Commission Deducted - ${order.orderId}`,
          description: `Cash collected ₹${split.grossAmount} • ${split.commissionRate}% platform fee debited`,
        }).catch(() => {});
      }
    }

    if (split.platformCommission > 0) {
      const existingAdminTx = await WalletTransaction.findOne({
        ownerRole: 'admin',
        orderCode: order.orderId,
        category: 'platform_commission',
      }).lean();

      if (!existingAdminTx) {
        await WalletTransaction.create({
          ownerRole: 'admin',
          vendor: vendor?._id || undefined,
          order: order._id,
          orderCode: order.orderId,
          type: 'credit',
          amount: split.platformCommission,
          commissionRate: split.commissionRate,
          commissionAmount: split.platformCommission,
          vendorShareAmount: split.vendorNetAmount,
          category: 'platform_commission',
          title: `COD Commission (${split.commissionRate}%) - ${order.orderId}`,
          description: `COD • ${vendor?.storeName || 'Store'} • Gross ₹${split.grossAmount}`,
        }).catch(() => {});
      }
    }
  } else {
    if (vendor && split.vendorNetAmount > 0) {
      const existingVendorTx = await WalletTransaction.findOne({
        ownerRole: 'vendor',
        vendor: vendor._id,
        orderCode: order.orderId,
        category: 'order_credit',
      }).lean();

      if (!existingVendorTx) {
        await WalletTransaction.create({
          ownerRole: 'vendor',
          vendor: vendor._id,
          order: order._id,
          orderCode: order.orderId,
          type: 'credit',
          amount: split.vendorNetAmount,
          commissionRate: split.commissionRate,
          commissionAmount: split.platformCommission,
          vendorShareAmount: split.vendorNetAmount,
          category: 'order_credit',
          title: `Order ${order.orderId} Earnings Credited`,
          description: `Net after ${split.commissionRate}% platform fee (₹${split.platformCommission})`,
        }).catch(() => {});
      }
    }

    if (split.platformCommission > 0) {
      const existingAdminTx = await WalletTransaction.findOne({
        ownerRole: 'admin',
        orderCode: order.orderId,
        category: 'platform_commission',
      }).lean();

      if (!existingAdminTx) {
        await WalletTransaction.create({
          ownerRole: 'admin',
          vendor: vendor?._id || undefined,
          order: order._id,
          orderCode: order.orderId,
          type: 'credit',
          amount: split.platformCommission,
          commissionRate: split.commissionRate,
          commissionAmount: split.platformCommission,
          vendorShareAmount: split.vendorNetAmount,
          category: 'platform_commission',
          title: `Commission (${split.commissionRate}%) - ${order.orderId}`,
          description: `${vendor?.storeName || 'Store'} • Gross ₹${split.grossAmount}`,
        }).catch(() => {});
      }
    }
  }

  // Record Delivery Captain Rider Tip Credit ONLY for Online/Wallet orders (for COD, captain keeps tip in cash directly)
  const tipAmt = Math.max(0, Number(order?.pricing?.tip ?? order?.settlement?.riderTipAmount ?? 0));
  if (!isCodOrder && tipAmt > 0 && ['delivered', 'completed'].includes(normStatus)) {
    let riderDoc = null;
    if (order.assignedRider && isObjId(order.assignedRider)) {
      riderDoc = await DeliveryPartner.findById(order.assignedRider).catch(() => null);
    }
    if (!riderDoc && order.assignedDeliveryBoyId) {
      riderDoc = await DeliveryPartner.findOne({ vendorTeamMemberId: String(order.assignedDeliveryBoyId) }).catch(() => null);
    }
    if (riderDoc) {
      const existingTipTx = await WalletTransaction.findOne({
        ownerRole: 'delivery',
        orderCode: order.orderId,
        category: 'tip_credit',
      }).lean();
      if (!existingTipTx) {
        const isVan =
          /^VAN-/i.test(String(order.orderId || '')) ||
          String(order.orderType || '').toLowerCase() === 'pet_van' ||
          /pet van/i.test(String(order.appointment?.serviceCategory || ''));
        await WalletTransaction.create({
          ownerRole: 'delivery',
          deliveryPartner: riderDoc._id,
          deliveryEmail: String(riderDoc.email || '').toLowerCase(),
          user: riderDoc.user || undefined,
          order: order._id,
          orderCode: order.orderId,
          type: 'credit',
          amount: tipAmt,
          category: 'tip_credit',
          title: `Customer Tip • Order ${order.orderId}`,
          description: `${order.customerName || 'Pet Parent'} • ${isVan ? 'PetVan Service' : vendor?.storeName || 'Store Delivery'}`,
        }).catch(() => {});
      }
    }
  }
}

async function computeVendorWalletData(vendor) {
  if (!vendor) {
    return {
      availableBalance: 0,
      grossCredited: 0,
      commissionDeducted: 0,
      refundDebited: 0,
      withdrawnAmount: 0,
      pendingWithdrawals: 0,
      commissionRate: 12,
      transactions: [],
      payouts: [],
    };
  }

  const vendorIdStr = vendor._id.toString();
  const vendorProductIds = await Product.find({ vendor: vendor._id }).distinct('_id');
  const vendorEmail = String(vendor.email || '').toLowerCase().trim();

  const [orders, payouts, refundRequests] = await Promise.all([
    Order.find({
      $or: [
        { vendor: vendor._id },
        { 'items.vendorId': vendorIdStr },
        ...(vendorProductIds.length ? [{ 'items.product': { $in: vendorProductIds } }] : []),
      ],
    })
      .sort({ createdAt: -1 })
      .lean(),
    vendorEmail
      ? PayoutRequest.find({ vendorEmail }).sort({ createdAt: -1 }).lean()
      : [],
    RefundRequest.find({ vendor: vendor._id }).sort({ createdAt: -1 }).lean(),
  ]);

  const refundByOrderCode = new Map();
  refundRequests.forEach((r) => {
    refundByOrderCode.set(String(r.orderCode), r);
  });

  let grossCredited = 0;
  let commissionDeducted = 0;
  let codCommissionDebited = 0;
  let netCredited = 0;
  let refundDebited = 0;
  const transactions = [];

  for (const ord of orders) {
    const payStatus = String(ord?.payment?.status || '').toLowerCase();
    const ordStatus = String(ord?.status || '').toLowerCase();
    const isCodOrder =
      String(ord?.payment?.method || '').toUpperCase() === 'COD' ||
      String(ord?.payment?.paymentCollectedMethod || '').toUpperCase() === 'COD';
    const isDelivered = ordStatus === 'delivered' || ordStatus === 'completed';

    if (isCodOrder) {
      if (!isDelivered) continue;
      const split = computeOrderVendorSplit(ord, vendor.commissionRate ?? 15);
      grossCredited += split.grossAmount;
      commissionDeducted += split.platformCommission;
      codCommissionDebited += split.platformCommission;

      transactions.push({
        id: `cod-comm-${ord._id}`,
        orderCode: ord.orderId,
        type: 'debit',
        category: 'commission_debit',
        paymentMethod: 'COD',
        amount: split.platformCommission,
        grossAmount: split.grossAmount,
        commissionRate: split.commissionRate,
        commissionAmount: split.platformCommission,
        title: `COD Commission • ${ord.orderId}`,
        subtitle: `Cash collected ₹${split.grossAmount} • −${split.commissionRate}% Admin fee: ₹${split.platformCommission}`,
        createdAt: ord.updatedAt || ord.createdAt,
      });
      continue;
    }

    const wasPaidOrDelivered =
      payStatus === 'paid' ||
      payStatus === 'refunded' ||
      isDelivered ||
      Boolean(ord?.payment?.refundMode) ||
      refundByOrderCode.has(String(ord.orderId));

    if (!wasPaidOrDelivered) continue;

    const split = computeOrderVendorSplit(ord, vendor.commissionRate ?? 15);
    grossCredited += split.grossAmount;
    commissionDeducted += split.platformCommission;
    netCredited += split.vendorNetAmount;

    transactions.push({
      id: `credit-${ord._id}`,
      orderCode: ord.orderId,
      type: 'credit',
      category: 'order_credit',
      amount: split.vendorNetAmount,
      grossAmount: split.grossAmount,
      commissionRate: split.commissionRate,
      commissionAmount: split.platformCommission,
      title: `Order ${ord.orderId}`,
      subtitle: `Credited ₹${split.vendorNetAmount} (Total ₹${split.grossAmount} − ${split.commissionRate}% Admin fee: ₹${split.platformCommission})`,
      createdAt: ord.createdAt,
    });

    const refReq = refundByOrderCode.get(String(ord.orderId));
    const isCancelledOrRefunded =
      ordStatus === 'cancelled' ||
      payStatus === 'refunded' ||
      Boolean(refReq && refReq.status !== 'rejected' && refReq.status !== 'pending_admin');

    if (isCancelledOrRefunded) {
      const debAmt = Number(refReq?.vendorShareAmount ?? split.vendorNetAmount) || 0;
      refundDebited += debAmt;
      transactions.push({
        id: `refund-${ord._id}`,
        orderCode: ord.orderId,
        type: 'debit',
        category: 'refund_debit',
        amount: debAmt,
        title: `Order Cancelled - Refunded`,
        subtitle: `${ord.orderId} • Debited from wallet`,
        status: refReq?.status || 'refunded',
        createdAt: refReq?.createdAt || ord.updatedAt || ord.createdAt,
      });
    }
  }

  let withdrawnAmount = 0;
  let pendingWithdrawals = 0;
  for (const p of payouts) {
    if (p.status === 'approved') {
      withdrawnAmount += Number(p.amount || 0);
    } else if (p.status === 'pending') {
      pendingWithdrawals += Number(p.amount || 0);
    }
    transactions.push({
      id: `payout-${p._id}`,
      orderCode: '',
      type: 'debit',
      category: 'withdrawal_debit',
      amount: Number(p.amount || 0),
      status: p.status,
      proofReceipt: p.proofReceipt || '',
      adminNote: p.adminNote || '',
      title: `Withdrawal (${String(p.method || 'UPI').toUpperCase()})`,
      subtitle:
        p.status === 'approved'
          ? (p.adminNote || 'Approved & Debited')
          : p.status === 'rejected'
            ? `Rejected • Not Debited${p.adminNote ? ` • ${p.adminNote}` : ''}`
            : 'Pending Admin Approval (Not Debited yet)',
      createdAt: p.createdAt,
    });
  }

  transactions.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const round2 = (n) => Number(Number(n || 0).toFixed(2));
  // Allow negative balance when COD commission exceeds online wallet credits
  const availableBalance = round2(netCredited - refundDebited - withdrawnAmount - codCommissionDebited);

  return {
    availableBalance,
    grossCredited: round2(grossCredited),
    commissionDeducted: round2(commissionDeducted),
    codCommissionDebited: round2(codCommissionDebited),
    netCredited: round2(netCredited),
    refundDebited: round2(refundDebited),
    withdrawnAmount: round2(withdrawnAmount),
    pendingWithdrawals: round2(pendingWithdrawals),
    commissionRate: Number(vendor.commissionRate ?? 15),
    transactions,
    payouts,
  };
}

async function computeAdminWalletData() {
  const [vendors, orders, payouts, refunds, cmsDoc] = await Promise.all([
    Vendor.find().sort({ storeName: 1 }).lean(),
    Order.find({
      $or: [
        { 'payment.status': { $in: ['paid', 'refunded'] } },
        { status: 'delivered' },
        { status: 'cancelled' },
      ],
    })
      .sort({ createdAt: -1 })
      .lean(),
    PayoutRequest.find().sort({ createdAt: -1 }).lean(),
    RefundRequest.find().sort({ createdAt: -1 }).lean(),
    PlatformCMS.findOne({ key: 'main' }).select('globalCommissionRate adminHiddenRevenueTxIds').lean().catch(() => null),
  ]);
  const cmsFallback = cmsDoc || (await PlatformCMS.findOne().select('globalCommissionRate adminHiddenRevenueTxIds').lean().catch(() => null));
  const globalCommissionRate = Number(cmsFallback?.globalCommissionRate ?? 15);
  const hiddenTxSet = new Set(Array.isArray(cmsFallback?.adminHiddenRevenueTxIds) ? cmsFallback.adminHiddenRevenueTxIds : []);

  const vendorMap = new Map(vendors.map((v) => [v._id.toString(), v]));
  const refundByOrderCode = new Map(refunds.map((r) => [String(r.orderCode), r]));
  const approvedPayoutsByEmail = new Map();
  const pendingPayoutsByEmail = new Map();

  for (const p of payouts) {
    const em = String(p.vendorEmail || '').toLowerCase().trim();
    if (!em) continue;
    if (p.status === 'approved') {
      approvedPayoutsByEmail.set(em, (approvedPayoutsByEmail.get(em) || 0) + Number(p.amount || 0));
    } else if (p.status === 'pending') {
      pendingPayoutsByEmail.set(em, (pendingPayoutsByEmail.get(em) || 0) + Number(p.amount || 0));
    }
  }

  const perVendor = new Map();
  for (const v of vendors) {
    const em = String(v.email || '').toLowerCase().trim();
    const withdrawn = approvedPayoutsByEmail.get(em) || 0;
    const pendingWithdraw = pendingPayoutsByEmail.get(em) || 0;
    perVendor.set(v._id.toString(), {
      vendorId: v._id.toString(),
      storeName: v.storeName || v.fullName || 'Store',
      fullName: v.fullName || '',
      email: v.email || '',
      phone: v.phone || '',
      storeImage: v.storeImage || v.photos?.storeFront || '',
      vendorStatus: v.status || 'pending',
      commissionRate: Number(v.commissionRate ?? globalCommissionRate ?? 15),
      ordersCount: 0,
      cancelledOrdersCount: 0,
      grossAmount: 0,
      platformCommission: 0,
      codCommissionDebited: 0,
      commissionReversed: 0,
      vendorCredited: 0,
      refundDebited: 0,
      netEarned: 0,
      withdrawnAmount: withdrawn,
      pendingWithdrawals: pendingWithdraw,
      availableWalletBalance: 0,
      purchaseDetails: [],
      _productMap: new Map(),
    });
  }

  let totalOnlineCollected = 0;
  let totalCommissionEarned = 0;
  let totalCodCommissionEarned = 0;
  let totalCommissionReversed = 0;
  let totalRefundedToUsers = 0;
  let totalDeliveryAndGstRetained = 0;
  const adminTransactions = [];

  for (const ord of orders) {
    const payStatus = String(ord?.payment?.status || '').toLowerCase();
    const ordStatus = String(ord?.status || '').toLowerCase();
    const isCodOrder =
      String(ord?.payment?.method || '').toUpperCase() === 'COD' ||
      String(ord?.payment?.paymentCollectedMethod || '').toUpperCase() === 'COD';
    const isDelivered = ordStatus === 'delivered' || ordStatus === 'completed';
    const refReq = refundByOrderCode.get(String(ord.orderId));

    if (isCodOrder && !isDelivered) continue;

    const wasPaid =
      isCodOrder
        ? isDelivered
        : (payStatus === 'paid' ||
            payStatus === 'refunded' ||
            isDelivered ||
            Boolean(ord?.payment?.refundMode) ||
            Boolean(refReq));

    if (!wasPaid) continue;

    const totalAmt = Number(ord?.pricing?.total || 0);
    const vId = ord.vendor
      ? ord.vendor.toString()
      : ord.items?.find((i) => i.vendorId && isObjId(i.vendorId))?.vendorId?.toString() || '';
    const vDoc = vId ? vendorMap.get(vId) : null;
    const split = computeOrderVendorSplit(ord, vDoc?.commissionRate ?? globalCommissionRate ?? 15);

    if (!isCodOrder) {
      totalOnlineCollected += totalAmt;
    }

    const isCancelledOrRefunded =
      ordStatus === 'cancelled' ||
      payStatus === 'refunded' ||
      Boolean(refReq && refReq.status !== 'rejected' && refReq.status !== 'pending_admin');

    if (!isCancelledOrRefunded && !hiddenTxSet.has(`adm-comm-${ord._id}`)) {
      totalCommissionEarned += split.platformCommission;
      if (isCodOrder) totalCodCommissionEarned += split.platformCommission;
    }
    if (isCancelledOrRefunded && !hiddenTxSet.has(`adm-rev-${ord._id}`)) {
      totalCommissionEarned += split.platformCommission;
    }

    // Delivery Fee & GST belong to Vendor Gross (Admin takes ONLY commission % of Subtotal + Delivery Fee + GST)
    const deliveryPlusGst = 0;

    const vRow = vId ? perVendor.get(vId) : null;
    if (vRow) {
      vRow.ordersCount += 1;
      vRow.grossAmount += split.grossAmount;
      if (isCodOrder) {
        vRow.codCommissionDebited += split.platformCommission;
      } else {
        vRow.vendorCredited += split.vendorNetAmount;
      }
    }

    if (isCancelledOrRefunded) {
      const txId = `adm-rev-${ord._id}`;
      const isHidden = hiddenTxSet.has(txId);
      const refundedAmt = Number(refReq?.refundAmount ?? totalAmt);
      const revComm = Number(refReq?.adminCommissionAmount ?? split.platformCommission);
      const revVendor = Number(refReq?.vendorShareAmount ?? split.vendorNetAmount);

      if (!isHidden) {
        totalCommissionReversed += revComm;
        totalRefundedToUsers += refundedAmt;
      }

      if (vRow) {
        vRow.cancelledOrdersCount += 1;
        vRow.commissionReversed += revComm;
        vRow.refundDebited += revVendor;
      }

      if (!isHidden) {
        adminTransactions.push({
          id: txId,
          orderCode: ord.orderId,
          vendorName: vDoc?.storeName || 'Direct Store',
          type: 'debit',
          amount: refundedAmt,
          commissionAmount: revComm,
          vendorShareAmount: revVendor,
          title: `Refund ${ord.orderId} (${refReq?.refundMode === 'wallet' ? 'Wallet' : 'Account'})`,
          subtitle: `Vendor ₹${revVendor} + Admin Commission ₹${revComm}`,
          status: refReq?.status || 'refunded',
          createdAt: refReq?.processedAt || refReq?.createdAt || ord.updatedAt || ord.createdAt,
        });
      }
    } else {
      const txId = `adm-comm-${ord._id}`;
      const isHidden = hiddenTxSet.has(txId);
      totalDeliveryAndGstRetained += deliveryPlusGst;
      if (vRow) {
        vRow.platformCommission += split.platformCommission;

        // Attribute per-product & per-user purchase earnings for this vendor
        const matchedItems = Array.isArray(ord.items) && ord.items.length > 0
          ? ord.items.filter((it) => !it.vendorId || String(it.vendorId) === vId)
          : [];
        const itemsForOrder = matchedItems.length > 0
          ? matchedItems
          : [
              {
                title: ord.appointment?.serviceCategory || ord.items?.[0]?.title || `Order ${ord.orderId}`,
                price: split.grossAmount,
                quantity: 1,
                type: ord.appointment?.serviceCategory ? 'service' : 'product',
                image: ord.items?.[0]?.image || '',
              },
            ];
        const itemsRawSum = itemsForOrder.reduce(
          (acc, it) => acc + Math.max(0, Number(it.price || 0) * Math.max(1, Number(it.quantity || 1))),
          0
        );

        itemsForOrder.forEach((it, idx) => {
          const qty = Math.max(1, Number(it.quantity || 1));
          const unitPrice = Math.max(0, Number(it.price || 0));
          const lineRaw = unitPrice * qty;
          const shareRatio = itemsRawSum > 0 ? lineRaw / itemsRawSum : 1 / itemsForOrder.length;
          const itemGross = Math.round(split.grossAmount * shareRatio);
          const itemComm = Math.round(split.platformCommission * shareRatio);
          const itemNet = Math.max(0, itemGross - itemComm);
          const prodTitle = String(it.title || 'Product / Service').trim();
          const pKey = it.product ? String(it.product) : prodTitle.toLowerCase();

          const existingProd = vRow._productMap.get(pKey) || {
            productKey: pKey,
            title: prodTitle,
            image: it.image || '',
            type: it.type || 'product',
            unitsSold: 0,
            ordersCount: 0,
            grossAmount: 0,
            commissionAmount: 0,
            vendorEarnedAmount: 0,
          };
          existingProd.unitsSold += qty;
          existingProd.ordersCount += 1;
          existingProd.grossAmount += itemGross;
          existingProd.commissionAmount += itemComm;
          existingProd.vendorEarnedAmount += itemNet;
          if (!existingProd.image && it.image) existingProd.image = it.image;
          vRow._productMap.set(pKey, existingProd);

          vRow.purchaseDetails.push({
            id: `${ord._id}-${idx}`,
            orderCode: ord.orderId,
            customerName: ord.customerName || 'Pet Parent',
            customerPhone: ord.customerPhone || '',
            customerEmail: ord.customerEmail || '',
            productTitle: prodTitle,
            image: it.image || '',
            type: it.type || 'product',
            quantity: qty,
            unitPrice,
            grossAmount: itemGross,
            commissionRate: split.commissionRate,
            commissionAmount: itemComm,
            vendorEarnedAmount: itemNet,
            paymentMethod: ord.payment?.method || 'ONLINE',
            orderStatus: ord.status || 'paid',
            createdAt: ord.createdAt,
          });
        });
      }
      if (!isHidden) {
        adminTransactions.push({
          id: txId,
          orderCode: ord.orderId,
          vendorName: vDoc?.storeName || 'Direct Store',
          paymentMethod: isCodOrder ? 'COD' : (ord.payment?.method || 'ONLINE'),
          type: 'credit',
          amount: split.platformCommission,
          grossAmount: split.grossAmount,
          commissionRate: split.commissionRate,
          vendorShareAmount: split.vendorNetAmount,
          title: isCodOrder
            ? `💵 COD Commission (${split.commissionRate}%) - ${ord.orderId}`
            : `Platform Commission (${split.commissionRate}%) - ${ord.orderId}`,
          subtitle: isCodOrder
            ? `COD Cash • ${vDoc?.storeName || 'Store'} • Gross ₹${split.grossAmount} • Debited from vendor wallet`
            : `${vDoc?.storeName || 'Store'} • Gross ₹${split.grossAmount} • Vendor ₹${split.vendorNetAmount}`,
          status: 'credited',
          createdAt: ord.createdAt,
        });
      }
    }
  }

  let totalDisbursedToVendors = 0;
  let totalVendorPayableBalances = 0;
  let pendingVendorWithdrawals = 0;
  let totalAllVendorsEarned = 0;
  let totalVendorsPaidOrders = 0;
  const vendorBreakdown = [];

  for (const row of perVendor.values()) {
    row.netEarned = Number((row.vendorCredited - row.refundDebited).toFixed(2));
    // Allow negative balance when COD commission exceeds online credits
    row.availableWalletBalance = Number(
      (row.vendorCredited - row.refundDebited - row.withdrawnAmount - row.codCommissionDebited).toFixed(2)
    );
    row.productBreakdown = Array.from(row._productMap.values()).sort(
      (a, b) => b.vendorEarnedAmount - a.vendorEarnedAmount
    );
    delete row._productMap;
    row.purchaseDetails.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    totalDisbursedToVendors += row.withdrawnAmount;
    totalVendorPayableBalances += row.availableWalletBalance;
    pendingVendorWithdrawals += row.pendingWithdrawals;
    totalAllVendorsEarned += row.netEarned;
    totalVendorsPaidOrders += Math.max(0, row.ordersCount - row.cancelledOrdersCount);

    if (
      row.ordersCount > 0 ||
      row.withdrawnAmount > 0 ||
      row.pendingWithdrawals > 0 ||
      row.vendorStatus === 'approved'
    ) {
      vendorBreakdown.push(row);
    }
  }

  vendorBreakdown.sort((a, b) => b.netEarned - a.netEarned || b.grossAmount - a.grossAmount);
  adminTransactions.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const netCommissionRevenue = Math.max(0, totalCommissionEarned - totalCommissionReversed);
  const adminWalletBalance = netCommissionRevenue;
  const netCashHeldAfterPayouts = Math.max(
    0,
    totalOnlineCollected - totalRefundedToUsers - totalDisbursedToVendors
  );
  const creditedCount = adminTransactions.filter((t) => t.type === 'credit').length;
  const debitedCount = adminTransactions.filter((t) => t.type === 'debit').length;

  return {
    adminWallet: {
      adminWalletBalance,
      globalCommissionRate,
      netCommissionRevenue,
      totalCommissionEarned,
      totalCommissionReversed,
      totalDeliveryAndGstRetained: 0,
      totalOnlineCollected,
      totalRefundedToUsers,
      totalDisbursedToVendors,
      totalVendorPayableBalances,
      pendingVendorWithdrawals,
      netCashHeldAfterPayouts,
      totalAllVendorsEarned,
      totalVendorsPaidOrders,
      creditedCount,
      debitedCount,
      transactionsCount: adminTransactions.length,
    },
    vendorBreakdown,
    transactions: adminTransactions.slice(0, 150),
  };
}

async function resolveDeliveryPartnerForUser(reqUser) {
  if (!reqUser) return null;
  const orQ = [];
  if (reqUser._id && isObjId(String(reqUser._id))) {
    orQ.push({ user: reqUser._id });
  }
  const em = String(reqUser.email || '').toLowerCase().trim();
  if (em) orQ.push({ email: em });
  const ph = String(reqUser.phone || '').trim();
  if (ph) orQ.push({ phone: ph });
  if (orQ.length === 0) return null;
  return DeliveryPartner.findOne({ $or: orQ });
}

async function computeDeliveryWalletData(rider) {
  if (!rider) {
    return {
      availableBalance: 0,
      withdrawableBalance: 0,
      totalTipsCredited: 0,
      withdrawnAmount: 0,
      pendingWithdrawals: 0,
      totalTipsOrdersCount: 0,
      transactions: [],
      payouts: [],
    };
  }

  const riderEmail = String(rider.email || '').toLowerCase().trim();
  const orderOr = [{ assignedRider: rider._id }];
  if (rider.vendorTeamMemberId) {
    orderOr.push({ assignedDeliveryBoyId: String(rider.vendorTeamMemberId) });
  }

  const payoutOr = [{ ownerRole: 'delivery', deliveryPartner: rider._id }];
  if (riderEmail) {
    payoutOr.push({ ownerRole: 'delivery', vendorEmail: riderEmail });
  }

  const [completedTipOrders, payouts, extraTx] = await Promise.all([
    Order.find({
      $and: [
        { $or: orderOr },
        { status: { $in: ['delivered', 'completed'] } },
        { $or: [{ 'pricing.tip': { $gt: 0 } }, { 'settlement.riderTipAmount': { $gt: 0 } }] },
      ],
    })
      .populate('vendor', 'storeName')
      .sort({ updatedAt: -1, createdAt: -1 })
      .lean(),
    PayoutRequest.find({ $or: payoutOr }).sort({ createdAt: -1 }).lean(),
    WalletTransaction.find({
      ownerRole: 'delivery',
      $or: [
        { deliveryPartner: rider._id },
        ...(riderEmail ? [{ deliveryEmail: riderEmail }] : []),
      ],
      category: { $ne: 'withdrawal_debit' },
    })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const txMap = new Map();
  let totalTipsCredited = 0;
  let totalTipsOrdersCount = 0;

  for (const ord of completedTipOrders) {
    const tipAmt = Math.max(0, Number(ord?.pricing?.tip ?? ord?.settlement?.riderTipAmount ?? 0));
    if (tipAmt <= 0) continue;

    const isCodOrder =
      String(ord?.payment?.method || '').toUpperCase() === 'COD' ||
      String(ord?.payment?.paymentCollectedMethod || '').toUpperCase() === 'COD';

    const isVan =
      /^VAN-/i.test(String(ord.orderId || '')) ||
      String(ord.orderType || '').toLowerCase() === 'pet_van' ||
      /pet van/i.test(String(ord.appointment?.serviceCategory || ''));
    const storeLabel = ord.vendor?.storeName || ord.items?.[0]?.vendorName || (isVan ? 'PetVan Service' : 'Store Delivery');

    if (isCodOrder) {
      txMap.set(String(ord.orderId), {
        id: `tip-${ord._id}`,
        orderCode: ord.orderId,
        type: 'credit',
        category: 'tip_credit',
        amount: tipAmt,
        status: 'cash_received',
        title: `Cash Tip (COD) • Order ${ord.orderId}`,
        subtitle: `${ord.customerName || 'Pet Parent'} • ${storeLabel} • Kept in cash (not withdrawable)`,
        proofReceipt: '',
        adminNote: '',
        createdAt: ord.updatedAt || ord.createdAt,
      });
      continue;
    }

    totalTipsCredited += tipAmt;
    totalTipsOrdersCount += 1;

    txMap.set(String(ord.orderId), {
      id: `tip-${ord._id}`,
      orderCode: ord.orderId,
      type: 'credit',
      category: 'tip_credit',
      amount: tipAmt,
      status: 'credited',
      title: `Customer Tip • Order ${ord.orderId}`,
      subtitle: `${ord.customerName || 'Pet Parent'} • ${storeLabel}`,
      proofReceipt: '',
      adminNote: '',
      createdAt: ord.updatedAt || ord.createdAt,
    });
  }

  for (const wt of extraTx) {
    if (wt.category === 'tip_credit' && wt.orderCode && txMap.has(String(wt.orderCode))) {
      continue;
    }
    if (wt.type === 'credit') {
      totalTipsCredited += Number(wt.amount || 0);
    }
    txMap.set(`wt-${wt._id}`, {
      id: `wt-${wt._id}`,
      orderCode: wt.orderCode || '',
      type: wt.type,
      category: wt.category || 'tip_credit',
      amount: Number(wt.amount || 0),
      status: wt.type === 'credit' ? 'credited' : 'debited',
      title: wt.title || 'Wallet Transaction',
      subtitle: wt.description || '',
      proofReceipt: wt.proofReceipt || '',
      adminNote: '',
      createdAt: wt.createdAt,
    });
  }

  const transactions = Array.from(txMap.values());
  let withdrawnAmount = 0;
  let pendingWithdrawals = 0;

  for (const p of payouts) {
    const amt = Number(p.amount || 0);
    if (p.status === 'approved') {
      withdrawnAmount += amt;
    } else if (p.status === 'pending') {
      pendingWithdrawals += amt;
    }
    const methodLabel = String(p.method || 'UPI').toUpperCase();
    transactions.push({
      id: `payout-${p._id}`,
      payoutId: String(p._id),
      orderCode: '',
      type: 'debit',
      category: 'withdrawal_debit',
      amount: amt,
      status: p.status,
      method: p.method,
      upiId: p.upiId || '',
      qrImage: p.qrImage || '',
      bankDetails: p.bankDetails || {},
      proofReceipt: p.proofReceipt || '',
      adminNote: p.adminNote || '',
      title: `Tip Withdrawal (${methodLabel})`,
      subtitle:
        p.status === 'approved'
          ? `Approved & Debited${p.adminNote ? ` • ${p.adminNote}` : ''}`
          : p.status === 'rejected'
          ? `Rejected • Not Debited${p.adminNote ? ` • ${p.adminNote}` : ''}`
          : 'Pending Admin Approval (Not Debited yet)',
      createdAt: p.createdAt,
    });
  }

  transactions.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const availableBalance = Math.max(0, totalTipsCredited - withdrawnAmount);
  const withdrawableBalance = Math.max(0, availableBalance - pendingWithdrawals);

  return {
    availableBalance,
    withdrawableBalance,
    totalTipsCredited,
    withdrawnAmount,
    pendingWithdrawals,
    totalTipsOrdersCount,
    transactions,
    payouts,
  };
}

module.exports = {
  computeOrderVendorSplit,
  resolveVendorForOrder,
  recordPaidOrderWalletCredits,
  computeVendorWalletData,
  computeAdminWalletData,
  resolveDeliveryPartnerForUser,
  computeDeliveryWalletData,
};
