import React, { useEffect, useState } from 'react';
import { Truck, Plus, Pencil, Trash2, X, Check, Clock, XCircle } from 'lucide-react';
import api from '../../services/api';

const CATEGORIES = ['Baths', 'Trims', 'Add-Ons', 'Grooming Packages', 'Body Oiling'];

const EMPTY_FORM = {
  name: '',
  category: 'Baths',
  description: '',
  pricingType: 'breed_tiers',
  small: '',
  medium: '',
  large: '',
  extraLarge: '',
  flat: '',
};

export default function AdminPetVanServicesPage() {
  const [subServices, setSubServices] = useState([]);
  const [customRequests, setCustomRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [actingReqId, setActingReqId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadServices = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [res, reqRes] = await Promise.all([
        api.request('/van-services/sub-services'),
        api.request('/van-services/admin/custom-requests').catch(() => null),
      ]);
      if (res?.success) {
        setSubServices(res.subServices || []);
      } else {
        setErrorMsg(res?.message || 'Could not load Mobile Pet Van sub-services.');
      }
      if (reqRes?.success && Array.isArray(reqRes.requests)) {
        setCustomRequests(reqRes.requests);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || 'Could not load Mobile Pet Van sub-services.');
    } finally {
      setLoading(false);
    }
  };

  const handleApproveRequest = async (reqId) => {
    setActingReqId(reqId);
    try {
      const res = await api.request(`/van-services/admin/custom-requests/${reqId}/approve`, { method: 'PUT' });
      if (res?.success) {
        setCustomRequests(res.requests || []);
      } else {
        alert(res?.message || 'Could not approve request');
      }
    } catch (err) {
      alert(err.message || 'Failed to approve');
    } finally {
      setActingReqId('');
    }
  };

  const handleRejectRequest = async (reqId) => {
    const reason = window.prompt('Optional decline reason for vendor:', '') ?? null;
    if (reason === null) return;
    setActingReqId(reqId);
    try {
      const res = await api.request(`/van-services/admin/custom-requests/${reqId}/reject`, {
        method: 'PUT',
        body: JSON.stringify({ reason }),
      });
      if (res?.success) {
        setCustomRequests(res.requests || []);
      } else {
        alert(res?.message || 'Could not decline request');
      }
    } catch (err) {
      alert(err.message || 'Failed to decline');
    } finally {
      setActingReqId('');
    }
  };

  useEffect(() => {
    loadServices();
  }, []);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditingId(item._id);
    setForm({
      name: item.name || '',
      category: item.category || 'Baths',
      description: item.description || '',
      pricingType: item.pricingType || 'breed_tiers',
      small: item.defaultPrices?.small ? String(item.defaultPrices.small) : '',
      medium: item.defaultPrices?.medium ? String(item.defaultPrices.medium) : '',
      large: item.defaultPrices?.large ? String(item.defaultPrices.large) : '',
      extraLarge: item.defaultPrices?.extraLarge ? String(item.defaultPrices.extraLarge) : '',
      flat: item.defaultPrices?.flat ? String(item.defaultPrices.flat) : '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim(),
        pricingType: form.pricingType,
        defaultPrices: {
          small: Number(form.small) || 0,
          medium: Number(form.medium) || 0,
          large: Number(form.large) || 0,
          extraLarge: Number(form.extraLarge) || 0,
          flat: Number(form.flat) || 0,
        },
      };
      const res = editingId
        ? await api.request(`/van-services/sub-services/${editingId}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await api.request('/van-services/sub-services', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      if (res?.success) {
        setSubServices(res.subServices || []);
        setModalOpen(false);
      }
    } catch (err) {
      alert(err.message || 'Failed to save sub-service');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    if (!confirm(`Delete "${item.name}"?`)) return;
    try {
      const res = await api.request(`/van-services/sub-services/${item._id}`, {
        method: 'DELETE',
      });
      if (res?.success) setSubServices(res.subServices || []);
    } catch (err) {
      alert(err.message || 'Failed to delete');
    }
  };

  const allCats = [...new Set([...CATEGORIES, ...subServices.map((s) => s.category || 'Baths')])];
  const grouped = allCats.map((cat) => ({
    category: cat,
    items: subServices.filter((s) => (s.category || 'Baths') === cat),
  })).filter((g) => g.items.length > 0);
  const pendingReqCount = customRequests.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="bg-[#0F172A] text-white rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">Mobile Pet Van Sub-Services</h1>
            <p className="text-sm text-slate-300">
              Manage sub-services that Mobile Pet Van vendors can enable and set their own prices for.
            </p>
          </div>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm transition"
        >
          <Plus className="w-4 h-4" />
          Add Sub-Service
        </button>
      </div>

      {!!errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-bold rounded-2xl p-4">
          {errorMsg}
        </div>
      )}

      {customRequests.length > 0 && (
        <div className="bg-white rounded-3xl border border-amber-200 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-500" />
              Vendor Custom Service Requests
              {pendingReqCount > 0 && (
                <span className="text-xs font-extrabold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full">
                  {pendingReqCount} Pending Approval
                </span>
              )}
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {customRequests.map((reqItem) => {
              const isPending = reqItem.status === 'pending';
              const isBusy = actingReqId === reqItem._id;
              return (
                <div key={reqItem._id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-extrabold text-slate-900 text-sm">{reqItem.name}</h3>
                        <p className="text-xs font-bold text-amber-700 mt-0.5">
                          From: {reqItem.vendorName || 'Vendor'} ({reqItem.category})
                        </p>
                      </div>
                      <span className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full shrink-0 ${
                        reqItem.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-700'
                          : reqItem.status === 'rejected'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {reqItem.status === 'approved' ? 'Approved' : reqItem.status === 'rejected' ? 'Declined' : 'Pending'}
                      </span>
                    </div>
                    {reqItem.description && (
                      <p className="text-xs text-slate-600 mt-1.5">{reqItem.description}</p>
                    )}
                    <p className="text-[11px] font-bold text-slate-600 mt-2">
                      {reqItem.pricingType === 'flat'
                        ? `Flat Price: ₹${reqItem.requestedPrices?.flat || 0}`
                        : `Prices: S ₹${reqItem.requestedPrices?.small || 0} · M ₹${reqItem.requestedPrices?.medium || 0} · L ₹${reqItem.requestedPrices?.large || 0} · XL ₹${reqItem.requestedPrices?.extraLarge || 0}`}
                    </p>
                  </div>
                  {isPending && (
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                      <button
                        onClick={() => handleApproveRequest(reqItem._id)}
                        disabled={isBusy}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve &amp; Grant to Vendor
                      </button>
                      <button
                        onClick={() => handleRejectRequest(reqItem._id)}
                        disabled={isBusy}
                        className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-slate-500">
          Loading Mobile Pet Van sub-services...
        </div>
      ) : (
        grouped.map((group) => (
          <div key={group.category} className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-base font-extrabold text-slate-900 border-b border-slate-100 pb-2">
              {group.category} ({group.items.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {group.items.map((item) => (
                <div
                  key={item._id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-extrabold text-slate-900 text-sm">{item.name}</h3>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => openEdit(item)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50"
                          title="Edit"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(item)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {item.description ? (
                      <p className="text-xs text-slate-600 mt-1">{item.description}</p>
                    ) : null}
                  </div>

                  <div className="text-[11px] font-bold text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-1.5 w-fit">
                    {item.pricingType === 'flat'
                      ? 'Pricing Mode: Single Flat Rate (Set by Vendor)'
                      : 'Pricing Mode: Breed Size Tiers — S / M / L / XL (Set by Vendor)'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-900">
                {editingId ? 'Edit Sub-Service' : 'Add Mobile Pet Van Sub-Service'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Service Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Basic Bath"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Category *</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Aroma Therapy Bath, Blow Dry, Brush Out..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Pricing Mode</label>
                <select
                  value={form.pricingType}
                  onChange={(e) => setForm({ ...form, pricingType: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm"
                >
                  <option value="breed_tiers">Breed Size Tiers (Small / Medium / Large / XL)</option>
                  <option value="flat">Single Flat Price</option>
                </select>
              </div>

              <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium">
                Admin manages only sub-service name, category &amp; pricing structure. Vendors enter their own prices when enabling this service.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm"
                >
                  <Check className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
