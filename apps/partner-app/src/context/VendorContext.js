import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePartnerAuth } from './PartnerAuthContext';

const API_URL = 'https://pawsnear.com/api';

const VendorContext = createContext();

export function VendorProvider({ children }) {
  const { partnerUser, partnerRole, isLoggedIn } = usePartnerAuth();
  const [vendorOrders, setVendorOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [deliveryTeam, setDeliveryTeam] = useState([]);
  const [isStoreOpen, setIsStoreOpen] = useState(true);

  const vendorScopeKey =
    (partnerUser?._id || partnerUser?.id || partnerUser?.email || '')
      .toString()
      .trim()
      .toLowerCase();

  const getToken = async () => {
    for (const key of ['paw_partner_token', 'partnerToken', 'paw_vendor_token', 'token']) {
      const t = await AsyncStorage.getItem(key);
      if (t) return t;
    }
    return null;
  };

  const resolveImg = (u) => {
    if (!u || typeof u !== 'string') return '';
    if (u.includes('/images/prod_drools.jpg') || u.includes('/images/prod_pedigree.jpg')) return '';
    return u.startsWith('/') ? `https://pawsnear.com${u}` : u;
  };

  const mapBackendProduct = (p) => {
    const img = resolveImg(p.primaryImage || p.image || p.images?.[0]);
    const hasVarStock =
      Array.isArray(p.variants) &&
      p.variants.length > 0 &&
      p.variants.some((v) => v && v.stock !== undefined && v.stock !== null);
    const stockNum = hasVarStock
      ? p.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
      : Number(p.stock ?? p.stockCount ?? 0) || 0;
    const isService = p.type === 'service';
    const isAvailable = isService
      ? (!p.isPaused && stockNum > 0 && p.isActive !== false)
      : (stockNum > 0 && p.inStock !== false);
    return {
      ...p,
      id: p._id || p.id,
      name: p.title || p.name || 'Pet Item',
      stock: stockNum,
      stockCount: stockNum,
      isPaused: Boolean(p.isPaused),
      isActive: isAvailable,
      inStock: isAvailable,
      image: img,
      primaryImage: img,
    };
  };

  const refreshVendorData = useCallback(async () => {
    // Always remove legacy unscoped cache so old vendor products never leak
    AsyncStorage.removeItem('paw_vendor_products_cache').catch(() => {});

    if (!isLoggedIn || partnerRole !== 'vendor' || !vendorScopeKey) {
      setProducts([]);
      setVendorOrders([]);
      return;
    }

    const token = await getToken();
    if (!token) {
      setProducts([]);
      setVendorOrders([]);
      return;
    }

    const scopedCacheKey = `paw_vendor_products_cache_${vendorScopeKey}`;
    setProducts([]);
    setVendorOrders([]);

    try {
      const cached = await AsyncStorage.getItem(scopedCacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) setProducts(parsed);
      }
    } catch (_) {}

    try {
      const [prodRes, ordRes, fleetRes] = await Promise.all([
        fetch(`${API_URL}/vendors/products`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/vendors/orders`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/vendors/delivery-team`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      const prodData = await prodRes.json().catch(() => null);
      if (prodRes.ok && prodData?.success) {
        const list = Array.isArray(prodData.products) ? prodData.products : [];
        const mapped = list.map(mapBackendProduct);
        setProducts(mapped);
        AsyncStorage.setItem(scopedCacheKey, JSON.stringify(mapped)).catch(() => {});
      } else if (prodRes.status === 401 || prodRes.status === 403 || prodRes.status === 404) {
        setProducts([]);
      }

      const ordData = await ordRes.json().catch(() => null);
      if (ordRes.ok && ordData?.success && Array.isArray(ordData.orders)) {
        setVendorOrders(ordData.orders);
      } else {
        setVendorOrders([]);
      }

      const fleetData = await fleetRes.json().catch(() => null);
      if (fleetRes.ok && fleetData?.success) {
        const list = Array.isArray(fleetData.deliveryBoys)
          ? fleetData.deliveryBoys
          : Array.isArray(fleetData.deliveryTeam)
            ? fleetData.deliveryTeam
            : [];
        setDeliveryTeam(list);
      } else {
        setDeliveryTeam([]);
      }
    } catch (_) {}
  }, [isLoggedIn, partnerRole, vendorScopeKey]);

  useEffect(() => {
    refreshVendorData();
    if (!isLoggedIn || partnerRole !== 'vendor') return undefined;

    const timer = setInterval(() => {
      refreshVendorData();
    }, 15000);

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshVendorData();
    });

    return () => {
      clearInterval(timer);
      if (sub && typeof sub.remove === 'function') sub.remove();
    };
  }, [refreshVendorData, isLoggedIn, partnerRole]);

  const toggleStock = async (productId) => {
    const existing = products.find((p) => p.id === productId);
    // Toggle strictly controls visibility (hide/show via isPaused), NEVER modifies stock count!
    const nextPaused = existing ? !Boolean(existing.isPaused) : true;
    const nextVisible = !nextPaused;

    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              isPaused: nextPaused,
              isActive: nextVisible,
            }
          : p
      )
    );

    try {
      const token = await getToken();
      if (token) {
        await fetch(`${API_URL}/vendors/products/${productId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ isPaused: nextPaused }),
        });
      }
    } catch (_) {}
  };

  const addProduct = async (newProduct) => {
    const token = await getToken();
    const img = newProduct.primaryImage || newProduct.image || '';
    const stockVal = newProduct.stockCount ?? newProduct.stock ?? (newProduct.type === 'service' ? 999 : 20);
    const bodyPayload = {
      ...newProduct,
      title: newProduct.title || newProduct.name,
      stockCount: stockVal,
      primaryImage: img,
      images: img ? [img] : [],
    };
    const res = await fetch(`${API_URL}/vendors/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(bodyPayload),
    });
    const data = await res.json();
    if (!res.ok || data?.success === false) {
      throw new Error(data?.message || 'Failed to add product.');
    }
    const saved = data?.product || data;
    const mapped = mapBackendProduct({
      ...newProduct,
      ...(saved && typeof saved === 'object' ? saved : {}),
      primaryImage: saved?.primaryImage || saved?.image || img,
    });
    setProducts((prev) => {
      const next = [mapped, ...prev];
      if (vendorScopeKey) {
        AsyncStorage.setItem(`paw_vendor_products_cache_${vendorScopeKey}`, JSON.stringify(next)).catch(() => {});
      }
      return next;
    });
    return mapped;
  };

  const updateProduct = async (productId, updatedFields) => {
    const img = updatedFields.primaryImage || updatedFields.image;
    const hasVarStock =
      Array.isArray(updatedFields.variants) &&
      updatedFields.variants.length > 0 &&
      updatedFields.variants.some((v) => v && v.stock !== undefined && v.stock !== null && v.stock !== '');
    const stockVal = hasVarStock
      ? updatedFields.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
      : (updatedFields.stockCount ?? updatedFields.stock);
    const bodyPayload = {
      ...updatedFields,
      ...(updatedFields.name ? { title: updatedFields.title || updatedFields.name } : {}),
      ...(stockVal !== undefined ? { stockCount: Number(stockVal), stock: Number(stockVal) } : {}),
      ...(img ? { primaryImage: img, images: [img] } : {}),
    };
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              ...bodyPayload,
              image: img || p.image,
              ...(stockVal !== undefined ? { inStock: Number(stockVal) > 0, stockCount: Number(stockVal), stock: Number(stockVal) } : {}),
            }
          : p
      )
    );
    try {
      const token = await getToken();
      await fetch(`${API_URL}/vendors/products/${productId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(bodyPayload),
      });
      refreshVendorData?.();
    } catch (_) {}
  };

  const deleteProduct = async (productId) => {
    setProducts((prev) => {
      const next = prev.filter((p) => p.id !== productId);
      if (vendorScopeKey) {
        AsyncStorage.setItem(`paw_vendor_products_cache_${vendorScopeKey}`, JSON.stringify(next)).catch(() => {});
      }
      return next;
    });
    try {
      const token = await getToken();
      await fetch(`${API_URL}/vendors/products/${productId}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    } catch (_) {}
  };

  const updateOrderStatus = async (orderId, newStatus) => {
    const normalizedNext = String(newStatus || '').toLowerCase() === 'delivered' ? 'delivered' : String(newStatus || '').toLowerCase();
    setVendorOrders((prev) =>
      prev.map((ord) =>
        ord.id === orderId || ord._id === orderId
          ? {
              ...ord,
              status: newStatus,
              rawStatus: normalizedNext || ord.rawStatus,
              orderStatus: normalizedNext || ord.orderStatus,
              ...(normalizedNext === 'delivered' && ord.boardingDetails
                ? { boardingDetails: { ...ord.boardingDetails, checkedOut: true } }
                : {}),
            }
          : ord
      )
    );
    try {
      const token = await getToken();
      if (token) {
        const backendStatus = newStatus === 'Delivered' ? 'delivered' : newStatus;
        await fetch(`${API_URL}/vendors/orders/${orderId}/status`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: backendStatus }),
        });
        await refreshVendorData();
      }
    } catch (_) {}
  };

  const assignOrderToRider = async (orderId, deliveryBoyId) => {
    const token = await getToken();
    if (!token || !orderId || !deliveryBoyId) {
      throw new Error('Missing assignment details');
    }
    const res = await fetch(`${API_URL}/vendors/orders/${orderId}/assign`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ deliveryBoyId }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      throw new Error(data?.message || 'Could not assign delivery partner');
    }
    await refreshVendorData();
    return data;
  };

  const toggleStoreStatus = () => {
    setIsStoreOpen((prev) => !prev);
  };

  return (
    <VendorContext.Provider
      value={{
        vendorOrders,
        products,
        deliveryTeam,
        isStoreOpen,
        refreshVendorData,
        toggleStock,
        addProduct,
        updateProduct,
        deleteProduct,
        updateOrderStatus,
        assignOrderToRider,
        toggleStoreStatus
      }}
    >
      {children}
    </VendorContext.Provider>
  );
}

export function useVendor() {
  const context = useContext(VendorContext);
  if (!context) throw new Error('useVendor must be within VendorProvider');
  return context;
}
