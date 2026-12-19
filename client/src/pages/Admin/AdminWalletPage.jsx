import React, { useState, useEffect } from 'react';
import { Wallet, Percent, RefreshCw, ArrowDownLeft, ArrowUpRight, Store, ShieldCheck } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export default function AdminWalletPage() {
  const [adminWallet, setAdminWallet] = useState(null);
  const [vendorBreakdown, setVendorBreakdown] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [globalCommission, setGlobalCommission] = useState('15');
  const [vendorCommissions, setVendorCommissions] = useState({});
  const [savingComm, setSavingComm] = useState('');
  const [loading, setLoading] = useState(true);

  const getToken = () => localStorage.getItem('paw_admin_token') || localStorage.getItem('paw_token');

  const fetchAdminWallet = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/wallets/admin`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await res.json();
      if (data.success) {
        setAdminWallet(data.adminWallet || {});
        setVendorBreakdown(data.vendorBreakdown || []);
        setTransactions(data.transactions || []);
        if (data.adminWallet?.globalCommissionRate != null) {
          setGlobalCommission(String(data.adminWallet.globalCommissionRate));
        }
        const commMap = {};
        (data.vendorBreakdown || []).forEach((v) => {
          commMap[v.vendorId] = String(v.commissionRate ?? data.adminWallet?.globalCommissionRate ?? 15);
        });
        setVendorCommissions(commMap);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminWallet();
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
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ commissionRate: num }),
      });
      const data = await res.json();
      if (data.success) {
        alert(data.message);
        fetchAdminWallet();
      } else {
        alert(data.message || 'Could not update commission');
      }
    } finally {
      setSavingComm('');
    }
  };

  const w = adminWallet || {};

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-lg border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FFB703]/20 text-[#FFB703] flex items-center justify-center">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading font-black text-xl sm:text-2xl">Admin Wallet &amp; Split Ledger</h1>
            <p className="text-xs text-slate-300">
              Platform commission revenue, vendor-wise split balances &amp; refund reversals
            </p>
          </div>
        </div>
        <button
          onClick={fetchAdminWallet}
          className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5 self-start sm:self-center"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-amber-500 to-amber-600 text-slate-950 p-5 rounded-3xl shadow-md space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-950">Admin Wallet Revenue</span>
            <span className="px-2 py-0.5 rounded-full bg-slate-950 text-[#FFB703] text-[10px] font-black whitespace-nowrap">
              {w.globalCommissionRate ?? globalCommission ?? 15}% Platform Commission
            </span>
          </div>
          <p className="text-3xl font-black">₹{Number(w.adminWalletBalance || 0).toLocaleString('en-IN')}</p>
          <p className="text-[11px] font-semibold text-amber-950">
            Net Commission Earned (₹{Number(w.netCommissionRevenue || 0).toLocaleString('en-IN')}) • Admin takes ONLY {w.globalCommissionRate ?? globalCommission ?? 15}% of store total
          </p>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-xs font-bold text-slate-500">Commission Split (Gross vs Reversed)</span>
          <p className="text-2xl font-black text-emerald-600">₹{Number(w.netCommissionRevenue || 0).toLocaleString('en-IN')}</p>
          <p className="text-[11px] text-slate-500">
            Earned ₹{Number(w.totalCommissionEarned || 0).toLocaleString('en-IN')} − Reversed ₹{Number(w.totalCommissionReversed || 0).toLocaleString('en-IN')}
          </p>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-xs font-bold text-slate-500">Vendor Payables Held</span>
          <p className="text-2xl font-black text-slate-900">₹{Number(w.totalVendorPayableBalances || 0).toLocaleString('en-IN')}</p>
          <p className="text-[11px] text-slate-500">
            Paid Out ₹{Number(w.totalDisbursedToVendors || 0).toLocaleString('en-IN')} • Pending ₹{Number(w.pendingVendorWithdrawals || 0).toLocaleString('en-IN')}
          </p>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-xs font-bold text-slate-500">Total Refunded to Users</span>
          <p className="text-2xl font-black text-rose-600">₹{Number(w.totalRefundedToUsers || 0).toLocaleString('en-IN')}</p>
          <p className="text-[11px] text-slate-500">
            Online Collected: ₹{Number(w.totalOnlineCollected || 0).toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {/* Global Platform Commission Control */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs flex flex-wrap items-end justify-between gap-4">
        <div>
          <h3 className="font-heading font-black text-sm text-slate-900 flex items-center gap-2">
            <Percent className="w-4 h-4 text-amber-600" />
            Platform Commission Control (Future Orders Split)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Set commission % taken by Admin from the store bill total (Subtotal + Delivery Fee + GST). E.g. ₹1000 bill at 15% = ₹150 Admin / ₹850 Vendor. Changes sync to Vendor Panel automatically.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min="0"
            max="80"
            value={globalCommission}
            onChange={(e) => setGlobalCommission(e.target.value)}
            className="w-24 px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-900"
          />
          <span className="text-sm font-bold text-slate-600">%</span>
          <button
            onClick={() => updateCommission('all', globalCommission)}
            disabled={savingComm === 'all'}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl"
          >
            {savingComm === 'all' ? 'Applying...' : 'Apply to All Vendors'}
          </button>
        </div>
      </div>

      {/* Vendor-Wise Breakdown Table */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div>
          <h3 className="font-heading font-black text-base text-slate-900 flex items-center gap-2">
            <Store className="w-4 h-4 text-amber-600" />
            Vendor-Wise Revenue, Commission &amp; Wallet Verification
          </h3>
          <p className="text-xs text-slate-500">
            Verify each vendor&apos;s exact remaining wallet balance before approving withdrawal requests.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 text-[11px] font-bold">
                <th className="py-2.5 px-3">STORE / VENDOR</th>
                <th className="py-2.5 px-3">COMMISSION %</th>
                <th className="py-2.5 px-3">ORDERS</th>
                <th className="py-2.5 px-3">GROSS SALES</th>
                <th className="py-2.5 px-3">ADMIN SHARE</th>
                <th className="py-2.5 px-3">VENDOR CREDITED</th>
                <th className="py-2.5 px-3">REFUND DEBITS</th>
                <th className="py-2.5 px-3">WITHDRAWN</th>
                <th className="py-2.5 px-3">VERIFIED WALLET</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {vendorBreakdown.map((v) => (
                <tr key={v.vendorId} className="hover:bg-slate-50/70">
                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-900">{v.storeName}</div>
                    <div className="text-[10px] text-slate-400">{v.email}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        max="80"
                        value={vendorCommissions[v.vendorId] ?? v.commissionRate}
                        onChange={(e) => setVendorCommissions({ ...vendorCommissions, [v.vendorId]: e.target.value })}
                        className="w-14 px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold"
                      />
                      <button
                        onClick={() => updateCommission(v.vendorId, vendorCommissions[v.vendorId])}
                        disabled={savingComm === v.vendorId}
                        className="px-2 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-[10px] font-black"
                      >
                        Save
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-700">
                    {v.ordersCount} {v.cancelledOrdersCount > 0 ? <span className="text-rose-600">({v.cancelledOrdersCount} ref)</span> : ''}
                  </td>
                  <td className="py-3 px-3 font-bold text-slate-900">₹{Number(v.grossAmount || 0).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 font-bold text-emerald-700">₹{Number(v.platformCommission || 0).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 font-semibold text-slate-700">₹{Number(v.vendorCredited || 0).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 font-bold text-rose-600">-₹{Number(v.refundDebited || 0).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 font-semibold text-slate-600">-₹{Number(v.withdrawnAmount || 0).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-black">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      ₹{Number(v.availableWalletBalance || 0).toLocaleString('en-IN')}
                    </span>
                  </td>
                </tr>
              ))}
              {vendorBreakdown.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400 font-bold">
                    No vendor financial activity recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin Transactions Ledger */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <h3 className="font-heading font-black text-base text-slate-900">Admin Commission &amp; Refund Ledger</h3>
        <div className="divide-y divide-slate-100">
          {transactions.slice(0, 30).map((tx) => {
            const isCredit = tx.type === 'credit';
            return (
              <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${isCredit ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                    {isCredit ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">{tx.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {tx.subtitle} • {new Date(tx.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>
                <div className={`text-sm font-black ${isCredit ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {isCredit ? `+₹${tx.amount}` : `-₹${tx.amount}`}
                </div>
              </div>
            );
          })}
          {transactions.length === 0 && (
            <p className="py-6 text-center text-xs text-slate-400 font-bold">No transactions yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
