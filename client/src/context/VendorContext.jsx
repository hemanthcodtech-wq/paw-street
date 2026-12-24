import React, { createContext, useContext, useState, useEffect } from 'react';
import { PRODUCTS } from '../data/products';
import { api } from '../services/api';

const VendorContext = createContext();

const safeSetStorage = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) {
    // Ignore QuotaExceededError when product base64 images are large
  }
};

const normalizeCatalogItem = (item) => {
  if (!item || typeof item !== 'object') return item;
  const resolvedId = String(item._id || item.id || '');
  return resolvedId ? { ...item, id: resolvedId } : item;
};

const INITIAL_VENDOR = {
  id: '',
  fullName: '',
  email: '',
  phone: '',
  storeName: '',
  businessTypes: [],
  businessType: '',
  storeCategory: '',
  storeLicenceNumber: '',
  gstin: '',
  panNumber: '',
  aadhaarNumber: '',
  serviceDeliveryModes: {
    homeServiceEnabled: false,
    clinicVisitEnabled: false,
    homeServiceFee: 0,
    homeServiceRadiusKm: 0,
    homeGroomingSlots: [],
    clinicDoctorSlots: []
  },
  billingSettings: {
    deliveryCharge: 0,
    gstRate: 0
  },
  location: {
    address: '',
    city: '',
    pincode: '',
    lat: 17.4156,
    lng: 78.4350,
    landmark: ''
  },
  photos: {
    storeFront: '',
    interior: '',
    logo: ''
  },
  status: 'not_submitted',
  submittedAt: null,
  approvedAt: null,
  isStoreOpen: false,
  rating: 0,
  totalReviews: 0,
  commissionRate: 8 // %
};

export function VendorProvider({ children }) {
  // Vendor profile & store details
  const [vendor, setVendor] = useState(() => {
    const saved = localStorage.getItem('paw_vendor_profile');
    if (!saved) return INITIAL_VENDOR;
    try {
      const parsed = JSON.parse(saved);
      if (parsed?.status === 'pending' && !parsed?.submittedAt) {
        return INITIAL_VENDOR;
      }
      return parsed;
    } catch (e) {
      localStorage.removeItem('paw_vendor_profile');
      return INITIAL_VENDOR;
    }
  });

  // Store products (isolated per vendor)
  const [products, setProducts] = useState(() => {
    const saved = localStorage.getItem('paw_vendor_products');
    return saved ? JSON.parse(saved) : [];
  });

  // Delivery team (isolated per vendor)
  const [deliveryBoys, setDeliveryBoys] = useState(() => {
    const saved = localStorage.getItem('paw_vendor_delivery_boys');
    return saved ? JSON.parse(saved) : [];
  });

  // Live Orders (isolated per vendor)
  const [orders, setOrders] = useState(() => {
    const saved = localStorage.getItem('paw_vendor_orders');
    return saved ? JSON.parse(saved) : [];
  });

  // Services Catalog (Home Services & In-Clinic Visits)
  const [services, setServices] = useState(() => {
    const saved = localStorage.getItem('paw_vendor_services');
    return saved ? JSON.parse(saved) : [];
  });

  const [isLoading, setIsLoading] = useState(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.location.pathname.startsWith('/vendor') &&
      localStorage.getItem('paw_vendor_token') &&
      !localStorage.getItem('paw_vendor_profile')
    );
  });
  const [hasCheckedVendor, setHasCheckedVendor] = useState(false);

  const clearVendorSessionState = React.useCallback(() => {
    setVendor(INITIAL_VENDOR);
    setProducts([]);
    setServices([]);
    setOrders([]);
    setDeliveryBoys([]);
    localStorage.removeItem('paw_vendor_profile');
    localStorage.removeItem('paw_vendor_products');
    localStorage.removeItem('paw_vendor_services');
    localStorage.removeItem('paw_vendor_orders');
    localStorage.removeItem('paw_vendor_delivery_boys');
  }, []);

  // Data Fetching from Backend (Strictly Scoped to Authenticated Vendor via JWT)
  const fetchVendorData = React.useCallback(async () => {
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/vendor')) return;

    const vendorToken = localStorage.getItem('paw_vendor_token');
    let userRole = null;
    try {
      userRole = JSON.parse(localStorage.getItem('paw_user') || '{}')?.role;
    } catch (e) {}

    // Only attempt vendor sync if vendor token exists or user is logged in as vendor/admin
    const token = vendorToken || (['vendor', 'admin'].includes(userRole) ? localStorage.getItem('paw_token') : null);
    if (!token) {
      clearVendorSessionState();
      setIsLoading(false);
      setHasCheckedVendor(true);
      return;
    }

    setIsLoading(true);
    try {
      // 1. Fetch Vendor Profile
      const profileRes = await api.getVendorProfile();
      if (!profileRes?.success) {
        if (profileRes?.message?.includes('not found')) {
          clearVendorSessionState();
        }
        return; // Non-vendor account or missing, exit early
      }

      if (profileRes?.success && profileRes.vendor) {
        const v = profileRes.vendor;
        const nextVendor = {
          ...INITIAL_VENDOR,
          ...v,
          ...((v?.location && typeof v.location === 'object') ? { location: { ...INITIAL_VENDOR.location, ...v.location } } : {}),
          ...((v?.photos && typeof v.photos === 'object') ? { photos: { ...INITIAL_VENDOR.photos, ...v.photos } } : {}),
          ...((v?.serviceDeliveryModes && typeof v.serviceDeliveryModes === 'object') ? { serviceDeliveryModes: { ...INITIAL_VENDOR.serviceDeliveryModes, ...v.serviceDeliveryModes } } : {}),
          ...((v?.billingSettings && typeof v.billingSettings === 'object') ? { billingSettings: { ...INITIAL_VENDOR.billingSettings, ...v.billingSettings } } : {}),
          id: v._id || v.id || '',
          status: v.status || 'pending'
        };

        setVendor(prev => ({ ...prev, ...nextVendor, id: nextVendor.id }));
        safeSetStorage('paw_vendor_profile', nextVendor);
      }

      // 2. Fetch Products & Services Catalog
      const productsRes = await api.getVendorCatalog();
      if (productsRes?.success && Array.isArray(productsRes.products)) {
        const normalized = productsRes.products.map(normalizeCatalogItem);
        const productsOnly = normalized.filter(p => p.type !== 'service');
        const servicesOnly = normalized.filter(p => p.type === 'service');
        setProducts(productsOnly);
        setServices(servicesOnly);
        safeSetStorage('paw_vendor_products', productsOnly);
        safeSetStorage('paw_vendor_services', servicesOnly);
      }

      // 3. Fetch Orders belonging to this vendor
      const ordersRes = await api.getVendorOrders();
      if (ordersRes?.success && Array.isArray(ordersRes.orders)) {
        setOrders(ordersRes.orders);
        safeSetStorage('paw_vendor_orders', ordersRes.orders);
      }

      // 4. Fetch Delivery Team fleet belonging to this vendor
      const teamRes = await api.getVendorDeliveryTeam();
      if (teamRes?.success && Array.isArray(teamRes.deliveryBoys)) {
        setDeliveryBoys(teamRes.deliveryBoys);
        safeSetStorage('paw_vendor_delivery_boys', teamRes.deliveryBoys);
      }
    } catch (err) {
      console.warn('Live vendor data load notice:', err.message);
    } finally {
      setIsLoading(false);
      setHasCheckedVendor(true);
    }
  }, []);

  useEffect(() => {
    fetchVendorData();
    const onAuthChange = () => {
      fetchVendorData();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') fetchVendorData();
    };
    window.addEventListener('paw_vendor_auth_change', onAuthChange);
    window.addEventListener('focus', onAuthChange);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('paw_vendor_auth_change', onAuthChange);
      window.removeEventListener('focus', onAuthChange);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchVendorData]);

  // Operational toggle
  const toggleStoreOpen = async () => {
    try {
      const res = await api.toggleStoreOpen();
      if (res?.success) {
        setVendor(prev => {
          const updated = { ...prev, isStoreOpen: res.isStoreOpen };
          localStorage.setItem('paw_vendor_profile', JSON.stringify(updated));
          return updated;
        });
      } else {
        setVendor(prev => ({ ...prev, isStoreOpen: !prev.isStoreOpen }));
      }
    } catch (err) {
      setVendor(prev => ({ ...prev, isStoreOpen: !prev.isStoreOpen }));
    }
  };

  const updateBillingSettings = async ({ deliveryCharge, gstRate }) => {
    const cleanSettings = {
      deliveryCharge: Math.max(0, Number(deliveryCharge) || 0),
      gstRate: Math.max(0, Math.min(100, Number(gstRate) || 0))
    };
    const res = await api.updateVendorProfile({ billingSettings: cleanSettings });
    if (res?.success) {
      setVendor(prev => {
        const updated = { ...prev, billingSettings: res.vendor?.billingSettings || cleanSettings };
        localStorage.setItem('paw_vendor_profile', JSON.stringify(updated));
        return updated;
      });
      return { success: true };
    }
    return { success: false, message: res?.message || 'Failed to update billing settings' };
  };

  // 4.1 Submit Onboarding Application
  const submitOnboardingApplication = async (applicationData) => {
    const payload = {
      storeName: applicationData.storeName,
      fullName: applicationData.fullName,
      email: applicationData.email,
      password: applicationData.password || '',
      emailVerificationToken: applicationData.emailVerificationToken || '',
      phone: applicationData.phone,
      category: applicationData.businessTypes?.[0] || 'Pet Store & Services',
      businessTypes: applicationData.businessTypes || [],
      storeLicenceNumber: applicationData.storeLicenceNumber || '',
      panNumber: applicationData.panNumber || '',
      aadhaarNumber: applicationData.aadhaarNumber || '',
      gstin: applicationData.gstin || '',
      kycDocs: {
        tradeLicenceUrl: applicationData.kycDocs?.tradeLicenceUrl || '',
        panCardUrl: applicationData.kycDocs?.panCardUrl || '',
        aadhaarUrl: applicationData.kycDocs?.aadhaarUrl || ''
      },
      photos: {
        storeFront: applicationData.photos?.storeFront || '',
        interior: applicationData.photos?.interior || '',
        logo: applicationData.photos?.logo || '',
        profilePic: applicationData.photos?.profilePic || ''
      },
      bankDetails: {
        accountHolderName: applicationData.bankDetails?.accountHolderName || '',
        bankName: applicationData.bankDetails?.bankName || '',
        accountNumber: applicationData.bankDetails?.accountNumber || '',
        ifscCode: applicationData.bankDetails?.ifscCode || '',
        upiId: applicationData.bankDetails?.upiId || ''
      },
      location: applicationData.location || {},
      serviceDeliveryModes: applicationData.serviceDeliveryModes || {},
      status: 'pending'
    };

    const newVendorData = {
      ...vendor,
      ...payload,
      submittedAt: new Date().toISOString(),
      id: 'vendor-' + Date.now().toString().slice(-6)
    };

    const result = await api.submitVendorOnboarding(payload);
    if (!result?.success) {
      throw new Error(result?.message || 'Unable to submit vendor onboarding application.');
    }

    if (result?.vendor) {
      newVendorData.id = result.vendor._id || newVendorData.id;
    }

    setVendor(newVendorData);
    localStorage.setItem('paw_vendor_profile', JSON.stringify(newVendorData));
    return newVendorData;
  };

  // Approval status update
  const setApprovalStatus = (status) => {
    setVendor(prev => {
      const updated = {
        ...prev,
        status,
        approvedAt: status === 'approved' ? new Date().toISOString() : null
      };
      localStorage.setItem('paw_vendor_profile', JSON.stringify(updated));
      return updated;
    });
  };

  // 4.2 Product Operations
  const addProduct = async (newProduct) => {
    try {
      const res = await api.createVendorProduct({ ...newProduct, type: 'product' });
      if (res?.success && res?.product) {
        const added = normalizeCatalogItem(res.product);
        setProducts(prev => {
          const next = [added, ...prev.filter(p => String(p.id || p._id) !== String(added.id))];
          safeSetStorage('paw_vendor_products', next);
          return next;
        });
        return { success: true, product: added };
      }
      return res;
    } catch (err) {
      console.warn('Backend product creation notice:', err.message);
      return { success: false, message: err.message, requiresSubscription: /subscription/i.test(err.message || '') };
    }
  };

  const updateProduct = async (id, updatedFields) => {
    const targetId = String(id || '');
    if (!targetId) return { success: false, message: 'Missing product ID' };
    try {
      const res = await api.updateVendorProduct(targetId, updatedFields);
      if (res?.success && res?.product) {
        const updated = normalizeCatalogItem(res.product);
        setProducts(prev => {
          const next = prev.map(p => (String(p.id || p._id) === targetId ? updated : p));
          safeSetStorage('paw_vendor_products', next);
          return next;
        });
        return { success: true, product: updated };
      }
      return res;
    } catch (err) {
      console.warn('Product update failed:', err);
      return { success: false, message: err.message, requiresSubscription: /subscription/i.test(err.message || '') };
    }
  };

  const toggleProductActive = async (id) => {
    const product = products.find(p => String(p.id || p._id) === String(id));
    if (product) {
      await updateProduct(product.id || product._id, { isActive: !product.isActive });
    }
  };

  const toggleProductStock = async (id) => {
    const product = products.find(p => String(p.id || p._id) === String(id));
    if (product) {
      const inStock = !product.inStock;
      const stockCount = inStock ? (product.stockCount > 0 ? product.stockCount : 10) : 0;
      await updateProduct(product.id || product._id, { inStock, stockCount });
    }
  };

  const deleteProduct = async (id) => {
    const targetId = String(id || '');
    if (!targetId) return { success: false, message: 'Missing product ID' };
    try {
      const res = await api.deleteVendorProduct(targetId);
      if (res && res.success === false) {
        return res;
      }
      setProducts(prev => {
        const next = prev.filter(p => String(p.id || p._id) !== targetId);
        safeSetStorage('paw_vendor_products', next);
        return next;
      });
      return { success: true };
    } catch (err) {
      console.warn('Product delete failed:', err);
      return { success: false, message: err.message };
    }
  };

  // 4.3 Services Operations (Home Services & Clinic Visits)
  const addService = async (newService) => {
    try {
      const res = await api.createVendorProduct({ ...newService, type: 'service' });
      if (res?.success && res?.product) {
        const added = normalizeCatalogItem(res.product);
        setServices(prev => {
          const next = [added, ...prev.filter(s => String(s.id || s._id) !== String(added.id))];
          safeSetStorage('paw_vendor_services', next);
          return next;
        });
        return added;
      }
    } catch (err) {
      console.warn('Service creation failed:', err);
    }
  };

  const updateService = async (id, updatedFields) => {
    const targetId = String(id || '');
    if (!targetId) return;
    try {
      const res = await api.updateVendorProduct(targetId, updatedFields);
      if (res?.success && res?.product) {
        const updated = normalizeCatalogItem(res.product);
        setServices(prev => {
          const next = prev.map(s => (String(s.id || s._id) === targetId ? updated : s));
          safeSetStorage('paw_vendor_services', next);
          return next;
        });
      }
    } catch (err) {
      console.warn('Service update failed:', err);
    }
  };

  const toggleServiceActive = async (id) => {
    const service = services.find(s => String(s.id || s._id) === String(id));
    if (service) {
      await updateService(service.id || service._id, { isActive: !service.isActive });
    }
  };

  const deleteService = async (id) => {
    const targetId = String(id || '');
    if (!targetId) return;
    try {
      const res = await api.deleteVendorProduct(targetId);
      if (res && res.success === false) return;
      setServices(prev => {
        const next = prev.filter(s => String(s.id || s._id) !== targetId);
        safeSetStorage('paw_vendor_services', next);
        return next;
      });
    } catch (err) {
      console.warn('Service delete failed:', err);
    }
  };

  // 4.4 Delivery Team Operations
  const addDeliveryBoy = async (boyData) => {
    try {
      const res = await api.addVendorDeliveryBoy(boyData);
      if (res?.success && res?.deliveryBoy) {
        const added = { ...res.deliveryBoy, id: res.deliveryBoy._id || res.deliveryBoy.id };
        setDeliveryBoys(prev => [added, ...prev]);
        return added;
      }
    } catch (err) {
      console.warn('Delivery partner add failed:', err);
    }
  };

  const updateDeliveryBoyStatus = async (id, newStatus) => {
    try {
      const res = await api.updateVendorDeliveryBoy(id, { status: newStatus });
      if (res?.success && res?.deliveryBoy) {
        setDeliveryBoys(prev => prev.map(b => (b.id === id || b._id === id) ? res.deliveryBoy : b));
      } else {
        setDeliveryBoys(prev => prev.map(b => (b.id === id || b._id === id) ? { ...b, status: newStatus } : b));
      }
    } catch (err) {
      setDeliveryBoys(prev => prev.map(b => (b.id === id || b._id === id) ? { ...b, status: newStatus } : b));
    }
  };

  const deleteDeliveryBoy = async (id) => {
    try {
      await api.deleteVendorDeliveryBoy(id);
      setDeliveryBoys(prev => prev.filter(b => b.id !== id && b._id !== id));
    } catch (err) {
      setDeliveryBoys(prev => prev.filter(b => b.id !== id && b._id !== id));
    }
  };

  // 4.5 Orders & Delivery Partner Assignment
  const assignDeliveryBoy = async (orderId, deliveryBoyId) => {
    try {
      await api.assignVendorOrderDelivery(orderId, deliveryBoyId);
    } catch (err) {
      console.warn('Order assignment API error:', err);
    }

    setOrders(prev => prev.map(order => {
      if (order.id === orderId || order._id === orderId) {
        return {
          ...order,
          assignedDeliveryBoyId: deliveryBoyId,
          orderStatus: 'out_for_delivery'
        };
      }
      return order;
    }));

    if (deliveryBoyId) {
      setDeliveryBoys(prev => prev.map(b => (b.id === deliveryBoyId || b._id === deliveryBoyId) ? { ...b, status: 'busy', currentOrderId: orderId } : b));
    }
  };

  const updateOrderStatus = async (orderId, newStatus) => {
    const targetOrder = orders.find(o => o.id === orderId || o._id === orderId);

    // If accepting or advancing order for the first time, deduct stock units immediately
    const isAcceptedOrAdvancing = ['preparing', 'ready', 'out_for_delivery', 'delivered'].includes(newStatus);
    if (isAcceptedOrAdvancing && targetOrder && !targetOrder.stockDeducted && Array.isArray(targetOrder.items)) {
      setProducts(prevProducts => {
        const updated = prevProducts.map(prod => {
          const matchedItem = targetOrder.items.find(item => {
            if (item.type === 'service') return false;
            if (item.id && (item.id === prod.id || item.id === prod._id)) return true;
            if (item.product && (item.product === prod.id || item.product === prod._id)) return true;
            const cleanItemName = (item.name || item.title || '').replace(/\s*\([^)]*\)$/, '').trim().toLowerCase();
            const cleanProdName = (prod.name || prod.title || '').replace(/\s*\([^)]*\)$/, '').trim().toLowerCase();
            return cleanItemName && cleanProdName && (cleanItemName === cleanProdName || cleanProdName.startsWith(cleanItemName) || cleanItemName.startsWith(cleanProdName));
          });

          if (matchedItem) {
            const qty = Math.max(1, Number(matchedItem.quantity) || 1);
            const currentStock = typeof prod.stockCount === 'number' ? prod.stockCount : (typeof prod.stock === 'number' ? prod.stock : 10);
            const newStock = Math.max(0, currentStock - qty);
            return {
              ...prod,
              stockCount: newStock,
              stock: newStock,
              inStock: newStock > 0
            };
          }
          return prod;
        });

        localStorage.setItem('paw_vendor_products', JSON.stringify(updated));
        return updated;
      });
    } else if (newStatus === 'cancelled' && targetOrder && targetOrder.stockDeducted && Array.isArray(targetOrder.items)) {
      // If cancelled after acceptance, restore stock units
      setProducts(prevProducts => {
        const updated = prevProducts.map(prod => {
          const matchedItem = targetOrder.items.find(item => {
            if (item.type === 'service') return false;
            if (item.id && (item.id === prod.id || item.id === prod._id)) return true;
            if (item.product && (item.product === prod.id || item.product === prod._id)) return true;
            const cleanItemName = (item.name || item.title || '').replace(/\s*\([^)]*\)$/, '').trim().toLowerCase();
            const cleanProdName = (prod.name || prod.title || '').replace(/\s*\([^)]*\)$/, '').trim().toLowerCase();
            return cleanItemName && cleanProdName && (cleanItemName === cleanProdName || cleanProdName.startsWith(cleanItemName) || cleanItemName.startsWith(cleanProdName));
          });

          if (matchedItem) {
            const qty = Math.max(1, Number(matchedItem.quantity) || 1);
            const currentStock = typeof prod.stockCount === 'number' ? prod.stockCount : (typeof prod.stock === 'number' ? prod.stock : 0);
            const newStock = currentStock + qty;
            return {
              ...prod,
              stockCount: newStock,
              stock: newStock,
              inStock: newStock > 0
            };
          }
          return prod;
        });

        localStorage.setItem('paw_vendor_products', JSON.stringify(updated));
        return updated;
      });
    }

    setOrders(prev => {
      const updated = prev.map(order => {
        if (order.id === orderId || order._id === orderId) {
          const willBeDeducted = newStatus === 'cancelled' ? false : (isAcceptedOrAdvancing ? true : order.stockDeducted);
          return {
            ...order,
            orderStatus: newStatus,
            stockDeducted: willBeDeducted,
            paymentStatus: newStatus === 'delivered' ? 'Paid' : order.paymentStatus
          };
        }
        return order;
      });
      localStorage.setItem('paw_vendor_orders', JSON.stringify(updated));
      return updated;
    });

    if (newStatus === 'delivered' || newStatus === 'cancelled') {
      const order = orders.find(o => o.id === orderId || o._id === orderId);
      if (order && order.assignedDeliveryBoyId) {
        setDeliveryBoys(prev => prev.map(b => {
          if (b.id === order.assignedDeliveryBoyId || b._id === order.assignedDeliveryBoyId) {
            return {
              ...b,
              status: 'available',
              currentOrderId: null,
              totalDeliveries: newStatus === 'delivered' ? b.totalDeliveries + 1 : b.totalDeliveries
            };
          }
          return b;
        }));
      }
    }

    try {
      await api.updateVendorOrderStatus(orderId, newStatus);
      // Re-fetch vendor catalog to synchronize exact backend DB stock
      const catalogRes = await api.getVendorCatalog();
      if (catalogRes?.success && Array.isArray(catalogRes.products)) {
        const productsOnly = catalogRes.products.filter(p => p.type !== 'service');
        const servicesOnly = catalogRes.products.filter(p => p.type === 'service');
        setProducts(productsOnly);
        setServices(servicesOnly);
        localStorage.setItem('paw_vendor_products', JSON.stringify(productsOnly));
        localStorage.setItem('paw_vendor_services', JSON.stringify(servicesOnly));
      }
    } catch (err) {
      console.warn('Order status API error:', err);
    }
  };

  const addOrder = (newOrder) => {
    setOrders(prev => [newOrder, ...prev]);
    return newOrder;
  };

  // Dynamic Summary Metrics for Dashboard
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const validOrders = orders.filter(o => o.orderStatus !== 'cancelled' && String(o.rawStatus || '').toLowerCase() !== 'cancelled');
  const metrics = {
    totalRevenue: validOrders.reduce((sum, o) => sum + (Number(o.totalAmount ?? o.total) || 0), 0),
    todayRevenue: validOrders
      .filter(o => {
        const dt = o.placedAt || o.createdAt ? new Date(o.placedAt || o.createdAt) : null;
        if (!dt || Number.isNaN(dt.getTime())) return false;
        const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        return k === todayStr;
      })
      .reduce((sum, o) => sum + (Number(o.totalAmount ?? o.total) || 0), 0),
    activeOrdersCount: orders.filter(o => ['new', 'preparing', 'ready', 'out_for_delivery'].includes(o.orderStatus)).length,
    catalogSkusCount: [...products, ...services].reduce(
      (sum, item) => sum + (Array.isArray(item.variants) && item.variants.length > 0 ? item.variants.length : 1),
      0
    ),
    totalProductsCount: products.length,
    activeProductsCount: products.filter(p => p.isActive !== false).length,
    outOfStockCount: products.filter(p => !p.inStock || p.stockCount === 0).length,
    totalServicesCount: services.length,
    activeServicesCount: services.filter(s => s.isActive !== false).length,
    activeDeliveryBoysCount: deliveryBoys.filter(b => b.status === 'available' || b.status === 'busy').length,
    totalDeliveryBoysCount: deliveryBoys.length
  };

  return (
    <VendorContext.Provider
      value={{
        vendor,
        products,
        services,
        deliveryBoys,
        orders,
        metrics,
        isLoading,
        hasCheckedVendor,
        fetchVendorData,
        toggleStoreOpen,
        updateBillingSettings,
        submitOnboardingApplication,
        setApprovalStatus,
        addProduct,
        updateProduct,
        toggleProductActive,
        toggleProductStock,
        deleteProduct,
        addService,
        updateService,
        toggleServiceActive,
        deleteService,
        addDeliveryBoy,
        updateDeliveryBoyStatus,
        deleteDeliveryBoy,
        assignDeliveryBoy,
        updateOrderStatus,
        addOrder
      }}
    >
      {children}
    </VendorContext.Provider>
  );
}

export function useVendor() {
  const context = useContext(VendorContext);
  if (!context) {
    throw new Error('useVendor must be used within a VendorProvider');
  }
  return context;
}
