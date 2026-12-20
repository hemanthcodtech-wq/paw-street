import React, { useEffect, useMemo, useState } from 'react';
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Store,
  RefreshCw,
  Search,
  Percent,
  ShieldCheck,
  ChevronRight,
  ArrowLeft,
  Package,
  User,
  ShoppingBag,
  TrendingUp
} from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export default function AdminRevenuePage({ initialTab = 'wallet' }) {
  const [activeTab, setActiveTab] = useState(initialTab === 'vendors' ? 'vendors' : 'wallet'); // 'wallet' | 'vendors'
  const [loading, setLoading] = useState(true);
  const [adminWallet, setAdminWallet] = useState({});
  const [vendorBreakdown, setVendorBreakdown] = useState([]);
  const [transactions, setTransactions] = useState([]);

  // Admin Wallet Ledger filter
  const [txFilter, setTxFilter] = useState('all'); // 'all' | 'credit' | 'debit'
  const [txSearch, setTxSearch] = useState('');
  const [showWalletLedger, setShowWalletLedger] = useState(true);

  // Commission control
  const [globalCommission, setGlobalCommission] = useState('15');
  const [savingComm, setSavingComm] = useState('');

  // Vendors Earnings 3-step drilldown state
  const [vendorDrillLevel, setVendorDrillLevel] = useState('summary'); // 'summary' | 'vendors' | 'detail'
  const [selectedVendorId, setSelectedVendorId] = useState(null);
  const [vendorSearch, setVendorSearch] = useState('');
  const [purchaseSearch, setPurchaseSearch] = useState('');

  useEffect(() => {
    setActiveTab(initialTab === 'vendors' ? 'vendors' : 'wallet');
    if (initialTab === 'vendors') {
      setVendorDrillLevel('summary');
      setSelectedVendorId(null);
    }
  }, [initialTab]);

  const getToken = () => localStorage.getItem('paw_admin_token') || localStorage.getItem('paw_token');

  const fetchRevenueData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/wallets/admin`, {
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data?.success) {
        setAdminWallet(data.adminWallet || {});
        setVendorBreakdown(Array.isArray(data.vendorBreakdown) ? data.vendorBreakdown : []);
        setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
        if (data.adminWallet?.globalCommissionRate != null) {
          setGlobalCommission(String(data.adminWallet.globalCommissionRate));
        }
      }
    } catch (err) {
      console.error('Failed to load revenue & wallet data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRevenueData();
  }, []);

  const updateCommission = async (vendorId, rate) => {
    const num = Number(rate);
    if (!Number.isFinite(num) || num < 0 || num > 80) {
      alert('Commission rate must be between 0% and 80%');
      return;
    }
    setSavingComm(vendorId);
    try {
      const res = await fetch(`${API_BASE_URL}/wallets/admin/commission/${vendorId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ commissionRate: num })
      });
      const data = await res.json();
      if (data?.success) {
        alert(data.message);
        fetchRevenueData();
      } else {
        alert(data?.message || 'Could not update commission');
      }
    } finally {
      setSavingComm('');
    }
  };

  const w = adminWallet || {};
  const creditedTxs = useMemo(() => transactions.filter((t) => t.type === 'credit'), [transactions]);
  const debitedTxs = useMemo(() => transactions.filter((t) => t.type === 'debit'), [transactions]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (txFilter !== 'all' && tx.type !== txFilter) return false;
      if (!q) return true;
      return (
        String(tx.orderCode || '').toLowerCase().includes(q) ||
        String(tx.vendorName || '').toLowerCase().includes(q) ||
        String(tx.title || '').toLowerCase().includes(q) ||
        String(tx.subtitle || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, txFilter, txSearch]);

  const filteredVendors = useMemo(() => {
    const q = vendorSearch.trim().toLowerCase();
    return vendorBreakdown.filter((v) => {
      if (!q) return true;
      return (
        String(v.storeName || '').toLowerCase().includes(q) ||
        String(v.fullName || '').toLowerCase().includes(q) ||
        String(v.email || '').toLowerCase().includes(q) ||
        String(v.phone || '').toLowerCase().includes(q)
      );
    });
  }, [vendorBreakdown, vendorSearch]);

  const selectedVendor = useMemo(() => {
    if (!selectedVendorId) return null;
    return vendorBreakdown.find((v) => String(v.vendorId) === String(selectedVendorId)) || null;
  }, [vendorBreakdown, selectedVendorId]);

  const filteredPurchases = useMemo(() => {
    if (!selectedVendor?.purchaseDetails) return [];
    const q = purchaseSearch.trim().toLowerCase();
    if (!q) return selectedVendor.purchaseDetails;
    return selectedVendor.purchaseDetails.filter(
      (p) =>
        String(p.productTitle || '').toLowerCase().includes(q) ||
        String(p.customerName || '').toLowerCase().includes(q) ||
        String(p.orderCode || '').toLowerCase().includes(q)
    );
  }, [selectedVendor, purchaseSearch]);

  const totalAllVendorsEarned = Number(
    w.totalAllVendorsEarned ??
      vendorBreakdown.reduce((acc, v) => acc + Number(v.netEarned ?? Math.max(0, (v.vendorCredited || 0) - (v.refundDebited || 0))), 0)
  );

  const fmt = (n) => Number(n || 0).toLocaleString('en-IN');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-6 shadow-lg border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#FFB703]/20 text-[#FFB703] border border-[#FFB703]/30 flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <span className="bg-amber-400/15 text-amber-300 border border-amber-400/30 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              Platform Finance
            </span>
            <h1 className="font-heading font-black text-xl sm:text-2xl mt-1">
              {activeTab === 'wallet' ? 'Revenue & Admin Wallet' : 'Vendors Earnings & Purchase Breakdown'}
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              {activeTab === 'wallet'
                ? 'Track admin commission balance, credited & debited ledger transactions.'
                : 'Inspect combined vendor earnings, individual vendor totals, product-level revenue & live wallet balances.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchRevenueData}
          className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5 self-start sm:self-center shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* Main Switch Tabs: Admin Wallet (with Count) vs Vendors Earnings (with Count) */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            setActiveTab('wallet');
            setShowWalletLedger(true);
          }}
          className={`px-4 py-3 rounded-2xl text-xs font-black border flex items-center gap-2.5 transition-all ${
            activeTab === 'wallet'
              ? 'bg-slate-900 text-white border-slate-900 shadow-md'
              : 'bg-white text-slate-700 border-slate-200 hover:border-amber-400'
          }`}
        >
          <Wallet className={`w-4 h-4 ${activeTab === 'wallet' ? 'text-[#FFB703]' : 'text-amber-600'}`} />
          <span>Admin Wallet</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
              activeTab === 'wallet' ? 'bg-[#FFB703] text-slate-950' : 'bg-amber-100 text-amber-900'
            }`}
          >
            ₹{fmt(w.adminWalletBalance)} • {transactions.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('vendors');
            setVendorDrillLevel('summary');
            setSelectedVendorId(null);
          }}
          className={`px-4 py-3 rounded-2xl text-xs font-black border flex items-center gap-2.5 transition-all ${
            activeTab === 'vendors'
              ? 'bg-slate-900 text-white border-slate-900 shadow-md'
              : 'bg-white text-slate-700 border-slate-200 hover:border-amber-400'
          }`}
        >
          <Store className={`w-4 h-4 ${activeTab === 'vendors' ? 'text-[#FFB703]' : 'text-emerald-600'}`} />
          <span>Vendors Earnings</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
              activeTab === 'vendors' ? 'bg-[#FFB703] text-slate-950' : 'bg-emerald-100 text-emerald-900'
            }`}
          >
            ₹{fmt(totalAllVendorsEarned)}
          </span>
        </button>
      </div>

      {/* ================================================================ */}
      {/* TAB 1: ADMIN WALLET + CREDITED / DEBITED TRANSACTIONS            */}
      {/* ================================================================ */}
      {activeTab === 'wallet' && (
        <div className="space-y-6">
          {/* Interactive Admin Wallet + Credit / Debit Count Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => {
                setTxFilter('all');
                setShowWalletLedger(true);
              }}
              className="text-left bg-gradient-to-br from-[#FFB703] to-amber-500 text-slate-950 p-5 rounded-3xl shadow-md hover:shadow-lg transition-all space-y-2 border border-amber-400"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-amber-950">
                  Admin Commission Wallet
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-950 text-[#FFB703] text-[10px] font-black">
                  {transactions.length} Txns • {w.globalCommissionRate ?? globalCommission}% Fee
                </span>
              </div>
              <p className="text-3xl font-black">₹{fmt(w.adminWalletBalance)}</p>
              <p className="text-[11px] font-bold text-amber-950 flex items-center justify-between">
                <span>Net commission revenue in Admin Wallet</span>
                <span className="underline">View All →</span>
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setTxFilter('credit');
                setShowWalletLedger(true);
              }}
              className={`text-left bg-white p-5 rounded-3xl border shadow-xs hover:border-emerald-400 transition-all space-y-2 ${
                txFilter === 'credit' && showWalletLedger ? 'border-emerald-500 ring-2 ring-emerald-200' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase">Credited Transactions</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                  {creditedTxs.length} Credited
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-black text-emerald-600">+₹{fmt(w.totalCommissionEarned)}</p>
              <p className="text-[11px] text-slate-500 flex items-center justify-between">
                <span>Platform commissions credited from orders</span>
                <span className="text-emerald-700 font-bold">Filter Credited →</span>
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setTxFilter('debit');
                setShowWalletLedger(true);
              }}
              className={`text-left bg-white p-5 rounded-3xl border shadow-xs hover:border-rose-400 transition-all space-y-2 ${
                txFilter === 'debit' && showWalletLedger ? 'border-rose-500 ring-2 ring-rose-200' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase">Debited Transactions</span>
                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">
                  {debitedTxs.length} Debited
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-black text-rose-600">
                -₹{fmt(w.totalCommissionReversed || w.totalRefundedToUsers)}
              </p>
              <p className="text-[11px] text-slate-500 flex items-center justify-between">
                <span>Cancelled &amp; refund reversals debited</span>
                <span className="text-rose-700 font-bold">Filter Debited →</span>
              </p>
            </button>
          </div>

          {/* Commission % Control */}
          <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-heading font-black text-sm text-slate-900 flex items-center gap-2">
                <Percent className="w-4 h-4 text-amber-600" />
                Platform Commission Rate (Admin Split)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Current commission rate deducted from each store order into Admin Wallet.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                max="80"
                value={globalCommission}
                onChange={(e) => setGlobalCommission(e.target.value)}
                className="w-20 px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-900"
              />
              <span className="text-sm font-bold text-slate-600">%</span>
              <button
                type="button"
                onClick={() => updateCommission('all', globalCommission)}
                disabled={savingComm === 'all'}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl"
              >
                {savingComm === 'all' ? 'Saving...' : 'Update Rate'}
              </button>
            </div>
          </div>

          {/* Admin Wallet Credited & Debited Transactions List */}
          {showWalletLedger && (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="font-heading font-black text-base text-slate-900">
                    Admin Wallet Transactions (Credited &amp; Debited)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Every commission credit and refund/reversal debit recorded in Admin Wallet.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: 'all', label: 'All', count: transactions.length },
                    { id: 'credit', label: 'Credited', count: creditedTxs.length },
                    { id: 'debit', label: 'Debited', count: debitedTxs.length }
                  ].map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setTxFilter(pill.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                        txFilter === pill.id
                          ? 'bg-[#FFB703] text-slate-950 font-black'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span
                        className={`text-[10px] px-1.5 rounded-full font-black ${
                          txFilter === pill.id ? 'bg-slate-950 text-white' : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {pill.count}
                      </span>
                    </button>
                  ))}

                  <div className="relative min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={txSearch}
                      onChange={(e) => setTxSearch(e.target.value)}
                      placeholder="Search order or store..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              </div>

              {filteredTransactions.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400 font-bold">
                  No matching credited or debited transactions yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredTransactions.map((tx) => {
                    const isCredit = tx.type === 'credit';
                    return (
                      <div key={tx.id} className="py-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              isCredit ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                            }`}
                          >
                            {isCredit ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-black text-slate-900 truncate">{tx.title}</span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                                  isCredit ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                                }`}
                              >
                                {isCredit ? 'CREDITED' : 'DEBITED'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {tx.subtitle}
                              {tx.createdAt ? ` • ${new Date(tx.createdAt).toLocaleString('en-IN')}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className={`text-sm font-black shrink-0 ${isCredit ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {isCredit ? `+₹${fmt(tx.amount)}` : `-₹${fmt(tx.amount)}`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 2: VENDORS EARNINGS (3-LEVEL DRILLDOWN)                      */}
      {/* ================================================================ */}
      {activeTab === 'vendors' && (
        <div className="space-y-5">
          {/* LEVEL 1: COMBINED TOTAL VENDORS EARNINGS COUNT BOX */}
          {vendorDrillLevel === 'summary' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setVendorDrillLevel('vendors')}
                className="w-full text-left bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 hover:from-slate-800 hover:to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-amber-400/40 hover:border-[#FFB703] transition-all group"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-full bg-[#FFB703] text-slate-950 text-[10px] font-black uppercase tracking-wider">
                        Combined Vendors Earnings
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-emerald-300 text-[10px] font-bold">
                        {vendorBreakdown.length} Vendors
                      </span>
                    </div>
                    <p className="text-4xl sm:text-5xl font-black text-white tracking-tight pt-1">
                      ₹{fmt(totalAllVendorsEarned)}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-300">
                      Total net earnings across all vendors after platform commission ({w.totalVendorsPaidOrders || 0} completed/paid orders)
                    </p>
                  </div>

                  <div className="flex flex-col sm:items-end gap-3 shrink-0">
                    <div className="grid grid-cols-2 gap-3 text-left">
                      <div className="bg-white/10 rounded-2xl px-4 py-2.5 border border-white/10">
                        <span className="text-[10px] font-bold text-slate-300 uppercase block">Vendors Wallet Balance</span>
                        <span className="text-base font-black text-emerald-400">₹{fmt(w.totalVendorPayableBalances)}</span>
                      </div>
                      <div className="bg-white/10 rounded-2xl px-4 py-2.5 border border-white/10">
                        <span className="text-[10px] font-bold text-slate-300 uppercase block">Total Withdrawn</span>
                        <span className="text-base font-black text-amber-300">₹{fmt(w.totalDisbursedToVendors)}</span>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFB703] text-slate-950 font-black text-xs shadow-md group-hover:bg-amber-400">
                      <span>Click to View Each Vendor Separately</span>
                      <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                </div>
              </button>
            </div>
          )}

          {/* LEVEL 2: SEPARATE LIST OF EACH VENDOR'S EARNINGS */}
          {vendorDrillLevel === 'vendors' && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setVendorDrillLevel('summary')}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 text-[#FFB703]" />
                    <span>Total Count</span>
                  </button>
                  <div>
                    <h2 className="font-heading font-black text-sm sm:text-base text-slate-900">
                      Each Vendor&apos;s Earnings ({filteredVendors.length})
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Click any vendor card to inspect product-wise earnings, user purchases &amp; wallet balance.
                    </p>
                  </div>
                </div>

                <div className="relative min-w-[240px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={vendorSearch}
                    onChange={(e) => setVendorSearch(e.target.value)}
                    placeholder="Search vendor store, owner or email..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs focus:outline-none focus:border-amber-400 font-medium"
                  />
                </div>
              </div>

              {filteredVendors.length === 0 ? (
                <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-2">
                  <Store className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">No vendor earnings found</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredVendors.map((v) => (
                    <button
                      key={v.vendorId}
                      type="button"
                      onClick={() => {
                        setSelectedVendorId(v.vendorId);
                        setPurchaseSearch('');
                        setVendorDrillLevel('detail');
                      }}
                      className="text-left bg-white hover:border-amber-400 rounded-3xl border border-slate-200 p-5 shadow-xs hover:shadow-md transition-all space-y-4 group"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center font-heading font-black text-base text-amber-800 shrink-0 overflow-hidden">
                            {v.storeImage ? (
                              <img src={v.storeImage} alt={v.storeName} className="w-full h-full object-cover" />
                            ) : (
                              (v.storeName || 'S').charAt(0).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-heading font-black text-sm sm:text-base text-slate-900 truncate group-hover:text-amber-700">
                              {v.storeName}
                            </h3>
                            <p className="text-[11px] text-slate-500 truncate">{v.fullName || v.email}</p>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-black shrink-0">
                          {v.commissionRate}% Fee
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-3">
                          <span className="text-[10px] font-black uppercase text-amber-900 block">Total Earned</span>
                          <p className="text-lg font-black text-slate-900 mt-0.5">₹{fmt(v.netEarned)}</p>
                        </div>
                        <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-3">
                          <span className="text-[10px] font-black uppercase text-emerald-800 block">Wallet Balance</span>
                          <p className="text-lg font-black text-emerald-700 mt-0.5">₹{fmt(v.availableWalletBalance)}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-[11px] bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                        <div>
                          <span className="text-slate-400 block text-[10px]">Gross Sales</span>
                          <span className="font-bold text-slate-800">₹{fmt(v.grossAmount)}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Withdrawn</span>
                          <span className="font-bold text-slate-800">₹{fmt(v.withdrawnAmount)}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Orders</span>
                          <span className="font-bold text-slate-800">{v.ordersCount}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs font-black text-amber-700">
                        <span>View Product-Wise Earnings ({(v.productBreakdown || []).length} items)</span>
                        <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* LEVEL 3: SINGLE VENDOR PRODUCT-BY-PRODUCT & USER PURCHASE DETAILS */}
          {vendorDrillLevel === 'detail' && selectedVendor && (
            <div className="space-y-5">
              {/* Top Back & Vendor Wallet Summary */}
              <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => setVendorDrillLevel('vendors')}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 text-[#FFB703]" />
                      <span>All Vendors</span>
                    </button>
                    <div>
                      <h2 className="font-heading font-black text-lg text-slate-900">
                        {selectedVendor.storeName}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {selectedVendor.fullName ? `${selectedVendor.fullName} • ` : ''}
                        {selectedVendor.phone ? `${selectedVendor.phone} • ` : ''}
                        {selectedVendor.email}
                      </p>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-black self-start sm:self-center">
                    Commission Rate: {selectedVendor.commissionRate}%
                  </span>
                </div>

                {/* Vendor Financial & Live Wallet Stats */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div className="bg-gradient-to-br from-[#FFB703] to-amber-500 text-slate-950 rounded-2xl p-4">
                    <span className="text-[10px] font-black uppercase text-amber-950 block">Vendor Net Earned</span>
                    <p className="text-2xl font-black mt-1">₹{fmt(selectedVendor.netEarned)}</p>
                  </div>
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
                    <span className="text-[10px] font-black uppercase text-emerald-800 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> Wallet Balance
                    </span>
                    <p className="text-2xl font-black text-emerald-700 mt-1">₹{fmt(selectedVendor.availableWalletBalance)}</p>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Gross Sales</span>
                    <p className="text-xl font-black text-slate-900 mt-1">₹{fmt(selectedVendor.grossAmount)}</p>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Admin Commission</span>
                    <p className="text-xl font-black text-amber-700 mt-1">-₹{fmt(selectedVendor.platformCommission)}</p>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Withdrawn / Refunds</span>
                    <p className="text-sm font-black text-slate-800 mt-1">
                      ₹{fmt(selectedVendor.withdrawnAmount)} / -₹{fmt(selectedVendor.refundDebited)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Section A: Product-Wise Earnings Breakdown */}
              <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-heading font-black text-base text-slate-900 flex items-center gap-2">
                      <Package className="w-4 h-4 text-amber-600" />
                      Product &amp; Service Earnings Summary ({(selectedVendor.productBreakdown || []).length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Total earned by {selectedVendor.storeName} from each product or service.
                    </p>
                  </div>
                </div>

                {(!selectedVendor.productBreakdown || selectedVendor.productBreakdown.length === 0) ? (
                  <p className="py-8 text-center text-xs text-slate-400 font-bold">
                    No completed or paid product sales recorded for this vendor yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-400 text-[11px] font-bold">
                          <th className="py-2.5 px-3">PRODUCT / SERVICE</th>
                          <th className="py-2.5 px-3">UNITS SOLD</th>
                          <th className="py-2.5 px-3">ORDERS</th>
                          <th className="py-2.5 px-3">GROSS PURCHASE</th>
                          <th className="py-2.5 px-3">ADMIN FEE</th>
                          <th className="py-2.5 px-3 text-right">VENDOR EARNING</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedVendor.productBreakdown.map((prod) => (
                          <tr key={prod.productKey} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2.5">
                                {prod.image ? (
                                  <img
                                    src={prod.image}
                                    alt={prod.title}
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                    }}
                                    className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
                                  />
                                ) : (
                                  <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                                    <Package className="w-4 h-4 text-amber-600" />
                                  </div>
                                )}
                                <div>
                                  <p className="font-bold text-slate-900">{prod.title}</p>
                                  <span className="text-[10px] uppercase font-bold text-slate-400">
                                    {prod.type === 'service' ? 'Service' : 'Product'}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-800">{prod.unitsSold}</td>
                            <td className="py-3 px-3 font-semibold text-slate-600">{prod.ordersCount}</td>
                            <td className="py-3 px-3 font-bold text-slate-800">₹{fmt(prod.grossAmount)}</td>
                            <td className="py-3 px-3 font-bold text-amber-700">-₹{fmt(prod.commissionAmount)}</td>
                            <td className="py-3 px-3 text-right font-black text-emerald-700">
                              +₹{fmt(prod.vendorEarnedAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Section B: Line-by-Line Customer Purchase Details */}
              <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-heading font-black text-base text-slate-900 flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-emerald-600" />
                      User Purchase Details ({filteredPurchases.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Item-level breakdown showing which user purchased each product &amp; exact vendor earning.
                    </p>
                  </div>
                  <div className="relative min-w-[230px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={purchaseSearch}
                      onChange={(e) => setPurchaseSearch(e.target.value)}
                      placeholder="Search product, user or order ID..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {filteredPurchases.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400 font-bold">No matching purchase records found.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-400 text-[11px] font-bold">
                          <th className="py-2.5 px-3">ORDER &amp; DATE</th>
                          <th className="py-2.5 px-3">CUSTOMER PURCHASED</th>
                          <th className="py-2.5 px-3">PRODUCT / SERVICE</th>
                          <th className="py-2.5 px-3">QTY × PRICE</th>
                          <th className="py-2.5 px-3">ADMIN FEE</th>
                          <th className="py-2.5 px-3 text-right">VENDOR EARNED</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredPurchases.map((pur) => (
                          <tr key={pur.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3">
                              <span className="font-mono font-bold text-slate-900 block">{pur.orderCode}</span>
                              <span className="text-[10px] text-slate-400">
                                {pur.createdAt ? new Date(pur.createdAt).toLocaleString('en-IN') : ''}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                                <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>{pur.customerName}</span>
                              </div>
                              {pur.customerPhone && (
                                <span className="text-[10px] text-slate-400 block pl-5">{pur.customerPhone}</span>
                              )}
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-900">{pur.productTitle}</td>
                            <td className="py-3 px-3 text-slate-700 font-semibold">
                              {pur.quantity} × ₹{fmt(pur.unitPrice)} = <span className="font-black">₹{fmt(pur.grossAmount)}</span>
                            </td>
                            <td className="py-3 px-3 text-amber-700 font-bold">
                              -₹{fmt(pur.commissionAmount)} ({pur.commissionRate}%)
                            </td>
                            <td className="py-3 px-3 text-right font-black text-emerald-700">
                              +₹{fmt(pur.vendorEarnedAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
