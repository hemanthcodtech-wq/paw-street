import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Receipt,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import api from '../../services/api';

const formatDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatDuration = (sub) => {
  if (!sub) return '—';
  const val = Number(sub.durationValue || 0);
  const unit = String(sub.durationUnit || sub.interval || 'months').toLowerCase();
  if (unit === 'manual') return 'Custom Admin Validity';
  if (val > 0) {
    const singular = unit.startsWith('day') ? 'Day' : 'Month';
    return `${val} ${val === 1 ? singular : `${singular}s`}`;
  }
  if (sub.startDate && sub.endDate) {
    const days = Math.max(
      1,
      Math.round((new Date(sub.endDate).getTime() - new Date(sub.startDate).getTime()) / (1000 * 60 * 60 * 24))
    );
    return `${days} ${days === 1 ? 'Day' : 'Days'}`;
  }
  return '—';
};

const getStatusBadge = (sub) => {
  const raw = String(sub?.status || '').toLowerCase();
  const isFuture = sub?.endDate && new Date(sub.endDate).getTime() > Date.now();
  if (raw === 'cancelled') {
    return {
      label: 'Cancelled',
      cls: 'bg-slate-100 text-slate-700 border-slate-200',
      Icon: XCircle,
    };
  }
  if (raw === 'active' && isFuture) {
    return {
      label: 'Active',
      cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      Icon: CheckCircle2,
    };
  }
  return {
    label: 'Expired',
    cls: 'bg-rose-100 text-rose-800 border-rose-200',
    Icon: Clock,
  };
};

export default function VendorSubscriptionsPage() {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [subscriptions, setSubscriptions] = useState([]);
  const [activeSub, setActiveSub] = useState(null);
  const [selectedId, setSelectedId] = useState(null);

  const loadSubscriptions = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.request('/subscriptions/my-history');
      if (res?.success) {
        const list = Array.isArray(res.subscriptions) ? res.subscriptions : [];
        setSubscriptions(list);
        setActiveSub(res.activeSubscription || null);
        setSelectedId((prev) => {
          if (prev && list.some((item) => String(item._id) === prev)) return prev;
          return list[0]?._id ? String(list[0]._id) : null;
        });
      } else {
        setErrorMsg(res?.message || 'Could not load subscriptions.');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Could not load subscriptions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSubscriptions();
  }, [loadSubscriptions]);

  const selectedSub =
    subscriptions.find((item) => String(item._id) === selectedId) || subscriptions[0] || null;

  const activeDaysLeft = activeSub
    ? Math.max(0, Math.ceil((new Date(activeSub.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <Link
            to="/vendor/store-profile"
            className="w-10 h-10 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 transition-colors"
            title="Back to Store Profile"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="font-heading font-black text-xl sm:text-2xl text-slate-900">
              My Subscriptions
            </h1>
            <p className="text-xs sm:text-sm font-semibold text-slate-500 mt-0.5">
              Complete subscription history, months/duration, payment receipts & validity dates
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadSubscriptions}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs transition-colors disabled:opacity-60 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Active Subscription Banner */}
      {activeSub ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                  Active Plan
                </span>
                <span className="text-xs font-black text-emerald-800">
                  {activeDaysLeft} {activeDaysLeft === 1 ? 'day' : 'days'} remaining
                </span>
              </div>
              <h2 className="font-heading font-black text-lg text-emerald-950 mt-1">
                {activeSub.planName}
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-emerald-800 mt-0.5">
                {formatDuration(activeSub)} • Paid ₹{Number(activeSub.paymentDetails?.amountPaid ?? activeSub.price ?? 0).toLocaleString('en-IN')} • Valid {formatDate(activeSub.startDate)} to {formatDate(activeSub.endDate)}
              </p>
            </div>
          </div>
        </div>
      ) : !loading ? (
        <div className="bg-amber-50 border border-amber-200 rounded-3xl p-5 flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-heading font-black text-sm sm:text-base text-amber-950">
              No Active Subscription
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-amber-800 mt-0.5">
              All purchased and past Pets-for-Sale subscriptions for your store are listed below.
            </p>
          </div>
        </div>
      ) : null}

      {/* History + Full Detail View */}
      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-12 text-center text-sm font-bold text-slate-500">
          Loading subscription history...
        </div>
      ) : errorMsg ? (
        <div className="bg-rose-50 border border-rose-200 rounded-3xl p-6 text-center">
          <p className="text-sm font-bold text-rose-800">{errorMsg}</p>
        </div>
      ) : subscriptions.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-12 text-center space-y-2">
          <Receipt className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="font-heading font-black text-base text-slate-800">
            No Subscription History Yet
          </h3>
          <p className="text-xs sm:text-sm font-medium text-slate-500 max-w-md mx-auto">
            Once you subscribe to a Pets-for-Sale plan from Products & Stock, all payment and duration records will be shown here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Subscription List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="font-heading font-black text-sm text-slate-900">
                Purchased Plans ({subscriptions.length})
              </h3>
              <span className="text-[11px] font-bold text-slate-500">Click to inspect details</span>
            </div>
            {subscriptions.map((sub) => {
              const id = String(sub._id);
              const isSelected = selectedSub && String(selectedSub._id) === id;
              const badge = getStatusBadge(sub);
              const BadgeIcon = badge.Icon;
              const paidAmount = Number(sub.paymentDetails?.amountPaid ?? sub.price ?? 0);

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedId(id)}
                  className={`w-full text-left rounded-2xl border p-4 transition-all ${
                    isSelected
                      ? 'bg-amber-50/70 border-amber-400 shadow-xs ring-2 ring-amber-400/20'
                      : 'bg-white border-slate-200/90 hover:border-slate-300 hover:bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-heading font-black text-sm text-slate-900 truncate">
                        {sub.planName || 'Subscription Plan'}
                      </p>
                      <p className="text-xs font-bold text-slate-500 mt-0.5">
                        {formatDuration(sub)} • {sub.subscriptionType === 'pet_sale' ? 'Pets for Sale' : 'General'}
                      </p>
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${badge.cls}`}>
                      <BadgeIcon className="w-3 h-3" />
                      <span>{badge.label}</span>
                    </span>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="font-black text-slate-900">
                      {sub.manuallySetByAdmin && paidAmount === 0
                        ? 'Admin Granted'
                        : `₹${paidAmount.toLocaleString('en-IN')} paid`}
                    </span>
                    <span className="font-semibold text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{formatDate(sub.startDate)} – {formatDate(sub.endDate)}</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Subscription Full Details Card */}
          {selectedSub && (
            <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-100 px-2.5 py-1 rounded-full">
                    Subscription Details
                  </span>
                  <h2 className="font-heading font-black text-xl text-slate-900 mt-2">
                    {selectedSub.planName || 'Subscription Plan'}
                  </h2>
                  <p className="text-xs font-semibold text-slate-500 mt-0.5">
                    {selectedSub.subscriptionType === 'pet_sale' ? 'Pets for Sale Catalog Subscription' : 'Vendor Store Subscription'}
                  </p>
                </div>
                {(() => {
                  const badge = getStatusBadge(selectedSub);
                  const BadgeIcon = badge.Icon;
                  return (
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border ${badge.cls}`}>
                      <BadgeIcon className="w-3.5 h-3.5" />
                      <span>{badge.label}</span>
                    </span>
                  );
                })()}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Amount Paid
                  </p>
                  <p className="font-heading font-black text-lg text-emerald-700 mt-1">
                    {selectedSub.manuallySetByAdmin && Number(selectedSub.paymentDetails?.amountPaid ?? selectedSub.price ?? 0) === 0
                      ? '₹0 (Admin)'
                      : `₹${Number(selectedSub.paymentDetails?.amountPaid ?? selectedSub.price ?? 0).toLocaleString('en-IN')}`}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Duration
                  </p>
                  <p className="font-heading font-black text-lg text-slate-900 mt-1">
                    {formatDuration(selectedSub)}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Plan Price
                  </p>
                  <p className="font-heading font-black text-lg text-slate-900 mt-1">
                    ₹{Number(selectedSub.price ?? 0).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl overflow-hidden text-xs sm:text-sm">
                <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white">
                  <span className="font-bold text-slate-500">Activated / Start Date</span>
                  <span className="font-extrabold text-slate-900 text-right">
                    {formatDateTime(selectedSub.startDate)}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white">
                  <span className="font-bold text-slate-500">Valid Till / Expiry Date</span>
                  <span className="font-extrabold text-slate-900 text-right">
                    {formatDateTime(selectedSub.endDate)}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white">
                  <span className="font-bold text-slate-500">Payment Date</span>
                  <span className="font-extrabold text-slate-900 text-right">
                    {formatDateTime(selectedSub.paymentDetails?.paidAt || selectedSub.createdAt)}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white">
                  <span className="font-bold text-slate-500">Activation Mode</span>
                  <span className="font-extrabold text-slate-900 text-right">
                    {selectedSub.manuallySetByAdmin ? 'Granted by Admin' : 'Online Payment (Razorpay)'}
                  </span>
                </div>
                {selectedSub.paymentDetails?.razorpayPaymentId && (
                  <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white">
                    <span className="font-bold text-slate-500">Razorpay Payment ID</span>
                    <span className="font-mono text-xs font-bold text-slate-800 text-right break-all">
                      {selectedSub.paymentDetails.razorpayPaymentId}
                    </span>
                  </div>
                )}
                {selectedSub.paymentDetails?.razorpayOrderId && (
                  <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white">
                    <span className="font-bold text-slate-500">Razorpay Order ID</span>
                    <span className="font-mono text-xs font-bold text-slate-800 text-right break-all">
                      {selectedSub.paymentDetails.razorpayOrderId}
                    </span>
                  </div>
                )}
              </div>

              {Array.isArray(selectedSub.features) && selectedSub.features.length > 0 && (
                <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 space-y-2">
                  <p className="text-xs font-black uppercase tracking-wider text-slate-600">
                    Included Plan Features
                  </p>
                  <ul className="space-y-1.5">
                    {selectedSub.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm font-semibold text-slate-700">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
