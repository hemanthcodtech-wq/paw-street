import React, { useState, useEffect, useMemo } from 'react';
import {
  Receipt,
  RefreshCw,
  Search,
  Store,
  User,
  ChevronDown,
  ChevronUp,
  ArrowDownLeft,
  ArrowUpRight,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import ClearTestDataModal from '../../components/admin/ClearTestDataModal';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const fmt = (n) => {
  const num = Number(n || 0);
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  });
};

export default function AdminPlatformOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState({
    totalOrders: 0,
    totalGrossVolume: 0,
    totalAdminCredited: 0,
    totalAdminDebited: 0,
    netAdminKept: 0,
    totalVendorCredited: 0,
    totalVendorDebited: 0,
    netVendorKept: 0,
    totalRefundedToUsers: 0,
  });
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // 'all' | 'active' | 'refunded' | 'pending_refund'
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);

  const getToken = () =>
    localStorage.getItem('paw_admin_token') || localStorage.getItem('paw_token');

  const fetchPlatformOrders = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/wallets/admin/platform-orders`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await res.json();
      if (data.success) {
        setOrders(Array.isArray(data.orders) ? data.orders : []);
        if (data.summary) setSummary(data.summary);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlatformOrders();
  }, []);

  const handleDeleteOrder = async (ord) => {
    if (!window.confirm(`Delete order ${ord.orderId} and its wallet/refund ledger entries permanently?`)) return;
    try {
      const res = await fetch(`${API_BASE_URL}/wallets/admin/platform-orders/${ord._id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await res.json();
      if (data.success) {
        fetchPlatformOrders();
      } else {
        alert(data.message || 'Could not delete order.');
      }
    } catch (_) {
      alert('Network error while deleting order.');
    }
  };

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter === 'active' && o.isRefunded) return false;
      if (filter === 'refunded' && !o.isRefunded) return false;
      if (filter === 'pending_refund' && !o.isRefundPending) return false;
      if (!q) return true;
      return (
        String(o.orderId || '').toLowerCase().includes(q) ||
        String(o.vendorName || '').toLowerCase().includes(q) ||
        String(o.customerName || '').toLowerCase().includes(q) ||
        String(o.customerEmail || '').toLowerCase().includes(q)
      );
    });
  }, [orders, filter, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-lg border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FFB703]/20 text-[#FFB703] flex items-center justify-center">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading font-black text-xl sm:text-2xl">Platform Orders</h1>
            <p className="text-xs text-slate-300">
              Clear per-order Vendor assignment, Admin commission split, and exact Credit / Debit refund ledger
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setClearModalOpen(true)}
            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Testing Data
          </button>
          <button
            onClick={fetchPlatformOrders}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200">
          <p className="text-[11px] font-bold text-slate-500 uppercase">Total Orders</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{summary.totalOrders}</p>
          <p className="text-[11px] text-slate-500 mt-1">
            Paid Volume: <strong className="text-slate-800">₹{fmt(summary.totalGrossVolume)}</strong>
          </p>
        </div>

        <div className="bg-amber-50/70 rounded-2xl p-4 border border-amber-200">
          <p className="text-[11px] font-bold text-amber-800 uppercase">Admin Commission</p>
          <p className="text-2xl font-black text-slate-900 mt-1">₹{fmt(summary.netAdminKept)}</p>
          <p className="text-[11px] text-slate-700 mt-1">
            <span className="text-emerald-700 font-bold">+₹{fmt(summary.totalAdminCredited)}</span>
            {' · '}
            <span className="text-red-600 font-bold">-₹{fmt(summary.totalAdminDebited)}</span>
          </p>
        </div>

        <div className="bg-emerald-50/70 rounded-2xl p-4 border border-emerald-200">
          <p className="text-[11px] font-bold text-emerald-800 uppercase">Vendor Share</p>
          <p className="text-2xl font-black text-slate-900 mt-1">₹{fmt(summary.netVendorKept)}</p>
          <p className="text-[11px] text-slate-700 mt-1">
            <span className="text-emerald-700 font-bold">+₹{fmt(summary.totalVendorCredited)}</span>
            {' · '}
            <span className="text-red-600 font-bold">-₹{fmt(summary.totalVendorDebited)}</span>
          </p>
        </div>

        <div className="bg-red-50/70 rounded-2xl p-4 border border-red-200">
          <p className="text-[11px] font-bold text-red-700 uppercase">Refunded to Users</p>
          <p className="text-2xl font-black text-red-700 mt-1">₹{fmt(summary.totalRefundedToUsers)}</p>
          <p className="text-[11px] text-slate-600 mt-1">100% reversed from Admin + Vendor</p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'all', label: `All Orders (${orders.length})` },
            { key: 'active', label: `Active / Completed (${orders.filter((o) => !o.isRefunded).length})` },
            { key: 'refunded', label: `Refunded (${orders.filter((o) => o.isRefunded).length})` },
            { key: 'pending_refund', label: `Pending Refund (${orders.filter((o) => o.isRefundPending).length})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilter(t.key)}
              className={`px-3.5 py-2 rounded-full text-xs font-black border transition-all ${
                filter === t.key
                  ? 'bg-[#FFB703] text-slate-950 border-amber-500'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Order ID, Vendor, Customer..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-amber-400"
          />
        </div>
      </div>

      {/* Order Cards */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-white rounded-2xl p-8 text-center text-slate-500 text-sm border border-slate-200">
            Loading platform orders...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center text-slate-500 text-sm border border-slate-200">
            No matching orders found.
          </div>
        ) : (
          filteredOrders.map((ord) => {
            const isExpanded = expandedId === String(ord._id);
            return (
              <div
                key={ord._id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs"
              >
                <div className="p-4 sm:p-5 space-y-3.5">
                  {/* Top Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-black text-slate-900">
                        {ord.orderId}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 capitalize">
                        {String(ord.status || '').replace(/_/g, ' ')}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          ord.isRefunded
                            ? 'bg-red-100 text-red-700'
                            : ord.isRefundPending
                              ? 'bg-amber-100 text-amber-800'
                              : ord.isRefundRejected
                                ? 'bg-slate-200 text-slate-700'
                                : ord.isPaid
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {ord.isRefunded
                          ? 'Refunded (100%)'
                          : ord.isRefundPending
                            ? 'Refund Pending Admin'
                            : ord.isRefundRejected
                              ? 'Refund Rejected (Order Active)'
                              : ord.isPaid
                                ? 'Paid'
                                : 'COD / Pending'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-slate-500">
                        {new Date(ord.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteOrder(ord)}
                        className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                        title={`Delete order ${ord.orderId}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Vendor & Customer */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 flex items-start gap-2.5">
                      <Store className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase text-slate-400">Assigned Vendor</p>
                        <p className="font-black text-slate-900 truncate">{ord.vendorName}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {[ord.vendorEmail, ord.vendorPhone].filter(Boolean).join(' • ') || '—'}
                        </p>
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 flex items-start gap-2.5">
                      <User className="w-4 h-4 text-slate-600 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase text-slate-400">Customer</p>
                        <p className="font-black text-slate-900 truncate">{ord.customerName}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {[ord.customerEmail, ord.customerPhone].filter(Boolean).join(' • ') || '—'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Exact Split Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl p-3 bg-slate-900 text-white">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Order Total Paid</p>
                      <p className="text-lg font-black mt-0.5">₹{fmt(ord.grossAmount)}</p>
                      <p className="text-[10.5px] text-slate-300">
                        {ord.paymentMethod} • {ord.items.length} item{ord.items.length === 1 ? '' : 's'}
                      </p>
                    </div>

                    <div className="rounded-xl p-3 bg-amber-50 border border-amber-200">
                      <p className="text-[10px] font-bold uppercase text-amber-800">
                        Admin Wallet ({ord.commissionRate}%)
                      </p>
                      <p className="text-lg font-black text-slate-900 mt-0.5">
                        Net ₹{fmt(ord.adminNet)}
                      </p>
                      <p className="text-[11px] font-bold mt-0.5">
                        <span className="text-emerald-700">+₹{fmt(ord.adminCredit)} Credit</span>
                        {ord.adminDebit > 0 && (
                          <span className="text-red-600"> · -₹{fmt(ord.adminDebit)} Debit</span>
                        )}
                      </p>
                    </div>

                    <div className="rounded-xl p-3 bg-emerald-50 border border-emerald-200">
                      <p className="text-[10px] font-bold uppercase text-emerald-800">
                        Vendor Wallet ({fmt(100 - ord.commissionRate)}%)
                      </p>
                      <p className="text-lg font-black text-slate-900 mt-0.5">
                        Net ₹{fmt(ord.vendorNet)}
                      </p>
                      <p className="text-[11px] font-bold mt-0.5">
                        <span className="text-emerald-700">+₹{fmt(ord.vendorCredit)} Credit</span>
                        {ord.vendorDebit > 0 && (
                          <span className="text-red-600"> · -₹{fmt(ord.vendorDebit)} Debit</span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Toggle Transaction Ledger */}
                  {ord.ledger.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : String(ord._id))}
                      className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 transition-colors"
                    >
                      <span className="flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                        View Wallet Transactions ({ord.ledger.length} entries)
                      </span>
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  )}
                </div>

                {/* Expanded Ledger Table */}
                {isExpanded && ord.ledger.length > 0 && (
                  <div className="border-t border-slate-200 bg-slate-50/70 px-4 sm:px-5 py-3 space-y-2">
                    {ord.ledger.map((tx, idx) => {
                      const isCredit = tx.type === 'credit';
                      return (
                        <div
                          key={`${ord._id}-tx-${idx}`}
                          className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                isCredit ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'
                              }`}
                            >
                              {isCredit ? (
                                <ArrowDownLeft className="w-4 h-4" />
                              ) : (
                                <ArrowUpRight className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 truncate">{tx.label}</p>
                              <p className="text-[11px] text-slate-500 truncate">{tx.note}</p>
                            </div>
                          </div>
                          <span
                            className={`text-sm font-black shrink-0 ${
                              isCredit ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {isCredit ? '+' : '-'}₹{fmt(tx.amount)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <ClearTestDataModal
        open={clearModalOpen}
        onClose={() => setClearModalOpen(false)}
        defaultSelection={{ clearOrders: true }}
        onCleared={() => fetchPlatformOrders()}
      />
    </div>
  );
}
