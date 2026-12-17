import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { useAuth } from './AuthContext';
import { api } from '../services/api';
import {
  extractCartVendorId,
  extractCartStoreName,
  computePerVendorBilling,
} from '../utils/vendorBilling';

const CartContext = createContext();

export function CartProvider({ children }) {
  const { user } = useAuth();

  const [items, setItems] = useState(() => {
    if (!user || !user.isLoggedIn) return [];
    const saved = localStorage.getItem('paw_cart');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    return [];
  });

  const [wishlist, setWishlist] = useState(() => {
    if (!user || !user.isLoggedIn) return [];
    const saved = localStorage.getItem('paw_wishlist');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    return [];
  });

  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [liveCoupons, setLiveCoupons] = useState([]);
  const [billingMap, setBillingMap] = useState({ byVendorId: {}, byStoreName: {} });
  const [toastMessage, setToastMessage] = useState(null);

  // Sync cart with localStorage
  useEffect(() => {
    if (!user || !user.isLoggedIn) {
      localStorage.removeItem('paw_cart');
      return;
    }
    localStorage.setItem('paw_cart', JSON.stringify(items));
  }, [items, user]);

  // Sync wishlist with localStorage
  useEffect(() => {
    if (!user || !user.isLoggedIn) {
      localStorage.removeItem('paw_wishlist');
      return;
    }
    localStorage.setItem('paw_wishlist', JSON.stringify(wishlist));
  }, [wishlist, user]);

  useEffect(() => {
    let ignore = false;
    api.getPlatformCms().then(res => {
      const coupons = res?.cms?.coupons;
      if (!ignore && Array.isArray(coupons)) {
        setLiveCoupons(coupons.filter(c => c.isActive !== false));
      }
    }).catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const requireAuth = () => {
    if (!user || !user.isLoggedIn) {
      window.location.assign('/login');
      return false;
    }
    return true;
  };

  const addToCart = (product, selectedSize = null, quantity = 1) => {
    if (!requireAuth('add items to your cart')) {
      return false;
    }

    setItems(prevItems => {
      const sizeToUse = selectedSize || product.selectedSize || (product.sizes && product.sizes[0]?.size) || 'Standard';
      const existingIndex = prevItems.findIndex(item => item.id === product.id && item.selectedSize === sizeToUse);
      
      const priceToUse = product.sizes ? (product.sizes.find(s => s.size === sizeToUse)?.price || product.price) : product.price;
      const mrpToUse = product.sizes ? (product.sizes.find(s => s.size === sizeToUse)?.mrp || product.mrp) : product.mrp;

      if (existingIndex > -1) {
        const updated = [...prevItems];
        updated[existingIndex].quantity += quantity;
        showToast(`Updated quantity for ${product.shortName || product.name}`);
        return updated;
      } else {
        showToast(`Added ${product.shortName || product.name} to cart`);
        return [
          ...prevItems,
          {
            id: product.id,
            name: `${product.shortName || product.name} (${sizeToUse})`,
            shortName: product.shortName || product.name,
            category: product.category,
            price: priceToUse,
            mrp: mrpToUse,
            selectedSize: sizeToUse,
            quantity: quantity,
            image: product.image,
            storeName: extractCartStoreName(product) || 'Paws & Whiskers',
            vendorId: extractCartVendorId(product)
          }
        ];
      }
    });
    return true;
  };

  const updateQuantity = (id, selectedSize, delta) => {
    if (!requireAuth('update cart items')) return;
    setItems(prev => {
      return prev
        .map(item => {
          if (item.id === id && item.selectedSize === selectedSize) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean);
    });
  };

  const removeFromCart = (id, selectedSize) => {
    setItems(prev => prev.filter(item => !(item.id === id && item.selectedSize === selectedSize)));
    showToast('Item removed from cart');
  };

  const clearCart = () => {
    setItems([]);
  };

  const toggleWishlist = (productId) => {
    if (!requireAuth('save favorite items')) {
      return false;
    }

    setWishlist(prev => {
      if (prev.includes(productId)) {
        showToast('Removed from Wishlist');
        return prev.filter(id => id !== productId);
      } else {
        showToast('Saved to Wishlist ❤️');
        return [...prev, productId];
      }
    });
    return true;
  };

  const isWishlisted = (productId) => wishlist.includes(productId);

  const applyCoupon = (code) => {
    const cleanCode = code.trim().toUpperCase();
    const liveCoupon = liveCoupons.find(c => c.code?.toUpperCase() === cleanCode);
    if (liveCoupon) {
      if (itemsTotal < Number(liveCoupon.minOrderValue || 0)) {
        return {
          success: false,
          message: `Minimum order value is ₹${liveCoupon.minOrderValue}`
        };
      }
      const percentageDiscount = Math.floor((itemsTotal * Number(liveCoupon.discountPercent || 0)) / 100);
      const discount = Math.min(percentageDiscount, Number(liveCoupon.maxDiscount || percentageDiscount));
      setAppliedCoupon({
        code: cleanCode,
        discount,
        label: liveCoupon.description || `${liveCoupon.discountPercent}% OFF`
      });
      showToast(`Coupon ${cleanCode} applied! Saved ₹${discount}`);
      return { success: true, message: 'Coupon applied successfully!' };
    }

    if (!cleanCode) {
      return { success: false, message: 'Please enter a coupon code' };
    }
    return { success: false, message: 'Invalid or expired coupon code' };
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    showToast('Coupon removed');
  };

  // Calculations
  const itemCount = items.reduce((acc, item) => acc + item.quantity, 0);
  const itemsTotal = items.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const mrpTotal = items.reduce((acc, item) => acc + (item.mrp || item.price * 1.25) * item.quantity, 0);
  const rawSavings = Math.max(0, mrpTotal - itemsTotal);

  const vendorLookupKey = useMemo(() => {
    const ids = new Set();
    const names = new Set();
    for (const it of items) {
      const vid = extractCartVendorId(it);
      if (/^[a-f\d]{24}$/i.test(vid)) ids.add(vid);
      const sn = extractCartStoreName(it);
      if (sn) names.add(sn.toLowerCase());
    }
    return JSON.stringify({
      ids: Array.from(ids).sort(),
      names: Array.from(names).sort(),
    });
  }, [items]);

  useEffect(() => {
    let cancelled = false;
    if (items.length === 0) {
      setBillingMap({ byVendorId: {}, byStoreName: {} });
      return;
    }
    const base = import.meta.env.VITE_API_URL || '/api';
    (async () => {
      try {
        const { ids, names } = JSON.parse(vendorLookupKey);
        if (ids.length === 0 && names.length === 0) {
          if (!cancelled) setBillingMap({ byVendorId: {}, byStoreName: {} });
          return;
        }
        const batchRes = await fetch(`${base}/vendors/billing-batch?t=${Date.now()}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ vendorIds: ids, storeNames: names }),
        }).catch(() => null);
        const batchData = await batchRes?.json?.().catch(() => null);
        if (!cancelled && batchData?.success && batchData.byVendorId) {
          setBillingMap({
            byVendorId: batchData.byVendorId || {},
            byStoreName: batchData.byStoreName || {},
          });
          return;
        }

        const byVendorId = {};
        const byStoreName = {};
        await Promise.all(
          ids.map(async (vid) => {
            const r = await fetch(`${base}/vendors/billing/${vid}?t=${Date.now()}`).catch(() => null);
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
          const r = await fetch(`${base}/vendors?t=${Date.now()}`).catch(() => null);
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
        if (!cancelled) setBillingMap({ byVendorId, byStoreName });
      } catch (_) {}
    })();
    return () => {
      cancelled = true;
    };
  }, [items.length, vendorLookupKey]);

  const platformFee = 0;
  const couponDiscount = appliedCoupon ? Math.min(appliedCoupon.discount, itemsTotal) : 0;
  const { deliveryFee, gstRate, gstAmount, vendorBillingBreakdown } = useMemo(
    () => computePerVendorBilling(items, billingMap, couponDiscount),
    [items, billingMap, couponDiscount]
  );
  const productNet = Math.max(0, itemsTotal - couponDiscount);
  const totalSavings = rawSavings + couponDiscount;

  const finalTotal = Math.max(0, productNet + gstAmount + deliveryFee);

  return (
    <CartContext.Provider
      value={{
        items,
        wishlist,
        itemCount,
        itemsTotal,
        mrpTotal,
        deliveryFee,
        platformFee,
        gstRate,
        gstAmount,
        vendorBillingBreakdown,
        couponDiscount,
        totalSavings,
        finalTotal,
        appliedCoupon,
        liveCoupons,
        toastMessage,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        toggleWishlist,
        isWishlisted,
        applyCoupon,
        removeCoupon,
        showToast
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within CartProvider');
  return context;
}
