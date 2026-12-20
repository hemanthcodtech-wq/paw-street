import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  Store,
  Eye,
  Sparkles,
  X,
  Plus,
  Upload,
  ArrowLeft,
  Trash2,
  ChevronRight,
  MapPin,
  Phone,
  Package,
  BellRing
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { api } from '../../services/api';

const QUICK_REMOVE_REASONS = [
  'Dummy or test product listing uploaded',
  'Irrelevant, spam, or unclear product image',
  'Incomplete or misleading pricing / description',
  'Duplicate product listing',
  'Violates PAW NEAR quality & compliance guidelines'
];

export default function AdminProductsPage() {
  const {
    vendors = [],
    productsGovernance = [],
    approveProduct,
    removeProduct
  } = useAdmin();

  const [selectedVendorId, setSelectedVendorId] = useState(null);
  const [vendorSearch, setVendorSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'approved' | 'pending_approval' | 'rejected'
  const [selectedProductForAudit, setSelectedProductForAudit] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removeReason, setRemoveReason] = useState('');
  const [removing, setRemoving] = useState(false);
  const [toast, setToast] = useState('');

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [savingNew, setSavingNew] = useState(false);
  const [uploadingNewImg, setUploadingNewImg] = useState(false);
  const [newForm, setNewForm] = useState({
    vendorId: '',
    type: 'service',
    title: '',
    category: 'Grooming',
    deliveryChannel: 'both',
    price: '',
    mrp: '',
    stock: 25,
    petType: 'Dogs & Cats',
    durationMinutes: 45,
    visitingFee: 0,
    image: '',
    description: ''
  });

  const showNotice = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  // Map product counts per vendor
  const productCountByVendor = useMemo(() => {
    const map = {};
    for (const p of productsGovernance) {
      const vid = String(p.vendorId || '');
      if (!vid) continue;
      map[vid] = (map[vid] || 0) + 1;
    }
    return map;
  }, [productsGovernance]);

  const filteredVendors = useMemo(() => {
    const q = vendorSearch.trim().toLowerCase();
    const list = vendors.filter((v) => {
      if (!q) return true;
      return (
        String(v.storeName || '').toLowerCase().includes(q) ||
        String(v.fullName || '').toLowerCase().includes(q) ||
        String(v.email || '').toLowerCase().includes(q) ||
        String(v.phone || '').toLowerCase().includes(q) ||
        String(v.city || v.address || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const ca = productCountByVendor[String(a.id || a._id)] || 0;
      const cb = productCountByVendor[String(b.id || b._id)] || 0;
      return cb - ca;
    });
  }, [vendors, vendorSearch, productCountByVendor]);

  const selectedVendor = useMemo(() => {
    if (!selectedVendorId) return null;
    return vendors.find((v) => String(v.id || v._id) === String(selectedVendorId)) || null;
  }, [vendors, selectedVendorId]);

  const vendorProducts = useMemo(() => {
    if (!selectedVendor) return [];
    const vid = String(selectedVendor.id || selectedVendor._id);
    return productsGovernance.filter((p) => String(p.vendorId) === vid);
  }, [productsGovernance, selectedVendor]);

  const filteredVendorProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return vendorProducts.filter((p) => {
      const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
      const matchesSearch =
        !q ||
        String(p.title || '').toLowerCase().includes(q) ||
        String(p.category || '').toLowerCase().includes(q) ||
        String(p.notes || '').toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [vendorProducts, productSearch, statusFilter]);

  const openRemoveModal = (item) => {
    setRemoveTarget(item);
    setRemoveReason('');
  };

  const handleConfirmRemove = async (e) => {
    e.preventDefault();
    if (!removeTarget || removing) return;
    const cleanReason = removeReason.trim();
    if (!cleanReason) {
      alert('Please enter a reason for removing this listing so the vendor clearly knows why.');
      return;
    }
    setRemoving(true);
    try {
      const targetId = removeTarget.id || removeTarget._id;
      const targetTitle = removeTarget.title;
      await removeProduct(targetId, cleanReason);
      setRemoveTarget(null);
      setSelectedProductForAudit(null);
      setRemoveReason('');
      showNotice(`"${targetTitle}" removed! Push & In-App notification sent to vendor.`);
    } catch (err) {
      alert(err.message || 'Failed to remove listing.');
    } finally {
      setRemoving(false);
    }
  };

  const handleAdminCreateListing = async (e) => {
    e.preventDefault();
    if (!newForm.vendorId || !newForm.title.trim() || !newForm.price) {
      alert('Please choose a store, title, and price.');
      return;
    }
    setSavingNew(true);
    try {
      const tok = localStorage.getItem('paw_admin_token') || localStorage.getItem('paw_token');
      const base = import.meta.env.VITE_API_URL || 'https://pawsnear.com/api';
      const res = await fetch(`${base}/admin/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tok}`
        },
        body: JSON.stringify(newForm)
      });
      const data = await res.json();
      if (data?.success) {
        alert(data.message || 'Listing created!');
        setAddModalOpen(false);
        window.location.reload();
      } else {
        alert(data?.message || 'Could not create listing');
      }
    } catch (err) {
      alert(err.message || 'Network error');
    } finally {
      setSavingNew(false);
    }
  };

  const handleApprove = (id) => {
    approveProduct(id);
    setSelectedProductForAudit(null);
    showNotice('Listing approved!');
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-amber-400/50 flex items-center gap-2 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-[#FFB703] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="bg-amber-100 text-amber-900 border border-amber-300/80 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              Vendor Catalog
            </span>
          </div>
          <h1 className="font-heading font-black text-xl sm:text-2xl text-slate-900 tracking-tight">
            {selectedVendor ? `${selectedVendor.storeName} — Products` : 'Vendor Products'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {selectedVendor
              ? 'Inspect products & services added by this store or remove dummy / non-compliant listings.'
              : 'Click any vendor store below to inspect all products & services they have added.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {selectedVendor && (
            <button
              type="button"
              onClick={() => {
                setSelectedVendorId(null);
                setProductSearch('');
                setStatusFilter('all');
              }}
              className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#FFB703]" />
              <span>All Vendors</span>
            </button>
          )}
          <Link
            to="/admin/onboarding-config"
            className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-amber-400 text-slate-800 text-xs font-bold flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>Platform Services</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setNewForm((prev) => ({
                ...prev,
                vendorId:
                  selectedVendor?.id ||
                  selectedVendor?._id ||
                  vendors.find((v) => v.status === 'approved')?.id ||
                  vendors[0]?.id ||
                  ''
              }));
              setAddModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-[#FFB703] hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Service / Product</span>
          </button>
        </div>
      </div>

      {/* STEP 1: VENDOR CARDS LIST */}
      {!selectedVendor ? (
        <div className="space-y-4">
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Store className="w-4 h-4 text-amber-600" />
              <span>Registered Vendors ({filteredVendors.length})</span>
            </div>
            <div className="relative min-w-[260px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={vendorSearch}
                onChange={(e) => setVendorSearch(e.target.value)}
                placeholder="Search vendor store, owner, city or email..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs focus:outline-none focus:border-amber-400 font-medium"
              />
            </div>
          </div>

          {filteredVendors.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-2">
              <Store className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">No vendors found</p>
              <p className="text-xs text-slate-400">Try a different search keyword.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredVendors.map((v) => {
                const vid = String(v.id || v._id);
                const count = productCountByVendor[vid] || 0;
                const isApproved = v.status === 'approved';
                return (
                  <button
                    key={vid}
                    type="button"
                    onClick={() => setSelectedVendorId(vid)}
                    className="text-left bg-white hover:border-amber-400 rounded-3xl border border-slate-200/90 p-4 sm:p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-4 group"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200/70 overflow-hidden shrink-0 flex items-center justify-center">
                        {v.storeImage || v.photos?.storeFront ? (
                          <img
                            src={v.storeImage || v.photos?.storeFront}
                            alt={v.storeName}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : (
                          <span className="font-heading font-black text-lg text-amber-700">
                            {(v.storeName || 'S').charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              isApproved
                                ? 'bg-emerald-100 text-emerald-800'
                                : v.status === 'pending'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {v.status || 'pending'}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-[#FFB703] text-[10px] font-black flex items-center gap-1">
                            <Package className="w-3 h-3" />
                            {count} {count === 1 ? 'Listing' : 'Listings'}
                          </span>
                        </div>
                        <h3 className="font-heading font-black text-slate-900 text-sm sm:text-base truncate mt-1.5 group-hover:text-amber-700 transition-colors">
                          {v.storeName || 'Unnamed Store'}
                        </h3>
                        <p className="text-xs font-semibold text-slate-500 truncate">
                          {v.fullName || 'Vendor Owner'}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-[11px] text-slate-500 border-t border-slate-100 pt-3">
                      {v.phone && (
                        <p className="flex items-center gap-1.5 truncate">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{v.phone}</span>
                        </p>
                      )}
                      {(v.address || v.city) && (
                        <p className="flex items-center gap-1.5 truncate">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{v.address || v.city}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs font-black text-amber-700 group-hover:text-amber-600">
                      <span>View Store Products</span>
                      <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* STEP 2: SELECTED VENDOR PRODUCTS VIEW */
        <div className="space-y-5">
          {/* Selected Vendor Summary + Search */}
          <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-200 flex items-center justify-center font-heading font-black text-lg text-amber-800 shrink-0 overflow-hidden">
                  {selectedVendor.storeImage || selectedVendor.photos?.storeFront ? (
                    <img
                      src={selectedVendor.storeImage || selectedVendor.photos?.storeFront}
                      alt={selectedVendor.storeName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (selectedVendor.storeName || 'S').charAt(0).toUpperCase()
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-heading font-black text-base text-slate-900">
                      {selectedVendor.storeName}
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-slate-900 text-[#FFB703] text-[10px] font-black">
                      {vendorProducts.length} Total Listings
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {selectedVendor.fullName} {selectedVendor.phone ? `• ${selectedVendor.phone}` : ''}{' '}
                    {selectedVendor.email ? `• ${selectedVendor.email}` : ''}
                  </p>
                </div>
              </div>

              <div className="relative min-w-[240px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search this vendor's products..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs focus:outline-none focus:border-amber-400 font-medium"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-slate-100">
              {[
                { id: 'all', label: 'All Listings', count: vendorProducts.length },
                { id: 'approved', label: 'Live / Approved', count: vendorProducts.filter((p) => p.status === 'approved').length },
                { id: 'pending_approval', label: 'Pending', count: vendorProducts.filter((p) => p.status === 'pending_approval').length },
                { id: 'rejected', label: 'Rejected', count: vendorProducts.filter((p) => p.status === 'rejected').length }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 ${
                    statusFilter === tab.id
                      ? 'bg-[#FFB703] text-slate-950 font-black shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] px-1.5 rounded-full font-black ${
                      statusFilter === tab.id ? 'bg-slate-950 text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Vendor Products Grid */}
          {filteredVendorProducts.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-2">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                No products or services found for {selectedVendor.storeName}
              </p>
              <p className="text-xs text-slate-400">
                This store hasn&apos;t added any matching listings yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredVendorProducts.map((item) => {
                const isPending = item.status === 'pending_approval';
                const isApproved = item.status === 'approved';
                const discountPct =
                  item.mrp > item.price && item.mrp > 0
                    ? Math.round(((item.mrp - item.price) / item.mrp) * 100)
                    : 0;

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-3xl border border-slate-200/90 p-4 space-y-3.5 shadow-xs flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="relative">
                        <img
                          src={item.image || '/images/prod_drools.jpg'}
                          alt={item.title}
                          onError={(e) => {
                            e.currentTarget.src = '/images/prod_drools.jpg';
                          }}
                          className="w-full h-40 rounded-2xl object-cover bg-slate-100 border border-slate-200"
                        />
                        <span
                          className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider shadow-xs ${
                            isApproved
                              ? 'bg-emerald-600 text-white'
                              : isPending
                              ? 'bg-[#FFB703] text-slate-950 font-black'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {isPending ? 'Pending' : item.status}
                        </span>
                        <span className="absolute bottom-2.5 left-2.5 bg-slate-950/80 backdrop-blur-md text-white text-[10px] font-bold px-2 py-0.5 rounded-md">
                          {item.type === 'service' ? 'Service Package' : `Stock: ${item.stock}`}
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          {item.category}
                        </span>
                        <h3 className="font-heading font-black text-slate-900 text-sm line-clamp-2 mt-0.5">
                          {item.title}
                        </h3>
                      </div>

                      <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex items-center justify-between text-xs">
                        <div>
                          <span className="text-[10px] text-slate-400 block">PRICE / MRP</span>
                          <p className="font-black text-slate-900">
                            ₹{item.price}{' '}
                            {item.mrp > item.price && (
                              <span className="text-slate-400 line-through text-[11px]">₹{item.mrp}</span>
                            )}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 block">DISCOUNT</span>
                          <span className="text-emerald-600 font-bold text-xs">{discountPct}% OFF</span>
                        </div>
                      </div>

                      {item.notes && (
                        <p className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-200/80 line-clamp-2">
                          {item.notes}
                        </p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedProductForAudit(item)}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        {isPending && (
                          <button
                            type="button"
                            onClick={() => handleApprove(item.id)}
                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openRemoveModal(item)}
                          className="px-3 py-1.5 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 font-bold text-xs rounded-xl transition-colors flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Listing</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Inspect Product Modal */}
      {selectedProductForAudit &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4">
            <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-md max-h-[92vh] sm:max-h-[85vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-slate-900 text-white">
                <div className="min-w-0">
                  <h3 className="font-heading font-black text-sm text-white truncate">
                    {selectedProductForAudit.title}
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Store: {selectedProductForAudit.vendorName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProductForAudit(null)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
                <img
                  src={selectedProductForAudit.image || '/images/prod_drools.jpg'}
                  alt={selectedProductForAudit.title}
                  onError={(e) => {
                    e.currentTarget.src = '/images/prod_drools.jpg';
                  }}
                  className="w-full h-48 rounded-2xl object-cover border border-slate-200"
                />
                <div className="space-y-2">
                  <h4 className="font-heading font-black text-base text-slate-900">
                    {selectedProductForAudit.title}
                  </h4>
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold">CATEGORY</span>
                      <p className="font-bold text-slate-800">{selectedProductForAudit.category}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold">PRICE / MRP</span>
                      <p className="font-bold text-slate-800">
                        ₹{selectedProductForAudit.price} (MRP ₹{selectedProductForAudit.mrp})
                      </p>
                    </div>
                  </div>
                  {selectedProductForAudit.notes && (
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <span className="text-[10px] text-slate-400 block font-bold mb-1">DESCRIPTION</span>
                      <p className="text-slate-700 leading-relaxed">{selectedProductForAudit.notes}</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openRemoveModal(selectedProductForAudit)}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-black rounded-xl text-xs flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Listing</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedProductForAudit(null)}
                  className="px-4 py-2 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl text-xs"
                >
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Remove Listing + Reason + Push Notification Modal */}
      {removeTarget &&
        createPortal(
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
            <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-rose-100 bg-rose-50 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-heading font-black text-sm text-slate-900">
                      Remove Listing & Notify Vendor
                    </h3>
                    <p className="text-[11px] text-rose-700 font-semibold">
                      This will permanently remove &ldquo;{removeTarget.title}&rdquo;
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRemoveTarget(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleConfirmRemove} className="p-5 space-y-4 text-xs">
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 flex items-start gap-2.5 text-amber-950">
                  <BellRing className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-black">Status Bar + In-App Notification</p>
                    <p className="text-[11px] text-amber-800">
                      Vendor will immediately get <strong>&ldquo;Your list has been removed&rdquo;</strong> along with the reason you enter below.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Quick Reasons (Tap to fill)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_REMOVE_REASONS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRemoveReason(preset)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                          removeReason === preset
                            ? 'bg-slate-900 text-[#FFB703] border-slate-900'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-amber-400'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Reason for Removal * (Shown to Vendor)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={removeReason}
                    onChange={(e) => setRemoveReason(e.target.value)}
                    placeholder="e.g. Dummy product uploaded / Please upload a genuine pet product photo with valid pricing."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-900 focus:outline-none focus:border-rose-400"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setRemoveTarget(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={removing || !removeReason.trim()}
                    className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-black flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{removing ? 'Removing & Notifying...' : 'Remove Listing'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Add New Service / Product Modal */}
      {addModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
            <div className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white">
                <div>
                  <h3 className="font-heading font-black text-sm">Add New Service / Product Listing</h3>
                  <p className="text-[11px] text-slate-300">Admin publishes directly as Approved to any Store</p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleAdminCreateListing} className="p-5 space-y-3.5 overflow-y-auto text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Assign to Vendor Store *</label>
                  <select
                    required
                    value={newForm.vendorId}
                    onChange={(e) => setNewForm({ ...newForm, vendorId: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-bold text-slate-900"
                  >
                    <option value="">-- Select Vendor Store --</option>
                    {(vendors || []).map((v) => (
                      <option key={v.id || v._id} value={v.id || v._id}>
                        {v.storeName} ({v.status})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setNewForm({ ...newForm, type: 'service', category: 'Grooming' })}
                    className={`py-2.5 rounded-xl font-black border ${
                      newForm.type === 'service'
                        ? 'bg-amber-500 text-slate-950 border-amber-500'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    Service Listing
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewForm({ ...newForm, type: 'product', category: 'food' })}
                    className={`py-2.5 rounded-xl font-black border ${
                      newForm.type === 'product'
                        ? 'bg-amber-500 text-slate-950 border-amber-500'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    Retail Product
                  </button>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {newForm.type === 'service' ? 'Service Title *' : 'Product Title *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={newForm.title}
                    onChange={(e) => setNewForm({ ...newForm, title: e.target.value })}
                    placeholder={
                      newForm.type === 'service'
                        ? 'e.g. Full Veterinary Checkup / Haircut Spa'
                        : 'e.g. Royal Canin Adult Dog Food'
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-bold"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Category *</label>
                    <input
                      type="text"
                      required
                      value={newForm.category}
                      onChange={(e) => setNewForm({ ...newForm, category: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Pet Type</label>
                    <input
                      type="text"
                      value={newForm.petType}
                      onChange={(e) => setNewForm({ ...newForm, petType: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Selling Price (₹) *</label>
                    <input
                      type="number"
                      required
                      value={newForm.price}
                      onChange={(e) => setNewForm({ ...newForm, price: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">MRP (₹)</label>
                    <input
                      type="number"
                      value={newForm.mrp}
                      onChange={(e) => setNewForm({ ...newForm, mrp: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                    />
                  </div>
                </div>
                {newForm.type === 'service' ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Delivery Channel</label>
                      <select
                        value={newForm.deliveryChannel}
                        onChange={(e) => setNewForm({ ...newForm, deliveryChannel: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-bold"
                      >
                        <option value="both">Home &amp; In-Clinic</option>
                        <option value="home">At-Home Service Only</option>
                        <option value="clinic">In-Clinic Visit Only</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Visiting Fee (₹)</label>
                      <input
                        type="number"
                        value={newForm.visitingFee}
                        onChange={(e) => setNewForm({ ...newForm, visitingFee: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Initial Stock Quantity</label>
                    <input
                      type="number"
                      value={newForm.stock}
                      onChange={(e) => setNewForm({ ...newForm, stock: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                    />
                  </div>
                )}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Image Upload (Optional)</label>
                  <div className="flex items-center gap-2">
                    <label className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingNewImg ? 'Uploading...' : 'Upload Image'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setUploadingNewImg(true);
                          try {
                            const r = await api.uploadImage(f, 'pawnear/products');
                            if (r?.success && r.url) setNewForm((p) => ({ ...p, image: r.url }));
                          } finally {
                            setUploadingNewImg(false);
                          }
                        }}
                      />
                    </label>
                    {newForm.image && <span className="text-emerald-700 font-bold truncate flex-1">Uploaded ✓</span>}
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={newForm.description}
                    onChange={(e) => setNewForm({ ...newForm, description: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setAddModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingNew}
                    className="px-5 py-2 rounded-xl bg-[#FFB703] hover:bg-amber-400 text-slate-950 font-black"
                  >
                    {savingNew ? 'Publishing...' : 'Publish Live'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
