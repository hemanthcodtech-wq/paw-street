import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MapPin,
  Navigation,
  Phone,
  CheckCircle2,
  Package,
  RefreshCw,
  Store,
  Clock
} from 'lucide-react';
import { useDelivery } from '../../context/DeliveryContext';

export default function DeliveryDashboardPage() {
  const navigate = useNavigate();
  const {
    assignments = [],
    acceptOrder,
    ordersLoaded,
    refreshOrders
  } = useDelivery();

  const [orderFilter, setOrderFilter] = useState('assigned'); // 'assigned' | 'delivered'
  const [acceptingId, setAcceptingId] = useState(null);

  const isDeliveredStatus = (st) => {
    const low = String(st || '').toLowerCase();
    return low === 'delivered' || low === 'completed';
  };
  const isCancelledStatus = (st) => {
    const low = String(st || '').toLowerCase();
    return low === 'cancelled' || low === 'rejected';
  };

  const assignedOrders = assignments.filter(
    (o) => !isDeliveredStatus(o.dbStatus || o.status) && !isCancelledStatus(o.dbStatus || o.status)
  );
  const deliveredOrders = assignments.filter((o) => isDeliveredStatus(o.dbStatus || o.status));

  const filteredOrders = orderFilter === 'delivered' ? deliveredOrders : assignedOrders;

  const handleAccept = async (order) => {
    const oid = order.id || order._id;
    setAcceptingId(oid);
    try {
      await acceptOrder(oid);
    } finally {
      setAcceptingId(null);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4 pb-20 lg:pb-8">
      {/* Assigned / Delivered Filter Pills matching Partner App DeliveryDashboardScreen */}
      <div className="flex items-center gap-2">
        <div className="grid grid-cols-2 gap-2 flex-1">
          <button
            type="button"
            onClick={() => setOrderFilter('assigned')}
            className={`py-2.5 px-3 rounded-2xl text-xs font-black border transition-all ${
              orderFilter === 'assigned'
                ? 'bg-[#FFB703] border-[#FFB703] text-slate-950 shadow-xs'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Assigned Orders ({assignedOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setOrderFilter('delivered')}
            className={`py-2.5 px-3 rounded-2xl text-xs font-black border transition-all ${
              orderFilter === 'delivered'
                ? 'bg-[#FFB703] border-[#FFB703] text-slate-950 shadow-xs'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Delivered Orders ({deliveredOrders.length})
          </button>
        </div>

        <button
          type="button"
          onClick={refreshOrders}
          className="p-2.5 rounded-2xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shrink-0 active:scale-95"
          title="Refresh Orders"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Orders List */}
      {!ordersLoaded ? (
        <div className="bg-white rounded-3xl p-10 border border-slate-200 text-center text-xs font-bold text-slate-500">
          Loading assigned deliveries...
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 border border-slate-200 text-center space-y-2.5 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Package className="w-7 h-7" />
          </div>
          <h3 className="font-heading font-black text-base text-slate-900">
            {orderFilter === 'delivered' ? 'No Delivered Orders Yet' : 'No Assigned Orders'}
          </h3>
          <p className="text-xs text-slate-500">
            Tap refresh to check for new assignments from your store.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const oid = String(order.id || order._id);
            const rawStatus = String(order.dbStatus || order.status || 'assigned').toLowerCase();
            const isDelivered = isDeliveredStatus(rawStatus);
            const isVanJob = Boolean(
              order.isVanService ||
                /^VAN-/i.test(oid) ||
                /pet van/i.test(String(order.appointment?.serviceCategory || ''))
            );
            const slotText = order.scheduledSlot || order.appointment?.scheduledSlot || '';
            const addrText =
              order.customer?.address ||
              order.shippingAddress?.street ||
              order.address ||
              'Customer Address';
            const displayTotal = Number(order.totalAmount ?? order.pricing?.total ?? order.total ?? 0);
            const mappedStatus = String(order.status || '').toLowerCase();
            const isPendingAccept =
              !isDelivered &&
              (mappedStatus === 'assigned' ||
                ['assigned', 'assigned_rider', 'placed', 'confirmed', 'store_preparing'].includes(rawStatus));

            return (
              <div
                key={oid}
                className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3"
              >
                {/* Top Row: Order ID + Status Chip */}
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <span className="font-heading font-black text-sm text-slate-900">
                    {order.orderId || oid}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                      isDelivered
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {isVanJob && isDelivered
                      ? 'COMPLETED SERVICE'
                      : rawStatus.replace(/_/g, ' ').toUpperCase()}
                  </span>
                </div>

                {/* Pet Van Slot Banner */}
                {(isVanJob || slotText) && (
                  <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-[11px] font-black text-amber-900">
                    <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span className="truncate">
                      {isVanJob ? '🚐 Mobile Pet Van' : 'Scheduled Slot'}
                      {slotText ? ` • ${slotText}` : ''}
                    </span>
                  </div>
                )}

                {/* Store & Customer Details */}
                <div className="space-y-2 text-xs">
                  {order.store?.name && (
                    <div className="flex items-center gap-2 text-slate-700 font-bold">
                      <Store className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="truncate">{order.store.name}</span>
                    </div>
                  )}
                  <div className="flex items-start gap-2 text-slate-600">
                    <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                    <span className="leading-snug">{addrText}</span>
                  </div>
                  {(order.customer?.name || order.customer?.phone) && (
                    <div className="flex items-center justify-between gap-2 text-slate-700">
                      <span className="font-bold truncate">
                        {order.customer?.name || 'Customer'}
                        {order.customer?.phone ? ` • ${order.customer.phone}` : ''}
                      </span>
                      {order.customer?.phone && (
                        <a
                          href={`tel:${order.customer.phone}`}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-black text-[10.5px] flex items-center gap-1 shrink-0"
                        >
                          <Phone className="w-3 h-3" />
                          Call
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* Bottom Row: Amount + Action Button */}
                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Order Value</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-black uppercase ${
                          String(order.paymentMethod || order.paymentType || '').toUpperCase() === 'COD'
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {String(order.paymentMethod || order.paymentType || '').toUpperCase() === 'COD'
                          ? '💵 COD'
                          : 'Online Paid'}
                      </span>
                    </div>
                    <span className="font-black text-base text-slate-900">
                      ₹{displayTotal.toLocaleString('en-IN')}
                    </span>
                  </div>

                  {isDelivered ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-black">
                      <CheckCircle2 className="w-4 h-4" />
                      {isVanJob ? 'Completed' : 'Delivered'}
                    </span>
                  ) : isPendingAccept ? (
                    <button
                      type="button"
                      disabled={acceptingId === oid}
                      onClick={() => handleAccept(order)}
                      className="px-4 py-2.5 rounded-xl bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs shadow-xs active:scale-95 transition-all"
                    >
                      {acceptingId === oid ? 'Accepting...' : 'Accept Order'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('/delivery/navigation', { state: { orderId: oid } })}
                      className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs flex items-center gap-1.5 shadow-xs active:scale-95 transition-all"
                    >
                      <Navigation className="w-3.5 h-3.5 text-amber-400" />
                      <span>Open Live GPS</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
