import React, { useEffect, useState } from 'react';
import {
  CreditCard,
  Plus,
  Pencil,
  Trash2,
  X,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Store
} from 'lucide-react';
import api from '../../services/api';

const EMPTY_PLAN_FORM = {
  name: '',
  description: '',
  price: '',
  durationValue: '1',
  durationUnit: 'months',
  validityMode: 'duration',
  manualStartDate: '',
  manualEndDate: '',
  isActive: true
};

const toDateInput = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};

const addCalendarPreview = (fromStr, value, unit) => {
  const base = fromStr ? new Date(`${fromStr}T00:00:00`) : new Date();
  const end = new Date(base.getTime());
  const num = Math.max(1, Math.floor(Number(value) || 1));
  if (unit === 'days') {
    end.setDate(end.getDate() + num);
  } else {
    const day = end.getDate();
    end.setMonth(end.getMonth() + num);
    if (end.getDate() !== day) end.setDate(0);
  }
  return end.toISOString().slice(0, 10);
};

export default function AdminSubscriptionsPage() {
  const [plans, setPlans] = useState([]);
  const [vendorSubs, setVendorSubs] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Plan Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [planForm, setPlanForm] = useState(EMPTY_PLAN_FORM);

  // Vendor Subscription Assign / Edit Modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [editingSubId, setEditingSubId] = useState(null);
  const [assignForm, setAssignForm] = useState({
    vendorId: '',
    planId: '',
    planName: '',
    price: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: addCalendarPreview(new Date().toISOString().slice(0, 10), 1, 'months'),
    status: 'active'
  });

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [pRes, vRes] = await Promise.all([
        api.request('/subscriptions/admin/plans'),
        api.request('/subscriptions/admin/vendor-subscriptions')
      ]);
      setPlans(pRes?.plans || []);
      setVendorSubs(vRes?.subscriptions || []);
      setVendors(vRes?.vendors || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load subscriptions data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openAddPlan = () => {
    setEditingPlanId(null);
    setPlanForm(EMPTY_PLAN_FORM);
    setPlanModalOpen(true);
  };

  const openEditPlan = (pl) => {
    setEditingPlanId(pl._id);
    setPlanForm({
      name: pl.name || '',
      description: pl.description || '',
      price: String(pl.price ?? ''),
      durationValue: String(pl.durationValue || 1),
      durationUnit: pl.durationUnit === 'days' ? 'days' : 'months',
      validityMode: pl.validityMode === 'fixed_dates' ? 'fixed_dates' : 'duration',
      manualStartDate: toDateInput(pl.manualStartDate),
      manualEndDate: toDateInput(pl.manualEndDate),
      isActive: pl.isActive !== false
    });
    setPlanModalOpen(true);
  };

  const handleSavePlan = async (e) => {
    e.preventDefault();
    if (!planForm.name.trim()) {
      alert('Please enter Plan Name.');
      return;
    }
    if (planForm.price === '' || Number(planForm.price) < 0) {
      alert('Please enter a valid Price (₹).');
      return;
    }
    if (planForm.validityMode === 'fixed_dates' && !planForm.manualEndDate) {
      alert('Please choose the End Date for Fixed-Date validity.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: planForm.name.trim(),
        description: planForm.description.trim(),
        price: Number(planForm.price) || 0,
        durationValue: Math.max(1, Number(planForm.durationValue) || 1),
        durationUnit: planForm.durationUnit,
        validityMode: planForm.validityMode,
        manualStartDate: planForm.validityMode === 'fixed_dates' ? planForm.manualStartDate : null,
        manualEndDate: planForm.validityMode === 'fixed_dates' ? planForm.manualEndDate : null,
        isActive: Boolean(planForm.isActive)
      };

      if (editingPlanId) {
        await api.request(`/subscriptions/admin/plans/${editingPlanId}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
      } else {
        await api.request('/subscriptions/admin/plans', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
      }
      setPlanModalOpen(false);
      await loadAll();
    } catch (err) {
      alert(err.message || 'Could not save plan.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePlan = async (id, name) => {
    if (!window.confirm(`Delete plan "${name}"? Vendors already subscribed remain active until their expiry date.`)) return;
    try {
      await api.request(`/subscriptions/admin/plans/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      alert(err.message || 'Failed to delete plan.');
    }
  };

  const openAssignModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingSubId(null);
    setAssignForm({
      vendorId: vendors[0]?._id || '',
      planId: plans[0]?._id || '',
      planName: plans[0]?.name || 'Pet-for-Sale Manual Plan',
      price: plans[0]?.price !== undefined ? String(plans[0].price) : '',
      startDate: today,
      endDate: addCalendarPreview(today, plans[0]?.durationValue || 1, plans[0]?.durationUnit || 'months'),
      status: 'active'
    });
    setAssignModalOpen(true);
  };

  const openEditVendorSub = (sub) => {
    setEditingSubId(sub._id);
    setAssignForm({
      vendorId: sub.vendor?._id || sub.vendor || '',
      planId: sub.planRef || '',
      planName: sub.planName || '',
      price: String(sub.price ?? 0),
      startDate: toDateInput(sub.startDate) || new Date().toISOString().slice(0, 10),
      endDate: toDateInput(sub.endDate) || new Date().toISOString().slice(0, 10),
      status: sub.status || 'active'
    });
    setAssignModalOpen(true);
  };

  const handleSaveVendorSub = async (e) => {
    e.preventDefault();
    if (!assignForm.endDate) {
      alert('Please select an End Date.');
      return;
    }
    setSaving(true);
    try {
      if (editingSubId) {
        await api.request(`/subscriptions/admin/vendor-subscriptions/${editingSubId}`, {
          method: 'PUT',
          body: JSON.stringify({
            planName: assignForm.planName,
            price: Number(assignForm.price) || 0,
            startDate: assignForm.startDate,
            endDate: assignForm.endDate,
            status: assignForm.status
          })
        });
      } else {
        await api.request('/subscriptions/admin/assign', {
          method: 'POST',
          body: JSON.stringify({
            vendorId: assignForm.vendorId,
            planId: assignForm.planId,
            planName: assignForm.planName,
            price: Number(assignForm.price) || 0,
            startDate: assignForm.startDate,
            endDate: assignForm.endDate
          })
        });
      }
      setAssignModalOpen(false);
      await loadAll();
    } catch (err) {
      alert(err.message || 'Could not save vendor subscription.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVendorSub = async (id) => {
    if (!window.confirm('Remove this vendor subscription record?')) return;
    try {
      await api.request(`/subscriptions/admin/vendor-subscriptions/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      alert(err.message || 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-amber-500" />
            <span>Pet-for-Sale Subscriptions</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Create plans (1 Day, 1 Month, 2 Months, 6 Months or custom dates). Vendors need an active subscription to add or show Pets for Sale.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={openAssignModal}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
          >
            <Calendar className="w-4 h-4 text-amber-400" />
            <span>Grant / Set Vendor Dates</span>
          </button>
          <button
            onClick={openAddPlan}
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Subscription Plan</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
          {errorMsg}
        </div>
      )}

      {/* Plans Grid */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black text-slate-900">Configured Subscription Plans ({plans.length})</h2>
        </div>

        {loading ? (
          <p className="text-xs text-slate-400 py-4">Loading plans...</p>
        ) : plans.length === 0 ? (
          <div className="p-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
            <p className="text-sm font-bold text-slate-700">No Pet-for-Sale subscription plans created yet.</p>
            <p className="text-xs text-slate-500 mt-1">Click &quot;Add Subscription Plan&quot; to add plans like 1 Day, 1 Month, 2 Months, or 6 Months.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {plans.map((pl) => {
              const validityLabel =
                pl.validityMode === 'fixed_dates'
                  ? `Fixed: ${toDateInput(pl.manualStartDate) || 'Now'} → ${toDateInput(pl.manualEndDate)}`
                  : `${pl.durationValue} ${pl.durationUnit === 'days' ? (pl.durationValue === 1 ? 'Day' : 'Days') : (pl.durationValue === 1 ? 'Calendar Month' : 'Calendar Months')}`;
              return (
                <div key={pl._id} className="border border-slate-200 rounded-2xl p-4 bg-slate-50/50 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className={`inline-block text-[10px] font-black px-2 py-0.5 rounded-full mb-1.5 ${pl.isActive !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                          {pl.isActive !== false ? 'ACTIVE PLAN' : 'PAUSED'}
                        </span>
                        <h3 className="text-base font-black text-slate-900">{pl.name}</h3>
                      </div>
                      <div className="text-right">
                        <span className="text-xl font-black text-amber-600">₹{pl.price}</span>
                      </div>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Validity: {validityLabel}</span>
                    </div>
                    {pl.description && (
                      <p className="text-xs text-slate-600 mt-2.5">{pl.description}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/80">
                    <button
                      onClick={() => openEditPlan(pl)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-amber-400 text-slate-700 font-bold text-xs flex items-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      onClick={() => handleDeletePlan(pl._id, pl.name)}
                      className="px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Vendor Subscriptions Log + Manual Validity Editor */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Store className="w-4 h-4 text-slate-600" />
            <span>Vendor Pet-for-Sale Subscriptions ({vendorSubs.length})</span>
          </h2>
        </div>

        {vendorSubs.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">No vendor has subscribed to a Pet-for-Sale plan yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px] tracking-wider">
                  <th className="py-2.5 px-3">Store / Vendor</th>
                  <th className="py-2.5 px-3">Plan</th>
                  <th className="py-2.5 px-3">Paid</th>
                  <th className="py-2.5 px-3">From Date</th>
                  <th className="py-2.5 px-3">End Date</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendorSubs.map((sub) => {
                  const isActiveNow = sub.status === 'active' && new Date(sub.endDate) > new Date();
                  return (
                    <tr key={sub._id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        {sub.vendor?.storeName || sub.storeName}
                        {sub.manuallySetByAdmin && (
                          <span className="ml-1.5 text-[9px] bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded font-black">Admin Set</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-700">{sub.planName}</td>
                      <td className="py-2.5 px-3 font-black text-slate-900">₹{sub.price}</td>
                      <td className="py-2.5 px-3 text-slate-600">{toDateInput(sub.startDate)}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-800">{toDateInput(sub.endDate)}</td>
                      <td className="py-2.5 px-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${
                          isActiveNow ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                        }`}>
                          {isActiveNow ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                          {isActiveNow ? 'Active' : (sub.status === 'cancelled' ? 'Cancelled' : 'Expired')}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openEditVendorSub(sub)}
                            className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-bold hover:bg-amber-100"
                          >
                            Edit Dates
                          </button>
                          <button
                            onClick={() => handleDeleteVendorSub(sub._id)}
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Plan Add/Edit Modal */}
      {planModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-lg font-black text-slate-900">
                {editingPlanId ? 'Edit Subscription Plan' : 'Create Subscription Plan'}
              </h3>
              <button onClick={() => setPlanModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePlan} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Plan Name *</label>
                <input
                  type="text"
                  required
                  value={planForm.name}
                  onChange={(e) => setPlanForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. 1 Month Pet Seller Plan / 1 Day Pass"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Subscription Price (₹) *</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={planForm.price}
                  onChange={(e) => setPlanForm((p) => ({ ...p, price: e.target.value }))}
                  placeholder="e.g. 999"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Validity Mode</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'duration', label: 'Calendar Days / Months' },
                    { id: 'fixed_dates', label: 'Manual From–End Date' }
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPlanForm((p) => ({ ...p, validityMode: m.id }))}
                      className={`py-2 px-2 rounded-xl border font-bold text-[11px] ${
                        planForm.validityMode === m.id
                          ? 'bg-amber-50 border-amber-500 text-amber-950'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {planForm.validityMode === 'duration' ? (
                <div className="space-y-2">
                  <label className="block font-bold text-slate-700">Duration (True Calendar Length)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      value={planForm.durationValue}
                      onChange={(e) => setPlanForm((p) => ({ ...p, durationValue: e.target.value }))}
                      className="w-24 border border-slate-200 rounded-xl px-3 py-2 font-bold"
                    />
                    <select
                      value={planForm.durationUnit}
                      onChange={(e) => setPlanForm((p) => ({ ...p, durationUnit: e.target.value }))}
                      className="flex-1 border border-slate-200 rounded-xl px-3 py-2 font-bold bg-white"
                    >
                      <option value="days">Day(s) (e.g. 1 Day Pass)</option>
                      <option value="months">Calendar Month(s) (28/30/31 days accurate)</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[
                      { l: '1 Day', v: '1', u: 'days' },
                      { l: '1 Month', v: '1', u: 'months' },
                      { l: '2 Months', v: '2', u: 'months' },
                      { l: '6 Months', v: '6', u: 'months' }
                    ].map((preset) => (
                      <button
                        key={preset.l}
                        type="button"
                        onClick={() => setPlanForm((p) => ({ ...p, durationValue: preset.v, durationUnit: preset.u }))}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-700 font-bold text-[10px]"
                      >
                        {preset.l}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">From Date (Optional)</label>
                    <input
                      type="date"
                      value={planForm.manualStartDate}
                      onChange={(e) => setPlanForm((p) => ({ ...p, manualStartDate: e.target.value }))}
                      className="w-full border border-slate-200 rounded-xl px-2.5 py-2 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Expiry End Date *</label>
                    <input
                      type="date"
                      required
                      value={planForm.manualEndDate}
                      onChange={(e) => setPlanForm((p) => ({ ...p, manualEndDate: e.target.value }))}
                      className="w-full border border-slate-200 rounded-xl px-2.5 py-2 font-semibold"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description / Notes</label>
                <textarea
                  rows={2}
                  value={planForm.description}
                  onChange={(e) => setPlanForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Optional details shown to vendor before subscribing..."
                  className="w-full border border-slate-200 rounded-xl px-3 py-2"
                />
              </div>

              <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={planForm.isActive}
                  onChange={(e) => setPlanForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="accent-amber-500"
                />
                <span>Plan Active & Visible to Vendors</span>
              </label>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm"
              >
                {saving ? 'Saving...' : editingPlanId ? 'Update Plan' : 'Create Plan'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Manual Vendor Validity Assign / Edit Modal */}
      {assignModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-lg font-black text-slate-900">
                {editingSubId ? 'Edit Vendor Validity Dates' : 'Grant / Set Vendor Validity'}
              </h3>
              <button onClick={() => setAssignModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveVendorSub} className="space-y-3.5 text-xs">
              {!editingSubId && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Select Vendor *</label>
                  <select
                    required
                    value={assignForm.vendorId}
                    onChange={(e) => setAssignForm((p) => ({ ...p, vendorId: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 font-semibold bg-white"
                  >
                    <option value="">-- Choose Approved Store --</option>
                    {vendors.map((v) => (
                      <option key={v._id} value={v._id}>{v.storeName} ({v.email || v.phone})</option>
                    ))}
                  </select>
                </div>
              )}

              {!editingSubId && plans.length > 0 && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Apply Plan Template (Optional)</label>
                  <select
                    value={assignForm.planId}
                    onChange={(e) => {
                      const chosen = plans.find((x) => x._id === e.target.value);
                      if (chosen) {
                        setAssignForm((p) => ({
                          ...p,
                          planId: chosen._id,
                          planName: chosen.name,
                          price: String(chosen.price),
                          endDate: chosen.validityMode === 'fixed_dates' && chosen.manualEndDate
                            ? toDateInput(chosen.manualEndDate)
                            : addCalendarPreview(p.startDate, chosen.durationValue, chosen.durationUnit)
                        }));
                      } else {
                        setAssignForm((p) => ({ ...p, planId: '' }));
                      }
                    }}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 font-semibold bg-white"
                  >
                    <option value="">Custom Manual Dates</option>
                    {plans.map((pl) => (
                      <option key={pl._id} value={pl._id}>{pl.name} (₹{pl.price})</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Plan Label</label>
                  <input
                    type="text"
                    value={assignForm.planName}
                    onChange={(e) => setAssignForm((p) => ({ ...p, planName: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={assignForm.price}
                    onChange={(e) => setAssignForm((p) => ({ ...p, price: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">From Date *</label>
                  <input
                    type="date"
                    required
                    value={assignForm.startDate}
                    onChange={(e) => setAssignForm((p) => ({ ...p, startDate: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-2.5 py-2 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">End Date *</label>
                  <input
                    type="date"
                    required
                    value={assignForm.endDate}
                    onChange={(e) => setAssignForm((p) => ({ ...p, endDate: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-2.5 py-2 font-semibold"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { l: '+1 Day', v: 1, u: 'days' },
                  { l: '+1 Month', v: 1, u: 'months' },
                  { l: '+2 Months', v: 2, u: 'months' },
                  { l: '+6 Months', v: 6, u: 'months' }
                ].map((q) => (
                  <button
                    key={q.l}
                    type="button"
                    onClick={() => setAssignForm((p) => ({ ...p, endDate: addCalendarPreview(p.startDate, q.v, q.u) }))}
                    className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-bold text-[10px]"
                  >
                    {q.l}
                  </button>
                ))}
              </div>

              {editingSubId && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Status</label>
                  <select
                    value={assignForm.status}
                    onChange={(e) => setAssignForm((p) => ({ ...p, status: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 font-bold bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="expired">Expired</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-sm"
              >
                {saving ? 'Saving...' : 'Save Subscription Dates'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
