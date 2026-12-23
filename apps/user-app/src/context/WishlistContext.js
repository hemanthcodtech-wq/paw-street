import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const WISHLIST_STORAGE_KEY = 'paw_user_wishlist_v1';
const WishlistContext = createContext();

export function WishlistProvider({ children }) {
  const [wishlistItems, setWishlistItems] = useState([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(WISHLIST_STORAGE_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setWishlistItems(parsed.filter((item) => item && item.id));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const persist = useCallback((nextItems) => {
    AsyncStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(nextItems)).catch(() => {});
  }, []);

  const isWishlisted = useCallback(
    (productId) => {
      if (!productId) return false;
      const pid = String(productId);
      return wishlistItems.some((item) => String(item.id) === pid || String(item._id) === pid);
    },
    [wishlistItems]
  );

  const toggleWishlist = useCallback(
    (product) => {
      if (!product) return false;
      const pid = String(product.id || product._id || '');
      if (!pid) return false;
      let added = false;
      setWishlistItems((prev) => {
        const exists = prev.some((item) => String(item.id) === pid || String(item._id) === pid);
        const next = exists
          ? prev.filter((item) => String(item.id) !== pid && String(item._id) !== pid)
          : [{ ...product, id: product.id || product._id, savedAt: Date.now() }, ...prev];
        added = !exists;
        persist(next);
        return next;
      });
      return added;
    },
    [persist]
  );

  const removeFromWishlist = useCallback(
    (productId) => {
      const pid = String(productId || '');
      if (!pid) return;
      setWishlistItems((prev) => {
        const next = prev.filter((item) => String(item.id) !== pid && String(item._id) !== pid);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  return (
    <WishlistContext.Provider
      value={{
        wishlistItems,
        wishlistCount: wishlistItems.length,
        hydrated,
        isWishlisted,
        toggleWishlist,
        removeFromWishlist,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider');
  return ctx;
}
