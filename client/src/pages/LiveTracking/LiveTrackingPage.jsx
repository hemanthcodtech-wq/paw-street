import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Phone,
  MessageSquare,
  CheckCircle2,
  Home,
  HelpCircle,
  Loader2
} from 'lucide-react';
import { useOrders } from '../../context/OrderContext';
import { api } from '../../services/api';
import { io } from 'socket.io-client';
import LiveTrackerMap from '../../components/tracking/LiveTrackerMap';

const SOCKET_URL = (import.meta.env.VITE_API_URL || window.location.origin).replace(/\/api\/?$/, '');

const normalizeWebOrder = (o, fallback) => {
  if (!o) return fallback || null;
  return {
    ...(fallback || {}),
    ...o,
    id: o.orderId || o._id || fallback?.id,
    _id: o._id || fallback?._id,
    totalAmount: o.pricing?.total ?? fallback?.totalAmount ?? 0,
    deliveryAddress: o.shippingAddress
      ? {
          ...o.shippingAddress,
          shortDisplay: [o.shippingAddress.street, o.shippingAddress.city].filter(Boolean).join(', '),
          addressLine1: o.shippingAddress.street || ''
        }
      : (fallback?.deliveryAddress || { shortDisplay: 'Delivery Address', addressLine1: '' }),
    rider: {
      name: o.riderName || fallback?.rider?.name || 'Assigned Captain',
      phone: o.riderPhone || fallback?.rider?.phone || '',
      vehicle: fallback?.rider?.vehicle || 'Delivery Partner',
      rating: fallback?.rider?.rating || '4.9',
      photo: fallback?.rider?.photo || ''
    },
    items: (o.items || fallback?.items || []).map((i) => ({
      name: i.title || i.name,
      image: i.image || '/images/prod_pedigree.jpg',
      quantity: i.quantity || 1,
      price: i.price || 0
    }))
  };
};

export default function LiveTrackingPage() {
  const { id } = useParams();
  const { getOrderById } = useOrders();
  const cachedOrder = getOrderById(id);

  const [order, setOrder] = useState(() => cachedOrder || null);
  const [loading, setLoading] = useState(!cachedOrder);

  const fetchLiveOrder = useCallback(async () => {
    const targetId = id || cachedOrder?._id || cachedOrder?.id;
    if (!targetId) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.getOrderById(targetId);
      if (res?.success && res.order) {
        setOrder((prev) => normalizeWebOrder(res.order, prev || cachedOrder));
      }
    } catch (_) {
    } finally {
      setLoading(false);
    }
  }, [id, cachedOrder]);

  useEffect(() => {
    fetchLiveOrder();
    const timer = setInterval(fetchLiveOrder, 5000);
    return () => clearInterval(timer);
  }, [fetchLiveOrder]);

  // Real-time Socket.IO subscription matching User App OrderTrackingScreen
  useEffect(() => {
    const dbOrderId = order?._id ? String(order._id) : '';
    const codeOrderId = order?.orderId || order?.id || id || '';
    if (!dbOrderId && !codeOrderId) return;

    const socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
    const joinAll = () => {
      if (dbOrderId) socket.emit('join_order', dbOrderId);
      if (codeOrderId && codeOrderId !== dbOrderId) socket.emit('join_order', String(codeOrderId));
    };
    socket.on('connect', joinAll);
    joinAll();

    socket.on('captain_location_changed', (payload) => {
      if (!payload) return;
      const lat = Number(payload.lat ?? payload.latitude ?? payload.captainLat);
      const lng = Number(payload.lng ?? payload.lon ?? payload.longitude ?? payload.captainLon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      setOrder((prev) =>
        prev
          ? {
              ...prev,
              captainLat: lat,
              captainLon: lng,
              captainHeading: Number(payload.heading ?? payload.captainHeading ?? prev.captainHeading ?? 0),
              captainSpeed: Number(payload.speed ?? payload.captainSpeed ?? prev.captainSpeed ?? 0),
              lastLocationUpdate: payload.updatedAt || payload.lastLocationUpdate || new Date().toISOString()
            }
          : prev
      );
    });

    socket.on('order_status_changed', (payload) => {
      if (!payload?.status) return;
      setOrder((prev) =>
        prev
          ? {
              ...prev,
              status: payload.status
            }
          : prev
      );
      fetchLiveOrder();
    });

    return () => {
      socket.disconnect();
    };
  }, [order?._id, order?.orderId, order?.id, id, fetchLiveOrder]);

  if (loading && !order) {
    return (
      <div className="max-w-4xl mx-auto py-20 text-center space-y-3">
        <Loader2 className="w-8 h-8 text-amber-500 animate-spin mx-auto" />
        <p className="text-sm font-bold text-slate-600">Loading live order tracking...</p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center space-y-4">
        <h2 className="font-heading font-black text-xl text-slate-900">Order not found</h2>
        <Link to="/account/orders" className="inline-block px-5 py-2.5 bg-amber-500 text-white font-bold text-xs rounded-xl">
          View Your Orders
        </Link>
      </div>
    );
  }

  const isVan =
    Boolean(order?.isVanOrder) ||
    /^VAN-/i.test(String(order?.orderId || order?.id || '')) ||
    String(order?.orderType || '').toLowerCase() === 'pet_van' ||
    /pet van/i.test(String(order?.appointment?.serviceCategory || '')) ||
    (order?.items || []).some((it) => /mobile pet van|pet van/i.test(String(it?.title || it?.name || '')));

  const st = String(order.status || 'placed').toLowerCase();
  const rankMap = {
    placed: 0,
    confirmed: 1,
    store_preparing: 2,
    assigned_rider: 2,
    accepted: 2,
    picked_up: 3,
    out_for_delivery: 3,
    arrived: 3,
    delivered: 4,
    completed: 4
  };
  const currentRank = rankMap[st] ?? 0;

  const steps = isVan
    ? [
        { title: 'Van Booked', done: currentRank >= 0, active: currentRank === 0 },
        { title: 'Confirmed', done: currentRank >= 1, active: currentRank === 1 },
        { title: 'Van Assigned', done: currentRank >= 2, active: currentRank === 2 },
        { title: 'Van On The Way', done: currentRank >= 3, active: currentRank === 3 },
        { title: 'Service Completed', done: currentRank >= 4, active: currentRank === 4 }
      ]
    : [
        { title: 'Order Placed', done: currentRank >= 0, active: currentRank === 0 },
        { title: 'Store Accepted', done: currentRank >= 1, active: currentRank === 1 },
        { title: 'Packed & Assigned', done: currentRank >= 2, active: currentRank === 2 },
        { title: 'Out for Delivery', done: currentRank >= 3, active: currentRank === 3 },
        { title: 'Delivered', done: currentRank >= 4, active: currentRank === 4 }
      ];

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-20 md:pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 font-semibold mb-1">
            <Link to="/" className="hover:text-amber-600">Home</Link>
            <span>/</span>
            <Link to="/account/orders" className="hover:text-amber-600">Orders</Link>
            <span>/</span>
            <span className="text-slate-800 font-bold">Track #{order.id}</span>
          </div>
          <h1 className="font-heading font-black text-2xl sm:text-3xl text-slate-900 flex items-center gap-2">
            <span>{isVan ? '🚐 Live Pet Van Tracking' : 'Live Order Tracking'}</span>
            <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
              ● {st === 'delivered' ? 'Delivered' : 'Live'}
            </span>
          </h1>
        </div>

        <Link
          to="/support"
          className="flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:border-amber-400 shadow-xs self-start sm:self-auto"
        >
          <HelpCircle className="w-4 h-4 text-amber-500" />
          <span>Need Help with Order?</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left Column: Live Map & Rider Card */}
        <div className="lg:col-span-8 space-y-5">
          <LiveTrackerMap order={order} />

          {/* Delivery Rider Details Card */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 border-2 border-amber-400 flex items-center justify-center text-2xl shrink-0">
                🛵
              </div>
              <div>
                <h4 className="font-heading font-extrabold text-slate-900 text-base">
                  {order.rider?.name || 'Assigned Captain'}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  PAW NEAR Delivery Partner • {order.rider?.vehicle || 'Verified Fleet'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
              {order.rider?.phone && (
                <a
                  href={`tel:${order.rider.phone}`}
                  className="flex-1 sm:flex-initial px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all active:scale-95"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call Rider</span>
                </a>
              )}

              <Link
                to="/support"
                className="flex-1 sm:flex-initial px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
              >
                <MessageSquare className="w-3.5 h-3.5 text-slate-500" />
                <span>Support</span>
              </Link>
            </div>
          </div>

          {/* Real-Time Order Timeline Steps */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
            <h3 className="font-heading font-extrabold text-sm text-slate-800 uppercase tracking-wider">
              Order Status Progression
            </h3>

            <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-amber-200">
              {steps.map((step, idx) => (
                <div key={idx} className="relative flex items-start justify-between text-xs">
                  <div className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full flex items-center justify-center ${
                    step.done
                      ? 'bg-amber-500 text-white ring-4 ring-amber-100'
                      : 'bg-slate-200 text-slate-400'
                  }`}>
                    {step.done ? <CheckCircle2 className="w-3 h-3 stroke-[3]" /> : <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />}
                  </div>

                  <div>
                    <h5 className={`font-bold ${step.done ? 'text-slate-900' : 'text-slate-400'}`}>
                      {step.title}
                    </h5>
                  </div>

                  {step.active && st !== 'delivered' && (
                    <span className="text-[10px] font-extrabold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md animate-pulse">
                      In Progress
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Order Items & Delivery Location */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3">
            <h4 className="font-heading font-extrabold text-xs text-slate-800 uppercase tracking-wider">
              Delivery Address
            </h4>
            <div className="flex items-start gap-3 text-xs">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <Home className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block">{order.deliveryAddress?.shortDisplay}</span>
                <span className="text-slate-500 text-[11px]">{order.deliveryAddress?.addressLine1}</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3">
            <h4 className="font-heading font-extrabold text-xs text-slate-800 uppercase tracking-wider pb-2 border-b border-slate-100">
              Items in this Delivery ({(order.items || []).length})
            </h4>

            <div className="space-y-3">
              {(order.items || []).map((it, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 truncate">
                    <img src={it.image} alt="" className="w-9 h-9 rounded-xl object-contain bg-slate-50 border border-slate-100" />
                    <div className="truncate max-w-[140px]">
                      <div className="font-bold text-slate-800 truncate">{it.name}</div>
                      <div className="text-[10px] text-slate-400">Qty: {it.quantity}</div>
                    </div>
                  </div>
                  <span className="font-black text-slate-900">₹{Number(it.price) * Number(it.quantity)}</span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-between font-black text-sm text-slate-900">
              <span>Total Paid</span>
              <span>₹{order.totalAmount}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
