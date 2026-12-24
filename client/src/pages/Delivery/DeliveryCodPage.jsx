import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Wallet,
  RefreshCw,
  Smartphone,
  QrCode,
  Building2,
  X,
  Upload,
  Receipt,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import api from '../../services/api';

export default function DeliveryCodPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState({
    availableBalance: 0,
    withdrawableBalance: 0,
    totalTipsCredited: 0,
    withdrawnAmount: 0,
    pendingWithdrawals: 0,
    totalTipsOrdersCount: 0,
    transactions: [],
  });
  const [limits, setLimits] = useState({ minAmount: 50, maxAmount: 50000 });
  const [txFilter, setTxFilter] = useState('all'); // 'all' | 'credit' | 'debit'

  // Withdraw Modal State
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('upi'); // 'upi' | 'qr' | 'bank'
  const [upiId, setUpiId] = useState('');
  const [qrImage, setQrImage] = useState('');
  const [uploadingQr, setUploadingQr] = useState(false);
  const [accountHolder, setAccountHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [proofModalTx, setProofModalTx] = useState(null);

  const loadWallet = useCallback(async () => {
    setLoading(true);
    try {
      const tok =
        localStorage.getItem('paw_rider_token') || localStorage.getItem('paw_token');
      const res = await fetch(`${api.getBaseUrl()}/delivery/wallet`, {
        headers: tok ? { Authorization: `Bearer ${tok}` } : {},
      });
      const data = await res.json().catch(() => null);
      if (data?.success && data.wallet) {
        const w = data.wallet;
        setWallet({
          availableBalance: Number(w.availableBalance || 0),
          withdrawableBalance: Number(w.withdrawableBalance ?? w.availableBalance ?? 0),
          totalTipsCredited: Number(w.totalTipsCredited || 0),
          withdrawnAmount: Number(w.withdrawnAmount || 0),
          pendingWithdrawals: Number(w.pendingWithdrawals || 0),
          totalTipsOrdersCount: Number(w.totalTipsOrdersCount || 0),
          transactions: Array.isArray(w.transactions) ? w.transactions : [],
        });
        if (data.limits) setLimits(data.limits);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const handleQrFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    setFormError('');
    try {
      const formData = new FormData();
      formData.append('image', file);
      const tok =
        localStorage.getItem('paw_rider_token') || localStorage.getItem('paw_token');
      const res = await fetch(`${api.getBaseUrl()}/upload`, {
        method: 'POST',
        headers: tok ? { Authorization: `Bearer ${tok}` } : {},
        body: formData,
      });
      const data = await res.json().catch(() => null);
      if (data?.success && data.imageUrl) {
        setQrImage(data.imageUrl);
      } else {
        setFormError(data?.message || 'Could not upload QR code image.');
      }
    } catch {
      setFormError('Failed to upload QR code image.');
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSubmitWithdraw = async (e) => {
    e.preventDefault();
    setFormError('');

    const amt = Number(amount);
    if (!amt || amt < limits.minAmount || amt > limits.maxAmount) {
      setFormError(`Please enter an amount between ₹${limits.minAmount} and ₹${limits.maxAmount}.`);
      return;
    }
    const maxAllowed = Math.max(0, wallet.availableBalance - wallet.pendingWithdrawals);
    if (amt > maxAllowed) {
      setFormError(`Withdrawable tip balance is ₹${maxAllowed}.`);
      return;
    }

    if (method === 'upi' && !upiId.trim()) {
      setFormError('Please enter your UPI ID.');
      return;
    }
    if (method === 'qr' && !qrImage) {
      setFormError('Please upload your UPI QR Code image.');
      return;
    }
    if (
      method === 'bank' &&
      (!accountHolder.trim() || !bankName.trim() || !accountNumber.trim() || !ifscCode.trim())
    ) {
      setFormError('Please fill Account Holder Name, Bank Name, Account Number, and IFSC Code.');
      return;
    }

    setSubmitting(true);
    try {
      const tok =
        localStorage.getItem('paw_rider_token') || localStorage.getItem('paw_token');
      const res = await fetch(`${api.getBaseUrl()}/payouts/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(tok ? { Authorization: `Bearer ${tok}` } : {}),
        },
        body: JSON.stringify({
          amount: amt,
          method,
          upiId: method === 'upi' ? upiId.trim() : '',
          qrImage: method === 'qr' ? qrImage : '',
          bankDetails:
            method === 'bank'
              ? {
                  accountHolder: accountHolder.trim(),
                  bankName: bankName.trim(),
                  accountNumber: accountNumber.trim(),
                  ifscCode: ifscCode.trim().toUpperCase(),
                }
              : {},
        }),
      });
      const data = await res.json().catch(() => null);
      if (data?.success) {
        setWithdrawOpen(false);
        setAmount('');
        loadWallet();
        alert(
          'Your tip withdrawal request has been sent to Admin for approval and payment proof upload.'
        );
      } else {
        setFormError(data?.message || 'Could not submit withdrawal request.');
      }
    } catch {
      setFormError('Network error while submitting withdrawal request.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredTx = wallet.transactions.filter((t) =>
    txFilter === 'all' ? true : t.type === txFilter
  );

  return (
    <div className="max-w-2xl mx-auto space-y-4 pb-24 lg:pb-10">
      {/* Header matching Partner App DeliveryWalletScreen */}
      <div className="bg-gradient-to-b from-amber-50/90 to-white rounded-3xl border border-amber-100 px-4 py-3.5 flex items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/delivery/profile')}
            className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-900 shrink-0 hover:bg-slate-50"
            aria-label="Back to Profile"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-heading font-black text-base sm:text-lg text-slate-900 truncate">
              My Tip Wallet &amp; Payouts
            </h1>
            <p className="text-xs font-semibold text-slate-500 truncate">
              Customer tips per Order ID &amp; Admin withdrawals
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadWallet}
          className="p-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shrink-0"
          title="Refresh Wallet"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Balance Card */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-3">
        <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
          Available Tip Balance
        </p>
        <p className="text-3xl sm:text-4xl font-black text-slate-900">
          ₹{wallet.withdrawableBalance.toLocaleString('en-IN')}
        </p>
        <p className="text-xs text-slate-500 font-semibold">
          Tips Credited:{' '}
          <strong className="text-emerald-700">
            +₹{wallet.totalTipsCredited.toLocaleString('en-IN')}
          </strong>{' '}
          ({wallet.totalTipsOrdersCount} orders) • Withdrawn:{' '}
          <strong className="text-slate-700">
            -₹{wallet.withdrawnAmount.toLocaleString('en-IN')}
          </strong>
        </p>
        {wallet.pendingWithdrawals > 0 && (
          <p className="text-xs font-black text-amber-700">
            Pending Admin Approval: ₹{wallet.pendingWithdrawals.toLocaleString('en-IN')}
          </p>
        )}
        <p className="text-[11px] font-bold text-slate-400">
          Min Withdraw: ₹{limits.minAmount} • Paid by Admin via Bank / UPI / QR
        </p>

        <button
          type="button"
          onClick={() => {
            setFormError('');
            setWithdrawOpen(true);
          }}
          className="w-full py-3.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all cursor-pointer"
        >
          <Wallet className="w-4 h-4 text-[#FFB703]" />
          <span>Withdraw Tip Earnings</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { key: 'all', label: 'All' },
          { key: 'credit', label: 'Tips' },
          { key: 'debit', label: 'Withdrawals' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setTxFilter(tab.key)}
            className={`py-2 px-3 rounded-xl text-xs font-black border transition-all ${
              txFilter === tab.key
                ? 'bg-[#FFB703] border-[#FFB703] text-slate-950'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Transaction History */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h2 className="font-heading font-black text-sm sm:text-base text-slate-900">
          Tip &amp; Withdrawal History
        </h2>

        {loading && wallet.transactions.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">Loading transactions...</p>
        ) : filteredTx.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No transactions yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredTx.map((tx) => {
              const isCredit = tx.type === 'credit';
              const isPending = !isCredit && tx.status === 'pending';
              const isRejected = !isCredit && tx.status === 'rejected';
              const amountColor = isCredit
                ? 'text-emerald-700'
                : isPending
                  ? 'text-amber-700'
                  : isRejected
                    ? 'text-slate-400'
                    : 'text-rose-600';
              const amountText = isCredit
                ? `+₹${tx.amount}`
                : isPending
                  ? `₹${tx.amount} Pending`
                  : isRejected
                    ? `₹${tx.amount} Rejected`
                    : `-₹${tx.amount} Debited`;

              return (
                <div key={tx.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="font-bold text-xs sm:text-sm text-slate-900">{tx.title}</p>
                    {tx.orderCode && (
                      <span className="inline-block px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] font-black text-amber-900">
                        Order ID: #{tx.orderCode}
                      </span>
                    )}
                    <p className="text-[11px] text-slate-500">
                      {tx.createdAt
                        ? new Date(tx.createdAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })
                        : ''}
                      {tx.subtitle ? ` • ${tx.subtitle}` : ''}
                    </p>
                    {!isCredit && tx.status === 'approved' && (tx.proofReceipt || tx.adminNote) && (
                      <button
                        type="button"
                        onClick={() => setProofModalTx(tx)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-black"
                      >
                        <Receipt className="w-3 h-3" />
                        <span>View Admin Payment Proof</span>
                      </button>
                    )}
                  </div>
                  <span className={`font-black text-xs sm:text-sm shrink-0 ${amountColor}`}>
                    {amountText}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Withdraw Request Modal — Strictly shows ONLY selected payout method fields */}
      {withdrawOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-black text-base text-slate-900">
                Withdraw Tip Earnings
              </h3>
              <button
                type="button"
                onClick={() => setWithdrawOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitWithdraw} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Withdrawal Amount (₹)
                </label>
                <input
                  type="number"
                  min={limits.minAmount}
                  max={limits.maxAmount}
                  placeholder={`Min ₹${limits.minAmount} • Available ₹${wallet.withdrawableBalance}`}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Select Payout Method
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'upi', label: 'UPI ID', Icon: Smartphone },
                    { id: 'qr', label: 'QR Code', Icon: QrCode },
                    { id: 'bank', label: 'Bank Account', Icon: Building2 },
                  ].map((m) => {
                    const active = method === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMethod(m.id);
                          setFormError('');
                        }}
                        className={`py-2.5 px-2 rounded-xl border font-black text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          active
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <m.Icon className="w-3.5 h-3.5" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {method === 'upi' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">UPI ID *</label>
                  <input
                    type="text"
                    placeholder="e.g. captain@okaxis"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    required
                  />
                </div>
              )}

              {method === 'qr' && (
                <div className="space-y-2">
                  <label className="block font-bold text-slate-700">
                    Upload Payment QR Code *
                  </label>
                  <label className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer text-center">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleQrFileChange}
                      className="hidden"
                    />
                    {qrImage ? (
                      <>
                        <img
                          src={qrImage}
                          alt="Payment QR"
                          className="w-28 h-28 object-cover rounded-xl border border-slate-200"
                        />
                        <span className="font-black text-emerald-700">
                          QR Code Ready ✓ (Click to change)
                        </span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-5 h-5 text-slate-500" />
                        <span className="font-bold text-slate-700">
                          {uploadingQr ? 'Uploading...' : 'Click to upload QR Code image'}
                        </span>
                      </>
                    )}
                  </label>
                </div>
              )}

              {method === 'bank' && (
                <div className="space-y-2">
                  <label className="block font-bold text-slate-700">
                    Bank Account Details *
                  </label>
                  <input
                    type="text"
                    placeholder="Account Holder Full Name"
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    required
                  />
                  <input
                    type="text"
                    placeholder="Bank Name (e.g. SBI, HDFC)"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    required
                  />
                  <input
                    type="text"
                    placeholder="Account Number"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    required
                  />
                  <input
                    type="text"
                    placeholder="IFSC Code (e.g. SBIN0001234)"
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 uppercase focus:outline-none focus:ring-2 focus:ring-amber-400"
                    required
                  />
                </div>
              )}

              {formError && (
                <div className="flex items-center gap-1.5 text-rose-600 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || uploadingQr}
                className="w-full py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-black text-xs sm:text-sm cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Send Withdrawal Request to Admin'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Admin Payment Proof Modal */}
      {proofModalTx && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-black text-base text-slate-900">
                Admin Payment Proof
              </h3>
              <button
                type="button"
                onClick={() => setProofModalTx(null)}
                className="p-1.5 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-2 text-emerald-700 font-black text-sm">
              <CheckCircle2 className="w-4 h-4" />
              <span>Paid Amount: ₹{proofModalTx.amount}</span>
            </div>
            {proofModalTx.adminNote && (
              <p className="text-xs font-bold text-slate-700">Note: {proofModalTx.adminNote}</p>
            )}
            {proofModalTx.proofReceipt && (
              <img
                src={proofModalTx.proofReceipt}
                alt="Admin Proof"
                className="w-full max-h-72 object-contain rounded-2xl border border-slate-200 bg-slate-50"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
