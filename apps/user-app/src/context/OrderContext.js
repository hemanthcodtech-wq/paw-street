import React, { createContext, useContext, useState } from 'react';

const OrderContext = createContext();

export function OrderProvider({ children }) {
  const [orders, setOrders] = useState([]);
  const [activeTrackingOrder, setActiveTrackingOrder] = useState(null);

  const placeOrder = (orderDetails) => {
    const newOrder = {
      id: `PAW-${Math.floor(100000 + Math.random() * 900000)}`,
      date: 'Just Now',
      status: 'Order Confirmed',
      estimatedDelivery: 'In 35-45 minutes',
      otp: `${Math.floor(1000 + Math.random() * 9000)}`,
      rider: {
        name: 'Ramesh Reddy (Express Delivery)',
        phone: '+91 97000 88991',
        vehicle: 'Honda Activa (TS 07 JK 9102)',
        rating: 4.8
      },
      ...orderDetails
    };
    setOrders(prev => [newOrder, ...prev]);
    setActiveTrackingOrder(newOrder);
    return newOrder;
  };

  return (
    <OrderContext.Provider
      value={{
        orders,
        activeTrackingOrder,
        setActiveTrackingOrder,
        placeOrder
      }}
    >
      {children}
    </OrderContext.Provider>
  );
}

export function useOrder() {
  const context = useContext(OrderContext);
  if (!context) throw new Error('useOrder must be within OrderProvider');
  return context;
}

