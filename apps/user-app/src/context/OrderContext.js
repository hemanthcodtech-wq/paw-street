import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { api } from '../services/api';

const OrderContext = createContext();

export function normalizeOrder(o) {
  if (!o) return null;
  const addrObj = typeof o.shippingAddress === 'object' && o.shippingAddress !== null ? o.shippingAddress : null;
  const addressText = addrObj
    ? [addrObj.street, addrObj.city, addrObj.pincode].filter(Boolean).join(', ')
    : (typeof o.deliveryAddress === 'string' ? o.deliveryAddress : '');

  return {
    ...o,
    id: o.orderId || o._id || o.id,
    _id: o._id || o.id,
    orderId: o.orderId || o._id || o.id,
    date: o.createdAt
      ? new Date(o.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })
      : (o.date || 'Just Now'),
    status: o.status || 'placed',
    otp: o.deliveryOtp || o.otp || '----',
    deliveryOtp: o.deliveryOtp || o.otp || '----',
    total: Number(o.pricing?.total ?? o.total ?? 0),
    deliveryAddress: addressText || 'Delivery address not specified',
    shippingAddress: addrObj || o.shippingAddress || null,
    captainName: o.riderName || o.captainName || 'Assigned Captain',
    captainPhone: o.riderPhone || o.captainPhone || '',
    captainLat: o.captainLat != null ? Number(o.captainLat) : null,
    captainLon: o.captainLon != null ? Number(o.captainLon) : null,
    captainHeading: Number(o.captainHeading || 0),
    captainSpeed: Number(o.captainSpeed || 0),
    store: o.store || null
  };
}

export function OrderProvider({ children }) {
  const { user, isLoggedIn } = useAuth();
  const [orders, setOrders] = useState([]);
  const [activeTrackingOrder, setActiveTrackingOrder] = useState(null);
  const [walletBalance, setWalletBalance] = useState(0);
  const [walletTransactions, setWalletTransactions] = useState([]);
  const [refundOrders, setRefundOrders] = useState([]);

  const refreshWallet = useCallback(async () => {
    if (!isLoggedIn) {
      setWalletBalance(0);
      setWalletTransactions([]);
      return { walletBalance: 0, transactions: [] };
    }
    try {
      const data = await api.getWallet();
      setWalletBalance(Number(data.walletBalance || 0));
      setWalletTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      return data;
    } catch (_) {
      return { walletBalance: 0, transactions: [] };
    }
  }, [isLoggedIn]);

  const refreshRefunds = useCallback(async () => {
    if (!isLoggedIn) {
      setRefundOrders([]);
      return [];
    }
    try {
      const list = await api.getMyRefunds();
      setRefundOrders(list);
      return list;
    } catch (_) {
      return [];
    }
  }, [isLoggedIn]);

  const refreshOrders = useCallback(async () => {
    if (!isLoggedIn) {
      setOrders([]);
      return [];
    }
    try {
      const list = await api.getMyOrders();
      const normalized = list.map(normalizeOrder).filter(Boolean);
      setOrders(normalized);
      return normalized;
    } catch (_) {
      return [];
    }
  }, [isLoggedIn]);

  useEffect(() => {
    refreshOrders();
    refreshWallet();
    refreshRefunds();
  }, [refreshOrders, refreshWallet, refreshRefunds, user?._id, user?.email]);

  const placeOrder = async (orderDetails) => {
    const addr = orderDetails.shippingAddress || {};
    const payload = {
      customerName: orderDetails.customerName || user?.name || 'Pet Parent',
      customerEmail: orderDetails.customerEmail || user?.email || '',
      customerPhone: orderDetails.customerPhone || user?.phone || '',
      items: (orderDetails.items || []).map(item => {
        const rawV = item.vendorId && typeof item.vendorId === 'object'
          ? (item.vendorId._id || item.vendorId.id || '')
          : (item.vendorId && item.vendorId !== '[object Object]'
              ? item.vendorId
              : (item.vendor && typeof item.vendor === 'object' ? (item.vendor._id || item.vendor.id || '') : (item.vendor || '')));
        return {
          product: item._id || item.id,
          name: item.name || item.title || 'Pet Essential',
          image: item.image || '',
          price: Number(item.price) || 0,
          quantity: Number(item.quantity) || 1,
          vendorId: rawV ? String(rawV) : '',
          vendorName: item.storeName || item.vendorName || '',
          type: item.type || 'product',
          serviceMode: item.serviceMode || item.selectedSize || ''
        };
      }),
      shippingAddress: {
        label: addr.label || 'Home',
        street: addr.street || orderDetails.deliveryAddress || 'Hyderabad',
        city: addr.city || 'Hyderabad',
        pincode: addr.pincode || '500034',
        lat: addr.lat != null ? Number(addr.lat) : undefined,
        lng: addr.lng != null ? Number(addr.lng) : undefined
      },
      pricing: {
        subtotal: Number(orderDetails.subtotal ?? orderDetails.total ?? 0),
        deliveryFee: Number(orderDetails.deliveryFee ?? 0),
        gstRate: Number(orderDetails.gstRate ?? 0),
        gstAmount: Number(orderDetails.gstAmount ?? 0),
        tax: Number(orderDetails.gstAmount ?? 0),
        tip: Number(orderDetails.tip ?? 0),
        walletUsed: Number(orderDetails.walletUsed ?? 0),
        total: Number(orderDetails.total ?? 0)
      },
      payment: {
        method: orderDetails.paymentMethod === 'COD' ? 'COD' : (orderDetails.paymentMethod === 'WALLET' ? 'WALLET' : 'RAZORPAY_ONLINE'),
        status: orderDetails.paymentMethod === 'COD' && Number(orderDetails.total ?? 0) > Number(orderDetails.walletUsed ?? 0) ? 'pending' : 'paid',
        razorpayOrderId: orderDetails.razorpayOrderId || '',
        razorpayPaymentId: orderDetails.razorpayPaymentId || '',
        razorpaySignature: orderDetails.razorpaySignature || ''
      }
    };

    const res = await api.createOrder(payload);
    const created = normalizeOrder(res.order);
    setOrders(prev => [created, ...prev]);
    setActiveTrackingOrder(created);
    if (res.walletBalance != null) {
      setWalletBalance(Number(res.walletBalance));
    }
    refreshWallet();
    return created;
  };

  const cancelOrder = async (orderId, reason = '') => {
    const res = await api.cancelOrder(orderId, reason);
    const updated = res?.order ? normalizeOrder(res.order) : null;
    setOrders(prev =>
      prev.map(o => {
        const match = String(o._id || '') === String(orderId) || String(o.orderId || '') === String(orderId) || String(o.id || '') === String(orderId);
        if (!match) return o;
        return updated || { ...o, status: 'cancelled' };
      })
    );
    refreshWallet();
    refreshRefunds();
    return res;
  };

  const submitRefundCancel = async (refundPayload) => {
    const res = await api.requestRefund(refundPayload);
    const updated = res?.order ? normalizeOrder(res.order) : null;
    setOrders(prev =>
      prev.map(o => {
        const oid = String(refundPayload.orderId || '');
        const match = String(o._id || '') === oid || String(o.orderId || '') === oid || String(o.id || '') === oid;
        if (!match) return o;
        return updated || { ...o, status: 'cancelled' };
      })
    );
    if (res.walletBalance != null) {
      setWalletBalance(Number(res.walletBalance));
    }
    refreshWallet();
    refreshRefunds();
    return res;
  };

  const submitWalletWithdraw = async (withdrawPayload) => {
    const res = await api.requestWalletWithdraw(withdrawPayload);
    await Promise.all([refreshRefunds(), refreshWallet()]);
    return res;
  };

  return (
    <OrderContext.Provider
      value={{
        orders,
        activeTrackingOrder,
        setActiveTrackingOrder,
        walletBalance,
        walletTransactions,
        refundOrders,
        placeOrder,
        cancelOrder,
        submitRefundCancel,
        submitWalletWithdraw,
        refreshOrders,
        refreshWallet,
        refreshRefunds
      }}
    >
      {children}
    </OrderContext.Provider>
  );
}

export function useOrder() {
  const context = useContext(OrderContext);
  if (!context) throw new Error('useOrder must be within OrderProvider');
  return context;
}
