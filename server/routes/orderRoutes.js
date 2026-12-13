const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Vendor = require('../models/Vendor');
const { protect } = require('../middleware/authMiddleware');
const { sendOrderConfirmationEmail } = require('../config/email');

const isMongoObjectId = (id) => id && /^[a-f\d]{24}$/i.test(id);
const escapeRegex = (str) => (str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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
      const currentStock = typeof productDoc.stock === 'number' ? productDoc.stock : 10;
      productDoc.stock = Math.max(0, currentStock - qty);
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
      const currentStock = typeof productDoc.stock === 'number' ? productDoc.stock : 0;
      productDoc.stock = currentStock + qty;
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

    const orderPrefix = (items || []).some(item => item.type === 'service') ? 'BKG' : 'ORD';
    const orderId = `${orderPrefix}-${Math.floor(100000 + Math.random() * 900000)}`;
    const deliveryOtp = Math.floor(1000 + Math.random() * 9000).toString();
    const normalizedItems = (items || []).map(item => {
      const productId = isMongoObjectId(item.product || item.id || item._id) ? (item.product || item.id || item._id) : null;
      const vendorId = item.vendorId || item.vendor || '';
      return {
        product: productId,
        title: item.name || item.title || 'Pet Product',
        image: item.image || '/images/prod_drools.jpg',
        price: Number(item.price) || 0,
        quantity: Math.max(1, Number(item.quantity) || 1),
        vendorId: vendorId ? vendorId.toString() : '',
        vendorName: item.storeName || item.vendorName || '',
        type: item.type || (item.category === 'Veterinary' || item.isService ? 'service' : 'product'),
        serviceMode: item.serviceMode || item.selectedSize || item.size || ''
      };
    });

    const firstVendorItem = normalizedItems.find(item => item.vendorId && isMongoObjectId(item.vendorId));
    const serviceItem = normalizedItems.find(item => item.type === 'service');
    const appointmentMode = appointment?.mode || (serviceItem
      ? (serviceItem.serviceMode === 'Clinic Visit' ? 'clinic_visit' : 'home_service')
      : 'product_delivery');

    // If booking a Pet Boarding slot, verify availability and occupy atomically
    let boardingProductDoc = null;
    const targetBoardingServiceId = appointment?.serviceId || serviceItem?.product;
    if (appointment?.boardingSlotId && isMongoObjectId(targetBoardingServiceId)) {
      boardingProductDoc = await Product.findById(targetBoardingServiceId);
      if (boardingProductDoc && boardingProductDoc.boardingConfig?.slots?.length) {
        const targetSlot = boardingProductDoc.boardingConfig.slots.find(
          (s) => s.id === appointment.boardingSlotId || String(s._id) === appointment.boardingSlotId
        );
        if (targetSlot && targetSlot.status === 'occupied') {
          return res.status(400).json({
            success: false,
            message: `Boarding slot "${targetSlot.name || 'Selected slot'}" is currently occupied. Please choose another available slot.`
          });
        }
      }
    }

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
      pricing: pricing || { subtotal: 999, deliveryFee: 49, total: 1048 },
      payment: {
        method: payment?.method || 'RAZORPAY_ONLINE',
        status: payment?.status || 'pending',
        razorpayOrderId: payment?.razorpayOrderId || '',
        razorpayPaymentId: payment?.razorpayPaymentId || '',
        razorpaySignature: payment?.razorpaySignature || ''
      },
      status: 'placed',
      vendor: firstVendorItem ? firstVendorItem.vendorId : undefined,
      appointment: {
        mode: appointmentMode,
        scheduledSlot: appointment?.scheduledSlot || '',
        bookingDate: appointment?.bookingDate || '',
        petName: appointment?.petName || '',
        serviceCategory: appointment?.serviceCategory || '',
        serviceName: appointment?.serviceName || serviceItem?.title || '',
        serviceId: targetBoardingServiceId ? String(targetBoardingServiceId) : (appointment?.serviceId || ''),
        vetSlotId: appointment?.vetSlotId || '',
        roomType: appointment?.roomType || '',
        boardingSlotId: appointment?.boardingSlotId || '',
        boardingSlotName: appointment?.boardingSlotName || '',
        durationUnit: appointment?.durationUnit || '',
        durationCount: Number(appointment?.durationCount) || 0,
        boardingStatus: appointment?.boardingSlotId ? 'active' : '',
        serviceLocation: appointment?.serviceLocation || undefined,
        notes: appointment?.notes || ''
      },
      deliveryOtp,
      statusTimeline: [
        { status: 'placed', notes: 'Order placed by pet parent.' },
        { status: 'confirmed', notes: 'Store accepted and packaging order.' }
      ]
    });

    if (boardingProductDoc && appointment?.boardingSlotId) {
      const slotDoc = boardingProductDoc.boardingConfig.slots.find(
        (s) => s.id === appointment.boardingSlotId || String(s._id) === appointment.boardingSlotId
      );
      if (slotDoc) {
        slotDoc.status = 'occupied';
        slotDoc.currentOrderId = orderId;
        slotDoc.occupiedByPet = appointment?.petName || customerName || 'Pet';
        boardingProductDoc.markModified('boardingConfig');
        await boardingProductDoc.save();
      }
    }

    const vendorId = order.vendor?.toString() || normalizedItems.find(item => item.vendorId)?.vendorId;
    const vendor = vendorId && isMongoObjectId(vendorId) ? await Vendor.findById(vendorId).select('commissionRate') : null;
    const vendorItems = normalizedItems.filter(item => !vendorId || !item.vendorId || item.vendorId.toString() === vendorId);
    const vendorGrossAmount = vendorItems.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0) || Number(order.pricing?.subtotal || 0);
    const commissionRate = vendorId
      ? Number(vendor?.commissionRate ?? 12)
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
    await order.save();

    // Send confirmation email asynchronously
    if (customerEmail) {
      sendOrderConfirmationEmail(customerEmail, order).catch(err => console.error(err));
    }

    res.status(201).json({
      success: true,
      message: 'Order created successfully!',
      order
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

    res.json({ success: true, order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/orders
// @desc    Get customer orders
router.get('/', protect, async (req, res) => {
  try {
    let orders = [];
    try {
      orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
    } catch (e) {
      // Fallback for mock users where req.user._id is not a valid ObjectId
      orders = await Order.find().limit(10).sort({ createdAt: -1 });
    }
    res.json({ success: true, count: orders.length, orders });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/orders/:id/status
// @desc    Update live order pipeline status
router.put('/:id/status', protect, async (req, res) => {
  try {
    const { status, notes } = req.body;
    const idQuery = isMongoObjectId(req.params.id)
      ? { $or: [{ orderId: req.params.id }, { _id: req.params.id }] }
      : { orderId: req.params.id };
    const order = await Order.findOne(idQuery);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    order.status = status;
    order.statusTimeline.push({
      status,
      timestamp: new Date(),
      notes: notes || `Status updated to ${status}`
    });

    const isAcceptedOrAdvancing = ['confirmed', 'store_preparing', 'assigned_rider', 'picked_up', 'out_for_delivery', 'delivered'].includes(status);
    if (isAcceptedOrAdvancing && !order.stockDeducted) {
      await deductStockForOrder(order);
      order.stockDeducted = true;
    } else if (status === 'cancelled' && order.stockDeducted) {
      await restoreStockForOrder(order);
      order.stockDeducted = false;
    }

    await order.save();

    res.json({ success: true, message: 'Order status updated successfully!', order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/orders/:id/boarding-checkout
// @desc    Check out a pet from Boarding hostel & free the slot for new bookings
router.put('/:id/boarding-checkout', protect, async (req, res) => {
  try {
    const idQuery = isMongoObjectId(req.params.id)
      ? { $or: [{ orderId: req.params.id }, { _id: req.params.id }] }
      : { orderId: req.params.id };
    const order = await Order.findOne(idQuery);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    order.status = 'delivered';
    if (!order.appointment) order.appointment = {};
    order.appointment.boardingStatus = 'checked_out';
    order.markModified('appointment');
    order.statusTimeline.push({
      status: 'delivered',
      timestamp: new Date(),
      notes: 'Pet checked out from Boarding Hostel; slot released and available.'
    });
    await order.save();

    const serviceId = order.appointment?.serviceId || order.items?.[0]?.product;
    const slotId = order.appointment?.boardingSlotId;
    if (isMongoObjectId(serviceId) && slotId) {
      const prod = await Product.findById(serviceId);
      if (prod && prod.boardingConfig?.slots?.length) {
        const s = prod.boardingConfig.slots.find(
          (item) => item.id === slotId || String(item._id) === slotId || item.currentOrderId === order.orderId
        );
        if (s) {
          s.status = 'available';
          s.currentOrderId = '';
          s.occupiedByPet = '';
          prod.markModified('boardingConfig');
          await prod.save();
        }
      }
    }

    res.json({ success: true, message: 'Pet checked out and Boarding slot freed!', order });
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
    if (isMongoObjectId(id)) {
      await Order.findByIdAndUpdate(id, {
        $set: {
          captainLat: Number(lat),
          captainLon: Number(lon),
          captainHeading: Number(heading) || 0,
          captainSpeed: Number(speed) || 0,
          lastLocationUpdate
        }
      });
    }

    const io = req.app.get('io');
    if (io) {
      io.to(`order_${id}`).emit('captain_location_changed', {
        orderId: id,
        lat: Number(lat),
        lon: Number(lon),
        heading: Number(heading) || 0,
        speed: Number(speed) || 0,
        lastLocationUpdate: lastLocationUpdate.toISOString()
      });
    }

    res.json({ success: true, orderId: id, lat: Number(lat), lon: Number(lon) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
