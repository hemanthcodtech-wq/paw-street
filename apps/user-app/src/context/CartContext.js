import React, { createContext, useContext, useState, useMemo, useEffect, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COUPONS } from '../data/mockData';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const CART_STORAGE_KEY = 'paw_user_cart_items_v1';

const extractVendorId = (item) => {
  if (!item) return '';
  const raw = item.vendorId !== undefined && item.vendorId !== '' ? item.vendorId : item.vendor;
  if (!raw) return '';
  if (typeof raw === 'object') return String(raw._id || raw.id || '');
  const s = String(raw).trim();
  return s === '[object Object]' ? '' : s;
};

const CartContext = createContext();

export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [liveCoupons, setLiveCoupons] = useState(COUPONS);
  const [deliverySpeed, setDeliverySpeed] = useState('standard'); // standard | express
  const [storeBilling, setStoreBilling] = useState({ deliveryCharge: 0, gstRate: 0 });
  const [toastMessage, setToastMessage] = useState(null);
  const hydratedRef = useRef(false);

  // Hydrate persistent cart from AsyncStorage on app open so cart never disappears after exit
  useEffect(() => {
    AsyncStorage.getItem(CART_STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setCartItems(parsed.map(it => ({ ...it, vendorId: extractVendorId(it) })));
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
    setTimeout(() => setToastMessage(null), 2500);
  };

  const addToCart = (product, quantity = 1) => {
    const cleanVendorId = extractVendorId(product);
    const normalized = {
      ...product,
      vendorId: cleanVendorId,
      vendor: undefined,
      storeName: product.storeName || product.vendorName || '',
    };
    setCartItems(prev => {
      const existing = prev.find(item => item.id === normalized.id);
      if (existing) {
        return prev.map(item =>
          item.id === normalized.id
            ? { ...item, vendorId: item.vendorId || cleanVendorId, quantity: item.quantity + quantity }
            : item
        );
      }
      return [...prev, { ...normalized, quantity }];
    });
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

  const primaryVendorId = useMemo(() => {
    for (const it of cartItems) {
      const vid = extractVendorId(it);
      if (/^[a-f\d]{24}$/i.test(vid)) return vid;
    }
    return '';
  }, [cartItems]);

  const primaryStoreName = useMemo(() => {
    return cartItems.find(it => it.storeName || it.vendorName)?.storeName || cartItems[0]?.vendorName || '';
  }, [cartItems]);

  const refreshBillingSettings = useCallback(async () => {
    if (cartItems.length === 0) {
      setStoreBilling({ deliveryCharge: 0, gstRate: 0 });
      return;
    }
    try {
      if (primaryVendorId) {
        const res = await fetch(`${API_URL}/vendors/billing/${primaryVendorId}?t=${Date.now()}`, { cache: 'no-store' });
        const data = await res.json().catch(() => null);
        if (data?.success && data.billingSettings) {
          setStoreBilling({
            deliveryCharge: Math.max(0, Number(data.billingSettings.deliveryCharge) || 0),
            gstRate: Math.max(0, Number(data.billingSettings.gstRate) || 0),
          });
          return;
        }
      }
      if (primaryStoreName) {
        const res = await fetch(`${API_URL}/vendors?t=${Date.now()}`, { cache: 'no-store' });
        const data = await res.json().catch(() => null);
        const list = Array.isArray(data?.vendors) ? data.vendors : [];
        const matched = list.find(
          v => String(v.storeName || '').trim().toLowerCase() === primaryStoreName.trim().toLowerCase()
        );
        if (matched?.billingSettings) {
          setStoreBilling({
            deliveryCharge: Math.max(0, Number(matched.billingSettings.deliveryCharge) || 0),
            gstRate: Math.max(0, Number(matched.billingSettings.gstRate) || 0),
          });
          return;
        }
      }
      setStoreBilling({ deliveryCharge: 0, gstRate: 0 });
    } catch (_) {}
  }, [cartItems.length, primaryVendorId, primaryStoreName]);

  useEffect(() => {
    refreshBillingSettings();
  }, [refreshBillingSettings]);

  const deliveryFee = useMemo(() => {
    if (cartItems.length === 0) return 0;
    return Math.max(0, Number(storeBilling.deliveryCharge) || 0);
  }, [cartItems.length, storeBilling.deliveryCharge]);

  const gstRate = useMemo(() => {
    if (cartItems.length === 0) return 0;
    return Math.max(0, Number(storeBilling.gstRate) || 0);
  }, [cartItems.length, storeBilling.gstRate]);

  // GST is calculated strictly on net Product Amount ONLY, never on Delivery Amount
  const gstAmount = useMemo(() => {
    if (cartItems.length === 0 || gstRate <= 0) return 0;
    const productNetAmount = Math.max(0, subtotal - discountAmount);
    return Math.round((productNetAmount * gstRate) / 100);
  }, [cartItems.length, subtotal, discountAmount, gstRate]);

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
        refreshBillingSettings,
        deliverySpeed,
        setDeliverySpeed,
        total,
        totalItemCount,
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

