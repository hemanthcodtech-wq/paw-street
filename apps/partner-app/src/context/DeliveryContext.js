import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePartnerAuth } from './PartnerAuthContext';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

const DeliveryContext = createContext();

export function DeliveryProvider({ children }) {
  const { partnerToken, partnerRole, isLoggedIn } = usePartnerAuth();
  const [isDutyOnline, setIsDutyOnline] = useState(true);
  const [activeTask, setActiveTask] = useState(null);
  const [orderPool, setOrderPool] = useState([]);
  const [todayTrips, setTodayTrips] = useState(0);
  const [todayEarnings, setTodayEarnings] = useState(0);
  const [cashInHand, setCashInHand] = useState(0);
  const [walletBalance, setWalletBalance] = useState(0);

  const getToken = async () => {
    if (partnerToken) return partnerToken;
    for (const k of ['paw_partner_token', 'partnerToken', 'token']) {
      const t = await AsyncStorage.getItem(k);
      if (t) return t;
    }
    return null;
  };

  const toTaskShape = (a) => {
    const dbStatus = String(a.dbStatus || a.status || '').toLowerCase();
    const isPickedUp =
      dbStatus === 'picked_up' ||
      dbStatus === 'out_for_delivery' ||
      dbStatus === 'arrived' ||
      a.status === 'on_the_way_to_customer';
    return {
      id: a.id || a._dbOrderId || a.orderId,
      _dbOrderId: a._dbOrderId || a._id || a.orderId,
      orderId: a.orderId || a._dbOrderId || a._id,
      pickupStore: a.store?.name || 'Pet Store',
      pickupAddress: a.store?.address || 'Store Pickup Location',
      pickupLat: a.store?.lat ?? null,
      pickupLng: a.store?.lng ?? null,
      customerName: a.customer?.name || 'Pet Parent',
      customerPhone: a.customer?.phone || '',
      dropAddress: a.customer?.address || 'Delivery Address',
      dropLat: a.customer?.lat ?? null,
      dropLng: a.customer?.lng ?? null,
      estimatedFee: `₹${Number(a.estimatedPayout || 49)}`,
      otp: String(a.customerOtp || ''),
      paymentType: a.paymentType === 'COD' ? `Cash on Delivery • Collect ₹${a.codAmount || a.totalAmount || 0}` : `Online Paid (₹${a.totalAmount || 0}) • Do Not Collect Cash`,
      isCod: a.paymentType === 'COD',
      isCodCollected: Boolean(a.isCodCollected),
      totalAmount: Number(a.codAmount || a.totalAmount || 0),
      tipAmount: Number(a.tipAmount || 0),
      scheduledSlot: a.scheduledSlot || '',
      bookingDate: a.bookingDate || '',
      slotLabel: a.slotLabel || '',
      serviceCategory: a.serviceCategory || '',
      isVanService: Boolean(a.isVanService || /^VAN-/i.test(String(a.orderId || '')) || /pet van/i.test(String(a.serviceCategory || ''))),
      storeLat: a.store?.lat ?? null,
      storeLng: a.store?.lng ?? null,
      itemsCount: Array.isArray(a.items) ? a.items.length : 1,
      status: isPickedUp ? 'picked_up' : 'assigned',
      dbStatus,
      rawDbStatus: dbStatus,
      isArrived: dbStatus === 'arrived',
    };
  };

  const refreshDeliveryOrders = useCallback(async () => {
    if (!isLoggedIn || partnerRole !== 'delivery') {
      setOrderPool([]);
      setActiveTask(null);
      return;
    }
    const token = await getToken();
    if (!token) return;
    try {
      const [ordersRes, earningsRes] = await Promise.all([
        fetch(`${API_URL}/delivery/my-orders`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).catch(() => null),
        fetch(`${API_URL}/delivery/earnings`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).catch(() => null)
      ]);
      if (ordersRes?.success && Array.isArray(ordersRes.assignments)) {
        const activeList = ordersRes.assignments.filter(a => a.status !== 'delivered' && a.dbStatus !== 'delivered');
        setOrderPool(activeList);
        setActiveTask(prev => {
          if (prev) {
            const matched = activeList.find(a => String(a._dbOrderId) === String(prev._dbOrderId) || String(a.orderId) === String(prev.orderId));
            return matched ? toTaskShape(matched) : null;
          }
          const autoInTransit = activeList.find(
            a => a.dbStatus === 'out_for_delivery' || a.dbStatus === 'picked_up' || a.dbStatus === 'arrived'
          );
          return autoInTransit ? toTaskShape(autoInTransit) : null;
        });
      }
      if (earningsRes?.success && earningsRes.today) {
        setTodayTrips(Number(earningsRes.today.tripsCount || 0));
        setTodayEarnings(Number(earningsRes.today.total || 0));
        setWalletBalance(Number(earningsRes.month?.total || earningsRes.today.total || 0));
      }
    } catch (_) {}
  }, [isLoggedIn, partnerRole, partnerToken]);

  useEffect(() => {
    refreshDeliveryOrders();
  }, [refreshDeliveryOrders]);

  const toggleDuty = async () => {
    const next = !isDutyOnline;
    setIsDutyOnline(next);
    const token = await getToken();
    if (token) {
      fetch(`${API_URL}/delivery/duty-toggle`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ onlineStatus: next })
      }).catch(() => {});
    }
  };

  const selectOrderForDelivery = (orderOrAssignment) => {
    if (!orderOrAssignment) return null;
    if (orderOrAssignment.store || orderOrAssignment._dbOrderId) {
      const task = toTaskShape(orderOrAssignment);
      setActiveTask(task);
      return task;
    }
    const o = orderOrAssignment;
    const isCod = o.payment?.method === 'COD';
    const rawStat = String(o.status || '').toLowerCase();
    const task = {
      id: o._id || o.orderId,
      _dbOrderId: String(o._id || o.orderId),
      orderId: o.orderId || String(o._id),
      pickupStore: o.items?.[0]?.vendorName || 'Pet Store',
      pickupAddress: 'Store Pickup Location',
      storeLat: null,
      storeLng: null,
      customerName: o.customerName || 'Pet Parent',
      customerPhone: o.customerPhone || '',
      dropAddress: o.shippingAddress ? `${o.shippingAddress.street}, ${o.shippingAddress.city}` : 'Delivery Address',
      dropLat: o.shippingAddress?.lat ?? null,
      dropLng: o.shippingAddress?.lng ?? null,
      estimatedFee: `₹${Number(o.settlement?.riderPayoutAmount || Math.round((o.pricing?.deliveryFee || 49) * 0.6))}`,
      otp: String(o.deliveryOtp || ''),
      paymentType: isCod ? `Cash on Delivery (₹${o.pricing?.total || 0})` : 'Prepaid (Do not collect cash)',
      isCod,
      totalAmount: Number(o.pricing?.total || 0),
      tipAmount: Number(o.pricing?.tip ?? o.settlement?.riderTipAmount ?? 0),
      scheduledSlot: o.appointment?.scheduledSlot || '',
      bookingDate: o.appointment?.bookingDate || '',
      slotLabel: o.appointment?.slotLabel || '',
      serviceCategory: o.appointment?.serviceCategory || '',
      isVanService: Boolean(/^VAN-/i.test(String(o.orderId || '')) || /pet van/i.test(String(o.appointment?.serviceCategory || ''))),
      itemsCount: Array.isArray(o.items) ? o.items.length : 1,
      status: ['picked_up', 'out_for_delivery', 'arrived'].includes(rawStat) ? 'picked_up' : 'assigned',
      dbStatus: o.status,
      rawDbStatus: rawStat,
      isArrived: rawStat === 'arrived',
    };
    setActiveTask(task);
    return task;
  };

  const acceptOrder = async (poolItem) => {
    const task = selectOrderForDelivery(poolItem);
    const token = await getToken();
    const targetId = task?._dbOrderId || task?.orderId;
    if (!token || !targetId) {
      throw new Error('Authentication session expired. Please sign in again.');
    }
    const res = await fetch(`${API_URL}/orders/${targetId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: 'accepted', notes: 'Delivery partner accepted the order and is heading to store.' })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      throw new Error(data?.message || 'Unable to accept this order right now.');
    }
    await refreshDeliveryOrders();
    return task;
  };

  const pickupOrder = async () => {
    if (!activeTask) return;
    setActiveTask(prev => (prev ? { ...prev, status: 'picked_up', dbStatus: 'out_for_delivery', rawDbStatus: 'out_for_delivery' } : null));
    const token = await getToken();
    const targetId = activeTask._dbOrderId || activeTask.orderId;
    if (token && targetId) {
      await fetch(`${API_URL}/orders/${targetId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: 'out_for_delivery', notes: 'Captain picked up order and started live GPS navigation.' })
      }).catch(() => {});
    }
  };

  const markArrived = async () => {
    if (!activeTask) return;
    setActiveTask(prev => (prev ? { ...prev, status: 'picked_up', dbStatus: 'arrived', rawDbStatus: 'arrived', isArrived: true } : null));
    const token = await getToken();
    const targetId = activeTask._dbOrderId || activeTask.orderId;
    if (token && targetId) {
      await fetch(`${API_URL}/orders/${targetId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: 'arrived', notes: 'Rider arrived at customer delivery location.' })
      }).catch(() => {});
    }
  };

  const deliverOrder = async (enteredOtp, paymentCollectedMethod = 'ONLINE') => {
    if (!activeTask) return { success: false, message: 'No active delivery trip' };
    const cleanOtp = String(enteredOtp || '').trim();
    if (activeTask.otp && cleanOtp !== activeTask.otp) {
      return { success: false, message: 'Invalid customer delivery OTP' };
    }
    const token = await getToken();
    const targetId = activeTask._dbOrderId || activeTask.orderId;
    try {
      const res = await fetch(`${API_URL}/orders/${targetId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          status: 'delivered',
          otp: cleanOtp,
          paymentCollectedMethod: paymentCollectedMethod === 'COD' ? 'COD' : 'ONLINE',
          notes: activeTask.isVanService
            ? `Completed PetVan Service with customer OTP verification (${paymentCollectedMethod === 'COD' ? 'Cash on Delivery' : 'Online Payment'}).`
            : `Delivered to customer with OTP verification (${paymentCollectedMethod === 'COD' ? 'Cash on Delivery' : 'Online Payment'}).`
        })
      });
      const data = await res.json();
      if (!res.ok || data?.success === false) {
        return { success: false, message: data?.message || 'Failed to mark delivered' };
      }
      setActiveTask(null);
      await refreshDeliveryOrders();
      return { success: true };
    } catch (e) {
      return { success: false, message: e.message || 'Network error while completing delivery' };
    }
  };

  return (
    <DeliveryContext.Provider
      value={{
        isDutyOnline,
        toggleDuty,
        activeTask,
        orderPool,
        refreshDeliveryOrders,
        selectOrderForDelivery,
        acceptOrder,
        pickupOrder,
        markArrived,
        deliverOrder,
        todayTrips,
        todayEarnings,
        cashInHand,
        walletBalance
      }}
    >
      {children}
    </DeliveryContext.Provider>
  );
}

export function useDelivery() {
  const context = useContext(DeliveryContext);
  if (!context) throw new Error('useDelivery must be within DeliveryProvider');
  return context;
}
