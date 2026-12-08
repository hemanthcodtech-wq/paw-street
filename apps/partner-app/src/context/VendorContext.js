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
        const cached = await AsyncStorage.getItem('paw_vendor_products_cache');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) setProducts(parsed);
        }
      } catch (_) {}
      try {
        const token = await getToken();
        if (!token) return;
        const res = await fetch(`${API_URL}/products`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        const list = Array.isArray(data?.products) ? data.products : Array.isArray(data) ? data : [];
        const resolveImg = (u) => {
          if (!u || typeof u !== 'string') return '';
          if (u.includes('/images/prod_drools.jpg') || u.includes('/images/prod_pedigree.jpg')) return '';
          return u.startsWith('/') ? `https://pawsnear.com${u}` : u;
        };
        const mapped = list.map((p) => {
          const img = resolveImg(p.primaryImage || p.image || p.images?.[0]);
          return {
            ...p,
            id: p._id || p.id,
            name: p.title || p.name || 'Pet Item',
            image: img,
            primaryImage: img,
          };
        });
        setProducts(mapped);
        AsyncStorage.setItem('paw_vendor_products_cache', JSON.stringify(mapped)).catch(() => {});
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
    const img = newProduct.primaryImage || newProduct.image || '';
    const bodyPayload = {
      ...newProduct,
      title: newProduct.title || newProduct.name,
      primaryImage: img,
      images: img ? [img] : [],
    };
    const res = await fetch(`${API_URL}/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(bodyPayload),
    });
    const data = await res.json();
    const saved = data?.product || data;
    const finalImg = saved?.primaryImage || saved?.image || img;
    const prod = {
      ...newProduct,
      ...(saved && typeof saved === 'object' ? saved : {}),
      id: saved?._id || saved?.id || `prod-${Date.now()}`,
      name: saved?.title || saved?.name || newProduct.name,
      image: finalImg,
      primaryImage: finalImg,
      inStock: (saved?.stock ?? newProduct.stock ?? 20) > 0,
    };
    setProducts((prev) => [prod, ...prev]);
    return prod;
  };

  const updateProduct = async (productId, updatedFields) => {
    const img = updatedFields.primaryImage || updatedFields.image;
    const bodyPayload = {
      ...updatedFields,
      ...(updatedFields.name ? { title: updatedFields.title || updatedFields.name } : {}),
      ...(img ? { primaryImage: img, images: [img] } : {}),
    };
    setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, ...bodyPayload, image: img || p.image } : p)));
    try {
      const token = await getToken();
      await fetch(`${API_URL}/products/${productId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(bodyPayload),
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

