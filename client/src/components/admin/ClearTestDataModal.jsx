import React, { useState } from 'react';
import { Trash2, X, AlertTriangle, ShieldCheck, CheckCircle2 } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export default function ClearTestDataModal({ open, onClose, onCleared, defaultSelection = {} }) {
  const [clearOrders, setClearOrders] = useState(Boolean(defaultSelection.clearOrders));
  const [clearPayouts, setClearPayouts] = useState(Boolean(defaultSelection.clearPayouts));
  const [clearRefunds, setClearRefunds] = useState(Boolean(defaultSelection.clearRefunds));
  const [resetUserWallets, setResetUserWallets] = useState(Boolean(defaultSelection.resetUserWallets));
  const [clearSubscriptions, setClearSubscriptions] = useState(Boolean(defaultSelection.clearSubscriptions));
  const [confirmText, setConfirmText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  if (!open) return null;

  const anySelected = clearOrders || clearPayouts || clearRefunds || resetUserWallets || clearSubscriptions;
  const canSubmit = anySelected && confirmText.trim().toUpperCase() === 'CLEAR' && !submitting;

  const getToken = () => localStorage.getItem('paw_admin_token') || localStorage.getItem('paw_token');

  const handleClear = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setStatusMsg('');
    try {
      const res = await fetch(`${API_BASE_URL}/wallets/admin/clear-test-data`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          clearOrders,
          clearPayouts,
          clearRefunds,
          resetUserWallets,
          clearSubscriptions,
          confirmText: confirmText.trim(),
        }),
      });
      const data = await res.json();
      if (!data.success) {
        alert(data.message || 'Could not clear testing data.');
        return;
      }
      const r = data.result || {};
      const parts = [];
      if (r.ordersDeleted != null) parts.push(`${r.ordersDeleted} orders`);
      if (r.orderTransactionsDeleted != null) parts.push(`${r.orderTransactionsDeleted} order wallet txns`);
      if (r.payoutsDeleted != null) parts.push(`${r.payoutsDeleted} payouts`);
      if (r.refundsDeleted != null) parts.push(`${r.refundsDeleted} refunds/withdrawals`);
      if (r.userWalletsReset != null) parts.push(`${r.userWalletsReset} user wallets reset to ₹0`);
      if (r.subscriptionsDeleted != null) parts.push(`${r.subscriptionsDeleted} subscriptions`);
      const summary = parts.length ? `Cleared: ${parts.join(', ')}.` : 'Selected testing data cleared.';
      setStatusMsg(summary);
      setConfirmText('');
      if (onCleared) await onCleared(summary);
    } catch (err) {
      alert(err.message || 'Network error while clearing testing data.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-slate-900 text-white p-5 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-heading font-black text-lg">Clear Testing Data</h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Clean test orders &amp; payment history before client handover.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-2">
            {[
              {
                key: 'orders',
                checked: clearOrders,
                set: setClearOrders,
                title: 'Orders & Revenue History',
                desc: 'Deletes test Orders, Revenue, Vendors Earnings & order Wallet Transactions.',
              },
              {
                key: 'payouts',
                checked: clearPayouts,
                set: setClearPayouts,
                title: 'Vendor & Captain Payouts History',
                desc: 'Deletes all payout / withdrawal requests & payout debit entries.',
              },
              {
                key: 'refunds',
                checked: clearRefunds,
                set: setClearRefunds,
                title: 'User Withdrawal & Refund Requests History',
                desc: 'Deletes all user refund & wallet withdrawal requests.',
              },
              {
                key: 'wallets',
                checked: resetUserWallets,
                set: setResetUserWallets,
                title: 'Reset User Wallet Balances to ₹0',
                desc: 'Optional: resets every customer wallet balance back to ₹0.',
              },
              {
                key: 'subs',
                checked: clearSubscriptions,
                set: setClearSubscriptions,
                title: 'Subscriptions Purchase History',
                desc: 'Optional: deletes vendor subscription purchase logs (plans stay safe).',
              },
            ].map((item) => (
              <label
                key={item.key}
                className={`flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${
                  item.checked
                    ? 'bg-rose-50/70 border-rose-300'
                    : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => item.set(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-rose-600 cursor-pointer"
                />
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-900">{item.title}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{item.desc}</p>
                </div>
              </label>
            ))}
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 flex items-start gap-2.5 text-[11px] text-emerald-900">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <p>
              <strong>Safe &amp; Preserved:</strong> Vendor, User &amp; Captain accounts, Products, Services, Categories,
              Banners, Breeds, Subscription Plans, Policies &amp; Settings are <strong>never deleted</strong>.
            </p>
          </div>

          {statusMsg && (
            <div className="bg-emerald-100 border border-emerald-300 rounded-xl p-3 flex items-center gap-2 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Type <span className="font-mono font-black text-rose-600">CLEAR</span> to confirm permanent deletion:
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Type CLEAR"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-black uppercase tracking-wider focus:outline-none focus:border-rose-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleClear}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{submitting ? 'Clearing...' : 'Delete Selected Data'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
