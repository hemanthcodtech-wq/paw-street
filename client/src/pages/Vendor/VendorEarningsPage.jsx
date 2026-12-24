import React, { useState, useEffect, useCallback } from 'react';
import { Wallet, RefreshCw, Upload, X, Eye, ExternalLink, QrCode, Building2, Smartphone } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export default function VendorEarningsPage() {
  const [walletSummary, setWalletSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [limits, setLimits] = useState({ minAmount: 100 });
  const [loading, setLoading] = useState(true);

  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [method, setMethod] = useState('upi'); // 'upi' | 'qr' | 'bank'
  const [amount, setAmount] = useState('');
  const [upiId, setUpiId] = useState('');
  const [qrImage, setQrImage] = useState('');
  const [uploadingQr, setUploadingQr] = useState(false);
  const [accountHolder, setAccountHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [proofPreviewUrl, setProofPreviewUrl] = useState('');

  const getToken = () => localStorage.getItem('paw_vendor_token') || localStorage.getItem('paw_token');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const token = getToken();
      const [limRes, walletRes] = await Promise.all([
        fetch(`${API_BASE_URL}/payouts/limits`).catch(() => null),
        token
          ? fetch(`${API_BASE_URL}/wallets/vendor`, {
              headers: { Authorization: `Bearer ${token}` },
            }).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (limRes) {
        const lData = await limRes.json().catch(() => null);
        if (lData?.success && lData.limits) setLimits(lData.limits);
      }
      if (walletRes) {
        const wData = await walletRes.json().catch(() => null);
        if (wData?.success) {
          setWalletSummary(wData);
          setTransactions(Array.isArray(wData.transactions) ? wData.transactions : []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const onVis = () => {
      if (document.visibilityState === 'visible') fetchData();
    };
    window.addEventListener('focus', fetchData);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('focus', fetchData);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [fetchData]);

  const walletBalance = Number(walletSummary?.availableBalance || 0);
  const isNegativeBalance = walletBalance < 0;
  const minWithdraw = Number(limits?.minAmount ?? 100);

  const handleUploadQr = async (file) => {
    if (!file) return;
    setUploadingQr(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('folder', 'pawnear/vendor-payout-qr');
      const res = await fetch(`${API_BASE_URL}/upload`, { method: 'POST', body: formData });
      const data = await res.json().catch(() => null);
      if (data?.success && (data.url || data.imageUrl)) {
        setQrImage(data.url || data.imageUrl);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') setQrImage(reader.result);
      };
      reader.readAsDataURL(file);
    } catch (_) {
      alert('Could not upload QR code image.');
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSubmitWithdraw = async (e) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!amt || amt < minWithdraw) {
      alert(`Minimum withdrawal amount is ₹${minWithdraw}.`);
      return;
    }
    if (amt > walletBalance) {
      alert('Withdrawal amount exceeds your available wallet balance.');
      return;
    }
    if (method === 'upi' && !upiId.trim()) {
      alert('Please enter your UPI ID.');
      return;
    }
    if (method === 'qr' && !qrImage) {
      alert('Please upload your UPI QR code image.');
      return;
    }
    if (method === 'bank' && (!accountHolder.trim() || !bankName.trim() || !accountNumber.trim() || !ifscCode.trim())) {
      alert('Please fill all bank account details.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/payouts/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          amount: amt,
          method,
          upiId: upiId.trim(),
          qrImage,
          bankDetails: {
            accountHolder: accountHolder.trim(),
            bankName: bankName.trim(),
            accountNumber: accountNumber.trim(),
            ifscCode: ifscCode.trim().toUpperCase(),
          },
        }),
      });
      const data = await res.json();
      if (data?.success) {
        setWithdrawOpen(false);
        setAmount('');
        await fetchData();
        alert('Withdrawal request submitted! Wallet balance will be deducted once Admin approves.');
      } else {
        alert(data?.message || 'Could not submit withdrawal request.');
      }
    } catch (_) {
      alert('Network error while submitting withdrawal request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-6 shadow-lg border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#FFB703]/20 text-[#FFB703] flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading font-black text-xl sm:text-2xl">Wallet &amp; Payouts</h1>
            <p className="text-xs text-slate-300 mt-0.5">
              Real-time earnings, commission breakdown &amp; withdrawal requests
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchData}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Balance Card */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-black">
              {walletSummary?.commissionRate ?? 15}% Platform Commission
            </span>
            <p className="text-xs font-extrabold text-slate-400 uppercase tracking-wider pt-1">
              Available Wallet Balance
            </p>
            <p className={`text-3xl sm:text-4xl font-black ${isNegativeBalance ? 'text-rose-600' : 'text-slate-900'}`}>
              {isNegativeBalance ? `-₹${Math.abs(walletBalance).toLocaleString('en-IN')}` : `₹${walletBalance.toLocaleString('en-IN')}`}
            </p>
            {isNegativeBalance && (
              <p className="text-[11px] font-black text-rose-600">
                COD commission due to Admin — will auto-adjust from future online orders
              </p>
            )}
            <p className="text-xs text-slate-500">
              Net Credited: <strong className="text-emerald-700">₹{Number(walletSummary?.netCredited || 0).toLocaleString('en-IN')}</strong>
              {Number(walletSummary?.codCommissionDebited || 0) > 0 && (
                <>
                  {' • '}COD Comm: <strong className="text-amber-700">-₹{Number(walletSummary.codCommissionDebited).toLocaleString('en-IN')}</strong>
                </>
              )}
              {' • '}Refund Debits: <strong className="text-rose-600">-₹{Number(walletSummary?.refundDebited || 0).toLocaleString('en-IN')}</strong>
              {' • '}Withdrawn: <strong className="text-slate-700">-₹{Number(walletSummary?.withdrawnAmount || 0).toLocaleString('en-IN')}</strong>
            </p>
            <p className="text-[11px] font-bold text-slate-500">Min Withdraw: ₹{minWithdraw}</p>
          </div>

          <button
            type="button"
            disabled={isNegativeBalance}
            onClick={() => setWithdrawOpen(true)}
            className="px-5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed text-white font-black text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
          >
            <Wallet className="w-4 h-4 text-[#FFB703]" />
            <span>{isNegativeBalance ? 'Balance Due' : 'Withdraw Funds'}</span>
          </button>
        </div>
      </div>

      {/* Transaction History */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-3">
        <h2 className="font-heading font-black text-base text-slate-900">Transaction History</h2>
        {loading && transactions.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">Loading transactions...</p>
        ) : transactions.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">No transactions yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {transactions.map((tx) => {
              const isCredit = tx.type === 'credit';
              const isRefund = tx.category === 'refund_debit';
              const isPendingWithdraw = tx.category === 'withdrawal_debit' && tx.status === 'pending';
              const isRejectedWithdraw = tx.category === 'withdrawal_debit' && tx.status === 'rejected';
              const amountColor = isCredit
                ? 'text-emerald-700'
                : isPendingWithdraw
                ? 'text-amber-600'
                : isRejectedWithdraw
                ? 'text-slate-500'
                : 'text-rose-600';
              const amountText = isCredit
                ? `+₹${tx.amount}`
                : isRefund
                ? `-₹${tx.amount} Refunded`
                : isPendingWithdraw
                ? `₹${tx.amount} Pending`
                : isRejectedWithdraw
                ? `₹${tx.amount} Not Debited`
                : `-₹${tx.amount} Debited`;

              return (
                <div key={tx.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-900">{tx.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {tx.createdAt ? new Date(tx.createdAt).toLocaleString('en-IN') : ''}
                      {tx.subtitle ? ` • ${tx.subtitle}` : ''}
                    </p>
                    {!!tx.proofReceipt && (
                      <button
                        type="button"
                        onClick={() => setProofPreviewUrl(tx.proofReceipt)}
                        className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold hover:bg-emerald-100 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Payment Proof</span>
                      </button>
                    )}
                  </div>
                  <span className={`text-xs sm:text-sm font-black shrink-0 ${amountColor}`}>
                    {amountText}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Withdraw Modal */}
      {withdrawOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          onClick={() => setWithdrawOpen(false)}
        >
          <form
            onSubmit={handleSubmitWithdraw}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-heading font-black text-lg text-slate-900">Withdraw Funds</h3>
              <button type="button" onClick={() => setWithdrawOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Amount (₹) • Min ₹{minWithdraw}</label>
                <input
                  type="number"
                  min={minWithdraw}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={`Available: ₹${walletBalance}`}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Payout Method</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'upi', label: 'UPI ID', Icon: Smartphone },
                    { id: 'qr', label: 'QR Code', Icon: QrCode },
                    { id: 'bank', label: 'Bank', Icon: Building2 },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMethod(m.id)}
                      className={`py-2.5 rounded-xl border font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        method === m.id
                          ? 'bg-amber-50 border-amber-500 text-slate-950'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <m.Icon className="w-3.5 h-3.5" />
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {method === 'upi' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">UPI ID *</label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="e.g. storename@upi"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm"
                  />
                </div>
              )}

              {method === 'qr' && (
                <div className="space-y-2">
                  <label className="block font-bold text-slate-700">Upload Payment QR Code *</label>
                  <label className="border-2 border-dashed border-amber-400 rounded-2xl p-4 flex flex-col items-center justify-center gap-2 cursor-pointer bg-amber-50/40">
                    {qrImage ? (
                      <img src={qrImage} alt="QR Preview" className="w-36 h-36 object-contain rounded-xl bg-white" />
                    ) : (
                      <>
                        <Upload className="w-6 h-6 text-amber-600" />
                        <span className="font-bold text-slate-700">{uploadingQr ? 'Uploading...' : 'Click to upload QR Code image'}</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingQr}
                      onChange={(e) => handleUploadQr(e.target.files?.[0])}
                    />
                  </label>
                </div>
              )}

              {method === 'bank' && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value)}
                    placeholder="Account Holder Name *"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm"
                  />
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Bank Name *"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm"
                  />
                  <input
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="Account Number *"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm"
                  />
                  <input
                    type="text"
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value)}
                    placeholder="IFSC Code *"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm uppercase"
                  />
                </div>
              )}

              <p className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-[11px] font-bold text-emerald-800">
                Wallet balance will NOT be deducted until Admin approves and transfers funds.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-sm cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Withdrawal Request'}
            </button>
          </form>
        </div>
      )}

      {/* Payment Proof Preview Lightbox */}
      {!!proofPreviewUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
          onClick={() => setProofPreviewUrl('')}
        >
          <div
            className="bg-white rounded-3xl p-5 max-w-md w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-black text-base text-slate-900">Payment Proof</h3>
              <button
                type="button"
                onClick={() => setProofPreviewUrl('')}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={proofPreviewUrl}
              alt="Payment Proof"
              className="w-full max-h-[65vh] object-contain rounded-xl bg-slate-50 border border-slate-200"
            />
            <div className="flex items-center justify-between">
              <a
                href={proofPreviewUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Open in New Tab
              </a>
              <button
                type="button"
                onClick={() => setProofPreviewUrl('')}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
