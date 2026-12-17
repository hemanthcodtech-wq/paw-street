import React, { useState, useEffect } from 'react';
import { Wallet, CheckCircle2, XCircle, RefreshCw, Save } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export default function AdminPayoutsPage() {
  const [payouts, setPayouts] = useState([]);
  const [minAmount, setMinAmount] = useState(100);
  const [maxAmount, setMaxAmount] = useState(50000);
  const [proofUrls, setProofUrls] = useState({});
  const [loading, setLoading] = useState(true);

  const getToken = () => localStorage.getItem('paw_admin_token') || localStorage.getItem('paw_token');

  const fetchPayouts = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/payouts/admin`, {
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data.success) {
        setPayouts(data.payouts || []);
        if (data.limits) {
          setMinAmount(data.limits.minAmount);
          setMaxAmount(data.limits.maxAmount);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayouts();
  }, []);

  const handleUpdateLimits = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API_BASE_URL}/payouts/limits`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ minAmount: Number(minAmount), maxAmount: Number(maxAmount) })
    });
    const data = await res.json();
    if (data.success) alert('Withdrawal limits updated!');
  };

  const handleAction = async (id, action) => {
    const res = await fetch(`${API_BASE_URL}/payouts/${id}/${action}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ proofReceipt: proofUrls[id] || '' })
    });
    const data = await res.json();
    if (data.success) fetchPayouts();
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-lg border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FFB703]/20 text-[#FFB703] flex items-center justify-center">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading font-black text-xl sm:text-2xl">Vendor Payout Requests</h1>
            <p className="text-xs text-slate-300">Verify QR/UPI/Bank details, upload proof receipt, and approve or reject</p>
          </div>
        </div>
        <button onClick={fetchPayouts} className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* Withdraw Limits */}
      <form onSubmit={handleUpdateLimits} className="bg-white rounded-2xl p-5 border border-slate-200 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Min Withdraw (₹)</label>
          <input type="number" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-sm w-36" />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Max Withdraw (₹)</label>
          <input type="number" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-sm w-40" />
        </div>
        <button type="submit" className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5">
          <Save className="w-3.5 h-3.5" /> Update Limits
        </button>
      </form>

      {/* Payout Requests */}
      <div className="space-y-3">
        {payouts.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center text-slate-500 text-sm">No payout requests yet.</div>
        ) : payouts.map((p) => (
          <div key={p._id} className="bg-white rounded-2xl p-5 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">{p.vendorName} ({p.vendorEmail})</h3>
                <p className="text-xs text-slate-500">Method: {p.method?.toUpperCase()} • {new Date(p.createdAt).toLocaleString()}</p>
                {p.verifiedWalletBalance != null && (
                  <p className={`text-xs font-black mt-1 ${p.amount > p.verifiedWalletBalance ? 'text-red-600' : 'text-emerald-700'}`}>
                    Verified Available Vendor Wallet: ₹{Number(p.verifiedWalletBalance || 0).toLocaleString('en-IN')}
                    {p.commissionRate != null ? ` (Commission: ${p.commissionRate}%)` : ''}
                    {p.amount > p.verifiedWalletBalance ? ' — EXCEEDS WALLET BALANCE!' : ' — Sufficient Balance ✓'}
                  </p>
                )}
              </div>
              <div className="text-right">
                <span className="text-lg font-black text-slate-900">₹{p.amount}</span>
                <span className={`ml-2 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${p.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : p.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>
                  {p.status}
                </span>
              </div>
            </div>

            {p.method === 'upi' && <p className="text-xs text-slate-700">UPI ID: <strong>{p.upiId}</strong></p>}
            {p.method === 'bank' && (
              <p className="text-xs text-slate-700">
                Bank: <strong>{p.bankDetails?.bankName}</strong> • A/C: <strong>{p.bankDetails?.accountNumber}</strong> • IFSC: <strong>{p.bankDetails?.ifscCode}</strong> ({p.bankDetails?.accountHolder})
              </p>
            )}
            {p.method === 'qr' && p.qrImage && (
              <img src={p.qrImage} alt="Vendor QR" className="w-28 h-28 rounded-xl border border-slate-200 object-cover" />
            )}

            {p.status === 'pending' && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  placeholder="Proof Receipt URL / UTR Reference"
                  value={proofUrls[p._id] || ''}
                  onChange={(e) => setProofUrls({ ...proofUrls, [p._id]: e.target.value })}
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <button onClick={() => handleAction(p._id, 'approve')} className="px-3.5 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                </button>
                <button onClick={() => handleAction(p._id, 'reject')} className="px-3.5 py-2 bg-red-600 text-white text-xs font-bold rounded-xl flex items-center gap-1">
                  <XCircle className="w-3.5 h-3.5" /> Reject
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
