import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, XCircle, Store, Tag, Package, RefreshCw, Sparkles } from 'lucide-react';
import api from '../../services/api';

export default function AdminNotificationRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [serviceRequests, setServiceRequests] = useState([]);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'services' | 'categories'
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [toast, setToast] = useState('');

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const [catRes, srvRes] = await Promise.all([
        api.request('/admin/category-requests').catch(() => null),
        api.request('/admin/service-requests').catch(() => null),
      ]);
      if (catRes?.success) setRequests(catRes.requests || []);
      if (srvRes?.success) setServiceRequests(srvRes.requests || []);
      window.dispatchEvent(new Event('admin-requests-updated'));
    } catch (err) {
      console.error('Failed to load notification requests:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const handleAction = async (id, action) => {
    setProcessingId(id);
    try {
      const res = await api.request(`/admin/category-requests/${id}/${action}`, {
        method: 'PUT',
      });
      if (res?.success) {
        setRequests((prev) => prev.filter((item) => item._id !== id));
        window.dispatchEvent(new Event('admin-requests-updated'));
        showToast(
          action === 'approve'
            ? 'Approved! Product is now live in User App & category added.'
            : 'Request rejected. Product remains hidden.'
        );
      }
    } catch (err) {
      alert(err.message || `Failed to ${action} request`);
    } finally {
      setProcessingId(null);
    }
  };

  const handleServiceAction = async (id, action) => {
    setProcessingId(id);
    try {
      const res = await api.request(`/admin/service-requests/${id}/${action}`, {
        method: 'PUT',
      });
      if (res?.success) {
        setServiceRequests((prev) => prev.filter((item) => item._id !== id));
        window.dispatchEvent(new Event('admin-requests-updated'));
        showToast(
          res.message ||
            (action === 'approve'
              ? 'Service approved and unlocked in the Vendor Panel!'
              : 'Service request rejected.')
        );
      }
    } catch (err) {
      alert(err.message || `Failed to ${action} service request`);
    } finally {
      setProcessingId(null);
    }
  };

  const showServiceSection = activeTab === 'all' || activeTab === 'services';
  const showCategorySection = activeTab === 'all' || activeTab === 'categories';
  const totalCount =
    (showServiceSection ? serviceRequests.length : 0) +
    (showCategorySection ? requests.length : 0);

  return (
    <div className="space-y-6">
      <div className="bg-[#0F172A] text-white rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400">
            <Bell className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">Notification Requests</h1>
            <p className="text-sm text-slate-300">
              Approve or reject Vendor New Service requests and custom category product submissions.
            </p>
          </div>
        </div>
        <button
          onClick={fetchRequests}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-white transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'all', label: `All Requests (${serviceRequests.length + requests.length})` },
          { id: 'services', label: `New Service Requests (${serviceRequests.length})` },
          { id: 'categories', label: `Custom Categories (${requests.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold border transition ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {toast ? (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-2xl text-sm font-semibold">
          {toast}
        </div>
      ) : null}

      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-500 font-medium">
          Loading pending requests...
        </div>
      ) : totalCount === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center">
          <Bell className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">No Pending Requests</h3>
          <p className="text-sm text-slate-500 mt-1">
            All vendor new service and custom category requests have been reviewed.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 1. Vendor New Service Requests */}
          {showServiceSection &&
            serviceRequests.map((srvReq) => {
              const storeName = srvReq.vendor?.storeName || srvReq.vendorName || 'Vendor Store';
              const email = srvReq.vendor?.email || srvReq.vendorEmail || '';
              const isBusy = processingId === srvReq._id;

              return (
                <div
                  key={srvReq._id}
                  className="bg-white rounded-2xl border border-amber-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0 text-amber-600">
                      <Sparkles className="w-6 h-6" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                          <Store className="w-3.5 h-3.5" />
                          {storeName}
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold">
                          New Service Request
                        </span>
                      </div>
                      <h3 className="text-base font-extrabold text-slate-900">
                        Requested Service: {srvReq.serviceName}
                      </h3>
                      {!!email && <p className="text-xs text-slate-500">{email}</p>}
                      {!!srvReq.note && (
                        <p className="text-xs text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                          &ldquo;{srvReq.note}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      disabled={isBusy}
                      onClick={() => handleServiceAction(srvReq._id, 'reject')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-sm font-bold transition disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      Reject
                    </button>
                    <button
                      disabled={isBusy}
                      onClick={() => handleServiceAction(srvReq._id, 'approve')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Approve Service
                    </button>
                  </div>
                </div>
              );
            })}

          {/* 2. Custom Category Product Requests */}
          {showCategorySection &&
            requests.map((item) => {
              const storeName = item.vendor?.storeName || item.vendorName || 'Vendor Store';
              const img = item.primaryImage || item.image || item.images?.[0];
              const isBusy = processingId === item._id;

              return (
                <div
                  key={item._id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-16 h-16 rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200 flex items-center justify-center">
                      {img ? (
                        <img src={img} alt={item.title} className="w-full h-full object-cover" />
                      ) : (
                        <Package className="w-6 h-6 text-slate-400" />
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                          <Store className="w-3.5 h-3.5" />
                          {storeName}
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold">
                          <Tag className="w-3.5 h-3.5" />
                          Custom Category: {item.category}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900">
                        {item.title || item.name}
                      </h3>
                      <p className="text-sm text-slate-600 font-semibold">
                        ₹{item.price}{' '}
                        {item.mrp && item.mrp > item.price ? (
                          <span className="line-through text-slate-400 font-normal ml-1">
                            ₹{item.mrp}
                          </span>
                        ) : null}
                        {item.petType ? ` · ${item.petType}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      disabled={isBusy}
                      onClick={() => handleAction(item._id, 'reject')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-sm font-bold transition disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      Reject
                    </button>
                    <button
                      disabled={isBusy}
                      onClick={() => handleAction(item._id, 'approve')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Approve
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}
