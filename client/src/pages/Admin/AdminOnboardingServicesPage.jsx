import React, { useEffect, useState, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  FileEdit,
  Plus,
  Pencil,
  Trash2,
  Save,
  CheckCircle2,
  Sparkles,
  Store,
  Stethoscope,
  Scissors,
  Home,
  Truck,
  Layers,
  Eye,
  EyeOff,
  Sliders,
  ListPlus,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  X,
  Upload,
  MapPin,
  RotateCcw
} from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const ICON_OPTIONS = [
  { id: 'store', label: 'Store', Icon: Store },
  { id: 'stethoscope', label: 'Medical / Vet', Icon: Stethoscope },
  { id: 'scissors', label: 'Grooming / Spa', Icon: Scissors },
  { id: 'home', label: 'Boarding / Home', Icon: Home },
  { id: 'truck', label: 'Van / Mobile', Icon: Truck },
  { id: 'sparkles', label: 'Custom / Care', Icon: Sparkles }
];

const SECTION_LABELS = {
  basic: 'Step 1: Store & Owner Information',
  kyc: 'Step 2: KYC, Licences, PAN & Aadhaar',
  bank: 'Step 3: Bank Account & Payouts',
  location: 'Step 4: Store Location & GPS Pin',
  photos: 'Step 5: Store Photographs & Branding'
};

export default function AdminOnboardingServicesPage() {
  const [searchParams] = useSearchParams();
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const persistLockRef = useRef(false);
  const [toast, setToast] = useState('');
  const [activeTab, setActiveTab] = useState(() => {
    const t = searchParams.get('tab');
    return t === 'form' || t === 'fields' ? 'fields' : t === 'custom' ? 'custom' : t === 'settings' ? 'settings' : 'services';
  }); // 'services' | 'fields' | 'custom' | 'settings'

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'form' || t === 'fields') setActiveTab('fields');
    else if (t === 'custom' || t === 'settings' || t === 'services') setActiveTab(t);
  }, [searchParams]);

  // Add New Section Modal State
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [sectionForm, setSectionForm] = useState({
    title: '',
    subtitle: '',
    enabled: true
  });

  // Add / Edit Service Modal State
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingServiceIdx, setEditingServiceIdx] = useState(null);
  const [serviceForm, setServiceForm] = useState({
    id: '',
    name: '',
    description: '',
    icon: 'sparkles',
    enabled: true,
    supportsDeliveryChannels: false
  });

  // Add / Edit Custom Field Modal State
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [editingCustomIdx, setEditingCustomIdx] = useState(null);
  const [customForm, setCustomForm] = useState({
    id: '',
    section: 'basic',
    label: '',
    placeholder: '',
    fieldType: 'text',
    optionsText: '',
    required: false,
    enabled: true
  });

  const getToken = () => localStorage.getItem('paw_admin_token') || localStorage.getItem('paw_token');

  const showNotice = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const fetchConfig = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/platform/onboarding-config`);
      const data = await res.json();
      if (data?.success && data.config) {
        setConfig(data.config);
      }
    } catch (err) {
      console.error('Failed to load onboarding config:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  const persistConfig = async (nextConfig, successMsg = 'Onboarding form & services saved live!') => {
    if (persistLockRef.current) return;
    persistLockRef.current = true;
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/platform/onboarding-config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ config: nextConfig })
      });
      const data = await res.json();
      if (data?.success && data.config) {
        setConfig(data.config);
        showNotice(successMsg);
      } else {
        alert(data?.message || 'Could not save onboarding configuration.');
      }
    } catch (err) {
      alert(err.message || 'Network error while saving.');
    } finally {
      persistLockRef.current = false;
      setSaving(false);
    }
  };

  // --- Service CRUD Helpers ---
  const openAddService = () => {
    setEditingServiceIdx(null);
    setServiceForm({
      id: '',
      name: '',
      description: '',
      icon: 'sparkles',
      enabled: true,
      supportsDeliveryChannels: false
    });
    setServiceModalOpen(true);
  };

  const openEditService = (srv, idx) => {
    setEditingServiceIdx(idx);
    setServiceForm({
      id: srv.id || srv.name,
      name: srv.name || srv.id,
      description: srv.description || '',
      icon: srv.icon || 'sparkles',
      enabled: srv.enabled !== false,
      supportsDeliveryChannels: Boolean(srv.supportsDeliveryChannels)
    });
    setServiceModalOpen(true);
  };

  const handleSaveServiceModal = (e) => {
    e.preventDefault();
    if (!config || saving || persistLockRef.current) return;
    const cleanName = serviceForm.name.trim();
    if (!cleanName) return;
    const resolvedId = (serviceForm.id.trim() || cleanName);
    const entry = {
      id: resolvedId,
      name: cleanName,
      description: serviceForm.description.trim() || 'Platform Care Service',
      icon: serviceForm.icon || 'sparkles',
      enabled: serviceForm.enabled !== false,
      supportsDeliveryChannels: Boolean(serviceForm.supportsDeliveryChannels)
    };
    const nextServices = [...(config.services || [])];
    const idLow = entry.id.toLowerCase();
    const nameLow = entry.name.toLowerCase();
    const hasDup = nextServices.some((s, i) => {
      if (editingServiceIdx !== null && i === editingServiceIdx) return false;
      const sId = String(s.id || '').trim().toLowerCase();
      const sName = String(s.name || '').trim().toLowerCase();
      return (sId && (sId === idLow || sId === nameLow)) || (sName && (sName === nameLow || sName === idLow));
    });
    if (hasDup) {
      alert('A service with this name or ID already exists.');
      return;
    }
    if (editingServiceIdx !== null && editingServiceIdx >= 0) {
      nextServices[editingServiceIdx] = entry;
    } else {
      nextServices.push(entry);
    }
    const nextConfig = { ...config, services: nextServices };
    setServiceModalOpen(false);
    persistConfig(nextConfig, `Service "${cleanName}" saved & synced across Website & Partner App!`);
  };

  const moveService = (idx, dir) => {
    if (!config || saving || persistLockRef.current) return;
    const next = [...(config.services || [])];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    persistConfig({ ...config, services: next }, 'Service display order updated!');
  };

  const deleteService = (idx) => {
    if (!config || saving || persistLockRef.current) return;
    const srv = config.services[idx];
    if (!window.confirm(`Remove "${srv?.name || srv?.id}" from Vendor Onboarding & Platform Services?`)) return;
    const nextServices = config.services.filter((_, i) => i !== idx);
    persistConfig({ ...config, services: nextServices }, `Removed "${srv?.name || srv?.id}".`);
  };

  // --- Built-in & Dynamic Section + Field Helpers ---
  const orderedSectionKeys = (() => {
    if (!config?.sections) return [];
    const rawOrder = Array.isArray(config.sectionOrder) ? config.sectionOrder : [];
    const out = [];
    for (const k of rawOrder) {
      if (config.sections[k] && !out.includes(k)) out.push(k);
    }
    for (const k of Object.keys(config.sections)) {
      if (!out.includes(k)) out.push(k);
    }
    return out;
  })();

  const updateSection = (secKey, patch) => {
    setConfig((prev) => ({
      ...prev,
      sections: {
        ...prev.sections,
        [secKey]: {
          ...prev.sections[secKey],
          ...patch
        }
      }
    }));
  };

  const openAddSectionModal = () => {
    setSectionForm({ title: '', subtitle: '', enabled: true });
    setSectionModalOpen(true);
  };

  const handleSaveNewSection = (e) => {
    e.preventDefault();
    if (!config || saving || persistLockRef.current) return;
    const cleanTitle = sectionForm.title.trim();
    if (!cleanTitle) return;
    const newKey = `sec_${Date.now()}`;
    const nextSections = {
      ...(config.sections || {}),
      [newKey]: {
        title: cleanTitle,
        subtitle: sectionForm.subtitle.trim(),
        enabled: sectionForm.enabled !== false,
        isCustom: true
      }
    };
    const nextOrder = [...orderedSectionKeys, newKey];
    const nextConfig = {
      ...config,
      sections: nextSections,
      sectionOrder: nextOrder
    };
    setSectionModalOpen(false);
    persistConfig(nextConfig, `Added new section "${cleanTitle}"!`);
  };

  const moveSection = (secKey, dir) => {
    if (!config || saving || persistLockRef.current) return;
    const idx = orderedSectionKeys.indexOf(secKey);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= orderedSectionKeys.length) return;
    const nextOrder = [...orderedSectionKeys];
    [nextOrder[idx], nextOrder[target]] = [nextOrder[target], nextOrder[idx]];
    persistConfig({ ...config, sectionOrder: nextOrder }, 'Section order updated!');
  };

  const deleteSection = (secKey) => {
    if (!config || saving || persistLockRef.current) return;
    const secTitle = config.sections?.[secKey]?.title || SECTION_LABELS[secKey] || secKey;
    if (!window.confirm(`Delete section "${secTitle}" and all fields inside it from Vendor Onboarding?`)) return;
    const nextSections = { ...(config.sections || {}) };
    delete nextSections[secKey];
    const nextOrder = orderedSectionKeys.filter((k) => k !== secKey);
    const nextFields = (config.fields || []).filter((f) => f.section !== secKey);
    const removedStandardKeys = (config.fields || []).filter((f) => f.section === secKey).map((f) => f.key);
    const nextDeletedFields = Array.from(new Set([...(config.deletedFields || []), ...removedStandardKeys]));
    const nextCustomFields = (config.customFields || []).filter((cf) => cf.section !== secKey);
    const isBuiltIn = Boolean(SECTION_LABELS[secKey]);
    const nextDeletedSections = isBuiltIn
      ? Array.from(new Set([...(config.deletedSections || []), secKey]))
      : (config.deletedSections || []);
    const nextConfig = {
      ...config,
      sections: nextSections,
      sectionOrder: nextOrder,
      fields: nextFields,
      customFields: nextCustomFields,
      deletedSections: nextDeletedSections,
      deletedFields: nextDeletedFields
    };
    persistConfig(nextConfig, `Deleted section "${secTitle}".`);
  };

  const updateField = (fieldKey, patch) => {
    setConfig((prev) => ({
      ...prev,
      fields: (prev.fields || []).map((f) => (f.key === fieldKey ? { ...f, ...patch } : f))
    }));
  };

  const removeStandardField = (fieldKey, label) => {
    if (!config || saving || persistLockRef.current) return;
    if (!window.confirm(`Remove field "${label || fieldKey}" from the Vendor Onboarding Form?`)) return;
    const nextFields = (config.fields || []).filter((f) => f.key !== fieldKey);
    const nextDeletedFields = Array.from(new Set([...(config.deletedFields || []), fieldKey]));
    persistConfig(
      { ...config, fields: nextFields, deletedFields: nextDeletedFields },
      `Removed field "${label || fieldKey}".`
    );
  };

  const restoreDeletedDefaults = () => {
    if (!config || saving || persistLockRef.current) return;
    if (!window.confirm('Restore all deleted default sections and standard fields?')) return;
    persistConfig(
      { ...config, deletedSections: [], deletedFields: [] },
      'Restored all default sections & fields!'
    );
  };

  // --- Custom Field CRUD ---
  const openAddCustomField = (targetSectionKey = null) => {
    setEditingCustomIdx(null);
    setCustomForm({
      id: `cf_${Date.now()}`,
      section: targetSectionKey || orderedSectionKeys[0] || 'basic',
      label: '',
      placeholder: '',
      fieldType: 'text',
      optionsText: '',
      required: false,
      enabled: true
    });
    setCustomModalOpen(true);
  };

  const openEditCustomField = (cf, idx) => {
    setEditingCustomIdx(idx);
    setCustomForm({
      id: cf.id,
      section: cf.section || 'basic',
      label: cf.label || '',
      placeholder: cf.placeholder || '',
      fieldType: cf.fieldType || 'text',
      optionsText: Array.isArray(cf.options) ? cf.options.join(', ') : '',
      required: Boolean(cf.required),
      enabled: cf.enabled !== false
    });
    setCustomModalOpen(true);
  };

  const handleSaveCustomField = (e) => {
    e.preventDefault();
    if (!config || !customForm.label.trim() || saving || persistLockRef.current) return;
    const entry = {
      id: customForm.id || `cf_${Date.now()}`,
      section: customForm.section || 'basic',
      label: customForm.label.trim(),
      placeholder: customForm.placeholder.trim(),
      fieldType: customForm.fieldType || 'text',
      options: customForm.fieldType === 'select'
        ? customForm.optionsText.split(',').map((o) => o.trim()).filter(Boolean)
        : [],
      required: Boolean(customForm.required),
      enabled: customForm.enabled !== false
    };
    const nextCustom = [...(config.customFields || [])];
    if (editingCustomIdx !== null && editingCustomIdx >= 0) {
      nextCustom[editingCustomIdx] = entry;
    } else {
      nextCustom.push(entry);
    }
    setCustomModalOpen(false);
    persistConfig({ ...config, customFields: nextCustom }, `Custom field "${entry.label}" saved!`);
  };

  const deleteCustomField = (idx) => {
    if (!config) return;
    const cf = config.customFields[idx];
    if (!window.confirm(`Delete custom question "${cf?.label}"?`)) return;
    const nextCustom = config.customFields.filter((_, i) => i !== idx);
    persistConfig({ ...config, customFields: nextCustom }, `Deleted custom field "${cf?.label}".`);
  };

  if (loading || !config) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-500 font-semibold">
        Loading Onboarding Form & Platform Services Configuration...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-lg border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#FFB703]/20 text-[#FFB703] border border-[#FFB703]/30 flex items-center justify-center shrink-0">
            <FileEdit className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                Complete Admin Access
              </span>
            </div>
            <h1 className="font-heading font-black text-xl sm:text-2xl mt-0.5">
              Onboarding Form & Services Control
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              Add/edit Vendor Business Services, customize every Onboarding Form step & field, or add custom onboarding questions for Web & Partner App.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fetchConfig}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reload
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => persistConfig(config)}
            className="px-5 py-2.5 rounded-xl bg-[#FFB703] hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-md disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save All Form Changes'}
          </button>
        </div>
      </div>

      {toast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Quick Shortcut Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Link
          to="/admin/vendors"
          className="bg-white hover:border-amber-400 border border-slate-200 rounded-2xl p-4 flex items-center justify-between transition-all"
        >
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase">Submitted Applications</p>
            <p className="text-sm font-black text-slate-900 mt-0.5">Edit Any Vendor Application</p>
          </div>
          <span className="text-xs font-black text-amber-600">Open →</span>
        </Link>
        <Link
          to="/admin/pet-van-services"
          className="bg-white hover:border-amber-400 border border-slate-200 rounded-2xl p-4 flex items-center justify-between transition-all"
        >
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase">Mobile Van Catalog</p>
            <p className="text-sm font-black text-slate-900 mt-0.5">Manage Pet Van Sub-Services</p>
          </div>
          <span className="text-xs font-black text-amber-600">Manage →</span>
        </Link>
        <Link
          to="/admin/categories"
          className="bg-white hover:border-amber-400 border border-slate-200 rounded-2xl p-4 flex items-center justify-between transition-all"
        >
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase">Catalog & Home</p>
            <p className="text-sm font-black text-slate-900 mt-0.5">Categories & Banners</p>
          </div>
          <span className="text-xs font-black text-amber-600">Edit →</span>
        </Link>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'services', label: `Platform Services (${(config.services || []).length})`, icon: Sparkles },
          { id: 'fields', label: `Edit Onboarding Form (${orderedSectionKeys.length})`, icon: Sliders },
          { id: 'custom', label: `Custom Questions (${(config.customFields || []).length})`, icon: ListPlus },
          { id: 'settings', label: 'Header, Messages & Registration Fee', icon: Layers }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 rounded-xl text-xs font-extrabold border flex items-center gap-2 transition ${
                active
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PLATFORM SERVICES */}
      {activeTab === 'services' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-heading font-black text-base sm:text-lg text-slate-900">
                Vendor Business Services (Onboarding & Store Offerings)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Any service added, renamed, hidden, or deleted here updates Website Onboarding, Partner App Onboarding, and Vendor Service Requests automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddService}
              className="px-4 py-2.5 rounded-xl bg-[#FFB703] hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add New Service
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {(config.services || []).map((srv, idx) => {
              const iconMeta = ICON_OPTIONS.find((i) => i.id === srv.icon) || ICON_OPTIONS[5];
              const Icon = iconMeta.Icon;
              const active = srv.enabled !== false;
              return (
                <div
                  key={`${srv.id}-${idx}`}
                  className={`p-4 rounded-2xl border flex items-start justify-between gap-3 ${
                    active ? 'bg-slate-50/70 border-slate-200' : 'bg-rose-50/40 border-rose-200 opacity-75'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${active ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-500'}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-bold text-sm text-slate-900 truncate">{srv.name}</h3>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                          {active ? 'Active' : 'Hidden'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{srv.description || 'Platform Care Service'}</p>
                      <p className="text-[10px] font-mono text-slate-400 mt-1 truncate">ID: {srv.id}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveService(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveService(idx, 1)}
                      disabled={idx === config.services.length - 1}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditService(srv, idx)}
                      className="p-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100"
                      title="Edit service"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteService(idx)}
                      className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100"
                      title="Delete service"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: COMPLETE VISUAL ONBOARDING FORM EDITOR */}
      {activeTab === 'fields' && (
        <div className="space-y-5">
          {/* Builder Controls Header */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="font-heading font-black text-base sm:text-lg text-slate-900">
                Complete Vendor Onboarding Registration Form
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                View &amp; edit the exact form vendors see during registration. Add new sections or fields, edit labels/placeholders, or delete any field/section.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {((config.deletedSections || []).length > 0 || (config.deletedFields || []).length > 0) && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={restoreDeletedDefaults}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore Defaults
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={openAddSectionModal}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4 text-[#FFB703]" />
                Add New Section
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => openAddCustomField()}
                className="px-4 py-2 rounded-xl bg-[#FFB703] hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Add New Field
              </button>
            </div>
          </div>

          {/* Vendor Onboarding Form Banner Preview */}
          <div className="bg-linear-to-br from-slate-900 via-slate-800 to-slate-900 text-white rounded-3xl p-5 sm:p-6 border border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 flex-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                Vendor Registration Header (What Vendors See)
              </span>
              <input
                type="text"
                value={config.heroTitle || ''}
                onChange={(e) => setConfig({ ...config, heroTitle: e.target.value })}
                className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-1.5 text-lg font-heading font-black text-white focus:outline-none focus:border-amber-400"
              />
              <input
                type="text"
                value={config.heroSubtitle || ''}
                onChange={(e) => setConfig({ ...config, heroSubtitle: e.target.value })}
                className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          {/* All Active Sections in Vendor Form Order */}
          {orderedSectionKeys.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-10 text-center space-y-3">
              <p className="text-sm font-bold text-slate-700">No sections in the onboarding form.</p>
              <button
                type="button"
                onClick={openAddSectionModal}
                className="px-4 py-2 rounded-xl bg-[#FFB703] text-slate-950 font-black text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Add First Section
              </button>
            </div>
          ) : (
            orderedSectionKeys.map((secKey, secIdx) => {
              const sec = config.sections?.[secKey] || { title: SECTION_LABELS[secKey] || secKey, subtitle: '', enabled: true };
              const secFields = (config.fields || []).filter((f) => f.section === secKey);
              const secCustomFields = (config.customFields || [])
                .map((cf, origIdx) => ({ ...cf, _origIdx: origIdx }))
                .filter((cf) => cf.section === secKey);

              return (
                <div
                  key={secKey}
                  className={`bg-white rounded-3xl border p-5 sm:p-6 space-y-4 ${
                    sec.enabled !== false ? 'border-slate-200' : 'border-rose-200 bg-rose-50/30 opacity-80'
                  }`}
                >
                  {/* Section Header & Actions */}
                  <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                    <div className="flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black uppercase">
                          Step / Section {secIdx + 1}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">key: {secKey}</span>
                        {sec.isCustom && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                            Custom Section
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">
                            Section Heading
                          </label>
                          <input
                            type="text"
                            value={sec.title || ''}
                            onChange={(e) => updateSection(secKey, { title: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">
                            Section Subtitle
                          </label>
                          <input
                            type="text"
                            value={sec.subtitle || ''}
                            onChange={(e) => updateSection(secKey, { subtitle: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-700"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 xl:pt-5">
                      <button
                        type="button"
                        onClick={() => moveSection(secKey, -1)}
                        disabled={secIdx === 0 || saving}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-30"
                        title="Move Section Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSection(secKey, 1)}
                        disabled={secIdx === orderedSectionKeys.length - 1 || saving}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-30"
                        title="Move Section Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSection(secKey, { enabled: sec.enabled === false })}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
                          sec.enabled !== false
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-200 border-slate-300 text-slate-600'
                        }`}
                      >
                        {sec.enabled !== false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        {sec.enabled !== false ? 'Visible' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => openAddCustomField(secKey)}
                        className="px-3 py-2 rounded-xl bg-[#FFB703] hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Field
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => deleteSection(secKey)}
                        className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs flex items-center gap-1"
                        title="Delete Section"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Section
                      </button>
                    </div>
                  </div>

                  {/* Fields Grid inside Section (Visual Form Preview + Inline Controls) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {secFields.map((field) => {
                      const isUpload = field.key === 'profilePic' || field.key.startsWith('kycDocs.') || field.key.startsWith('photos.');
                      const isServices = field.key === 'businessTypes';
                      const isLocation = field.key.startsWith('location.');
                      return (
                        <div
                          key={field.key}
                          className={`rounded-2xl border p-3.5 space-y-2.5 ${
                            isServices ? 'md:col-span-2' : ''
                          } ${field.enabled !== false ? 'bg-slate-50/70 border-slate-200' : 'bg-rose-50/40 border-rose-200 opacity-70'}`}
                        >
                          {/* Vendor Form Widget Preview */}
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-xs font-extrabold text-slate-900">
                                {field.label || field.key}{field.required ? ' *' : ''}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400">{field.key}</span>
                            </div>

                            {isServices ? (
                              <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-white border border-slate-200">
                                {(config.services || []).filter((s) => s.enabled !== false).map((s) => (
                                  <span
                                    key={s.id}
                                    className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-bold text-slate-800"
                                  >
                                    {s.name}
                                  </span>
                                ))}
                              </div>
                            ) : isUpload ? (
                              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white border border-dashed border-slate-300 text-slate-500 text-xs">
                                <Upload className="w-4 h-4 text-amber-600 shrink-0" />
                                <span className="truncate">{field.placeholder || 'Upload Photo / Document'}</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-400">
                                {isLocation && <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                                <span className="truncate">{field.placeholder || `Vendor enters ${field.label || field.key}...`}</span>
                              </div>
                            )}
                          </div>

                          {/* Admin Edit + Remove Controls */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/80">
                            <input
                              type="text"
                              value={field.label || ''}
                              onChange={(e) => updateField(field.key, { label: e.target.value })}
                              placeholder="Edit field label..."
                              className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-slate-900"
                            />
                            <input
                              type="text"
                              value={field.placeholder || ''}
                              onChange={(e) => updateField(field.key, { placeholder: e.target.value })}
                              placeholder="Edit placeholder..."
                              className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-700"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateField(field.key, { enabled: field.enabled === false })}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 ${
                                field.enabled !== false
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                  : 'bg-slate-200 border-slate-300 text-slate-600'
                              }`}
                            >
                              {field.enabled !== false ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                              {field.enabled !== false ? 'Visible' : 'Hidden'}
                            </button>
                            <button
                              type="button"
                              onClick={() => updateField(field.key, { required: !field.required })}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                field.required
                                  ? 'bg-amber-100 border-amber-300 text-amber-900'
                                  : 'bg-white border-slate-200 text-slate-500'
                              }`}
                            >
                              {field.required ? 'Required *' : 'Optional'}
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => removeStandardField(field.key, field.label)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100 flex items-center gap-1"
                              title="Remove field from form"
                            >
                              <Trash2 className="w-3 h-3" />
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {/* Custom Fields placed in this Section */}
                    {secCustomFields.map((cf) => (
                      <div
                        key={cf.id}
                        className={`rounded-2xl border p-3.5 space-y-2.5 ${
                          cf.enabled !== false ? 'bg-indigo-50/40 border-indigo-200' : 'bg-slate-100 border-slate-200 opacity-70'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-extrabold text-slate-900">
                              {cf.label}{cf.required ? ' *' : ''}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 uppercase">
                              {cf.fieldType}
                            </span>
                          </div>
                          {cf.fieldType === 'image' ? (
                            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white border border-dashed border-indigo-300 text-slate-500 text-xs">
                              <Upload className="w-4 h-4 text-indigo-600 shrink-0" />
                              <span className="truncate">{cf.placeholder || 'Upload Document / Photo'}</span>
                            </div>
                          ) : cf.fieldType === 'select' ? (
                            <div className="px-3 py-2 rounded-xl bg-white border border-indigo-200 text-xs text-slate-600">
                              Dropdown: {(cf.options || []).join(' | ') || 'Options'}
                            </div>
                          ) : (
                            <div className="px-3 py-2 rounded-xl bg-white border border-indigo-200 text-xs text-slate-400">
                              {cf.placeholder || `Vendor enters ${cf.label}...`}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-indigo-100">
                          <button
                            type="button"
                            onClick={() => openEditCustomField(cf, cf._origIdx)}
                            className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50 flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => deleteCustomField(cf._origIdx)}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700 hover:bg-rose-100 flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {secFields.length === 0 && secCustomFields.length === 0 && (
                    <div className="p-6 rounded-2xl border border-dashed border-slate-300 text-center text-xs text-slate-500 space-y-2">
                      <p>This section has no fields yet.</p>
                      <button
                        type="button"
                        onClick={() => openAddCustomField(secKey)}
                        className="px-3 py-1.5 rounded-lg bg-[#FFB703] text-slate-950 font-black text-xs inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Field to this Section
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Final Declaration & Registration Fee Summary Preview */}
          <div className="bg-amber-50/70 rounded-3xl border border-amber-200 p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black text-amber-900 uppercase">
                Final Submission Step (Vendor Declaration{config.showOnboardingFee !== false ? ` & Fee ₹${config.onboardingFeeAmount ?? 2499}` : ''})
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="text-xs font-bold text-indigo-700 hover:underline"
              >
                Edit Declaration / Fee →
              </button>
            </div>
            <p className="text-xs text-slate-700 bg-white rounded-xl p-3 border border-amber-200/80">
              {config.declarationText}
            </p>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() => persistConfig(config)}
              className="px-6 py-3 rounded-xl bg-[#FFB703] hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-2 shadow-md"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Full Onboarding Form'}
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: CUSTOM ONBOARDING QUESTIONS */}
      {activeTab === 'custom' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-heading font-black text-base sm:text-lg text-slate-900">
                Custom Onboarding Questions & Extra Documents
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Add extra text fields, dropdown choices, numeric inputs, or document/image upload slots directly to Website & Partner App onboarding forms.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddCustomField}
              className="px-4 py-2.5 rounded-xl bg-[#FFB703] hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Custom Field
            </button>
          </div>

          {(config.customFields || []).length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2">
              <ListPlus className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700">No custom onboarding fields yet</p>
              <p className="text-xs text-slate-500">Click &quot;Add Custom Field&quot; to ask vendors extra details (e.g. Veterinarian Reg No, Van RC Book, Experience Years).</p>
            </div>
          ) : (
            <div className="space-y-3">
              {(config.customFields || []).map((cf, idx) => (
                <div
                  key={cf.id || idx}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900">{cf.label}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase">
                        {cf.fieldType}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                        {SECTION_LABELS[cf.section] || cf.section}
                      </span>
                      {cf.required && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                          Required
                        </span>
                      )}
                      {cf.enabled === false && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                          Hidden
                        </span>
                      )}
                    </div>
                    {cf.placeholder && <p className="text-xs text-slate-500">Placeholder: {cf.placeholder}</p>}
                    {cf.fieldType === 'select' && cf.options?.length > 0 && (
                      <p className="text-xs text-slate-600">Options: {cf.options.join(', ')}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditCustomField(cf, idx)}
                      className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-indigo-700 hover:bg-indigo-50 flex items-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCustomField(idx)}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-100 flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: HEADER, MESSAGES & ONBOARDING FEE */}
      {activeTab === 'settings' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <h2 className="font-heading font-black text-base sm:text-lg text-slate-900 border-b border-slate-100 pb-3">
            Form Titles, Declaration, Approval Message & Onboarding Fee
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Onboarding Form Title</label>
              <input
                type="text"
                value={config.heroTitle || ''}
                onChange={(e) => setConfig({ ...config, heroTitle: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Onboarding Deposit / Fee (₹)</label>
              <input
                type="number"
                value={config.onboardingFeeAmount ?? 2499}
                onChange={(e) => setConfig({ ...config, onboardingFeeAmount: Number(e.target.value) || 0 })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Form Subtitle</label>
              <input
                type="text"
                value={config.heroSubtitle || ''}
                onChange={(e) => setConfig({ ...config, heroSubtitle: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Pending Approval Heading</label>
              <input
                type="text"
                value={config.pendingTitle || ''}
                onChange={(e) => setConfig({ ...config, pendingTitle: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold"
              />
            </div>
            <div className="flex items-end">
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.showOnboardingFee !== false}
                  onChange={(e) => setConfig({ ...config, showOnboardingFee: e.target.checked })}
                  className="accent-amber-500"
                />
                Display Onboarding Fee Summary on Review
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Pending Approval Message</label>
              <textarea
                rows={2}
                value={config.pendingMessage || ''}
                onChange={(e) => setConfig({ ...config, pendingMessage: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Vendor Declaration Checkbox Text</label>
              <textarea
                rows={2}
                value={config.declarationText || ''}
                onChange={(e) => setConfig({ ...config, declarationText: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => persistConfig(config)}
              className="px-6 py-3 rounded-xl bg-[#FFB703] hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-2 shadow-md"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
      )}

      {/* ADD / EDIT SERVICE MODAL */}
      {serviceModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="font-heading font-black text-base text-slate-900">
                {editingServiceIdx !== null ? 'Edit Platform Service' : 'Add New Platform Service'}
              </h3>
              <button type="button" onClick={() => setServiceModalOpen(false)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveServiceModal} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Service Display Name *</label>
                <input
                  type="text"
                  required
                  value={serviceForm.name}
                  onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })}
                  placeholder="e.g. Pet Training & Walking"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">System Service ID (stored on vendor)</label>
                <input
                  type="text"
                  value={serviceForm.id}
                  onChange={(e) => setServiceForm({ ...serviceForm, id: e.target.value })}
                  placeholder="Leave blank to match display name"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Short Description</label>
                <input
                  type="text"
                  value={serviceForm.description}
                  onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
                  placeholder="e.g. Certified trainers & daily pet walkers"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={serviceForm.enabled}
                    onChange={(e) => setServiceForm({ ...serviceForm, enabled: e.target.checked })}
                    className="accent-amber-500"
                  />
                  Active on Onboarding Form
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setServiceModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#FFB703] hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs">
                  {saving ? 'Saving...' : editingServiceIdx !== null ? 'Update Service' : 'Add Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD NEW SECTION MODAL */}
      {sectionModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="font-heading font-black text-base text-slate-900">
                Add New Onboarding Section
              </h3>
              <button type="button" onClick={() => setSectionModalOpen(false)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveNewSection} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Section Title *</label>
                <input
                  type="text"
                  required
                  value={sectionForm.title}
                  onChange={(e) => setSectionForm({ ...sectionForm, title: e.target.value })}
                  placeholder="e.g. Veterinarian Credentials & Certificates"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Section Subtitle (Optional)</label>
                <input
                  type="text"
                  value={sectionForm.subtitle}
                  onChange={(e) => setSectionForm({ ...sectionForm, subtitle: e.target.value })}
                  placeholder="e.g. Upload additional clinic/experience verification details"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sectionForm.enabled}
                  onChange={(e) => setSectionForm({ ...sectionForm, enabled: e.target.checked })}
                  className="accent-amber-500"
                />
                Visible on Vendor Registration Form
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setSectionModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#FFB703] hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs">
                  {saving ? 'Adding...' : 'Add Section'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT CUSTOM FIELD MODAL */}
      {customModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="font-heading font-black text-base text-slate-900">
                {editingCustomIdx !== null ? 'Edit Custom Onboarding Field' : 'Add Custom Onboarding Field'}
              </h3>
              <button type="button" onClick={() => setCustomModalOpen(false)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCustomField} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Field Question / Label *</label>
                <input
                  type="text"
                  required
                  value={customForm.label}
                  onChange={(e) => setCustomForm({ ...customForm, label: e.target.value })}
                  placeholder="e.g. Years of Pet Care Experience / Vet Reg Proof"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Onboarding Section</label>
                  <select
                    value={customForm.section}
                    onChange={(e) => setCustomForm({ ...customForm, section: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold"
                  >
                    {orderedSectionKeys.map((k) => (
                      <option key={k} value={k}>
                        {config.sections?.[k]?.title || SECTION_LABELS[k] || k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Field Input Type</label>
                  <select
                    value={customForm.fieldType}
                    onChange={(e) => setCustomForm({ ...customForm, fieldType: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold"
                  >
                    <option value="text">Short Text</option>
                    <option value="number">Number</option>
                    <option value="textarea">Long Text / Notes</option>
                    <option value="select">Dropdown Select</option>
                    <option value="image">Photo / Document Upload</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Placeholder / Hint</label>
                <input
                  type="text"
                  value={customForm.placeholder}
                  onChange={(e) => setCustomForm({ ...customForm, placeholder: e.target.value })}
                  placeholder="Optional hint for vendors..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              {customForm.fieldType === 'select' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Dropdown Options (comma separated)</label>
                  <input
                    type="text"
                    value={customForm.optionsText}
                    onChange={(e) => setCustomForm({ ...customForm, optionsText: e.target.value })}
                    placeholder="e.g. 0-1 Years, 1-3 Years, 3+ Years"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}
              <div className="flex gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={customForm.required}
                    onChange={(e) => setCustomForm({ ...customForm, required: e.target.checked })}
                    className="accent-amber-500"
                  />
                  Required Field *
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={customForm.enabled}
                    onChange={(e) => setCustomForm({ ...customForm, enabled: e.target.checked })}
                    className="accent-amber-500"
                  />
                  Visible on Form
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setCustomModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#FFB703] hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs">
                  {saving ? 'Saving...' : editingCustomIdx !== null ? 'Update Field' : 'Add Field'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
