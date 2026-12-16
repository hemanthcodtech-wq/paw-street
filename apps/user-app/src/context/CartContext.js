import React, { createContext, useContext, useState, useMemo, useEffect, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COUPONS } from '../data/mockData';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const CART_STORAGE_KEY = 'paw_user_cart_items_v1';

const CartContext = createContext();

export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [liveCoupons, setLiveCoupons] = useState(COUPONS);
  const [deliverySpeed, setDeliverySpeed] = useState('standard'); // standard | express
  const [toastMessage, setToastMessage] = useState(null);
  const hydratedRef = useRef(false);

  // Hydrate persistent cart from AsyncStorage on app open so cart never disappears after exit
  useEffect(() => {
    AsyncStorage.getItem(CART_STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setCartItems(parsed);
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
    setCartItems(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item =>
          item.id === product.id ? { ...item, quantity: item.quantity + quantity } : item
        );
      }
      return [...prev, { ...product, quantity }];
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

  const deliveryFee = useMemo(() => {
    if (cartItems.length === 0) return 0;
    if (subtotal > 999) return 0;
    return deliverySpeed === 'express' ? 99 : 49;
  }, [subtotal, cartItems.length, deliverySpeed]);

  const total = useMemo(() => {
    return Math.max(0, subtotal - discountAmount + deliveryFee);
  }, [subtotal, discountAmount, deliveryFee]);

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

