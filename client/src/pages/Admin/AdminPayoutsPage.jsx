import React, { useState, useEffect } from 'react';
import { Wallet, CheckCircle2, XCircle, RefreshCw, Save, Upload, ExternalLink, Bike, Store, Eye, X, QrCode, Trash2 } from 'lucide-react';
import ClearTestDataModal from '../../components/admin/ClearTestDataModal';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export default function AdminPayoutsPage() {
  const [payouts, setPayouts] = useState([]);
  const [minAmount, setMinAmount] = useState(100);
  const [deliveryMinAmount, setDeliveryMinAmount] = useState(10);
  const [userMinAmount, setUserMinAmount] = useState(10);
  const [proofUrls, setProofUrls] = useState({});
  const [adminNotes, setAdminNotes] = useState({});
  const [uploadingId, setUploadingId] = useState(null);
  const [roleFilter, setRoleFilter] = useState('all'); // 'all' | 'delivery' | 'vendor'
  const [previewModal, setPreviewModal] = useState(null); // { url, title, subtitle }
  const [clearModalOpen, setClearModalOpen] = useState(false);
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
          setMinAmount(data.limits.minAmount ?? 100);
          setDeliveryMinAmount(data.limits.deliveryMinAmount ?? 10);
          setUserMinAmount(data.limits.userMinAmount ?? 10);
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
      body: JSON.stringify({
        minAmount: Number(minAmount),
        deliveryMinAmount: Number(deliveryMinAmount),
        userMinAmount: Number(userMinAmount)
      })
    });
    const data = await res.json();
    if (data.success) {
      if (data.limits) {
        setMinAmount(data.limits.minAmount);
        setDeliveryMinAmount(data.limits.deliveryMinAmount);
        setUserMinAmount(data.limits.userMinAmount);
      }
      alert('Withdrawal limits saved permanently!');
    } else {
      alert(data?.message || 'Could not update withdrawal limits.');
    }
  };

  const handleUploadProofImage = async (payoutId, file) => {
    if (!file) return;
    setUploadingId(payoutId);
    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('folder', 'pawnear/payout-proofs');
      const res = await fetch(`${API_BASE_URL}/upload`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json().catch(() => null);
      if (data?.success && (data.url || data.imageUrl)) {
        setProofUrls((prev) => ({ ...prev, [payoutId]: data.url || data.imageUrl }));
        return;
      }
      // Fallback to compressed Data URI
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setProofUrls((prev) => ({ ...prev, [payoutId]: reader.result }));
        }
      };
      reader.readAsDataURL(file);
    } catch (_) {
      alert('Could not upload proof image.');
    } finally {
      setUploadingId(null);
    }
  };

  const handleAction = async (id, action) => {
    const res = await fetch(`${API_BASE_URL}/payouts/${id}/${action}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({
        proofReceipt: proofUrls[id] || '',
        adminNote: adminNotes[id] || (action === 'approve' ? 'Approved & Paid by Admin' : 'Rejected by Admin')
      })
    });
    const data = await res.json();
    if (data.success) fetchPayouts();
  };

  const handleDeletePayout = async (p) => {
    if (!window.confirm(`Delete payout record (₹${p.amount} - ${p.vendorName}) permanently?`)) return;
    try {
      const res = await fetch(`${API_BASE_URL}/payouts/admin/${p._id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await res.json();
      if (data.success) {
        fetchPayouts();
      } else {
        alert(data.message || 'Could not delete payout record.');
      }
    } catch (_) {
      alert('Network error while deleting payout record.');
    }
  };

  const filteredPayouts = payouts.filter((p) =>
    roleFilter === 'all' ? true : (p.ownerRole || 'vendor') === roleFilter
  );
  const deliveryPendingCount = payouts.filter((p) => p.ownerRole === 'delivery' && p.status === 'pending').length;
  const vendorPendingCount = payouts.filter((p) => (p.ownerRole || 'vendor') !== 'delivery' && p.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-lg border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FFB703]/20 text-[#FFB703] flex items-center justify-center">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading font-black text-xl sm:text-2xl">Vendor &amp; Delivery Captain Payouts</h1>
            <p className="text-xs text-slate-300">Verify Bank/UPI/QR details, upload payment proof screenshot, and approve or reject</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setClearModalOpen(true)}
            className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Testing Data
          </button>
          <button onClick={fetchPayouts} className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: 'all', label: `All Requests (${payouts.length})` },
          { key: 'delivery', label: `Captain Tip Payouts${deliveryPendingCount ? ` (${deliveryPendingCount} Pending)` : ''}` },
          { key: 'vendor', label: `Vendor Payouts${vendorPendingCount ? ` (${vendorPendingCount} Pending)` : ''}` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setRoleFilter(tab.key)}
            className={`px-4 py-2 rounded-full text-xs font-black border transition-all ${
              roleFilter === tab.key
                ? 'bg-[#FFB703] text-slate-950 border-amber-500 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Withdraw Limits */}
      <form onSubmit={handleUpdateLimits} className="bg-white rounded-2xl p-5 border border-slate-200 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Vendor Min Withdraw (₹)</label>
          <input type="number" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-sm w-36" />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Captain Min Withdraw (₹)</label>
          <input type="number" min="1" value={deliveryMinAmount} onChange={(e) => setDeliveryMinAmount(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-sm w-36" />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">User Min Withdraw (₹)</label>
          <input type="number" min="1" value={userMinAmount} onChange={(e) => setUserMinAmount(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-sm w-36" />
        </div>
        <button type="submit" className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5">
          <Save className="w-3.5 h-3.5" /> Update Limits
        </button>
      </form>

      {/* Payout Requests */}
      <div className="space-y-3">
        {filteredPayouts.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center text-slate-500 text-sm">No payout requests yet.</div>
        ) : filteredPayouts.map((p) => {
          const isDelivery = p.ownerRole === 'delivery';
          const proofVal = proofUrls[p._id] || p.proofReceipt || '';
          const hasBank = Boolean(p.bankDetails?.accountNumber || p.bankDetails?.bankName || p.bankDetails?.ifscCode);
          return (
            <div key={p._id} className="bg-white rounded-2xl p-5 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${isDelivery ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {isDelivery ? <Bike className="w-3 h-3" /> : <Store className="w-3 h-3" />}
                      {isDelivery ? 'Delivery Captain Tip' : 'Vendor Payout'}
                    </span>
                    {!!p.storeName && <span className="text-[11px] font-bold text-slate-500">• {p.storeName}</span>}
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm">{p.vendorName} ({p.vendorEmail})</h3>
                  <p className="text-xs text-slate-500">Method: {p.method?.toUpperCase()} • {new Date(p.createdAt).toLocaleString()}</p>
                  {p.verifiedWalletBalance != null && (
                    <p className={`text-xs font-black mt-1 ${p.amount > p.verifiedWalletBalance ? 'text-red-600' : 'text-emerald-700'}`}>
                      Verified Available {isDelivery ? 'Tip Wallet' : 'Vendor Wallet'}: ₹{Number(p.verifiedWalletBalance || 0).toLocaleString('en-IN')}
                      {!isDelivery && p.commissionRate != null ? ` (Commission: ${p.commissionRate}%)` : ''}
                      {p.amount > p.verifiedWalletBalance ? ' — EXCEEDS WALLET BALANCE!' : ' — Sufficient Balance ✓'}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-lg font-black text-slate-900">₹{p.amount}</span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${p.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : p.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>
                    {p.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeletePayout(p)}
                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                    title="Delete payout record"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 space-y-1.5">
                {!!p.upiId && (
                  <p className="text-xs text-slate-700">UPI ID: <strong>{p.upiId}</strong></p>
                )}
                {hasBank && (
                  <p className="text-xs text-slate-700">
                    Bank: <strong>{p.bankDetails?.bankName}</strong> • A/C: <strong>{p.bankDetails?.accountNumber}</strong> • IFSC: <strong>{p.bankDetails?.ifscCode}</strong> ({p.bankDetails?.accountHolder})
                  </p>
                )}
                {!!p.qrImage && (
                  <div className="pt-1">
                    <span className="text-[11px] font-bold text-slate-500 block mb-1.5">Uploaded QR Code:</span>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewModal({
                            url: p.qrImage,
                            title: `Scan & Pay — ₹${p.amount}`,
                            subtitle: `${p.vendorName || ''}${p.storeName ? ` • ${p.storeName}` : ''}${p.upiId ? ` • ${p.upiId}` : ''}`,
                          })
                        }
                        className="group relative inline-block rounded-xl border border-slate-200 bg-white p-1 hover:border-amber-400 hover:shadow-md transition-all cursor-pointer"
                        title="Click to enlarge QR Code"
                      >
                        <img src={p.qrImage} alt="Payout QR" className="w-28 h-28 rounded-lg object-contain bg-white" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewModal({
                            url: p.qrImage,
                            title: `Scan & Pay — ₹${p.amount}`,
                            subtitle: `${p.vendorName || ''}${p.storeName ? ` • ${p.storeName}` : ''}${p.upiId ? ` • ${p.upiId}` : ''}`,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5 text-[#FFB703]" />
                        <span>View QR (Scan &amp; Pay)</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {p.status !== 'pending' && (p.proofReceipt || p.adminNote) && (
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
                  {p.proofReceipt && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewModal({
                          url: p.proofReceipt,
                          title: 'Payment Proof Screenshot',
                          subtitle: `${p.vendorName || ''} • ₹${p.amount}`,
                        })
                      }
                      className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-xl border border-emerald-200 cursor-pointer"
                    >
                      <img src={p.proofReceipt} alt="Proof" className="w-8 h-8 rounded object-cover" />
                      <span>View Payment Proof</span>
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {!!p.adminNote && <span className="text-xs font-semibold text-slate-600">Note/UTR: {p.adminNote}</span>}
                </div>
              )}

              {p.status === 'pending' && (
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl cursor-pointer inline-flex items-center gap-1.5 border border-slate-200">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingId === p._id ? 'Uploading Proof...' : 'Upload Payment Proof Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingId === p._id}
                        onChange={(e) => handleUploadProofImage(p._id, e.target.files?.[0])}
                      />
                    </label>
                    <input
                      type="text"
                      placeholder="Proof Image URL (auto-filled on upload)"
                      value={proofVal}
                      onChange={(e) => setProofUrls({ ...proofUrls, [p._id]: e.target.value })}
                      className="flex-1 min-w-[190px] px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="UTR / Payment Reference Note"
                      value={adminNotes[p._id] || ''}
                      onChange={(e) => setAdminNotes({ ...adminNotes, [p._id]: e.target.value })}
                      className="flex-1 min-w-[170px] px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  {proofVal && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewModal({
                            url: proofVal,
                            title: 'Payment Proof Preview',
                            subtitle: `${p.vendorName || ''} • ₹${p.amount}`,
                          })
                        }
                        className="rounded-xl border border-slate-200 bg-white overflow-hidden cursor-pointer hover:border-emerald-400"
                        title="Click to enlarge proof"
                      >
                        <img src={proofVal} alt="Uploaded Proof Preview" className="w-16 h-16 object-contain bg-white" />
                      </button>
                      <span className="text-[11px] font-bold text-emerald-700">Payment Proof Ready ✓</span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button onClick={() => handleAction(p._id, 'approve')} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Mark Paid
                    </button>
                    <button onClick={() => handleAction(p._id, 'reject')} className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5">
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Large QR / Image Preview Lightbox Modal */}
      {!!previewModal?.url && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewModal(null)}
        >
          <div
            className="relative bg-white rounded-3xl p-5 max-w-md w-full shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-heading font-black text-lg text-slate-900">{previewModal.title || 'Preview'}</h3>
                {!!previewModal.subtitle && <p className="text-xs text-slate-500 mt-0.5">{previewModal.subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white border-2 border-slate-200 rounded-2xl p-3 flex items-center justify-center">
              <img
                src={previewModal.url}
                alt={previewModal.title || 'Preview'}
                className="w-full max-h-[65vh] object-contain rounded-xl bg-white"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <a
                href={previewModal.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-900 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Open in New Tab
              </a>
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <ClearTestDataModal
        open={clearModalOpen}
        onClose={() => setClearModalOpen(false)}
        defaultSelection={{ clearPayouts: true }}
        onCleared={() => fetchPayouts()}
      />
    </div>
  );
}
