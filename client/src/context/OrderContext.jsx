import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { useAuth } from './AuthContext';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
const OrderContext = createContext();

export function OrderProvider({ children }) {
  const { user } = useAuth();
  const [walletBalance, setWalletBalance] = useState(0);
  const [walletTransactions, setWalletTransactions] = useState([]);
  const [refundOrders, setRefundOrders] = useState([]);
  const [orders, setOrders] = useState(() => {
    try {
      const token = localStorage.getItem('paw_token');
      if (!token) return [];
      const cached = localStorage.getItem('paw_orders');
      if (cached) return JSON.parse(cached);
    } catch (e) {}
    return [];
  });

  // Sync orders whenever the authenticated customer changes or logs in.
  useEffect(() => {
    const token = localStorage.getItem('paw_token');
    if (!token) {
      setOrders([]);
      return;
    }
    api.getMyOrders().then(res => {
      // Backend returns { success, orders } array
      const fetched = res?.orders || res?.data;
      if (res && res.success && Array.isArray(fetched)) {
        // Map backend order shape to frontend display shape
        const mapped = fetched.map(o => {
          const idStr = String(o.orderId || o._id || '');
          const isVan =
            /^VAN-/i.test(idStr) ||
            String(o.orderType || '').toLowerCase() === 'pet_van' ||
            /pet van/i.test(String(o.appointment?.serviceCategory || '')) ||
            (o.items || []).some((it) => /mobile pet van|pet van/i.test(String(it?.title || it?.name || '')));
          const hasService = (o.items || []).some(item => item.type === 'service' || item.isService);
          const rawSt = String(o.status || 'placed').toLowerCase();
          const labelMap = {
            placed: 'Order Placed',
            confirmed: isVan ? 'Van Booked' : 'Confirmed',
            store_preparing: isVan ? 'Van Preparing' : 'Preparing',
            assigned_rider: isVan ? 'Van Assigned' : 'Rider Assigned',
            accepted: isVan ? 'Van Accepted' : 'Accepted',
            picked_up: isVan ? 'Van En Route' : 'Picked Up',
            out_for_delivery: isVan ? 'Van On The Way' : 'Out for Delivery',
            arrived: isVan ? 'Van Arrived' : 'Arrived',
            delivered: isVan ? 'Service Completed' : 'Delivered',
            completed: 'Completed',
            cancelled: 'Cancelled',
          };
          const realStoreName =
            o.vendorName ||
            o.vendor?.storeName ||
            o.items?.find((it) => it?.vendorName)?.vendorName ||
            'Paw Street Partner Store';
          return {
            hasService,
            isVanOrder: isVan,
            orderType: o.orderType || '',
            deliveryOtp: o.deliveryOtp || '',
            appointment: o.appointment || null,
            statusLabel: labelMap[rawSt] || (hasService && !isVan ? 'Appointment Booked' : 'In Progress'),
            id: o.orderId || o._id,
            _id: o._id,
            date: o.createdAt ? new Date(o.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : 'Just now',
            timestamp: o.createdAt ? new Date(o.createdAt).getTime() : Date.now(),
            status: o.status || 'placed',
            store: { name: realStoreName },
            items: (o.items || []).map(i => ({
              name: i.title,
              image: i.image || '/images/prod_pedigree.jpg',
              quantity: i.quantity,
              price: i.price,
              size: i.serviceMode || 'Standard',
              serviceMode: i.serviceMode || '',
              type: i.type || 'product',
              isService: i.type === 'service'
            })),
            paymentMode: o.payment?.method === 'COD' ? 'Cash on Delivery' : o.payment?.method === 'WALLET' ? 'Wallet Paid' : 'Online (Razorpay / UPI / Cards)',
            rawPaymentMethod: o.payment?.method || 'RAZORPAY_ONLINE',
            rawPaymentStatus: o.payment?.status || 'pending',
            razorpayPaymentId: o.payment?.razorpayPaymentId || '',
            walletUsed: Number(o.pricing?.walletUsed || 0),
            refundStatus: o.payment?.refundStatus || '',
            refundedAmount: Number(o.payment?.refundedAmount || 0),
            assignedRider: o.assignedRider || null,
            assignedDeliveryBoyId: o.assignedDeliveryBoyId || null,
            totalAmount: o.pricing?.total || 0,
            deliveryAddress: o.shippingAddress || {}
          };
        });
        setOrders(prev => {
          // Keep orders created while offline or with a demo session until they sync.
          const backendIds = new Set(mapped.map(order => order.id));
          const localOnly = prev.filter(order => !backendIds.has(order.id));
          const merged = [...mapped, ...localOnly].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
          localStorage.setItem('paw_orders', JSON.stringify(merged));
          return merged;
        });
      }
    }).catch(err => console.log('Offline orders sync notice'));
  }, [user?._id, user?.id, user?.email]);

  const refreshWallet = useCallback(async () => {
    const token = localStorage.getItem('paw_token');
    if (!token) {
      setWalletBalance(0);
      setWalletTransactions([]);
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/wallets/user`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data?.success) {
        setWalletBalance(Number(data.walletBalance || 0));
        setWalletTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      }
    } catch (_) {}
  }, []);

  const refreshRefunds = useCallback(async () => {
    const token = localStorage.getItem('paw_token');
    if (!token) {
      setRefundOrders([]);
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/refunds/my`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.refunds)) {
        setRefundOrders(data.refunds);
      }
    } catch (_) {}
  }, []);

  useEffect(() => {
    refreshWallet();
    refreshRefunds();
  }, [refreshWallet, refreshRefunds, user?._id, user?.id, user?.email]);

  const placeOrder = async (orderData) => {
    const newId = `PAWS-${Math.floor(100000 + Math.random() * 900000)}`;
    const addr = orderData.deliveryAddress || {};
    const hasService = (orderData.items || []).some(item => item.type === 'service' || item.isService);
    const appointment = orderData.appointment || {};

    // Frontend display order object
    const newOrder = {
      id: hasService ? newId.replace('PAWS-', 'BKG-') : newId,
      date: 'Just now',
      timestamp: Date.now(),
      status: 'placed',
      statusLabel: hasService ? 'Appointment Booked' : 'Order Placed',
      deliveryType: orderData.deliverySpeed || 'Instant 20-Min Express',
      store: {
        name: 'Paws & Whiskers Supermart',
        address: 'Road No 10, Jubilee Hills, Hyderabad',
        phone: '+91 98480 12345'
      },
      deliveryAddress: addr,
      rider: {
        name: 'Suresh Kumar',
        phone: '+91 91234 56789',
        rating: 4.9,
        trips: 1840,
        vehicle: 'Hero Electric (TS09 EK 4821)',
        photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
        currentEta: '18 mins'
      },
      items: orderData.items,
      paymentMode: orderData.paymentMethod,
      itemTotal: orderData.itemsTotal,
      discount: orderData.couponDiscount,
      deliveryFee: orderData.deliveryFee,
      platformFee: orderData.platformFee,
      totalAmount: orderData.finalTotal,
      deliveryOtp: user?.deliveryOtp || `${Math.floor(1000 + Math.random() * 9000)}`,
      liveCoordinates: {
        store: { lat: 17.4319, lng: 78.4073 },
        customer: { lat: 17.4156, lng: 78.4350 },
        rider: { lat: 17.4319, lng: 78.4073 }
      }
    };

    // Backend-compatible payload with correct field names
    const backendPayload = {
      customerName: addr.name || 'Pet Parent',
      customerEmail: orderData.customerEmail || '',
      customerPhone: addr.phone || orderData.customerPhone || '+91 98451 22334',
      items: (orderData.items || []).map(item => ({
        id: item.id || item._id || item.product,
        product: item.product || item._id || item.id,
        name: item.name || item.shortName,
        title: item.name || item.shortName || 'Pet Product',
        image: item.image || '/images/prod_pedigree.jpg',
        price: item.price,
        quantity: item.quantity,
        vendorId: (() => {
          const v = item.vendorId ?? item.vendor;
          if (!v) return '';
          if (typeof v === 'object') return String(v._id || v.id || '');
          return String(v) === '[object Object]' ? '' : String(v);
        })(),
        vendorName: item.storeName || item.vendorName || '',
        type: item.type || (item.isService ? 'service' : 'product'),
        selectedSize: item.selectedSize || item.size || '',
        serviceMode: item.serviceMode || item.selectedSize || item.size || ''
      })),
      shippingAddress: {
        street: addr.addressLine1 || addr.shortDisplay || 'Hyderabad',
        city: addr.city || 'Hyderabad',
        pincode: addr.pincode || '500034',
        lat: addr.lat || 17.4156,
        lng: addr.lng || 78.4350
      },
      pricing: {
        subtotal: orderData.itemsTotal || 0,
        deliveryFee: orderData.deliveryFee || 0,
        tax: orderData.gstAmount || 0,
        gstRate: orderData.gstRate || 0,
        gstAmount: orderData.gstAmount || 0,
        tip: orderData.tip || 0,
        discount: orderData.couponDiscount || 0,
        walletUsed: orderData.walletUsed || 0,
        total: orderData.finalTotal || 0
      },
      payment: {
        method: orderData.paymentMethod === 'Cash on Delivery' ? 'COD' : orderData.paymentMethod === 'Wallet Paid' ? 'WALLET' : 'RAZORPAY_ONLINE',
        status: orderData.paymentMethod === 'Cash on Delivery' && Number(orderData.finalTotal || 0) > Number(orderData.walletUsed || 0) ? 'pending' : (orderData.paymentStatus || (orderData.paymentDetails?.razorpay_payment_id || orderData.paymentMethod === 'Wallet Paid' ? 'paid' : 'pending')),
        razorpayOrderId: orderData.razorpayOrderId || orderData.paymentDetails?.razorpay_order_id || '',
        razorpayPaymentId: orderData.razorpayPaymentId || orderData.paymentDetails?.razorpay_payment_id || '',
        razorpaySignature: orderData.razorpaySignature || orderData.paymentDetails?.razorpay_signature || ''
      },
      appointment: {
        ...appointment,
        mode: appointment.mode || (hasService ? 'home_service' : 'product_delivery'),
        scheduledSlot: appointment.scheduledSlot || (hasService ? orderData.deliverySpeed : ''),
        petName: appointment.petName || '',
        serviceCategory: appointment.serviceCategory || '',
        serviceName: appointment.serviceName || '',
        notes: appointment.notes || ''
      }
    };

    // Persist to backend — update local id if backend returns one
    try {
      const res = await api.createOrder(backendPayload);
      if (res && res.success === false && res.message && appointment?.boardingSlotId) {
        throw new Error(res.message);
      }
      if (res?.success && res?.order) {
        newOrder.id = res.order.orderId || newOrder.id;
        newOrder._id = res.order._id;
      }
    } catch (err) {
      if (appointment?.boardingSlotId && err?.message) {
        throw err;
      }
      console.warn('Order saved locally only:', err);
    }

    setOrders(prev => [newOrder, ...prev]);
    localStorage.setItem('paw_orders', JSON.stringify([newOrder, ...orders]));
    refreshWallet();
    return newOrder;
  };

  const cancelOrder = async (orderId, reason = '') => {
    const token = localStorage.getItem('paw_token');
    const res = await fetch(`${API_BASE_URL}/orders/${orderId}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!data?.success) throw new Error(data?.message || 'Could not cancel order.');
    setOrders(prev => prev.map(o => (o.id === orderId || o._id === orderId ? { ...o, status: 'cancelled', statusLabel: 'Cancelled' } : o)));
    refreshWallet();
    refreshRefunds();
    return data;
  };

  const submitRefundCancel = async (payload) => {
    const token = localStorage.getItem('paw_token');
    const res = await fetch(`${API_BASE_URL}/refunds/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data?.success) throw new Error(data?.message || 'Could not submit refund request.');
    setOrders(prev => prev.map(o => (o.id === payload.orderId || o._id === payload.orderId ? { ...o, status: 'cancelled', statusLabel: 'Cancelled' } : o)));
    if (data.walletBalance != null) setWalletBalance(Number(data.walletBalance));
    refreshWallet();
    refreshRefunds();
    return data;
  };

  const getOrderById = (id) => {
    return orders.find(o => o.id === id || o._id === id) || orders[0];
  };

  return (
    <OrderContext.Provider
      value={{
        orders,
        walletBalance,
        walletTransactions,
        refundOrders,
        placeOrder,
        cancelOrder,
        submitRefundCancel,
        refreshWallet,
        refreshRefunds,
        getOrderById
      }}
    >
      {children}
    </OrderContext.Provider>
  );
}

export function useOrders() {
  const context = useContext(OrderContext);
  if (!context) throw new Error('useOrders must be used within OrderProvider');
  return context;
}
