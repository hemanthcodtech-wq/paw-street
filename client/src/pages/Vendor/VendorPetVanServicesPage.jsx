import React, { useEffect, useState } from 'react';
import { Truck, CheckCircle2, Save } from 'lucide-react';
import api from '../../services/api';

const CATEGORIES = ['Baths', 'Trims', 'Add-Ons', 'Grooming Packages', 'Body Oiling'];

export default function VendorPetVanServicesPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await api.request('/van-services/vendor/my-services');
        if (res?.success) {
          const savedMap = new Map(
            (res.vendorServices || []).map((v) => [v.subServiceId || v.name, v])
          );
          const merged = (res.masterSubServices || []).map((m) => {
            const existing = savedMap.get(m._id) || savedMap.get(m.name);
            return {
              subServiceId: m._id,
              name: m.name,
              category: m.category || 'Baths',
              description: m.description || '',
              pricingType: m.pricingType || 'breed_tiers',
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
          setRows(merged);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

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
        <button
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm transition disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Selected Services'}
        </button>
      </div>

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
        CATEGORIES.map((cat) => {
          const catRows = rows
            .map((r, index) => ({ ...r, _index: index }))
            .filter((r) => r.category === cat);
          if (catRows.length === 0) return null;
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
    </div>
  );
}
