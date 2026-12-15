import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, ShieldCheck, RotateCcw, Mail, RefreshCw } from 'lucide-react';
import { api } from '../../services/api';

const PAGE_META = {
  terms: {
    title: 'Terms & Conditions',
    subtitle: 'Customer terms governing PAWS NEAR products, instant delivery, veterinary, grooming, boarding, and pet van services.',
    audience: 'Customer Policy',
    Icon: FileText,
    badgeBg: 'bg-amber-100 text-amber-900 border-amber-200'
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'How PAWS NEAR collects, protects, and uses your personal, pet, location, and order data.',
    audience: 'Customer Policy',
    Icon: ShieldCheck,
    badgeBg: 'bg-emerald-100 text-emerald-900 border-emerald-200'
  },
  refund: {
    title: 'Customer Refund Policy',
    subtitle: 'Eligibility and email verification process for Pet Store orders, Vet Clinic, Pet Grooming, Pet Boarding & Mobile Pet Van refunds.',
    audience: 'Customer Refund Policy',
    Icon: RotateCcw,
    badgeBg: 'bg-sky-100 text-sky-900 border-sky-200'
  },
  vendor_terms: {
    title: 'Vendor Terms & Conditions',
    subtitle: 'Terms for partner pet stores, clinics, groomers, and boarding centers listed on PAWS NEAR.',
    audience: 'Vendor Partner Policy',
    Icon: FileText,
    badgeBg: 'bg-indigo-100 text-indigo-900 border-indigo-200'
  },
  vendor_privacy: {
    title: 'Vendor Privacy Policy',
    subtitle: 'How PAWS NEAR safeguards vendor store profiles, KYC documents, bank details, and customer fulfillment data.',
    audience: 'Vendor Partner Policy',
    Icon: ShieldCheck,
    badgeBg: 'bg-purple-100 text-purple-900 border-purple-200'
  },
  vendor_refund: {
    title: 'Vendor Refund Policy',
    subtitle: 'Refund & dispute guidelines for vendor subscription plans (Pets for Sale), duplicate charges, and order adjustments.',
    audience: 'Vendor Refund Policy',
    Icon: RotateCcw,
    badgeBg: 'bg-rose-100 text-rose-900 border-rose-200'
  }
};

const POLICY_TABS = [
  { type: 'terms', label: 'Terms & Conditions', to: '/terms' },
  { type: 'privacy', label: 'Privacy Policy', to: '/privacy' },
  { type: 'refund', label: 'Refund Policy', to: '/refund-policy' },
  { type: 'vendor_terms', label: 'Vendor Terms', to: '/vendor-terms' },
  { type: 'vendor_privacy', label: 'Vendor Privacy', to: '/vendor-privacy' },
  { type: 'vendor_refund', label: 'Vendor Refund Policy', to: '/vendor-refund-policy' }
];

export default function LegalPage({ type = 'terms' }) {
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const meta = PAGE_META[type] || PAGE_META.terms;
  const Icon = meta.Icon;
  const isRefundPage = type === 'refund' || type === 'vendor_refund';

  const loadDoc = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${api.getBaseUrl()}/legal/${type}?t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();
      if (data?.success && Array.isArray(data.points)) {
        setPoints(data.points);
      } else {
        setError('Could not load policy document.');
      }
    } catch {
      setError('Failed to connect to server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDoc();
  }, [type]);

  return (
    <div className="max-w-5xl mx-auto pb-14 space-y-6">
      {/* Quick Policy Switcher */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-2xs">
        {POLICY_TABS.map((tab) => {
          const active = tab.type === type;
          return (
            <Link
              key={tab.type}
              to={tab.to}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors ${
                active
                  ? 'bg-[#0F172A] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-amber-50 hover:text-amber-900'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {/* Header Card */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black border ${meta.badgeBg}`}>
            <Icon className="w-3.5 h-3.5" />
            <span>{meta.audience}</span>
          </span>
          <h1 className="font-heading font-black text-2xl sm:text-3xl text-slate-900">{meta.title}</h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">{meta.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={loadDoc}
          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-amber-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-center shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Support Email Callout for Refund Policy Pages */}
      {isRefundPage && (
        <div className="bg-amber-50 border border-amber-200 rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-heading font-black text-slate-900 text-base">
              Need a Refund? Email support@pawsnear.com
            </h2>
            <p className="text-xs text-slate-700 leading-relaxed max-w-2xl">
              To request a refund for any PAWS NEAR order, service booking, or vendor subscription, please write to{' '}
              <strong>support@pawsnear.com</strong> with your Order/Booking ID and details. Once our team reviews and confirms your request is valid, your refund will be processed to your original payment method within 5–7 business days.
            </p>
          </div>
          <a
            href={`mailto:support@pawsnear.com?subject=${encodeURIComponent(`PAWS NEAR ${meta.title} Request`)}`}
            className="px-5 py-3 rounded-2xl bg-[#0F172A] hover:bg-slate-800 text-white font-black text-xs inline-flex items-center gap-2 shrink-0 self-start sm:self-center"
          >
            <Mail className="w-4 h-4 text-[#FFB703]" />
            <span>Email support@pawsnear.com</span>
          </a>
        </div>
      )}

      {/* Content Points (Live Synced with Admin Panel & Apps) */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-2xl border border-slate-200 p-5 animate-pulse space-y-2">
              <div className="h-4 bg-slate-100 rounded w-1/3" />
              <div className="h-3 bg-slate-100 rounded w-full" />
              <div className="h-3 bg-slate-100 rounded w-4/5" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm font-bold text-rose-700">{error}</p>
          <button onClick={loadDoc} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold">
            Try Again
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {points.map((pt, idx) => (
            <div key={pt._id || idx} className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-1.5">
              <h3 className="font-heading font-black text-slate-900 text-sm sm:text-base">{pt.title}</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">{pt.description}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
