import React from 'react';
import { CheckCircle2, Package, MapPin, Phone, RefreshCw, Store } from 'lucide-react';
import { useDelivery } from '../../context/DeliveryContext';

export default function DeliveryHistoryPage() {
  const { assignments = [], refreshOrders } = useDelivery();

  const deliveredOrders = assignments.filter((a) => {
    const st = String(a?.dbStatus || a?.status || '').toLowerCase();
    return st === 'delivered' || st === 'completed';
  });

  return (
    <div className="space-y-4 sm:space-y-6 pb-20 lg:pb-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-heading font-black text-xl sm:text-2xl text-slate-900">
            Delivered Orders
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Completed product deliveries &amp; Mobile Pet Van services ({deliveredOrders.length})
          </p>
        </div>
        <button
          type="button"
          onClick={refreshOrders}
          className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 flex items-center gap-1.5 shadow-2xs active:scale-95"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {deliveredOrders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-10 text-center space-y-3 shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <Package className="w-8 h-8" />
          </div>
          <h3 className="font-heading font-bold text-slate-900 text-base">
            No Delivered Orders Yet
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Once you complete assigned deliveries or Mobile Pet Van trips, they will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {deliveredOrders.map((ord) => {
            const isCod =
              String(ord.paymentMethod || '').toUpperCase() === 'COD' ||
              String(ord.paymentCollectedMethod || '').toUpperCase() === 'COD';
            return (
              <div
                key={ord.id || ord._id}
                className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-heading font-black text-slate-900 text-sm">
                        #{ord.id}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                        <CheckCircle2 className="w-3 h-3" />
                        Delivered
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{ord.timestamp || 'Completed'}</p>
                  </div>

                  <div className="text-right">
                    <div className="font-black text-slate-900 text-sm sm:text-base">
                      ₹{Number(ord.totalAmount || ord.total || 0).toLocaleString('en-IN')}
                    </div>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                      isCod ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-blue-700'
                    }`}>
                      {isCod ? 'COD Collected' : 'Online Paid'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {ord.store?.name && (
                    <div className="flex items-start gap-2 text-slate-600">
                      <Store className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span className="font-semibold truncate">{ord.store.name}</span>
                    </div>
                  )}
                  <div className="flex items-start gap-2 text-slate-600">
                    <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                    <span className="line-clamp-2">
                      {ord.customer?.address || ord.address || 'Customer Location'}
                    </span>
                  </div>
                  {(ord.customer?.name || ord.customer?.phone) && (
                    <div className="flex items-center gap-2 text-slate-600">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-semibold">
                        {ord.customer?.name || 'Customer'}
                        {ord.customer?.phone ? ` • ${ord.customer.phone}` : ''}
                      </span>
                    </div>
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
