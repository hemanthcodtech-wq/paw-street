import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

const DeliveryContext = createContext();

export function useDelivery() {
  const context = useContext(DeliveryContext);
  if (!context) {
    throw new Error('useDelivery must be used within a DeliveryProvider');
  }
  return context;
}

export function DeliveryProvider({ children }) {
  // ----------------------------------------------------
  // RIDER PROFILE & SHIFT STATE
  // ----------------------------------------------------
  const [rider, setRider] = useState({
    id: '',
    name: 'Delivery Captain',
    phone: '',
    email: '',
    avatar: '',
    vehicleNumber: '',
    vehicleType: 'EV Bike',
    rating: 4.9,
    totalDeliveries: 0,
    todayTrips: 0,
    todayEarnings: 0,
    onlineStatus: true,
    cashInHand: 0,
    currentZone: 'Hyderabad',
    vendorStoreName: null, // Store the rider serves
    vendorStoreId: null
  });

  const [isAuthenticated, setIsAuthenticated] = useState(() => !!localStorage.getItem('paw_rider_token'));
  const [ordersLoaded, setOrdersLoaded] = useState(false);

  // ----------------------------------------------------
  // LIVE DELIVERY ASSIGNMENTS
  // ----------------------------------------------------
  const [assignments, setAssignments] = useState([]);

  const getRiderToken = () =>
    localStorage.getItem('paw_rider_token') || localStorage.getItem('paw_token');

  // Fetch Live Delivery Profile from Backend
  const fetchDeliveryData = useCallback(async () => {
    try {
      if (!getRiderToken()) return;
      const res = await api.getDeliveryProfile();
      if (res && res.success && res.rider) {
        setRider(prev => ({
          ...prev,
          ...res.rider,
          id: res.rider._id || res.rider.id || prev.id,
          vendorStoreName: res.rider.vendorStoreName || prev.vendorStoreName,
          vendorStoreId: res.rider.vendorStoreId || prev.vendorStoreId
        }));
      }
    } catch (err) {
      console.warn('Live delivery profile load notice:', err.message);
    }
  }, []);

  // Fetch real assigned orders for this rider (always mirror backend exactly)
  const fetchMyOrders = useCallback(async () => {
    try {
      if (!getRiderToken()) {
        setAssignments([]);
        setOrdersLoaded(true);
        return;
      }
      const res = await api.getDeliveryOrders();
      if (res && res.success && Array.isArray(res.assignments)) {
        setAssignments(res.assignments);
        setOrdersLoaded(true);
      }
    } catch (err) {
      console.warn('Live delivery orders load notice:', err.message);
      setOrdersLoaded(true);
    }
  }, []);

  useEffect(() => {
    const syncAll = () => {
      const hasTok = Boolean(getRiderToken());
      setIsAuthenticated(hasTok);
      if (hasTok) {
        fetchDeliveryData();
        fetchMyOrders();
      } else {
        setAssignments([]);
      }
    };
    syncAll();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncAll();
    };
    window.addEventListener('focus', syncAll);
    window.addEventListener('paw_rider_auth_change', syncAll);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', syncAll);
      window.removeEventListener('paw_rider_auth_change', syncAll);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchDeliveryData, fetchMyOrders]);

  // Active primary order being navigated
  const activeOrder = assignments.find(a =>
    ['accepted', 'arrived_at_store', 'picked_up', 'on_the_way_to_customer', 'arrived_at_doorstep'].includes(a.status)
  ) || null;

  // ----------------------------------------------------
  // CASH-ON-DELIVERY (COD) TRANSACTION LEDGER
  // ----------------------------------------------------
  const [codTransactions, setCodTransactions] = useState([]);

  // ----------------------------------------------------
  // MUTATION ACTIONS
  // ----------------------------------------------------

  // 1. Toggle Online/Offline Duty
  const toggleOnlineStatus = async () => {
    const nextStatus = !rider.onlineStatus;
    try {
      api.toggleDeliveryDuty(nextStatus).catch(e => console.log('Duty toggled locally'));
    } catch (err) {
      // offline fallback
    }

    setRider(prev => ({
      ...prev,
      onlineStatus: nextStatus
    }));
  };

  const resolveDbOrderId = (deliveryId) => {
    const targetId = String(deliveryId || '');
    const match = assignments.find(
      (a) =>
        String(a.id || '') === targetId ||
        String(a._dbOrderId || '') === targetId ||
        String(a._id || '') === targetId ||
        String(a.orderId || '') === targetId
    );
    return match?._dbOrderId || match?._id || match?.orderId || deliveryId;
  };

  // 2. Accept or Reject New Order Assignment (persisted to MongoDB)
  const acceptOrder = async (deliveryId) => {
    const targetId = String(deliveryId || '');
    const dbId = resolveDbOrderId(deliveryId);
    setAssignments((prev) =>
      prev.map((a) => {
        if (
          String(a.id || '') === targetId ||
          String(a._dbOrderId || '') === targetId ||
          String(a._id || '') === targetId
        ) {
          return { ...a, status: 'accepted', dbStatus: 'accepted' };
        }
        return a;
      })
    );
    try {
      await api.updateDeliveryStatus(
        dbId,
        'accepted',
        'Delivery partner accepted the order and is heading to store.'
      );
      await fetchMyOrders();
    } catch (err) {
      console.warn('Accept order sync error:', err?.message);
    }
  };

  const declineOrder = (deliveryId) => {
    const targetId = String(deliveryId || '');
    setAssignments((prev) => prev.filter((a) => String(a.id || a._id) !== targetId));
  };

  // 3. Update Delivery Milestone Status (persisted to MongoDB)
  const updateDeliveryStatus = async (deliveryId, nextStatus) => {
    const targetId = String(deliveryId || '');
    const dbId = resolveDbOrderId(deliveryId);
    const backendStatus =
      nextStatus === 'arrived_at_doorstep' ? 'arrived' : nextStatus;

    setAssignments((prev) =>
      prev.map((a) => {
        if (
          String(a.id || '') === targetId ||
          String(a._dbOrderId || '') === targetId ||
          String(a._id || '') === targetId
        ) {
          if (nextStatus === 'delivered') {
            setRider((r) => ({
              ...r,
              todayTrips: (r.todayTrips || 0) + 1,
              todayEarnings: (r.todayEarnings || 0) + Number(a.estimatedPayout || 0),
              totalDeliveries: (r.totalDeliveries || 0) + 1
            }));
          }
          return { ...a, status: nextStatus, dbStatus: backendStatus };
        }
        return a;
      })
    );

    if (['accepted', 'picked_up', 'out_for_delivery', 'arrived'].includes(backendStatus)) {
      try {
        await api.updateDeliveryStatus(dbId, backendStatus);
        await fetchMyOrders();
      } catch (err) {
        console.warn('Delivery status sync error:', err?.message);
      }
    }
  };

  // 4. Toggle Item Verified at Store Pickup
  const toggleItemVerified = (deliveryId, itemIndex) => {
    const targetId = String(deliveryId || '');
    setAssignments((prev) =>
      prev.map((a) => {
        if (String(a.id || a._id) === targetId) {
          const updatedItems = [...(a.items || [])];
          if (updatedItems[itemIndex]) {
            updatedItems[itemIndex] = {
              ...updatedItems[itemIndex],
              verified: !updatedItems[itemIndex].verified
            };
          }
          return { ...a, items: updatedItems };
        }
        return a;
      })
    );
  };

  // 5. Collect COD Payment (Mandatory before marking delivered)
  const collectCodPayment = async (deliveryId, receivedAmount, paymentMode = 'Cash') => {
    const order = assignments.find(a => a.id === deliveryId);
    if (!order) return false;

    try {
      const response = await api.collectCodPayment(order.orderId, receivedAmount, paymentMode);
      if (!response?.success) return false;
    } catch (err) {
      return false;
    }

    setAssignments(prev => prev.map(a => {
      if (a.id === deliveryId) {
        return { ...a, isCodCollected: true };
      }
      return a;
    }));

    setRider(r => ({
      ...r,
      cashInHand: r.cashInHand + (order.codAmount || receivedAmount)
    }));

    const newTxn = {
      id: `TXN-COD-0${codTransactions.length + 1}`,
      orderId: order.orderId,
      deliveryId: order.id,
      customerName: order.customer.name,
      amount: order.codAmount || receivedAmount,
      collectedAt: 'Just Now',
      paymentMode: `${paymentMode} Collected`,
      status: 'held_by_rider'
    };

    setCodTransactions(prev => [newTxn, ...prev]);
    return true;
  };

  // 6. Deposit and Reconcile Cash with Platform
  const reconcileCashDeposit = async (depositAmount, referenceNumber, paymentMethod = 'UPI Deposit') => {
    const numericAmount = parseFloat(depositAmount) || 0;
    if (numericAmount <= 0) return;

    try {
      api.reconcileCashDeposit({ depositAmount: numericAmount, referenceNumber, paymentMethod }).catch(e => console.log('Deposit reconciled locally'));
    } catch (err) {
      // offline fallback
    }

    setRider(r => ({
      ...r,
      cashInHand: Math.max(0, r.cashInHand - numericAmount)
    }));

    setCodTransactions(prev => {
      let remainingToReconcile = numericAmount;
      return prev.map(t => {
        if (t.status === 'held_by_rider' && remainingToReconcile >= t.amount) {
          remainingToReconcile -= t.amount;
          return {
            ...t,
            status: 'reconciled_with_platform',
            referenceId: referenceNumber,
            paymentMode: `Reconciled via ${paymentMethod}`
          };
        }
        return t;
      });
    });
  };

  // 7. Refresh orders from backend
  const refreshOrders = () => {
    fetchMyOrders();
  };

  return (
    <DeliveryContext.Provider
      value={{
        rider,
        setRider,
        isAuthenticated,
        setIsAuthenticated,
        assignments,
        setAssignments,
        activeOrder,
        ordersLoaded,
        codTransactions,
        toggleOnlineStatus,
        acceptOrder,
        declineOrder,
        updateDeliveryStatus,
        toggleItemVerified,
        collectCodPayment,
        reconcileCashDeposit,
        refreshOrders,
        DEMO_ASSIGNMENTS
      }}
    >
      {children}
    </DeliveryContext.Provider>
  );
}
