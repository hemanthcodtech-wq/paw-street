import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { api } from '../services/api';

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
  const [storeBilling, setStoreBilling] = useState({ deliveryCharge: 0, gstRate: 0 });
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
            storeName: product.storeName || 'Paws & Whiskers',
            vendorId: (() => {
              const v = product.vendorId ?? product.vendor;
              if (!v) return '';
              if (typeof v === 'object') return String(v._id || v.id || '');
              return String(v) === '[object Object]' ? '' : String(v);
            })()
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

  const primaryVendorId = (() => {
    for (const it of items) {
      const v = it.vendorId && typeof it.vendorId === 'object' ? (it.vendorId._id || it.vendorId.id) : it.vendorId;
      if (v && /^[a-f\d]{24}$/i.test(String(v))) return String(v);
    }
    return '';
  })();

  useEffect(() => {
    let cancelled = false;
    if (items.length === 0) {
      setStoreBilling({ deliveryCharge: 0, gstRate: 0 });
      return;
    }
    const base = import.meta.env.VITE_API_URL || '/api';
    (async () => {
      try {
        if (primaryVendorId) {
          const r = await fetch(`${base}/vendors/billing/${primaryVendorId}`);
          const d = await r.json().catch(() => null);
          if (!cancelled && d?.success && d.billingSettings) {
            setStoreBilling({
              deliveryCharge: Math.max(0, Number(d.billingSettings.deliveryCharge) || 0),
              gstRate: Math.max(0, Number(d.billingSettings.gstRate) || 0)
            });
            return;
          }
        }
        const primaryName = items[0]?.storeName;
        if (primaryName) {
          const r = await fetch(`${base}/vendors`);
          const d = await r.json().catch(() => null);
          const m = (d?.vendors || []).find(
            v => String(v.storeName || '').trim().toLowerCase() === String(primaryName).trim().toLowerCase()
          );
          if (!cancelled && m?.billingSettings) {
            setStoreBilling({
              deliveryCharge: Math.max(0, Number(m.billingSettings.deliveryCharge) || 0),
              gstRate: Math.max(0, Number(m.billingSettings.gstRate) || 0)
            });
            return;
          }
        }
        if (!cancelled) setStoreBilling({ deliveryCharge: 0, gstRate: 0 });
      } catch (_) {}
    })();
    return () => {
      cancelled = true;
    };
  }, [items.length, primaryVendorId]);

  const deliveryFee = items.length > 0 ? Math.max(0, Number(storeBilling.deliveryCharge) || 0) : 0;
  const platformFee = 0;
  const couponDiscount = appliedCoupon ? Math.min(appliedCoupon.discount, itemsTotal) : 0;
  const gstRate = items.length > 0 ? Math.max(0, Number(storeBilling.gstRate) || 0) : 0;
  const productNet = Math.max(0, itemsTotal - couponDiscount);
  // GST calculated strictly on Product Amount ONLY, never on Delivery Amount
  const gstAmount = gstRate > 0 ? Math.round((productNet * gstRate) / 100) : 0;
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
