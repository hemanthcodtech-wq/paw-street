import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FileText, ShieldCheck, RotateCcw, Plus, Edit2, Trash2, Save, X, RefreshCw } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const ADMIN_LEGAL_TABS = [
  { type: 'refund', label: 'Customer Refund Policy', to: '/admin/refund' },
  { type: 'vendor_refund', label: 'Vendor Refund Policy', to: '/admin/vendor-refund' },
  { type: 'terms', label: 'Customer Terms', to: '/admin/terms' },
  { type: 'privacy', label: 'Customer Privacy', to: '/admin/privacy' },
  { type: 'vendor_terms', label: 'Vendor Terms', to: '/admin/vendor-terms' },
  { type: 'vendor_privacy', label: 'Vendor Privacy', to: '/admin/vendor-privacy' }
];

const LEGAL_META = {
  terms: { title: 'Customer Terms & Conditions', target: 'Website & User App', Icon: FileText },
  privacy: { title: 'Customer Privacy Policy', target: 'Website & User App', Icon: ShieldCheck },
  refund: { title: 'Customer Refund Policy', target: 'Website & User App', Icon: RotateCcw },
  vendor_terms: { title: 'Vendor Terms & Conditions', target: 'Website & Partner App', Icon: FileText },
  vendor_privacy: { title: 'Vendor Privacy Policy', target: 'Website & Partner App', Icon: ShieldCheck },
  vendor_refund: { title: 'Vendor Refund Policy', target: 'Website & Partner App', Icon: RotateCcw }
};

export default function AdminLegalPage({ type = 'terms' }) {
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' });

  const meta = LEGAL_META[type] || LEGAL_META.terms;
  const pageTitle = meta.title;
  const HeaderIcon = meta.Icon;

  const getToken = () => localStorage.getItem('paw_admin_token') || localStorage.getItem('paw_token');

  const fetchPoints = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/legal/${type}?t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();
      if (data.success && Array.isArray(data.points)) {
        setPoints(data.points);
      } else {
        setStatusMsg({ type: 'error', text: data?.message || 'Failed to load policy points.' });
      }
    } catch (err) {
      console.error('Failed to fetch legal points:', err);
      setStatusMsg({ type: 'error', text: 'Failed to connect to server.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPoints();
    setEditingId(null);
    setShowAddForm(false);
    setStatusMsg({ type: '', text: '' });
  }, [type]);

  const handleAddPoint = async (e) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDesc.trim()) return;
    setSaving(true);
    setStatusMsg({ type: '', text: '' });
    try {
      const res = await fetch(`${API_BASE_URL}/legal/${type}/points`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ title: newTitle.trim(), description: newDesc.trim() })
      });
      const data = await res.json();
      if (data.success) {
        setPoints(data.points);
        setNewTitle('');
        setNewDesc('');
        setShowAddForm(false);
        setStatusMsg({ type: 'success', text: 'Policy point added & synced live.' });
      } else {
        setStatusMsg({ type: 'error', text: data?.message || 'Failed to add policy point.' });
      }
    } catch {
      setStatusMsg({ type: 'error', text: 'Network error while adding policy point.' });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePoint = async (pointId) => {
    if (!editTitle.trim() || !editDesc.trim()) return;
    setSaving(true);
    setStatusMsg({ type: '', text: '' });
    try {
      const res = await fetch(`${API_BASE_URL}/legal/${type}/points/${pointId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ title: editTitle.trim(), description: editDesc.trim() })
      });
      const data = await res.json();
      if (data.success) {
        setPoints(data.points);
        setEditingId(null);
        setStatusMsg({ type: 'success', text: 'Policy point updated live across website & app.' });
      } else {
        setStatusMsg({ type: 'error', text: data?.message || 'Failed to update policy point.' });
      }
    } catch {
      setStatusMsg({ type: 'error', text: 'Network error while updating policy point.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePoint = async (pointId) => {
    if (!window.confirm('Delete this point?')) return;
    setSaving(true);
    setStatusMsg({ type: '', text: '' });
    try {
      const res = await fetch(`${API_BASE_URL}/legal/${type}/points/${pointId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${getToken()}`
        }
      });
      const data = await res.json();
      if (data.success) {
        setPoints(data.points);
        setStatusMsg({ type: 'success', text: 'Policy point deleted.' });
      } else {
        setStatusMsg({ type: 'error', text: data?.message || 'Failed to delete policy point.' });
      }
    } catch {
      setStatusMsg({ type: 'error', text: 'Network error while deleting policy point.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Quick Policy Document Switcher */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-2xs">
        {ADMIN_LEGAL_TABS.map((tab) => {
          const active = tab.type === type;
          return (
            <Link
              key={tab.type}
              to={tab.to}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors ${
                active
                  ? 'bg-slate-900 text-[#FFB703] shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {statusMsg.text && (
        <div
          className={`px-4 py-3 rounded-2xl text-xs font-bold border ${
            statusMsg.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
          }`}
        >
          {statusMsg.text}
        </div>
      )}
      <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-lg border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FFB703]/20 text-[#FFB703] flex items-center justify-center">
            <HeaderIcon className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading font-black text-xl sm:text-2xl">{pageTitle}</h1>
            <p className="text-xs text-slate-300">
              Manage live {pageTitle} points displayed on {meta.target} ({points.length} points)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchPoints}
            disabled={loading}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="px-4 py-2 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs rounded-xl flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add New Point
          </button>
        </div>
      </div>

      {showAddForm && (
        <form onSubmit={handleAddPoint} className="bg-white rounded-2xl p-5 border border-amber-200 shadow-sm space-y-3">
          <h2 className="font-bold text-slate-900 text-sm">Add New {pageTitle} Point</h2>
          <input
            type="text"
            placeholder="Point Title (e.g. 21. Special Holiday Delivery)"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#FFB703]"
            required
          />
          <textarea
            rows={3}
            placeholder="Detailed description..."
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#FFB703]"
            required
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              Save Point
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl p-8 text-center text-slate-500 text-sm">Loading {pageTitle}...</div>
      ) : (
        <div className="space-y-3">
          {points.map((pt) => (
            <div key={pt._id} className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs">
              {editingId === pt._id ? (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold"
                  />
                  <textarea
                    rows={3}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setEditingId(null)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" /> Cancel
                    </button>
                    <button
                      onClick={() => handleUpdatePoint(pt._id)}
                      disabled={saving}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Save className="w-3.5 h-3.5" /> Update
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="font-bold text-slate-900 text-sm">{pt.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{pt.description}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => {
                        setEditingId(pt._id);
                        setEditTitle(pt.title);
                        setEditDesc(pt.description);
                      }}
                      className="p-2 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-800 transition-colors"
                      title="Edit"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeletePoint(pt._id)}
                      className="p-2 rounded-lg bg-slate-100 hover:bg-red-100 text-slate-700 hover:text-red-700 transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
