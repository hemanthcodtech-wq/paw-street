const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Vendor = require('../models/Vendor');
const User = require('../models/User');
const WalletTransaction = require('../models/WalletTransaction');
const RefundRequest = require('../models/RefundRequest');
const { protect } = require('../middleware/authMiddleware');
const { sendOrderConfirmationEmail } = require('../config/email');
const { dispatchNotification, resolveOrderVendorAndRider } = require('../utils/notify');
const { recordPaidOrderWalletCredits, computeOrderVendorSplit, resolveVendorForOrder } = require('../utils/walletHelpers');
const { getOrAssignUserDeliveryOtp } = require('../utils/deliveryPin');

const isMongoObjectId = (id) => id && /^[a-f\d]{24}$/i.test(id);
const escapeRegex = (str) => (str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toLocalIsoDate = (d = new Date()) => {
  const dt = new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const normalizeSlotString = (raw) =>
  String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*(?:to|→|–|-)\s*/gi, ' - ')
    .toLowerCase();

const extractSlotInfoFromOrder = (ord) => {
  const scheduled = String(ord?.appointment?.scheduledSlot || '');
  let bookingDate = String(ord?.appointment?.bookingDate || '').trim();
  if (!bookingDate) {
    const isoMatch = /\b(\d{4}-\d{2}-\d{2})\b/.exec(scheduled);
    if (isoMatch) {
      bookingDate = isoMatch[1];
    } else {
      const baseDate = ord?.createdAt ? new Date(ord.createdAt) : new Date();
      if (/tomorrow/i.test(scheduled)) {
        baseDate.setDate(baseDate.getDate() + 1);
      }
      bookingDate = toLocalIsoDate(baseDate);
    }
  }

  let slotLabel = String(ord?.appointment?.slotLabel || '').trim();
  if (!slotLabel && scheduled) {
    const parenMatch = /\(([^)]+)\)\s*$/.exec(scheduled);
    if (parenMatch && /\d{1,2}:\d{2}/.test(parenMatch[1])) {
      slotLabel = parenMatch[1].trim();
    } else if (scheduled.includes(',')) {
      const afterComma = scheduled.split(',').pop().trim();
      if (/\d{1,2}:\d{2}/.test(afterComma)) slotLabel = afterComma;
    } else if (/\d{1,2}:\d{2}/.test(scheduled)) {
      slotLabel = scheduled;
    }
  }

  return { bookingDate, slotLabel };
};

const deductStockForOrder = async (order) => {
  if (!order || !order.items || !Array.isArray(order.items)) return;

  for (const item of order.items) {
    if (item.type === 'service') continue;
    const qty = Math.max(1, Number(item.quantity) || 1);

    let productDoc = null;

    if (item.product && mongoose.Types.ObjectId.isValid(item.product)) {
      productDoc = await Product.findById(item.product);
    }

    if (!productDoc && item.title) {
      const cleanTitle = item.title.replace(/\s*\([^)]*\)$/, '').trim();
      const escapedClean = escapeRegex(cleanTitle);
      const query = {
        $or: [
          { title: item.title },
          { title: cleanTitle },
          { title: { $regex: new RegExp(`^${escapedClean}$`, 'i') } }
        ]
      };
      if (item.vendorId && mongoose.Types.ObjectId.isValid(item.vendorId)) {
        query.vendor = item.vendorId;
      }
      productDoc = await Product.findOne(query);

      if (!productDoc) {
        delete query.vendor;
        productDoc = await Product.findOne(query);
      }
    }

    if (productDoc && productDoc.type !== 'service') {
      const variantLabel = String(
        item.serviceMode || item.weight || item.selectedSize || (/\(([^)]+)\)$/.exec(item.title || '')?.[1]) || ''
      ).trim().toLowerCase();
      if (Array.isArray(productDoc.variants) && productDoc.variants.length > 0) {
        let matchIdx = -1;
        if (variantLabel && variantLabel !== 'standard') {
          matchIdx = productDoc.variants.findIndex(
            (v) => String(v.label || '').trim().toLowerCase() === variantLabel
          );
        }
        if (matchIdx < 0 && Number(item.price) > 0) {
          matchIdx = productDoc.variants.findIndex(
            (v) => Number(v.price) === Number(item.price) && (Number(v.stock) || 0) > 0
          );
          if (matchIdx < 0) {
            matchIdx = productDoc.variants.findIndex((v) => Number(v.price) === Number(item.price));
          }
        }
        if (matchIdx < 0) {
          matchIdx = productDoc.variants.findIndex((v) => (Number(v.stock) || 0) > 0);
        }
        if (matchIdx < 0) matchIdx = 0;

        const curVarStock = typeof productDoc.variants[matchIdx].stock === 'number'
          ? productDoc.variants[matchIdx].stock
          : (Number(productDoc.variants[matchIdx].stock) || (typeof productDoc.stock === 'number' ? productDoc.stock : 0));
        productDoc.variants[matchIdx].stock = Math.max(0, curVarStock - qty);
        productDoc.markModified('variants');
        productDoc.stock = productDoc.variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0);
      } else {
        const currentStock = typeof productDoc.stock === 'number' ? productDoc.stock : (Number(productDoc.stock) || 0);
        productDoc.stock = Math.max(0, currentStock - qty);
      }
      await productDoc.save();
    }
  }
};

const restoreStockForOrder = async (order) => {
  if (!order || !order.items || !Array.isArray(order.items)) return;

  for (const item of order.items) {
    if (item.type === 'service') continue;
    const qty = Math.max(1, Number(item.quantity) || 1);

    let productDoc = null;

    if (item.product && mongoose.Types.ObjectId.isValid(item.product)) {
      productDoc = await Product.findById(item.product);
    }

    if (!productDoc && item.title) {
      const cleanTitle = item.title.replace(/\s*\([^)]*\)$/, '').trim();
      const escapedClean = escapeRegex(cleanTitle);
      const query = {
        $or: [
          { title: item.title },
          { title: cleanTitle },
          { title: { $regex: new RegExp(`^${escapedClean}$`, 'i') } }
        ]
      };
      if (item.vendorId && mongoose.Types.ObjectId.isValid(item.vendorId)) {
        query.vendor = item.vendorId;
      }
      productDoc = await Product.findOne(query);

      if (!productDoc) {
        delete query.vendor;
        productDoc = await Product.findOne(query);
      }
    }

    if (productDoc && productDoc.type !== 'service') {
      const variantLabel = String(
        item.serviceMode || item.weight || item.selectedSize || (/\(([^)]+)\)$/.exec(item.title || '')?.[1]) || ''
      ).trim().toLowerCase();
      if (Array.isArray(productDoc.variants) && productDoc.variants.length > 0 && variantLabel) {
        const matchIdx = productDoc.variants.findIndex(
          (v) => String(v.label || '').trim().toLowerCase() === variantLabel
        );
        if (matchIdx >= 0) {
          const curVarStock = typeof productDoc.variants[matchIdx].stock === 'number' ? productDoc.variants[matchIdx].stock : 0;
          productDoc.variants[matchIdx].stock = curVarStock + qty;
          productDoc.markModified('variants');
          productDoc.stock = productDoc.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
        } else {
          const currentStock = typeof productDoc.stock === 'number' ? productDoc.stock : 0;
          productDoc.stock = currentStock + qty;
        }
      } else {
        const currentStock = typeof productDoc.stock === 'number' ? productDoc.stock : 0;
        productDoc.stock = currentStock + qty;
      }
      await productDoc.save();
    }
  }
};

// @route   POST /api/orders
// @desc    Place a new pet essentials / service order
router.post('/', protect, async (req, res) => {
  try {
    const {
      customerName,
      customerEmail,
      customerPhone,
      items,
      shippingAddress,
      pricing,
      payment,
      appointment
    } = req.body;

    const orderPrefix = (items || []).some(item => item.type === 'service') ? 'BKG' : 'PAWS';
    const orderId = `${orderPrefix}-${Math.floor(100000 + Math.random() * 900000)}`;
    const deliveryOtp = await getOrAssignUserDeliveryOtp({
      userId: req.user?._id,
      email: customerEmail || req.user?.email || '',
    });
    const normalizedItems = (items || []).map(item => {
      const productId = isMongoObjectId(item.product || item.id || item._id) ? (item.product || item.id || item._id) : null;
      const rawVendor = item.vendorId && typeof item.vendorId === 'object'
        ? (item.vendorId._id || item.vendorId.id || '')
        : (item.vendorId && item.vendorId !== '[object Object]'
            ? item.vendorId
            : (item.vendor && typeof item.vendor === 'object'
                ? (item.vendor._id || item.vendor.id || '')
                : (item.vendor && item.vendor !== '[object Object]' ? item.vendor : '')));
      return {
        product: productId,
        title: item.name || item.title || 'Pet Product',
        image: item.image || '/images/prod_drools.jpg',
        price: Number(item.price) || 0,
        quantity: Math.max(1, Number(item.quantity) || 1),
        vendorId: rawVendor ? String(rawVendor) : '',
        vendorName: item.storeName || item.vendorName || '',
        type: item.type || (item.category === 'Veterinary' || item.isService ? 'service' : 'product'),
        serviceMode: item.serviceMode || item.selectedSize || item.size || ''
      };
    });

    // Server-side idempotency guard: prevent accidental double-tap / duplicate orders within 12 seconds
    const firstItemTitle = normalizedItems[0]?.title || '';
    const orderTotalNum = Number(pricing?.total ?? 0);
    const recentCutoff = new Date(Date.now() - 12000);
    const dupQuery = {
      createdAt: { $gte: recentCutoff },
      'pricing.total': orderTotalNum,
      ...(req.user?._id ? { user: req.user._id } : { customerPhone: customerPhone || '' }),
      ...(firstItemTitle ? { 'items.0.title': firstItemTitle } : {})
    };
    const recentDup = await Order.findOne(dupQuery).sort({ createdAt: -1 });
    if (recentDup) {
      return res.status(200).json({
        success: true,
        duplicatePrevented: true,
        message: 'Order already placed!',
        order: recentDup
      });
    }

    const firstVendorItem = normalizedItems.find(item => item.vendorId && isMongoObjectId(item.vendorId));
    const uniqueVendorIds = [...new Set(normalizedItems.map(i => i.vendorId).filter(id => id && isMongoObjectId(id)))];
    if (uniqueVendorIds.length > 0) {
      const storeDocs = await Vendor.find({ _id: { $in: uniqueVendorIds } }).select('storeName status isStoreOpen').lean();
      const storeMap = new Map(storeDocs.map(v => [String(v._id), v]));
      for (const vid of uniqueVendorIds) {
        const vDoc = storeMap.get(String(vid));
        if (!vDoc || vDoc.status !== 'approved') {
          return res.status(409).json({
            success: false,
            message: `Store "${vDoc?.storeName || 'Selected store'}" is currently deactivated or unavailable. Please remove its items from your cart.`
          });
        }
      }
    }
    const productIdsToCheck = normalizedItems.map(i => i.product).filter(Boolean);
    if (productIdsToCheck.length > 0) {
      const prodDocs = await Product.find({ _id: { $in: productIdsToCheck } })
        .populate('vendor', 'storeName status')
        .select('title vendor status type stock variants isPaused')
        .lean();
      const prodMap = new Map(prodDocs.map(p => [String(p._id), p]));
      for (const it of normalizedItems) {
        if (!it.product) continue;
        const pDoc = prodMap.get(String(it.product));
        if (!pDoc) {
          return res.status(409).json({
            success: false,
            message: `"${it.title}" is no longer available. Please remove it from your cart.`
          });
        }
        if (pDoc.vendor && pDoc.vendor.status !== 'approved') {
          return res.status(409).json({
            success: false,
            message: `Store "${pDoc.vendor.storeName || 'Selected store'}" is currently deactivated. Please remove "${pDoc.title}" from your cart.`
          });
        }
        // Real-time stock check for retail products before placing order
        if (pDoc.type !== 'service') {
          const reqQty = Math.max(1, Number(it.quantity) || 1);
          const variantLabel = String(
            it.serviceMode || it.weight || it.selectedSize || (/\(([^)]+)\)$/.exec(it.title || '')?.[1]) || ''
          ).trim().toLowerCase();
          let availableStock = typeof pDoc.stock === 'number' ? pDoc.stock : 0;
          if (Array.isArray(pDoc.variants) && pDoc.variants.length > 0) {
            let matchVar = null;
            if (variantLabel && variantLabel !== 'standard') {
              matchVar = pDoc.variants.find(
                (v) => String(v.label || '').trim().toLowerCase() === variantLabel
              );
            }
            if (!matchVar && Number(it.price) > 0) {
              matchVar = pDoc.variants.find((v) => Number(v.price) === Number(it.price));
            }
            if (matchVar && matchVar.stock !== undefined && matchVar.stock !== null) {
              availableStock = Number(matchVar.stock) || 0;
            } else {
              availableStock = pDoc.variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0);
            }
          }
          if (availableStock <= 0) {
            return res.status(409).json({
              success: false,
              message: `"${pDoc.title}" is currently Out of Stock. Please remove it from your cart.`
            });
          }
          if (reqQty > availableStock) {
            return res.status(409).json({
              success: false,
              message: `Only ${availableStock} unit${availableStock === 1 ? '' : 's'} left in stock for "${pDoc.title}". Please adjust quantity.`
            });
          }
        }
      }
    }
    const serviceItem = normalizedItems.find(item => item.type === 'service');
    if (serviceItem && serviceItem.product) {
      const svcDoc = await Product.findById(serviceItem.product).select('type isPaused stock').lean();
      if (svcDoc && svcDoc.type === 'service' && (Boolean(svcDoc.isPaused) || (typeof svcDoc.stock === 'number' && svcDoc.stock <= 0))) {
        return res.status(409).json({
          success: false,
          message: 'Appointments are currently not available for this clinic/service.'
        });
      }
    }
    const appointmentMode = appointment?.mode || (serviceItem
      ? (serviceItem.serviceMode === 'Clinic Visit' ? 'clinic_visit' : 'home_service')
      : 'product_delivery');

    // Prevent double-booking of the same store's time slot on the same date (for non-boarding services)
    const bDetails = appointment?.boardingDetails;
    const requestedSlotInfo = extractSlotInfoFromOrder({
      createdAt: new Date(),
      appointment: {
        bookingDate: appointment?.bookingDate || '',
        slotLabel: appointment?.slotLabel || '',
        scheduledSlot: appointment?.scheduledSlot || '',
      },
    });
    const targetVendorId = firstVendorItem?.vendorId ? String(firstVendorItem.vendorId) : '';
    if (serviceItem && !bDetails && targetVendorId && requestedSlotInfo.slotLabel) {
      const candidateOrders = await Order.find({
        status: { $ne: 'cancelled' },
        'items.type': 'service',
        $or: [{ vendor: targetVendorId }, { 'items.vendorId': targetVendorId }],
      })
        .select('appointment createdAt')
        .lean();

      const normTargetSlot = normalizeSlotString(requestedSlotInfo.slotLabel);
      const conflict = candidateOrders.some((ord) => {
        if (ord?.appointment?.mode === 'pet_boarding') return false;
        const info = extractSlotInfoFromOrder(ord);
        return (
          info.bookingDate === requestedSlotInfo.bookingDate &&
          normalizeSlotString(info.slotLabel) === normTargetSlot
        );
      });

      if (conflict) {
        return res.status(409).json({
          success: false,
          message: 'This time slot is already booked for this store on the selected date. Please select another available slot.',
        });
      }
    }

    // Check & lock Pet Boarding slot / capacity if booking boarding
    const isBoardingOrder = appointmentMode === 'pet_boarding' || Boolean(bDetails);
    const boardingServiceId = bDetails?.serviceId || (isBoardingOrder ? serviceItem?.product?.toString() : '');
    let lockedBoardingProduct = null;
    let lockedSlotIdx = -1;
    let boardingOccField = '';
    if (boardingServiceId && isMongoObjectId(String(boardingServiceId))) {
      lockedBoardingProduct = await Product.findById(boardingServiceId);
      const bCfg = lockedBoardingProduct?.boardingConfig;
      if (bCfg) {
        const rtKey = String(bDetails?.roomType || '').toLowerCase() === 'ac' ? 'ac' : 'nonAc';
        const capVal = Math.max(0, Math.floor(Number(bCfg.capacity?.[rtKey]) || 0));
        const occVal = Math.max(0, Math.floor(Number(bCfg.occupied?.[rtKey]) || 0));

        if (capVal > 0 || (bCfg.capacity && (Number(bCfg.capacity.nonAc) > 0 || Number(bCfg.capacity.ac) > 0))) {
          if (capVal <= 0 || occVal >= capVal) {
            return res.status(409).json({
              success: false,
              message: `Booking Filled! All ${bDetails?.roomType || 'selected'} hostel slots are currently full.`
            });
          }
          const occPath = `boardingConfig.occupied.${rtKey}`;
          const reservedProd = await Product.findOneAndUpdate(
            {
              _id: lockedBoardingProduct._id,
              $or: [
                { [occPath]: { $lt: capVal } },
                { [occPath]: { $exists: false } }
              ]
            },
            { $inc: { [occPath]: 1 } },
            { new: true }
          );
          if (!reservedProd) {
            return res.status(409).json({
              success: false,
              message: `Booking Filled! All ${bDetails?.roomType || 'selected'} hostel slots are currently full.`
            });
          }
          boardingOccField = occPath;
        } else if (Array.isArray(bCfg.slots) && bCfg.slots.length > 0 && bDetails?.slotId) {
          lockedSlotIdx = bCfg.slots.findIndex(
            (s) => s.id === bDetails.slotId || String(s._id) === String(bDetails.slotId)
          );
          if (lockedSlotIdx >= 0 && bCfg.slots[lockedSlotIdx].isOccupied) {
            return res.status(409).json({
              success: false,
              message: `Boarding slot "${bCfg.slots[lockedSlotIdx].name}" is currently occupied. Please choose another free slot.`
            });
          }
        }
      }
    }

    // Validate & atomically deduct User Wallet if wallet balance is used at Checkout
    let requestedWalletUsed = Math.max(0, Number(pricing?.walletUsed) || 0);
    let updatedCustomerWallet = null;
    if (requestedWalletUsed > 0) {
      if (!req.user?._id) {
        return res.status(401).json({ success: false, message: 'Login required to use wallet balance.' });
      }
      const debitedUser = await User.findOneAndUpdate(
        { _id: req.user._id, walletBalance: { $gte: requestedWalletUsed } },
        { $inc: { walletBalance: -requestedWalletUsed } },
        { new: true }
      );
      if (!debitedUser) {
        return res.status(400).json({ success: false, message: 'Insufficient wallet balance for this checkout.' });
      }
      updatedCustomerWallet = Number(debitedUser.walletBalance || 0);
    }

    const totalOrderVal = Number(pricing?.total ?? 999);
    const remainingAfterWallet = Math.max(0, totalOrderVal - requestedWalletUsed);
    const resolvedPaymentMethod =
      requestedWalletUsed > 0 && remainingAfterWallet <= 0
        ? 'WALLET'
        : (payment?.method || 'RAZORPAY_ONLINE');

    // Enforce COD strictly for retail products only (no services / pet van / pets for sale bookings)
    if (String(resolvedPaymentMethod).toUpperCase() === 'COD') {
      const isServiceAppointment =
        Boolean(appointment?.mode && appointment.mode !== 'product_delivery') ||
        appointmentMode === 'clinic_visit' ||
        appointmentMode === 'home_service' ||
        Boolean(bDetails);
      const hasNonProductItem =
        isServiceAppointment ||
        normalizedItems.some((it) => {
          const t = String(it?.type || '').toLowerCase();
          const c = String(it?.category || '').toLowerCase();
          return (
            t === 'service' ||
            /pet.?for.?sale|pet-sale/.test(c) ||
            /mobile pet van/i.test(String(it?.title || ''))
          );
        });
      if (hasNonProductItem) {
        return res.status(400).json({
          success: false,
          message: 'Cash on Delivery is available only for retail products.'
        });
      }
    }

    const resolvedPaymentStatus =
      requestedWalletUsed > 0 && remainingAfterWallet <= 0
        ? 'paid'
        : (resolvedPaymentMethod === 'COD' ? 'pending' : (payment?.status || 'paid'));

    const order = await Order.create({
      orderId,
      user: req.user ? req.user._id : null,
      customerName: customerName || 'Pet Parent',
      customerEmail: customerEmail || 'customer@pawnear.com',
      customerPhone: customerPhone || '+91 98451 22334',
      items: normalizedItems,
      shippingAddress: shippingAddress || {
        street: 'Plot 42, Road 36, Jubilee Hills',
        city: 'Hyderabad',
        pincode: '500033'
      },
      pricing: pricing
        ? {
            subtotal: Number(pricing.subtotal ?? 0),
            deliveryFee: Number(pricing.deliveryFee ?? 0),
            discount: Number(pricing.discount ?? 0),
            tax: Number(pricing.tax ?? pricing.gstAmount ?? 0),
            gstRate: Number(pricing.gstRate ?? 0),
            gstAmount: Number(pricing.gstAmount ?? pricing.tax ?? 0),
            tip: Number(pricing.tip ?? 0),
            walletUsed: requestedWalletUsed,
            onlinePaidAmount: resolvedPaymentMethod === 'COD' ? 0 : remainingAfterWallet,
            total: Number(pricing.total ?? 0)
          }
        : { subtotal: 999, deliveryFee: 0, tax: 0, gstRate: 0, gstAmount: 0, walletUsed: 0, onlinePaidAmount: 999, total: 999 },
      payment: {
        method: resolvedPaymentMethod,
        status: resolvedPaymentStatus,
        razorpayOrderId: payment?.razorpayOrderId || '',
        razorpayPaymentId: payment?.razorpayPaymentId || '',
        razorpaySignature: payment?.razorpaySignature || ''
      },
      status: 'placed',
      vendor: firstVendorItem ? firstVendorItem.vendorId : undefined,
      appointment: {
        mode: appointmentMode,
        scheduledSlot: appointment?.scheduledSlot || '',
        bookingDate: requestedSlotInfo.bookingDate || '',
        slotLabel: requestedSlotInfo.slotLabel || '',
        petName: appointment?.petName || '',
        serviceCategory: appointment?.serviceCategory || '',
        serviceName: appointment?.serviceName || serviceItem?.title || '',
        notes: appointment?.notes || '',
        serviceLocation: appointment?.serviceLocation || lockedBoardingProduct?.serviceLocation || undefined,
        boardingDetails: bDetails ? {
          serviceId: String(boardingServiceId || bDetails.serviceId || ''),
          slotId: String(bDetails.slotId || ''),
          slotName: bDetails.slotName || (bDetails.roomType ? `${bDetails.roomType} Slot` : ''),
          roomType: bDetails.roomType || 'Non-AC',
          durationUnit: bDetails.durationUnit || 'day',
          durationCount: Math.max(1, Number(bDetails.durationCount) || 1),
          checkedOut: false
        } : undefined
      },
      deliveryOtp,
      statusTimeline: [
        { status: 'placed', notes: 'Order placed by pet parent.' },
        { status: 'confirmed', notes: 'Store accepted and packaging order.' }
      ]
    });

    if (lockedBoardingProduct && lockedSlotIdx >= 0) {
      lockedBoardingProduct.boardingConfig.slots[lockedSlotIdx].isOccupied = true;
      lockedBoardingProduct.boardingConfig.slots[lockedSlotIdx].activeOrderId = order.orderId || order._id.toString();
      lockedBoardingProduct.boardingConfig.slots[lockedSlotIdx].occupiedByPet = appointment?.petName || customerName || 'Booked Pet';
      lockedBoardingProduct.markModified('boardingConfig');
      await lockedBoardingProduct.save().catch(() => {});
    }

    const vendorId = order.vendor?.toString() || normalizedItems.find(item => item.vendorId)?.vendorId;
    const vendor = vendorId && isMongoObjectId(vendorId) ? await Vendor.findById(vendorId).select('commissionRate') : null;
    const vendorItemsGross = Math.max(
      0,
      Number(order.pricing?.subtotal || 0) +
        Number(order.pricing?.deliveryFee || 0) +
        Number(order.pricing?.gstAmount || 0) -
        Number(order.pricing?.discount || 0)
    );
    const vendorGrossAmount =
      vendorItemsGross > 0
        ? vendorItemsGross
        : Math.max(0, Number(order.pricing?.total || 0) - Number(order.pricing?.tip || 0));
    const commissionRate = vendorId
      ? Number(vendor?.commissionRate ?? 15)
      : 0;
    const platformCommission = Math.round((vendorGrossAmount * commissionRate) / 100);
    order.settlement = {
      ...order.settlement.toObject(),
      vendorGrossAmount,
      platformCommission,
      vendorNetAmount: Math.max(0, vendorGrossAmount - platformCommission),
      commissionRate,
      riderPayoutAmount: Math.round(Number(order.pricing?.deliveryFee || 0) * 0.6),
      riderTipAmount: Number(order.pricing?.tip || 0),
      riderPayoutRate: 0.6
    };
    await deductStockForOrder(order).catch((err) => console.error('Stock deduction on order create failed:', err));
    order.stockDeducted = true;
    await order.save();

    if (requestedWalletUsed > 0 && req.user?._id) {
      await WalletTransaction.create({
        ownerRole: 'customer',
        user: req.user._id,
        order: order._id,
        orderCode: order.orderId,
        type: 'debit',
        amount: requestedWalletUsed,
        category: 'checkout_debit',
        title: `Paid via Wallet - ${order.orderId}`,
        description: `Used ₹${requestedWalletUsed} wallet balance at checkout`,
      }).catch(() => {});
    }

    await recordPaidOrderWalletCredits(order).catch(() => {});

    // Send confirmation email asynchronously
    if (customerEmail) {
      sendOrderConfirmationEmail(customerEmail, order).catch(err => console.error(err));
    }

    // Dispatch in-app + status bar push notifications to Customer & Vendor
    const io = req.app.get('io');
    const resolvedVendorId = order.vendor || (firstVendorItem?.vendorId && isMongoObjectId(firstVendorItem.vendorId) ? firstVendorItem.vendorId : null);
    dispatchNotification({
      io,
      recipientUserId: req.user?._id || order.user || null,
      recipientEmail: order.customerEmail || req.user?.email || '',
      recipientRole: 'customer',
      vendorId: resolvedVendorId,
      orderId: order._id,
      orderCode: order.orderId,
      title: 'Order Confirmed',
      body: `Your order ${order.orderId} has been confirmed.`,
      type: 'order_confirmed'
    }).catch(() => {});

    if (resolvedVendorId) {
      dispatchNotification({
        io,
        recipientRole: 'vendor',
        vendorId: resolvedVendorId,
        orderId: order._id,
        orderCode: order.orderId,
        title: 'New Order Received',
        body: `New order ${order.orderId} from ${order.customerName || 'Pet Parent'} (₹${Number(order.pricing?.total || 0)}).`,
        type: 'new_order'
      }).catch(() => {});
    }

    res.status(201).json({
      success: true,
      message: 'Order created successfully!',
      order,
      walletBalance: updatedCustomerWallet
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/orders/booked-slots
// @desc    Get already booked time slots for a vendor store on a given date (public)
router.get('/booked-slots', async (req, res) => {
  try {
    const vendorId = String(req.query.vendorId || '').trim();
    const targetDate = String(req.query.date || toLocalIsoDate()).trim();
    if (!vendorId) {
      return res.json({ success: true, date: targetDate, bookedSlots: [] });
    }

    const query = {
      status: { $ne: 'cancelled' },
      'items.type': 'service',
      ...(isMongoObjectId(vendorId)
        ? { $or: [{ vendor: vendorId }, { 'items.vendorId': vendorId }] }
        : { 'items.vendorId': vendorId }),
    };

    const existing = await Order.find(query).select('appointment createdAt').lean();
    const bookedSet = new Set();
    existing.forEach((ord) => {
      if (ord?.appointment?.mode === 'pet_boarding') return;
      const info = extractSlotInfoFromOrder(ord);
      if (info.bookingDate === targetDate && info.slotLabel) {
        bookedSet.add(info.slotLabel);
      }
    });

    res.json({
      success: true,
      date: targetDate,
      bookedSlots: Array.from(bookedSet),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/orders/:id
// @desc    Get order details & live tracking info
router.get('/:id', async (req, res) => {
  try {
    const idQuery = isMongoObjectId(req.params.id)
      ? { $or: [{ orderId: req.params.id }, { _id: req.params.id }] }
      : { orderId: req.params.id };
    const order = await Order.findOne(idQuery);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    let storeInfo = null;
    const vendorId = order.vendor || order.items?.find(i => isMongoObjectId(String(i.vendorId || '')))?.vendorId;
    if (vendorId && isMongoObjectId(String(vendorId))) {
      const v = await Vendor.findById(vendorId).select('storeName phone location');
      if (v) {
        storeInfo = {
          id: v._id.toString(),
          name: v.storeName || order.items?.[0]?.vendorName || 'Pet Store',
          phone: v.phone || '',
          address: v.location?.address || '',
          city: v.location?.city || '',
          lat: v.location?.lat ?? null,
          lng: v.location?.lng ?? null
        };
      }
    }

    res.json({
      success: true,
      order: {
        ...order.toObject(),
        store: storeInfo
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/orders
// @desc    Get customer orders
router.get('/', protect, async (req, res) => {
  try {
    const userId = req.user?._id;
    const email = req.user?.email ? String(req.user.email).toLowerCase() : '';
    const queryOr = [];
    if (userId && isMongoObjectId(String(userId))) {
      queryOr.push({ user: userId });
    }
    if (email) {
      queryOr.push({ customerEmail: new RegExp(`^${escapeRegex(email)}$`, 'i') });
    }
    const rawOrders = queryOr.length
      ? await Order.find({ $or: queryOr }).sort({ createdAt: -1 }).limit(100)
      : [];

    const vendorIds = [...new Set(rawOrders.map((o) => o.vendor?.toString()).filter((id) => id && isMongoObjectId(id)))];
    const vendorDocs = vendorIds.length
      ? await Vendor.find({ _id: { $in: vendorIds } }).select('storeName phone location')
      : [];
    const vendorMap = {};
    vendorDocs.forEach((v) => {
      vendorMap[v._id.toString()] = {
        id: v._id.toString(),
        name: v.storeName || 'Pet Store',
        phone: v.phone || '',
        address: v.location?.address || '',
        city: v.location?.city || '',
        lat: v.location?.lat ?? null,
        lng: v.location?.lng ?? null
      };
    });

    const orders = rawOrders.map((o) => {
      const obj = o.toObject();
      const vKey = o.vendor ? o.vendor.toString() : '';
      return {
        ...obj,
        store: vendorMap[vKey] || null
      };
    });

    res.json({ success: true, count: orders.length, orders });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/orders/:id/status
// @desc    Update live order pipeline status
router.put('/:id/status', protect, async (req, res) => {
  try {
    const { status, notes, otp, paymentCollectedMethod } = req.body;
    const idQuery = isMongoObjectId(req.params.id)
      ? { $or: [{ orderId: req.params.id }, { _id: req.params.id }] }
      : { orderId: req.params.id };
    const order = await Order.findOne(idQuery);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    // Verify customer delivery OTP when rider completes delivery (if OTP provided or rider role)
    if (status === 'delivered' && req.user?.role === 'delivery') {
      const providedOtp = String(otp || '').trim();
      const expectedOtp = String(order.deliveryOtp || '').trim();
      if (expectedOtp && providedOtp !== expectedOtp) {
        return res.status(400).json({ success: false, message: 'Invalid customer delivery OTP' });
      }
      const chosenPayMode = String(paymentCollectedMethod || (order.payment?.method === 'COD' ? 'COD' : 'ONLINE')).toUpperCase();
      if (chosenPayMode === 'COD' || chosenPayMode === 'ONLINE') {
        order.payment.paymentCollectedMethod = chosenPayMode;
      }
      order.payment.status = 'paid';
      if (order.payment?.method === 'COD' || chosenPayMode === 'COD') {
        order.payment.isCodCollected = true;
      }
    }

    order.status = status;
    order.statusTimeline.push({
      status,
      timestamp: new Date(),
      notes: notes || `Status updated to ${status}`
    });

    const isAcceptedOrAdvancing = ['confirmed', 'store_preparing', 'assigned_rider', 'accepted', 'picked_up', 'out_for_delivery', 'arrived', 'delivered'].includes(status);
    if (isAcceptedOrAdvancing && !order.stockDeducted) {
      await deductStockForOrder(order);
      order.stockDeducted = true;
    } else if (status === 'cancelled' && order.stockDeducted) {
      await restoreStockForOrder(order);
      order.stockDeducted = false;
    }

    // Automatically unassign delivery captain & free them in the fleet when order is cancelled
    if (String(status || '').toLowerCase() === 'cancelled') {
      if (order.vendor && order.assignedDeliveryBoyId) {
        await Vendor.updateOne(
          { _id: order.vendor, 'deliveryTeam._id': order.assignedDeliveryBoyId },
          { $set: { 'deliveryTeam.$.status': 'available' } }
        ).catch(() => {});
      }
      order.assignedRider = null;
      order.assignedDeliveryBoyId = null;
      order.riderName = '';
      order.riderPhone = '';
    }

    await order.save();

    if (String(status || '').toLowerCase() === 'delivered') {
      await recordPaidOrderWalletCredits(order).catch(() => {});
    }

    // Update rider availability/stats when delivered
    if (status === 'delivered') {
      const isCashCollected = order.payment?.paymentCollectedMethod === 'COD' || order.payment?.method === 'COD';
      if (order.assignedRider) {
        const DeliveryPartner = require('../models/DeliveryPartner');
        await DeliveryPartner.findByIdAndUpdate(order.assignedRider, {
          $inc: {
            totalDeliveries: 1,
            ...(isCashCollected ? { cashInHand: Number(order.pricing?.total || 0) } : {})
          }
        }).catch(() => {});
      }
      if (order.vendor && order.assignedDeliveryBoyId) {
        await Vendor.updateOne(
          { _id: order.vendor, 'deliveryTeam._id': order.assignedDeliveryBoyId },
          { $set: { 'deliveryTeam.$.status': 'available' } }
        ).catch(() => {});
      }
    }

    const io = req.app.get('io');
    if (io) {
      const statusPayload = {
        orderId: order._id.toString(),
        code: order.orderId,
        status: order.status,
        riderName: order.riderName,
        riderPhone: order.riderPhone,
        captainLat: order.captainLat,
        captainLon: order.captainLon,
        updatedAt: new Date().toISOString()
      };
      io.to(`order_${order._id.toString()}`).emit('order_status_changed', statusPayload);
      if (order.orderId) {
        io.to(`order_${order.orderId}`).emit('order_status_changed', statusPayload);
      }
      if (order.user) {
        io.to(`user_${order.user.toString()}`).emit('order_status_changed', statusPayload);
      }
    }

    // Dispatch status-specific notifications
    const { vendorId: resolvedVendorId } = await resolveOrderVendorAndRider(order);
    const normSt = String(order.status || '').toLowerCase();
    if (normSt === 'out_for_delivery' || normSt === 'picked_up') {
      dispatchNotification({
        io,
        recipientUserId: order.user || null,
        recipientEmail: order.customerEmail || '',
        recipientRole: 'customer',
        vendorId: resolvedVendorId,
        orderId: order._id,
        orderCode: order.orderId,
        title: 'Rider Started',
        body: `Your delivery captain is on the way with order ${order.orderId}.`,
        type: 'rider_started'
      }).catch(() => {});
    } else if (normSt === 'arrived') {
      dispatchNotification({
        io,
        recipientUserId: order.user || null,
        recipientEmail: order.customerEmail || '',
        recipientRole: 'customer',
        vendorId: resolvedVendorId,
        orderId: order._id,
        orderCode: order.orderId,
        title: 'Arrived',
        body: `Your delivery captain has arrived at your location for order ${order.orderId}.`,
        type: 'rider_arrived'
      }).catch(() => {});
    } else if (normSt === 'delivered' || normSt === 'completed') {
      const isVanServiceOrder =
        /^VAN-/i.test(String(order.orderId || '')) ||
        String(order.orderType || '').toLowerCase() === 'pet_van' ||
        /pet van/i.test(String(order.appointment?.serviceCategory || '')) ||
        (Array.isArray(order.items) && order.items.some((i) => /mobile pet van|pet van/i.test(String(i?.title || ''))));

      if (resolvedVendorId) {
        dispatchNotification({
          io,
          recipientRole: 'vendor',
          vendorId: resolvedVendorId,
          orderId: order._id,
          orderCode: order.orderId,
          title: isVanServiceOrder ? 'PetVan Service Completed' : 'Order Delivered',
          body: isVanServiceOrder
            ? `PetVan service ${order.orderId} has been marked Completed Service.`
            : `Order ${order.orderId} has been delivered to customer.`,
          type: isVanServiceOrder ? 'service_completed' : 'order_delivered',
        }).catch(() => {});
      }
      dispatchNotification({
        io,
        recipientUserId: order.user || null,
        recipientEmail: order.customerEmail || '',
        recipientRole: 'customer',
        vendorId: resolvedVendorId,
        orderId: order._id,
        orderCode: order.orderId,
        title: isVanServiceOrder ? 'Completed Service' : 'Order Delivered',
        body: isVanServiceOrder
          ? `Your PetVan service (${order.orderId}) is completed! Thank you for choosing Paws Near.`
          : `Your order ${order.orderId} has been delivered successfully!`,
        type: isVanServiceOrder ? 'service_completed' : 'order_delivered',
      }).catch(() => {});
    } else if (normSt === 'cancelled') {
      if (resolvedVendorId) {
        dispatchNotification({
          io,
          recipientRole: 'vendor',
          vendorId: resolvedVendorId,
          orderId: order._id,
          orderCode: order.orderId,
          title: 'Order Cancelled',
          body: `Order ${order.orderId} was cancelled.`,
          type: 'order_cancelled'
        }).catch(() => {});
      }
      dispatchNotification({
        io,
        recipientUserId: order.user || null,
        recipientEmail: order.customerEmail || '',
        recipientRole: 'customer',
        vendorId: resolvedVendorId,
        orderId: order._id,
        orderCode: order.orderId,
        title: 'Order Cancelled',
        body: `Order ${order.orderId} has been cancelled.`,
        type: 'order_cancelled'
      }).catch(() => {});
    }

    res.json({ success: true, message: 'Order status updated successfully!', order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/orders/:id/location
// @desc    Update delivery captain live GPS location and broadcast via Socket.io
router.post('/:id/location', async (req, res) => {
  try {
    const { id } = req.params;
    const { lat, lon, heading = 0, speed = 0 } = req.body;
    if (lat == null || lon == null) {
      return res.status(400).json({ success: false, message: 'lat and lon are required' });
    }

    const lastLocationUpdate = new Date();
    const idQuery = isMongoObjectId(id)
      ? { $or: [{ orderId: id }, { _id: id }] }
      : { orderId: id };

    const order = await Order.findOneAndUpdate(
      idQuery,
      {
        $set: {
          captainLat: Number(lat),
          captainLon: Number(lon),
          captainHeading: Number(heading) || 0,
          captainSpeed: Number(speed) || 0,
          lastLocationUpdate
        }
      },
      { new: true }
    );

    if (order?.assignedRider) {
      const DeliveryPartner = require('../models/DeliveryPartner');
      await DeliveryPartner.findByIdAndUpdate(order.assignedRider, {
        $set: {
          currentLocation: {
            lat: Number(lat),
            lng: Number(lon),
            updatedAt: lastLocationUpdate
          }
        }
      }).catch(() => {});
    }

    const io = req.app.get('io');
    if (io) {
      const payload = {
        orderId: order ? order._id.toString() : id,
        code: order?.orderId || id,
        lat: Number(lat),
        lon: Number(lon),
        heading: Number(heading) || 0,
        speed: Number(speed) || 0,
        lastLocationUpdate: lastLocationUpdate.toISOString()
      };
      const rooms = new Set([`order_${id}`]);
      if (order?._id) rooms.add(`order_${order._id.toString()}`);
      if (order?.orderId) rooms.add(`order_${order.orderId}`);
      rooms.forEach((room) => io.to(room).emit('captain_location_changed', payload));
    }

    res.json({
      success: true,
      orderId: order ? order._id.toString() : id,
      lat: Number(lat),
      lon: Number(lon)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Helper to cancel an order cleanly (used by POST & PUT /:id/cancel)
const handleCancelOrder = async (req, res) => {
  try {
    const idQuery = isMongoObjectId(req.params.id)
      ? { $or: [{ orderId: req.params.id }, { _id: req.params.id }] }
      : { orderId: req.params.id };
    const order = await Order.findOne(idQuery);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const userRole = String(req.user?.role || 'customer').toLowerCase();
    const isStaff = userRole === 'vendor' || userRole === 'admin';
    if (!isStaff) {
      const ownerIdMatch = order.user && req.user?._id && String(order.user) === String(req.user._id);
      const ownerEmailMatch =
        order.customerEmail &&
        req.user?.email &&
        String(order.customerEmail).toLowerCase() === String(req.user.email).toLowerCase();
      if (!ownerIdMatch && !ownerEmailMatch) {
        return res.status(403).json({ success: false, message: 'Not authorized to cancel this order.' });
      }
    }

    const currentStatus = String(order.status || '').toLowerCase();
    if (currentStatus === 'cancelled') {
      return res.json({ success: true, message: 'Order is already cancelled.', order });
    }
    if (currentStatus === 'delivered') {
      return res.status(409).json({ success: false, message: 'Delivered orders cannot be cancelled.' });
    }

    const riderAssignedStatuses = ['assigned_rider', 'accepted', 'picked_up', 'out_for_delivery', 'arrived'];
    const hasRiderAssigned = Boolean(order.assignedRider || order.assignedDeliveryBoyId || riderAssignedStatuses.includes(currentStatus));
    if (!isStaff && hasRiderAssigned) {
      return res.status(409).json({
        success: false,
        message: 'Order cannot be cancelled because a delivery captain has already been assigned.'
      });
    }

    // Release boarding slot / occupied count if applicable
    const bDet = order.appointment?.boardingDetails;
    if ((bDet || order.appointment?.mode === 'pet_boarding') && !bDet?.checkedOut) {
      const firstSvcItem = order.items?.find((i) => i.type === 'service');
      const bServiceId = bDet?.serviceId || firstSvcItem?.product?.toString() || '';
      if (bServiceId && isMongoObjectId(String(bServiceId))) {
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
        checkedOutAt: new Date()
      };
      order.markModified('appointment');
    }

    if (order.stockDeducted) {
      await restoreStockForOrder(order).catch(() => {});
      order.stockDeducted = false;
    }

    // Free rider in vendor delivery team & unassign from order when cancelled
    if (order.vendor && order.assignedDeliveryBoyId) {
      await Vendor.updateOne(
        { _id: order.vendor, 'deliveryTeam._id': order.assignedDeliveryBoyId },
        { $set: { 'deliveryTeam.$.status': 'available' } }
      ).catch(() => {});
    }
    order.assignedRider = null;
    order.assignedDeliveryBoyId = null;
    order.riderName = '';
    order.riderPhone = '';

    const reason = String(req.body?.reason || '').trim();
    const wasPaid = String(order.payment?.status || '').toLowerCase() === 'paid' || Number(order.pricing?.walletUsed || 0) > 0;
    const refundAmt = String(order.payment?.status || '').toLowerCase() === 'paid'
      ? Number(order.pricing?.total || 0)
      : Number(order.pricing?.walletUsed || 0);

    order.status = 'cancelled';
    if (wasPaid && refundAmt > 0) {
      order.payment.status = 'refunded';
      order.payment.refundMode = 'wallet';
      order.payment.refundStatus = 'refunded';
      order.payment.refundedAmount = refundAmt;
    }
    order.statusTimeline.push({
      status: 'cancelled',
      timestamp: new Date(),
      notes: reason || (isStaff ? 'Order cancelled by store/admin.' : 'Order cancelled by customer.')
    });
    await order.save();

    if (wasPaid && refundAmt > 0) {
      const existingRef = await RefundRequest.findOne({ order: order._id }).lean();
      if (!existingRef) {
        const vendorDoc = await resolveVendorForOrder(order);
        const split = computeOrderVendorSplit(order, vendorDoc?.commissionRate ?? 12);
        await RefundRequest.create({
          order: order._id,
          orderCode: order.orderId,
          enteredOrderCode: order.orderId,
          user: order.user || req.user?._id,
          customerName: order.customerName || 'Pet Parent',
          customerEmail: (order.customerEmail || '').toLowerCase(),
          customerPhone: order.customerPhone || '',
          vendor: vendorDoc?._id || undefined,
          vendorName: vendorDoc?.storeName || 'Pet Store',
          itemsSummary: (order.items || []).map((i) => ({ title: i.title || 'Item', quantity: i.quantity || 1, price: i.price || 0 })),
          refundMode: 'wallet',
          payoutMethod: 'wallet',
          paymentProofRef: order.payment?.razorpayPaymentId || 'Auto-Wallet Refund',
          reason: reason || (isStaff ? 'Cancelled by Store / Admin' : 'Cancelled by Customer'),
          orderTotal: Number(order.pricing?.total || 0),
          walletUsed: Number(order.pricing?.walletUsed || 0),
          onlinePaid: Number(order.pricing?.onlinePaidAmount || 0),
          vendorShareAmount: split.vendorNetAmount,
          adminCommissionAmount: split.platformCommission,
          refundAmount: refundAmt,
          status: 'refunded_to_wallet',
          adminRefundProof: 'Auto-credited to Wallet',
          adminNote: 'Credited to Customer Paws Near Wallet on cancellation',
          processedAt: new Date(),
        }).catch(() => {});

        if (order.user) {
          await User.findByIdAndUpdate(order.user, { $inc: { walletBalance: refundAmt } }).catch(() => {});
          await WalletTransaction.create({
            ownerRole: 'customer',
            user: order.user,
            order: order._id,
            orderCode: order.orderId,
            type: 'credit',
            amount: refundAmt,
            category: 'refund_credit',
            title: `Refund Credited - ${order.orderId}`,
            description: `Order cancelled • ₹${refundAmt} credited to Wallet`,
          }).catch(() => {});
        }
        if (vendorDoc && split.vendorNetAmount > 0) {
          await WalletTransaction.create({
            ownerRole: 'vendor',
            vendor: vendorDoc._id,
            order: order._id,
            orderCode: order.orderId,
            type: 'debit',
            amount: split.vendorNetAmount,
            category: 'refund_debit',
            title: 'Order Cancelled - Refunded',
            description: `${order.orderId} • Debited from Vendor Wallet`,
          }).catch(() => {});
        }
      }
    }

    const io = req.app.get('io');
    if (io) {
      const statusPayload = {
        orderId: order._id.toString(),
        code: order.orderId,
        status: 'cancelled',
        riderName: order.riderName,
        riderPhone: order.riderPhone,
        updatedAt: new Date().toISOString()
      };
      io.to(`order_${order._id.toString()}`).emit('order_status_changed', statusPayload);
      if (order.orderId) {
        io.to(`order_${order.orderId}`).emit('order_status_changed', statusPayload);
      }
      if (order.user) {
        io.to(`user_${order.user.toString()}`).emit('order_status_changed', statusPayload);
      }
    }

    const { vendorId: resolvedVendorId, riderUserId, riderEmail } = await resolveOrderVendorAndRider(order);
    if (!isStaff) {
      if (resolvedVendorId) {
        dispatchNotification({
          io,
          recipientRole: 'vendor',
          vendorId: resolvedVendorId,
          orderId: order._id,
          orderCode: order.orderId,
          title: 'Order Cancelled',
          body: `Order ${order.orderId} was cancelled by ${order.customerName || 'the customer'}.`,
          type: 'order_cancelled'
        }).catch(() => {});
      }
    } else {
      dispatchNotification({
        io,
        recipientUserId: order.user || null,
        recipientEmail: order.customerEmail || '',
        recipientRole: 'customer',
        vendorId: resolvedVendorId,
        orderId: order._id,
        orderCode: order.orderId,
        title: 'Order Cancelled',
        body: `Your order ${order.orderId} was cancelled by the store.`,
        type: 'order_cancelled'
      }).catch(() => {});
      if (riderUserId || riderEmail) {
        dispatchNotification({
          io,
          recipientUserId: riderUserId || null,
          recipientEmail: riderEmail || '',
          recipientRole: 'delivery',
          vendorId: resolvedVendorId,
          orderId: order._id,
          orderCode: order.orderId,
          title: 'Order Cancelled',
          body: `Order ${order.orderId} has been cancelled.`,
          type: 'order_cancelled'
        }).catch(() => {});
      }
    }

    res.json({ success: true, message: 'Order cancelled successfully.', order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

router.post('/:id/cancel', protect, handleCancelOrder);
router.put('/:id/cancel', protect, handleCancelOrder);

module.exports = router;
