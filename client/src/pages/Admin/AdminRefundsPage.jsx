import React, { useState, useEffect } from 'react';
import { RotateCcw, CheckCircle2, XCircle, RefreshCw, Eye, X, QrCode, Building2, Smartphone, Upload, ExternalLink, Trash2 } from 'lucide-react';
import ClearTestDataModal from '../../components/admin/ClearTestDataModal';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export default function AdminRefundsPage() {
  const [refunds, setRefunds] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all' | 'pending_admin' | 'completed'
  const [proofInputs, setProofInputs] = useState({});
  const [noteInputs, setNoteInputs] = useState({});
  const [uploadingId, setUploadingId] = useState(null);
  const [previewImg, setPreviewImg] = useState(null); // { url, title, subtitle } or string
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const getToken = () => localStorage.getItem('paw_admin_token') || localStorage.getItem('paw_token');

  const fetchRefunds = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/refunds/admin`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.refunds)) {
        setRefunds(data.refunds);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRefunds();
  }, []);

  const handleUploadRefundProof = async (id, file) => {
    if (!file) return;
    setUploadingId(id);
    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('folder', 'pawnear/user-refund-proofs');
      const res = await fetch(`${API_BASE_URL}/upload`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json().catch(() => null);
      if (data?.success && (data.url || data.imageUrl)) {
        setProofInputs((prev) => ({ ...prev, [id]: data.url || data.imageUrl }));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setProofInputs((prev) => ({ ...prev, [id]: reader.result }));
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
    const res = await fetch(`${API_BASE_URL}/refunds/admin/${id}/${action}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`,
      },
      body: JSON.stringify({
        adminRefundProof: proofInputs[id] || '',
        adminNote: noteInputs[id] || '',
      }),
    });
    const data = await res.json();
    if (data.success) {
      fetchRefunds();
    } else {
      alert(data.message || 'Action failed');
    }
  };

  const handleDeleteRefund = async (r) => {
    if (!window.confirm(`Delete request #${r.orderCode} (₹${r.refundAmount}) permanently?`)) return;
    try {
      const res = await fetch(`${API_BASE_URL}/refunds/admin/${r._id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await res.json();
      if (data.success) {
        fetchRefunds();
      } else {
        alert(data.message || 'Could not delete record.');
      }
    } catch (_) {
      alert('Network error while deleting record.');
    }
  };

  const filtered = refunds.filter((r) => {
    if (filter === 'pending_admin') return r.status === 'pending_admin';
    if (filter === 'completed') return r.status === 'approved_refunded' || r.status === 'refunded_to_wallet';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-lg border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FFB703]/20 text-[#FFB703] flex items-center justify-center">
            <RotateCcw className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading font-black text-xl sm:text-2xl">User Withdrawal &amp; Refund Requests</h1>
            <p className="text-xs text-slate-300">
              Verify User Wallet Withdrawals, Order ID, Payment Proof &amp; UPI/Bank/QR details, then approve or reject
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            onClick={() => setClearModalOpen(true)}
            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Testing Data
          </button>
          <button
            onClick={fetchRefunds}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: `All (${refunds.length})` },
          { key: 'pending_admin', label: `Pending Approval (${refunds.filter((r) => r.status === 'pending_admin').length})` },
          { key: 'completed', label: `Refunded (${refunds.filter((r) => ['approved_refunded', 'refunded_to_wallet'].includes(r.status)).length})` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setFilter(t.key)}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
              filter === t.key
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 text-center text-slate-400 font-bold border border-slate-200 text-sm">
            No refund requests found in this view.
          </div>
        ) : (
          filtered.map((r) => {
            const isPending = r.status === 'pending_admin';
            const isDone = r.status === 'approved_refunded' || r.status === 'refunded_to_wallet';
            return (
              <div key={r._id} className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-black text-slate-900">#{r.orderCode}</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        isDone ? 'bg-emerald-100 text-emerald-800' : r.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-900'
                      }`}>
                        {r.status === 'refunded_to_wallet'
                          ? 'Refunded to Wallet'
                          : r.status === 'approved_refunded'
                          ? 'Refunded to Account'
                          : r.status === 'rejected'
                          ? 'Rejected'
                          : 'Pending Admin'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                        {r.requestType === 'wallet_withdraw' ? 'WALLET WITHDRAWAL' : `ORDER REFUND (${r.refundMode})`} • {r.payoutMethod?.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Customer: <strong className="text-slate-800">{r.customerName}</strong> ({r.customerPhone || r.customerEmail}) • Store: <strong>{r.vendorName}</strong>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Confirmed Order ID: <strong>{r.enteredOrderCode}</strong> • Requested {new Date(r.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-start gap-2">
                    <div className="text-right">
                      <div className="text-2xl font-black text-slate-900">₹{Number(r.refundAmount || 0).toLocaleString('en-IN')}</div>
                      <div className="text-[11px] text-slate-500">
                        Vendor Debit: ₹{r.vendorShareAmount || 0} + Admin Comm: ₹{r.adminCommissionAmount || 0}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRefund(r)}
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                      title="Delete record"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Items & Reason */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-50 rounded-2xl p-3.5 space-y-2">
                    <div className="text-[11px] font-black text-slate-500 uppercase">Order Items &amp; Payment Proof</div>
                    {(r.itemsSummary || []).map((it, idx) => (
                      <div key={idx} className="flex justify-between text-xs text-slate-800">
                        <span>• {it.quantity}x {it.title}</span>
                        <span className="font-bold">₹{Number(it.price || 0) * Number(it.quantity || 1)}</span>
                      </div>
                    ))}
                    {!!r.reason && (
                      <p className="text-xs text-slate-600 pt-1 border-t border-slate-200">
                        <strong>Reason:</strong> {r.reason}
                      </p>
                    )}
                    {!!r.paymentProofRef && (
                      <p className="text-xs text-slate-700">
                        <strong>Payment ID / UTR:</strong> <span className="font-mono">{r.paymentProofRef}</span>
                      </p>
                    )}
                    {!!r.paymentProofImage && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewImg({
                              url: r.paymentProofImage,
                              title: 'Payment Screenshot Proof',
                              subtitle: `Order #${r.orderCode} • ${r.customerName || ''}`,
                            })
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> View Payment Screenshot Proof
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-3.5 space-y-2">
                    <div className="text-[11px] font-black text-amber-900 uppercase">Customer Refund Payout Target</div>
                    {r.refundMode === 'wallet' && (
                      <p className="text-xs font-bold text-emerald-700">
                        Instant 100% credit completed directly into customer&apos;s Paws Near Wallet.
                      </p>
                    )}
                    {r.refundMode === 'account' && r.payoutMethod === 'upi' && (
                      <div className="flex items-center gap-2 text-xs text-slate-800">
                        <Smartphone className="w-4 h-4 text-amber-700" />
                        <span>UPI ID: <strong className="font-mono text-sm">{r.upiId}</strong></span>
                      </div>
                    )}
                    {r.refundMode === 'account' && r.payoutMethod === 'bank' && (
                      <div className="text-xs text-slate-800 space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-slate-900">
                          <Building2 className="w-4 h-4 text-amber-700" />
                          <span>Bank Transfer Details</span>
                        </div>
                        <p>Holder: <strong>{r.bankDetails?.accountHolder}</strong></p>
                        <p>Bank: <strong>{r.bankDetails?.bankName}</strong></p>
                        <p>Account No: <strong className="font-mono">{r.bankDetails?.accountNumber}</strong></p>
                        <p>IFSC: <strong className="font-mono">{r.bankDetails?.ifscCode}</strong></p>
                      </div>
                    )}
                    {r.refundMode === 'account' && r.payoutMethod === 'qr' && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <QrCode className="w-4 h-4 text-amber-700" />
                          <span>Uploaded Payment QR Code</span>
                        </div>
                        {!!r.qrImage && (
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewImg({
                                  url: r.qrImage,
                                  title: `Scan & Pay — ₹${Number(r.refundAmount || 0).toLocaleString('en-IN')}`,
                                  subtitle: `Order #${r.orderCode} • ${r.customerName || ''}`,
                                })
                              }
                              className="rounded-xl border border-amber-300 bg-white p-1 hover:border-amber-500 hover:shadow-md transition-all cursor-pointer"
                              title="Click to enlarge QR Code"
                            >
                              <img src={r.qrImage} alt="Refund QR" className="w-28 h-28 rounded-lg object-contain bg-white" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewImg({
                                  url: r.qrImage,
                                  title: `Scan & Pay — ₹${Number(r.refundAmount || 0).toLocaleString('en-IN')}`,
                                  subtitle: `Order #${r.orderCode} • ${r.customerName || ''}`,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5 text-[#FFB703]" />
                              <span>View QR (Scan &amp; Pay)</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {isPending ? (
                  <div className="space-y-2.5 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl cursor-pointer inline-flex items-center gap-1.5 border border-slate-200">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingId === r._id ? 'Uploading Proof...' : 'Upload Payment Screenshot'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={uploadingId === r._id}
                          onChange={(e) => handleUploadRefundProof(r._id, e.target.files?.[0])}
                        />
                      </label>
                      <input
                        type="text"
                        placeholder="Proof Image URL / UTR Reference"
                        value={proofInputs[r._id] || ''}
                        onChange={(e) => setProofInputs({ ...proofInputs, [r._id]: e.target.value })}
                        className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Admin note / UTR (optional)"
                        value={noteInputs[r._id] || ''}
                        onChange={(e) => setNoteInputs({ ...noteInputs, [r._id]: e.target.value })}
                        className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    {!!proofInputs[r._id] && (proofInputs[r._id].startsWith('http') || proofInputs[r._id].startsWith('data:')) && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewImg({
                              url: proofInputs[r._id],
                              title: 'Payment Screenshot Preview',
                              subtitle: `Order #${r.orderCode}`,
                            })
                          }
                          className="rounded-xl border border-slate-200 bg-white overflow-hidden cursor-pointer hover:border-emerald-400"
                          title="Click to enlarge screenshot"
                        >
                          <img src={proofInputs[r._id]} alt="Proof Preview" className="w-16 h-16 object-contain bg-white" />
                        </button>
                        <span className="text-[11px] font-bold text-emerald-700">Payment Screenshot Ready ✓</span>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleAction(r._id, 'approve')}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Mark Refunded
                      </button>
                      <button
                        onClick={() => handleAction(r._id, 'reject')}
                        className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-600 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <strong>Settlement Ref / Proof:</strong>
                      {r.adminRefundProof && (r.adminRefundProof.startsWith('http') || r.adminRefundProof.startsWith('data:')) ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewImg({
                              url: r.adminRefundProof,
                              title: 'Settlement Proof Screenshot',
                              subtitle: `Order #${r.orderCode} • ${r.customerName || ''}`,
                            })
                          }
                          className="inline-flex items-center gap-1 text-emerald-700 font-bold hover:underline cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> View Uploaded Proof Screenshot
                        </button>
                      ) : (
                        <span>{r.adminRefundProof || '-'}</span>
                      )}
                    </div>
                    <span><strong>Note:</strong> {r.adminNote || '-'}</span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Image / QR Preview Lightbox */}
      {!!previewImg && (() => {
        const modalUrl = typeof previewImg === 'string' ? previewImg : previewImg.url;
        const modalTitle = typeof previewImg === 'string' ? 'Preview' : (previewImg.title || 'Preview');
        const modalSubtitle = typeof previewImg === 'string' ? '' : (previewImg.subtitle || '');
        if (!modalUrl) return null;
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setPreviewImg(null)}
          >
            <div
              className="relative bg-white rounded-3xl p-5 max-w-md w-full shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-heading font-black text-lg text-slate-900">{modalTitle}</h3>
                  {!!modalSubtitle && <p className="text-xs text-slate-500 mt-0.5">{modalSubtitle}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewImg(null)}
                  className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="bg-white border-2 border-slate-200 rounded-2xl p-3 flex items-center justify-center">
                <img src={modalUrl} alt={modalTitle} className="w-full max-h-[65vh] object-contain rounded-xl bg-white" />
              </div>
              <div className="flex items-center justify-between gap-2">
                <a
                  href={modalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-900 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open in New Tab
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewImg(null)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <ClearTestDataModal
        open={clearModalOpen}
        onClose={() => setClearModalOpen(false)}
        defaultSelection={{ clearRefunds: true }}
        onCleared={() => fetchRefunds()}
      />
    </div>
  );
}
