const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const User = require('../models/User');
const Vendor = require('../models/Vendor');
const DeliveryPartner = require('../models/DeliveryPartner');
const { sendFcmV1Messages } = require('./fcmPush');

const isObjId = (v) => Boolean(v && mongoose.Types.ObjectId.isValid(String(v)));

async function sendExpoPush(tokens = [], { title, body, data = {}, channelId = 'order-updates' }) {
  const validTokens = [...new Set(tokens.filter((t) => typeof t === 'string' && t.startsWith('ExponentPushToken')))];
  if (validTokens.length === 0) return;

  const messages = validTokens.map((to) => ({
    to,
    sound: 'default',
    priority: 'high',
    channelId,
    title,
    body,
    data,
  }));

  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });
    const json = await res.json().catch(() => null);
    const tickets = Array.isArray(json?.data) ? json.data : (json?.data ? [json.data] : []);
    tickets.forEach((t, idx) => {
      if (t?.status === 'error') {
        console.warn(`Expo Push ticket error (${validTokens[idx] || 'token'}):`, t.message, t.details?.error || '');
      }
    });
  } catch (err) {
    console.warn('Expo Push notification dispatch skipped:', err.message);
  }
}

async function resolvePushTargets({ recipientUserId, recipientEmail, recipientRole, vendorId }) {
  const userIds = new Set();
  const emails = new Set();
  const pushTokens = new Set();
  const fcmTokens = new Set();

  if (isObjId(recipientUserId)) userIds.add(String(recipientUserId));
  if (recipientEmail) emails.add(String(recipientEmail).toLowerCase().trim());

  if (recipientRole === 'vendor' && isObjId(vendorId)) {
    const vendor = await Vendor.findById(vendorId).select('user owner email').lean().catch(() => null);
    if (vendor?.user) userIds.add(String(vendor.user));
    if (vendor?.owner) userIds.add(String(vendor.owner));
    if (vendor?.email) emails.add(String(vendor.email).toLowerCase().trim());
  }

  const orQuery = [];
  if (userIds.size > 0) {
    orQuery.push({ _id: { $in: Array.from(userIds) } });
  }
  if (emails.size > 0) {
    orQuery.push({ email: { $in: Array.from(emails) } });
  }

  let primaryUserId = isObjId(recipientUserId) ? recipientUserId : null;
  let primaryEmail = recipientEmail ? String(recipientEmail).toLowerCase().trim() : '';

  if (orQuery.length > 0) {
    const users = await User.find({ $or: orQuery }).select('_id email expoPushToken fcmToken role').lean().catch(() => []);
    for (const u of users) {
      if (!primaryUserId && (!recipientRole || u.role === recipientRole)) {
        primaryUserId = u._id;
      }
      if (!primaryEmail && u.email) {
        primaryEmail = u.email;
      }
      if (u.expoPushToken) {
        pushTokens.add(u.expoPushToken);
      }
      if (u.fcmToken) {
        fcmTokens.add(u.fcmToken);
      }
    }
    if (!primaryUserId && users[0]) primaryUserId = users[0]._id;
  }

  return {
    primaryUserId,
    primaryEmail,
    pushTokens: Array.from(pushTokens),
    fcmTokens: Array.from(fcmTokens),
  };
}

async function dispatchNotification({
  io = null,
  recipientUserId = null,
  recipientEmail = '',
  recipientRole = 'customer',
  vendorId = null,
  orderId = null,
  orderCode = '',
  title,
  body = '',
  type = 'order_update',
  channelId = 'order-updates',
  extraData = {},
}) {
  if (!title) return null;

  try {
    const { primaryUserId, primaryEmail, pushTokens, fcmTokens } = await resolvePushTargets({
      recipientUserId,
      recipientEmail,
      recipientRole,
      vendorId,
    });

    const doc = await Notification.create({
      recipientUser: isObjId(primaryUserId) ? primaryUserId : undefined,
      recipientEmail: primaryEmail || '',
      recipientRole,
      vendorId: isObjId(vendorId) ? vendorId : undefined,
      orderId: isObjId(orderId) ? orderId : undefined,
      orderCode: String(orderCode || ''),
      title,
      body,
      type,
      reason: String(extraData?.reason || ''),
      itemTitle: String(extraData?.itemTitle || ''),
      read: false,
    });

    const payload = {
      _id: doc._id.toString(),
      id: doc._id.toString(),
      recipientRole,
      orderId: doc.orderId ? doc.orderId.toString() : '',
      orderCode: doc.orderCode,
      title: doc.title,
      body: doc.body,
      type: doc.type,
      reason: doc.reason || '',
      itemTitle: doc.itemTitle || '',
      read: false,
      createdAt: doc.createdAt,
    };

    if (io) {
      if (primaryUserId) {
        io.to(`user_${String(primaryUserId)}`).emit('new_notification', payload);
      }
      if (recipientRole === 'vendor' && isObjId(vendorId)) {
        io.to(`vendor_${String(vendorId)}`).emit('new_notification', payload);
      }
    }

    const pushData = {
      notificationId: doc._id.toString(),
      orderId: doc.orderId ? doc.orderId.toString() : '',
      orderCode: doc.orderCode,
      type,
      recipientRole,
      ...extraData,
    };

    // Send directly via Google FCM HTTP v1 (works without Expo Dashboard key upload)
    const fcmResult = await sendFcmV1Messages(fcmTokens, {
      title,
      body,
      data: pushData,
      channelId,
    });

    // Fallback to Expo Push API only if direct FCM v1 did not deliver
    if (!fcmResult?.sentCount) {
      await sendExpoPush(pushTokens, {
        title,
        body,
        data: pushData,
        channelId,
      });
    }

    return doc;
  } catch (err) {
    console.warn('dispatchNotification error:', err.message);
    return null;
  }
}

async function resolveOrderVendorAndRider(order) {
  const vendorId =
    order?.vendor ||
    order?.items?.find((it) => isObjId(it.vendorId))?.vendorId ||
    null;

  let riderUserId = null;
  let riderEmail = '';

  if (isObjId(order?.assignedRider)) {
    const dp = await DeliveryPartner.findById(order.assignedRider).select('user email').lean().catch(() => null);
    if (dp?.user) riderUserId = dp.user;
    if (dp?.email) riderEmail = dp.email;
  }

  if ((!riderUserId || !riderEmail) && isObjId(vendorId) && order?.assignedDeliveryBoyId) {
    const v = await Vendor.findById(vendorId).select('deliveryTeam').lean().catch(() => null);
    const sub = Array.isArray(v?.deliveryTeam)
      ? v.deliveryTeam.find((m) => String(m._id) === String(order.assignedDeliveryBoyId))
      : null;
    if (sub) {
      if (!riderUserId && sub.userId) riderUserId = sub.userId;
      if (!riderEmail && sub.email) riderEmail = sub.email;
    }
  }

  if (!riderUserId && riderEmail) {
    const ru = await User.findOne({ email: riderEmail.toLowerCase(), role: 'delivery' }).select('_id').lean().catch(() => null);
    if (ru?._id) riderUserId = ru._id;
  }

  return {
    vendorId: isObjId(vendorId) ? vendorId : null,
    riderUserId,
    riderEmail,
  };
}

module.exports = {
  dispatchNotification,
  resolveOrderVendorAndRider,
};
