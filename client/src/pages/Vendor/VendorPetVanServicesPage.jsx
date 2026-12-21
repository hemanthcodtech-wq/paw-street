import React, { useEffect, useState } from 'react';
import { Truck, CheckCircle2, Save, Plus, X, Clock } from 'lucide-react';
import api from '../../services/api';

const DEFAULT_CATEGORIES = ['Baths', 'Trims', 'Add-Ons', 'Grooming Packages', 'Body Oiling'];

export default function VendorPetVanServicesPage() {
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [rows, setRows] = useState([]);
  const [customRequests, setCustomRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [submittingCustom, setSubmittingCustom] = useState(false);
  const [customForm, setCustomForm] = useState({
    name: '',
    category: 'Baths',
    description: '',
    pricingType: 'breed_tiers',
    small: '',
    medium: '',
    large: '',
    extraLarge: '',
    flat: '',
  });

  useEffect(() => {
    (async () => {
      try {
        const res = await api.request('/van-services/vendor/my-services');
        if (res?.success) {
          if (Array.isArray(res.categories) && res.categories.length > 0) {
            setCategories(res.categories);
          }
          const savedMap = new Map(
            (res.vendorServices || []).map((v) => [v.subServiceId || v.name, v])
          );
          const masterIds = new Set();
          const merged = (res.masterSubServices || []).map((m) => {
            masterIds.add(String(m._id));
            masterIds.add(String(m.name || '').toLowerCase());
            const existing = savedMap.get(m._id) || savedMap.get(m.name);
            return {
              subServiceId: m._id,
              name: m.name,
              category: m.category || 'Baths',
              description: m.description || '',
              pricingType: m.pricingType || 'breed_tiers',
              isCustom: false,
              enabled: existing ? existing.enabled !== false : false,
              prices: {
                small: existing && Number(existing?.prices?.small) > 0 ? String(existing.prices.small) : '',
                medium: existing && Number(existing?.prices?.medium) > 0 ? String(existing.prices.medium) : '',
                large: existing && Number(existing?.prices?.large) > 0 ? String(existing.prices.large) : '',
                extraLarge: existing && Number(existing?.prices?.extraLarge) > 0 ? String(existing.prices.extraLarge) : '',
                flat: existing && Number(existing?.prices?.flat) > 0 ? String(existing.prices.flat) : '',
              },
            };
          });
          (res.vendorServices || []).forEach((v) => {
            const isInMaster =
              masterIds.has(String(v.subServiceId || '')) ||
              masterIds.has(String(v.name || '').toLowerCase());
            if (!isInMaster) {
              const pType =
                v.pricingType ||
                (Number(v?.prices?.flat) > 0 && !Number(v?.prices?.small) && !Number(v?.prices?.medium)
                  ? 'flat'
                  : 'breed_tiers');
              merged.push({
                subServiceId: v.subServiceId || `custom-${v.name}`,
                name: v.name,
                category: v.category || 'Baths',
                description: v.description || '',
                pricingType: pType,
                isCustom: true,
                enabled: v.enabled !== false,
                prices: {
                  small: Number(v?.prices?.small) > 0 ? String(v.prices.small) : '',
                  medium: Number(v?.prices?.medium) > 0 ? String(v.prices.medium) : '',
                  large: Number(v?.prices?.large) > 0 ? String(v.prices.large) : '',
                  extraLarge: Number(v?.prices?.extraLarge) > 0 ? String(v.prices.extraLarge) : '',
                  flat: Number(v?.prices?.flat) > 0 ? String(v.prices.flat) : '',
                },
              });
            }
          });
          setRows(merged);
          setCustomRequests(Array.isArray(res.customRequests) ? res.customRequests : []);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleSubmitCustom = async (e) => {
    e.preventDefault();
    if (!customForm.name.trim()) return;
    setSubmittingCustom(true);
    setNotice('');
    try {
      const res = await api.request('/van-services/vendor/custom-request', {
        method: 'POST',
        body: JSON.stringify({
          name: customForm.name.trim(),
          category: customForm.category,
          description: customForm.description.trim(),
          pricingType: customForm.pricingType,
          prices: {
            small: Number(customForm.small) || 0,
            medium: Number(customForm.medium) || 0,
            large: Number(customForm.large) || 0,
            extraLarge: Number(customForm.extraLarge) || 0,
            flat: Number(customForm.flat) || 0,
          },
        }),
      });
      if (res?.success) {
        setCustomRequests(Array.isArray(res.customRequests) ? res.customRequests : []);
        setCustomModalOpen(false);
        setCustomForm({
          name: '',
          category: 'Baths',
          description: '',
          pricingType: 'breed_tiers',
          small: '',
          medium: '',
          large: '',
          extraLarge: '',
          flat: '',
        });
        setNotice(res.message || 'Custom service request sent for Admin approval!');
      } else {
        alert(res?.message || 'Could not submit request');
      }
    } catch (err) {
      alert(err.message || 'Failed to submit request');
    } finally {
      setSubmittingCustom(false);
    }
  };

  const toggleRow = (idx) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, enabled: !r.enabled } : r)));
  };

  const updatePrice = (idx, key, val) => {
    setRows((prev) =>
      prev.map((r, i) =>
        i === idx ? { ...r, prices: { ...r.prices, [key]: val } } : r
      )
    );
  };

  const handleSave = async () => {
    const activeRows = rows.filter((r) => r.enabled);
    for (const r of activeRows) {
      if (r.pricingType === 'flat') {
        if (!(Number(r.prices.flat) > 0)) {
          alert(`Please manually enter your price for "${r.name}".`);
          return;
        }
      } else {
        const hasAnyTier = ['small', 'medium', 'large', 'extraLarge'].some(
          (k) => Number(r.prices[k]) > 0
        );
        if (!hasAnyTier) {
          alert(`Please manually enter prices for "${r.name}".`);
          return;
        }
      }
    }

    setSaving(true);
    setNotice('');
    try {
      const enabledOnly = activeRows.map((r) => ({
        ...r,
        prices: {
          small: Number(r.prices.small) || 0,
          medium: Number(r.prices.medium) || 0,
          large: Number(r.prices.large) || 0,
          extraLarge: Number(r.prices.extraLarge) || 0,
          flat: Number(r.prices.flat) || 0,
        },
      }));
      const res = await api.request('/van-services/vendor/my-services', {
        method: 'PUT',
        body: JSON.stringify({ services: enabledOnly }),
      });
      if (res?.success) {
        setNotice(`Saved! ${enabledOnly.length} Mobile Pet Van sub-services are now live in your store.`);
      }
    } catch (err) {
      alert(err.message || 'Failed to save services');
    } finally {
      setSaving(false);
    }
  };

  const enabledCount = rows.filter((r) => r.enabled).length;
  const allCategories = [
    ...new Set([
      ...(Array.isArray(categories) ? categories : DEFAULT_CATEGORIES),
      ...rows.map((r) => r.category || 'Baths'),
    ]),
  ];

  return (
    <div className="space-y-6">
      <div className="bg-[#0F172A] text-white rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold">Mobile Pet Van Services</h1>
            <p className="text-sm text-slate-300">
              Enable only the sub-services you offer and set your own prices ({enabledCount} active).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setCustomForm((prev) => ({
                ...prev,
                category: allCategories.includes(prev.category) ? prev.category : (allCategories[0] || 'Baths'),
              }));
              setCustomModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm border border-white/20 transition"
          >
            <Plus className="w-4 h-4" />
            Add Custom Service
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm transition disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Selected Services'}
          </button>
        </div>
      </div>

      {customRequests.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-500" />
            My Custom Service Approval Requests ({customRequests.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {customRequests.map((reqItem, idx) => (
              <div key={reqItem._id || idx} className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 flex items-start justify-between gap-3">
                <div>
                  <div className="font-extrabold text-sm text-slate-900">{reqItem.name}</div>
                  <div className="text-xs text-slate-500">{reqItem.category}</div>
                  {reqItem.rejectionReason && (
                    <div className="text-xs text-rose-600 font-semibold mt-1">Reason: {reqItem.rejectionReason}</div>
                  )}
                </div>
                <span className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full shrink-0 ${
                  reqItem.status === 'approved'
                    ? 'bg-emerald-100 text-emerald-700'
                    : reqItem.status === 'rejected'
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-amber-100 text-amber-800'
                }`}>
                  {reqItem.status === 'approved' ? 'Approved' : reqItem.status === 'rejected' ? 'Declined' : 'Waiting Approval'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-2xl text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {notice}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-slate-500">
          Loading sub-services...
        </div>
      ) : (
        [...new Set([...allCategories, ...rows.map((r) => r.category || 'Baths')])].map((cat) => {
          const catRows = rows
            .map((r, index) => ({ ...r, _index: index }))
            .filter((r) => (r.category || 'Baths') === cat);
          if (catRows.length === 0) return (
            <div key={cat} className="bg-white rounded-3xl border border-slate-200 p-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">{cat}</h2>
                <p className="text-xs font-medium text-slate-500 mt-0.5">No admin sub-services in this category yet. You can submit a custom service request for it.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCustomForm((prev) => ({ ...prev, category: cat }));
                  setCustomModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-extrabold text-xs shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Request Service
              </button>
            </div>
          );
          return (
            <div key={cat} className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4">
              <h2 className="text-base font-extrabold text-slate-900 border-b border-slate-100 pb-2">
                {cat}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {catRows.map((item) => (
                  <div
                    key={item.subServiceId}
                    className={`rounded-2xl border p-4 transition ${
                      item.enabled
                        ? 'border-amber-400 bg-amber-50/40'
                        : 'border-slate-200 bg-slate-50/60 opacity-80'
                    }`}
                  >
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={() => toggleRow(item._index)}
                        className="mt-1 w-4 h-4 accent-amber-500"
                      />
                      <div className="flex-1">
                        <div className="font-extrabold text-slate-900 text-sm">{item.name}</div>
                        {item.description ? (
                          <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>
                        ) : null}
                      </div>
                    </label>

                    {item.enabled && (
                      <div className="mt-3 pt-3 border-t border-amber-200/70">
                        {item.pricingType === 'flat' ? (
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              Your Price (₹)
                            </label>
                            <input
                              type="number"
                              min="0"
                              placeholder="Enter ₹"
                              value={item.prices.flat}
                              onChange={(e) => updatePrice(item._index, 'flat', e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                            />
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            {[
                              { k: 'small', label: 'Small (₹)' },
                              { k: 'medium', label: 'Medium (₹)' },
                              { k: 'large', label: 'Large (₹)' },
                              { k: 'extraLarge', label: 'Extra Large (₹)' },
                            ].map((tier) => (
                              <div key={tier.k}>
                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                  {tier.label}
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  placeholder="Enter ₹"
                                  value={item.prices[tier.k]}
                                  onChange={(e) => updatePrice(item._index, tier.k, e.target.value)}
                                  className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })
      )}

      {customModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-900">Add Custom Pet Van Service</h3>
              <button onClick={() => setCustomModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitCustom} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Service Name *</label>
                  <input
                    type="text"
                    required
                    value={customForm.name}
                    onChange={(e) => setCustomForm({ ...customForm, name: e.target.value })}
                    placeholder="e.g. Aroma Paw Spa"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Category *</label>
                  <select
                    value={customForm.category}
                    onChange={(e) => setCustomForm({ ...customForm, category: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  >
                    {allCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={customForm.description}
                  onChange={(e) => setCustomForm({ ...customForm, description: e.target.value })}
                  placeholder="Describe your custom van service..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Pricing Mode</label>
                <select
                  value={customForm.pricingType}
                  onChange={(e) => setCustomForm({ ...customForm, pricingType: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm"
                >
                  <option value="breed_tiers">Breed Size Tiers (Small / Medium / Large / XL)</option>
                  <option value="flat">Single Flat Price</option>
                </select>
              </div>
              {customForm.pricingType === 'flat' ? (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Price (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    value={customForm.flat}
                    onChange={(e) => setCustomForm({ ...customForm, flat: e.target.value })}
                    placeholder="Enter ₹"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { k: 'small', l: 'Small (₹)' },
                    { k: 'medium', l: 'Medium (₹)' },
                    { k: 'large', l: 'Large (₹)' },
                    { k: 'extraLarge', l: 'Extra Large (₹)' },
                  ].map((t) => (
                    <div key={t.k}>
                      <label className="block text-xs font-bold text-slate-700 mb-1">{t.l}</label>
                      <input
                        type="number"
                        min="0"
                        value={customForm[t.k]}
                        onChange={(e) => setCustomForm({ ...customForm, [t.k]: e.target.value })}
                        placeholder="Enter ₹"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm"
                      />
                    </div>
                  ))}
                </div>
              )}
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 font-semibold">
                Request goes to Admin for approval. Once approved, it becomes active in your Mobile Pet Van store.
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCustomModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-600">Cancel</button>
                <button type="submit" disabled={submittingCustom} className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm">
                  {submittingCustom ? 'Submitting...' : 'Send for Admin Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
