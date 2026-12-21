import React, { useEffect, useState } from 'react';
import { Truck, Plus, Pencil, Trash2, X, Check, Clock, XCircle, FolderPlus } from 'lucide-react';
import api from '../../services/api';

const DEFAULT_CATEGORIES = ['Baths', 'Trims', 'Add-Ons', 'Grooming Packages', 'Body Oiling'];
const NEW_CATEGORY_SENTINEL = '__NEW_CATEGORY__';

const EMPTY_FORM = {
  name: '',
  category: 'Baths',
  customCategory: '',
  description: '',
  pricingType: 'breed_tiers',
  small: '',
  medium: '',
  large: '',
  extraLarge: '',
  flat: '',
};

export default function AdminPetVanServicesPage() {
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [subServices, setSubServices] = useState([]);
  const [customRequests, setCustomRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  // Sub-service add/edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Category add/edit modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCategoryName, setEditingCategoryName] = useState(null);
  const [categoryInput, setCategoryInput] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  // Confirm delete modal (category or sub-service)
  const [deleteTarget, setDeleteTarget] = useState(null); // { kind: 'category' | 'sub', item }
  const [deleting, setDeleting] = useState(false);

  // Decline vendor custom request modal
  const [rejectModalReq, setRejectModalReq] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actingReqId, setActingReqId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const syncFromPayload = (res) => {
    const subs = Array.isArray(res?.subServices) ? res.subServices : [];
    setSubServices(subs);
    if (Array.isArray(res?.categories)) {
      setCategories(res.categories);
    }
  };

  const loadServices = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [res, reqRes] = await Promise.all([
        api.request('/van-services/sub-services'),
        api.request('/van-services/admin/custom-requests').catch(() => null),
      ]);
      if (res?.success) {
        syncFromPayload(res);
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

  useEffect(() => {
    loadServices();
  }, []);

  const showToast = (msg) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 4000);
  };

  const handleApproveRequest = async (reqId) => {
    setActingReqId(reqId);
    try {
      const res = await api.request(`/van-services/admin/custom-requests/${reqId}/approve`, { method: 'PUT' });
      if (res?.success) {
        setCustomRequests(res.requests || []);
        showToast('Custom service approved for vendor.');
      } else {
        alert(res?.message || 'Could not approve request');
      }
    } catch (err) {
      alert(err.message || 'Failed to approve');
    } finally {
      setActingReqId('');
    }
  };

  const handleConfirmRejectRequest = async (e) => {
    e.preventDefault();
    if (!rejectModalReq) return;
    setActingReqId(rejectModalReq._id);
    try {
      const res = await api.request(`/van-services/admin/custom-requests/${rejectModalReq._id}/reject`, {
        method: 'PUT',
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
      if (res?.success) {
        setCustomRequests(res.requests || []);
        setRejectModalReq(null);
        setRejectReason('');
        showToast('Custom service request declined.');
      } else {
        alert(res?.message || 'Could not decline request');
      }
    } catch (err) {
      alert(err.message || 'Failed to decline');
    } finally {
      setActingReqId('');
    }
  };

  const allCats = [
    ...new Set([
      ...(Array.isArray(categories) ? categories : []),
      ...subServices.map((s) => String(s.category || '').trim()).filter(Boolean),
    ]),
  ];

  // Category modal handlers
  const openAddCategory = () => {
    setEditingCategoryName(null);
    setCategoryInput('');
    setCatModalOpen(true);
  };

  const openEditCategory = (catName) => {
    setEditingCategoryName(catName);
    setCategoryInput(catName);
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    const clean = categoryInput.trim();
    if (!clean) return;
    setSavingCat(true);
    setErrorMsg('');
    try {
      const res = editingCategoryName
        ? await api.request('/van-services/categories', {
            method: 'PUT',
            body: JSON.stringify({ oldName: editingCategoryName, newName: clean }),
          })
        : await api.request('/van-services/categories', {
            method: 'POST',
            body: JSON.stringify({ name: clean }),
          });
      if (res?.success) {
        syncFromPayload(res);
        setCatModalOpen(false);
        showToast(editingCategoryName ? `Category renamed to "${clean}".` : `Category "${clean}" added!`);
      } else {
        setErrorMsg(res?.message || 'Could not save category.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save category');
    } finally {
      setSavingCat(false);
    }
  };

  // Sub-service modal handlers
  const openAdd = (presetCategory = null) => {
    const defaultCat = presetCategory || allCats[0] || 'Baths';
    setEditingId(null);
    setForm({ ...EMPTY_FORM, category: defaultCat, customCategory: '' });
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditingId(item._id);
    setForm({
      name: item.name || '',
      category: item.category || allCats[0] || 'Baths',
      customCategory: '',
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
    const chosenCat =
      form.category === NEW_CATEGORY_SENTINEL ? form.customCategory.trim() : String(form.category || '').trim();
    if (!chosenCat) {
      setErrorMsg('Please enter a new category name.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const payload = {
        name: form.name.trim(),
        category: chosenCat,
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
        syncFromPayload(res);
        setModalOpen(false);
        showToast(editingId ? `Updated "${payload.name}".` : `Added "${payload.name}" under ${chosenCat}.`);
      } else {
        setErrorMsg(res?.message || 'Could not save sub-service.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save sub-service');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg('');
    try {
      if (deleteTarget.kind === 'category') {
        const catName = deleteTarget.item;
        const res = await api.request(`/van-services/categories/${encodeURIComponent(catName)}`, {
          method: 'DELETE',
        });
        if (res?.success) {
          syncFromPayload(res);
          setDeleteTarget(null);
          showToast(`Deleted category "${catName}".`);
        } else {
          setErrorMsg(res?.message || 'Could not delete category.');
        }
      } else {
        const sub = deleteTarget.item;
        const res = await api.request(`/van-services/sub-services/${sub._id}`, {
          method: 'DELETE',
        });
        if (res?.success) {
          syncFromPayload(res);
          setDeleteTarget(null);
          showToast(`Deleted "${sub.name}".`);
        } else {
          setErrorMsg(res?.message || 'Could not delete sub-service.');
        }
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to delete');
    } finally {
      setDeleting(false);
    }
  };

  const grouped = allCats.map((cat) => ({
    category: cat,
    items: subServices.filter((s) => (s.category || 'Baths') === cat),
  }));
  const pendingReqCount = customRequests.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="bg-[#0F172A] text-white rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">Mobile Pet Van Services &amp; Categories</h1>
            <p className="text-sm text-slate-300">
              Create categories and sub-services that Mobile Pet Van vendors can enable and set their own prices for.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openAddCategory}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-extrabold text-sm transition"
          >
            <FolderPlus className="w-4 h-4 text-amber-400" />
            Add Category
          </button>
          <button
            type="button"
            onClick={() => openAdd(null)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm transition"
          >
            <Plus className="w-4 h-4" />
            Add Sub-Service
          </button>
        </div>
      </div>

      {!!statusMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-2xl px-4 py-3 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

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
                        type="button"
                        onClick={() => handleApproveRequest(reqItem._id)}
                        disabled={isBusy}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve &amp; Grant to Vendor
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectModalReq(reqItem);
                          setRejectReason('');
                        }}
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
          Loading Mobile Pet Van categories &amp; sub-services...
        </div>
      ) : grouped.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
          <p className="text-slate-600 font-bold text-sm">No Mobile Pet Van categories created yet.</p>
          <button
            type="button"
            onClick={openAddCategory}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs"
          >
            <FolderPlus className="w-4 h-4" />
            Add First Category
          </button>
        </div>
      ) : (
        grouped.map((group) => (
          <div key={group.category} className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">
                {group.category} ({group.items.length})
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openAdd(group.category)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-extrabold transition"
                  title="Add Sub-Service in this Category"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Sub-Service
                </button>
                <button
                  type="button"
                  onClick={() => openEditCategory(group.category)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 border border-transparent hover:border-amber-200 transition"
                  title="Edit Category Name"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget({ kind: 'category', item: group.category })}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition"
                  title="Delete Category"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {group.items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs font-semibold text-slate-500">
                No sub-services in "{group.category}" yet. Click <span className="font-extrabold text-amber-700">+ Add Sub-Service</span> above to add one.
              </div>
            ) : (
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
                            type="button"
                            onClick={() => openEdit(item)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50"
                            title="Edit Sub-Service"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ kind: 'sub', item })}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Delete Sub-Service"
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
            )}
          </div>
        ))
      )}

      {/* Add / Edit Category Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-900">
                {editingCategoryName ? 'Edit Pet Van Category' : 'Add New Pet Van Category'}
              </h3>
              <button type="button" onClick={() => setCatModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={categoryInput}
                  onChange={(e) => setCategoryInput(e.target.value)}
                  placeholder="e.g. Dental Care, Cat Grooming, Spa Therapy"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-semibold"
                />
              </div>
              <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium">
                {editingCategoryName
                  ? 'Renaming updates this category across Admin, Vendor App, and User App automatically.'
                  : 'Once added, you can create sub-services inside this category and it will sync directly to Vendor & User Apps.'}
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm disabled:opacity-60"
                >
                  <Check className="w-4 h-4" />
                  {savingCat ? 'Saving...' : editingCategoryName ? 'Update Category' : 'Add Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Sub-Service Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-900">
                {editingId ? 'Edit Sub-Service' : 'Add Mobile Pet Van Sub-Service'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700">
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
                    {allCats.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                    <option value={NEW_CATEGORY_SENTINEL}>+ Create New Category...</option>
                  </select>
                </div>
              </div>

              {form.category === NEW_CATEGORY_SENTINEL && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">New Category Name *</label>
                  <input
                    type="text"
                    required
                    value={form.customCategory}
                    onChange={(e) => setForm({ ...form, customCategory: e.target.value })}
                    placeholder="Enter new category name (e.g. Dental Care)"
                    className="w-full bg-amber-50/70 border border-amber-300 rounded-xl px-3 py-2.5 text-sm font-semibold"
                  />
                </div>
              )}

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
                Admin manages sub-service name, category &amp; pricing structure. Vendors enter their own prices when enabling this service.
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
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm disabled:opacity-60"
                >
                  <Check className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-200 p-6 space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">
              {deleteTarget.kind === 'category' ? `Delete Category "${deleteTarget.item}"?` : `Delete "${deleteTarget.item?.name}"?`}
            </h3>
            <p className="text-xs font-medium text-slate-600 leading-relaxed">
              {deleteTarget.kind === 'category'
                ? `Deleting category "${deleteTarget.item}" will remove it along with any sub-services inside it from Admin, Vendor App, and User App.`
                : `Deleting "${deleteTarget.item?.name}" will remove it from Admin, Vendor App, and User App.`}
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Decline Custom Request Modal */}
      {rejectModalReq && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Decline "{rejectModalReq.name}"</h3>
              <button type="button" onClick={() => setRejectModalReq(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmRejectRequest} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Optional reason for vendor</label>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Enter reason (optional)..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectModalReq(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actingReqId === rejectModalReq._id}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold disabled:opacity-60"
                >
                  {actingReqId === rejectModalReq._id ? 'Declining...' : 'Confirm Decline'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
