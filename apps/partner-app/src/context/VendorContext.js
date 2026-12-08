import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = 'https://pawsnear.com/api';

const VendorContext = createContext();

export function VendorProvider({ children }) {
  const [vendorOrders, setVendorOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [isStoreOpen, setIsStoreOpen] = useState(true);

  const getToken = async () => {
    for (const key of ['partnerToken', 'paw_partner_token', 'paw_vendor_token', 'token']) {
      const t = await AsyncStorage.getItem(key);
      if (t) return t;
    }
    return null;
  };

  useEffect(() => {
    (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const res = await fetch(`${API_URL}/products`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        const list = Array.isArray(data?.products) ? data.products : Array.isArray(data) ? data : [];
        setProducts(list.map((p) => ({ ...p, id: p._id || p.id })));
      } catch (_) {}
    })();
  }, []);

  const toggleStock = (productId) => {
    setProducts(prev =>
      prev.map(p => (p.id === productId ? { ...p, inStock: !p.inStock } : p))
    );
  };

  const addProduct = async (newProduct) => {
    const token = await getToken();
    const res = await fetch(`${API_URL}/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(newProduct),
    });
    const data = await res.json();
    const saved = data?.product || data;
    const prod = {
      ...newProduct,
      ...(saved && typeof saved === 'object' ? saved : {}),
      id: saved?._id || saved?.id || `prod-${Date.now()}`,
      inStock: (saved?.stock ?? newProduct.stock ?? 20) > 0,
    };
    setProducts((prev) => [prod, ...prev]);
    return prod;
  };

  const updateProduct = async (productId, updatedFields) => {
    setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, ...updatedFields } : p)));
    try {
      const token = await getToken();
      await fetch(`${API_URL}/products/${productId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(updatedFields),
      });
    } catch (_) {}
  };

  const deleteProduct = async (productId) => {
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    try {
      const token = await getToken();
      await fetch(`${API_URL}/products/${productId}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    } catch (_) {}
  };

  const updateOrderStatus = (orderId, newStatus) => {
    setVendorOrders(prev =>
      prev.map(ord => (ord.id === orderId ? { ...ord, status: newStatus } : ord))
    );
  };

  const toggleStoreStatus = () => {
    setIsStoreOpen(prev => !prev);
  };

  return (
    <VendorContext.Provider
      value={{
        vendorOrders,
        products,
        isStoreOpen,
        toggleStock,
        addProduct,
        updateProduct,
        deleteProduct,
        updateOrderStatus,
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

