import React, { createContext, useContext, useState, useMemo, useEffect, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COUPONS } from '../data/mockData';
import {
  extractCartVendorId,
  extractCartStoreName,
  computePerVendorBilling,
} from '../utils/vendorBilling';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const CART_STORAGE_KEY = 'paw_user_cart_items_v1';

const CartContext = createContext();

export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [liveCoupons, setLiveCoupons] = useState(COUPONS);
  const [deliverySpeed, setDeliverySpeed] = useState('standard'); // standard | express
  const [billingMap, setBillingMap] = useState({ byVendorId: {}, byStoreName: {} });
  const [toastMessage, setToastMessage] = useState(null);
  const [lastAddedAt, setLastAddedAt] = useState(0);
  const hydratedRef = useRef(false);
  const toastTimerRef = useRef(null);

  // Hydrate persistent cart from AsyncStorage on app open so cart never disappears after exit
  useEffect(() => {
    AsyncStorage.getItem(CART_STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setCartItems(parsed.map(it => ({ ...it, vendorId: extractCartVendorId(it) })));
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        hydratedRef.current = true;
        setCartHydrated(true);
      });
  }, []);

  // Persist cartItems whenever modified after initial hydration
  useEffect(() => {
    if (!hydratedRef.current) return;
    AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems)).catch(() => {});
  }, [cartItems]);

  const refreshCoupons = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/platform/cms?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const cms = await res.json();
      const raw = Array.isArray(cms?.coupons) ? cms.coupons : [];
      const active = raw
        .filter(c => c && c.isActive !== false && String(c.code || '').trim())
        .map(c => ({
          id: c.id || c._id || c.code,
          code: String(c.code).trim().toUpperCase(),
          discount: Number(c.discountPercent ?? c.discount ?? 0),
          discountPercent: Number(c.discountPercent ?? c.discount ?? 0),
          maxDiscount: Number(c.maxDiscount || 9999),
          minOrderValue: Number(c.minOrderValue || 0),
          label: c.description || `${Number(c.discountPercent ?? c.discount ?? 0)}% OFF`,
        }));
      setLiveCoupons(active);
      setAppliedCoupon(prev => (prev ? active.find(a => a.code === prev.code) || null : null));
    } catch {
      // Leave empty on network failure so fake coupons never appear
    }
  }, []);

  useEffect(() => {
    refreshCoupons();
  }, [refreshCoupons]);

  const showToast = (msg) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 2200);
  };

  const addToCart = (product, quantity = 1) => {
    const cleanVendorId = extractCartVendorId(product);
    const cleanStoreName = extractCartStoreName(product);
    const normalized = {
      ...product,
      vendorId: cleanVendorId,
      vendor: undefined,
      storeName: cleanStoreName,
    };
    setCartItems(prev => {
      const existing = prev.find(item => item.id === normalized.id);
      if (existing) {
        return prev.map(item =>
          item.id === normalized.id
            ? {
                ...item,
                vendorId: item.vendorId || cleanVendorId,
                storeName: item.storeName || cleanStoreName,
                quantity: item.quantity + quantity
              }
            : item
        );
      }
      return [...prev, { ...normalized, quantity }];
    });
    setLastAddedAt(Date.now());
    const itemLabel = String(normalized.name || 'Item').trim();
    const shortLabel = itemLabel.length > 26 ? `${itemLabel.slice(0, 26)}…` : itemLabel;
    showToast(`${shortLabel} added to cart 🐾`);
  };

  const removeFromCart = (productId) => {
    setCartItems(prev => prev.filter(item => item.id !== productId));
    showToast('Item removed from cart');
  };

  const updateQuantity = (productId, delta) => {
    setCartItems(prev => {
      return prev
        .map(item => {
          if (item.id === productId) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean);
    });
    if (delta > 0) {
      setLastAddedAt(Date.now());
    }
  };

  const clearCart = () => {
    setCartItems([]);
    setAppliedCoupon(null);
    AsyncStorage.removeItem(CART_STORAGE_KEY).catch(() => {});
  };

  const subtotal = useMemo(() => {
    return cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
  }, [cartItems]);

  const applyCoupon = (code) => {
    const clean = String(code || '').trim().toUpperCase();
    const found = liveCoupons.find(c => c.code.toUpperCase() === clean);
    if (!found) {
      return { success: false, message: 'Invalid or expired coupon' };
    }
    if (found.minOrderValue > 0 && subtotal < found.minOrderValue) {
      return { success: false, message: `Minimum order of ₹${found.minOrderValue} required` };
    }
    setAppliedCoupon(found);
    showToast(`Coupon ${found.code} applied!`);
    return { success: true, coupon: found };
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    showToast('Coupon removed');
  };

  const discountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    const calc = Math.round((subtotal * appliedCoupon.discount) / 100);
    return Math.min(calc, appliedCoupon.maxDiscount);
  }, [subtotal, appliedCoupon]);

  const vendorLookupKey = useMemo(() => {
    const ids = new Set();
    const names = new Set();
    for (const it of cartItems) {
      const vid = extractCartVendorId(it);
      if (/^[a-f\d]{24}$/i.test(vid)) ids.add(vid);
      const sn = extractCartStoreName(it);
      if (sn) names.add(sn.toLowerCase());
    }
    return JSON.stringify({
      ids: Array.from(ids).sort(),
      names: Array.from(names).sort(),
    });
  }, [cartItems]);

  const refreshBillingSettings = useCallback(async () => {
    if (cartItems.length === 0) {
      setBillingMap({ byVendorId: {}, byStoreName: {} });
      return;
    }
    try {
      const { ids, names } = JSON.parse(vendorLookupKey);
      if (ids.length === 0 && names.length === 0) {
        setBillingMap({ byVendorId: {}, byStoreName: {} });
        return;
      }

      const batchRes = await fetch(`${API_URL}/vendors/billing-batch?t=${Date.now()}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: JSON.stringify({ vendorIds: ids, storeNames: names }),
      }).catch(() => null);
      const batchData = await batchRes?.json?.().catch(() => null);
      if (batchData?.success && batchData.byVendorId) {
        setBillingMap({
          byVendorId: batchData.byVendorId || {},
          byStoreName: batchData.byStoreName || {},
        });
        return;
      }

      // Fallback for older servers: resolve per-ID & store name
      const byVendorId = {};
      const byStoreName = {};
      await Promise.all(
        ids.map(async (vid) => {
          const r = await fetch(`${API_URL}/vendors/billing/${vid}?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
          const d = await r?.json?.().catch(() => null);
          if (d?.success && d.billingSettings) {
            const entry = {
              vendorId: vid,
              storeName: d.storeName || '',
              deliveryCharge: Math.max(0, Number(d.billingSettings.deliveryCharge) || 0),
              gstRate: Math.max(0, Number(d.billingSettings.gstRate) || 0),
            };
            byVendorId[vid] = entry;
            if (entry.storeName) byStoreName[entry.storeName.trim().toLowerCase()] = entry;
          }
        })
      );
      if (names.length > 0) {
        const r = await fetch(`${API_URL}/vendors?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
        const d = await r?.json?.().catch(() => null);
        for (const v of (Array.isArray(d?.vendors) ? d.vendors : [])) {
          const sn = String(v.storeName || '').trim();
          if (sn && v.billingSettings) {
            const entry = {
              vendorId: String(v._id || ''),
              storeName: sn,
              deliveryCharge: Math.max(0, Number(v.billingSettings.deliveryCharge) || 0),
              gstRate: Math.max(0, Number(v.billingSettings.gstRate) || 0),
            };
            byStoreName[sn.toLowerCase()] = entry;
            if (entry.vendorId) byVendorId[entry.vendorId] = entry;
          }
        }
      }
      setBillingMap({ byVendorId, byStoreName });
    } catch (_) {}
  }, [cartItems.length, vendorLookupKey]);

  useEffect(() => {
    refreshBillingSettings();
  }, [refreshBillingSettings]);

  const { deliveryFee, gstRate, gstAmount, vendorBillingBreakdown } = useMemo(
    () => computePerVendorBilling(cartItems, billingMap, discountAmount),
    [cartItems, billingMap, discountAmount]
  );

  const total = useMemo(() => {
    return Math.max(0, subtotal - discountAmount + gstAmount + deliveryFee);
  }, [subtotal, discountAmount, gstAmount, deliveryFee]);

  const totalItemCount = useMemo(() => {
    return cartItems.reduce((acc, item) => acc + item.quantity, 0);
  }, [cartItems]);

  return (
    <CartContext.Provider
      value={{
        cartItems,
        cartHydrated,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        appliedCoupon,
        liveCoupons,
        refreshCoupons,
        applyCoupon,
        removeCoupon,
        subtotal,
        discountAmount,
        deliveryFee,
        gstRate,
        gstAmount,
        vendorBillingBreakdown,
        refreshBillingSettings,
        deliverySpeed,
        setDeliverySpeed,
        total,
        totalItemCount,
        lastAddedAt,
        toastMessage,
        showToast
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be within CartProvider');
  return context;
}

