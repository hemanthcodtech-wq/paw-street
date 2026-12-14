import React, { useState, useEffect } from 'react';
import { Layers, Plus, Trash2, Upload, X, CheckCircle2 } from 'lucide-react';
import api from '../../services/api';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export default function AdminCategoriesPage() {
  const [petCategories, setPetCategories] = useState([]);
  const [productCategories, setProductCategories] = useState([]);
  const [banners, setBanners] = useState([]);
  const [newPetName, setNewPetName] = useState('');
  const [newProdCat, setNewProdCat] = useState('');
  const [bannerImage, setBannerImage] = useState('');
  const [uploadingBannerImg, setUploadingBannerImg] = useState(false);
  const [uploadingExistingBannerId, setUploadingExistingBannerId] = useState(null);
  const [platformServices, setPlatformServices] = useState([]);
  const [newPlatformService, setNewPlatformService] = useState('');

  const getToken = () => localStorage.getItem('paw_admin_token') || localStorage.getItem('paw_token');

  useEffect(() => {
    fetch(`${API_BASE_URL}/platform/app-categories`)
      .then(r => r.json())
      .then(d => {
        if (d.success) {
          setPetCategories(d.petCategories || []);
          setProductCategories(d.productCategories || []);
          setBanners(d.banners || []);
        }
      });
    fetch(`${API_BASE_URL}/platform/services`)
      .then(r => r.json())
      .then(d => {
        if (d.success && Array.isArray(d.services)) {
          setPlatformServices(d.services);
        }
      })
      .catch(() => {});
  }, []);

  const saveAll = async (nextPets, nextProds, nextBanners) => {
    const res = await fetch(`${API_BASE_URL}/platform/app-categories`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({
        petCategories: nextPets ?? petCategories,
        productCategories: nextProds ?? productCategories,
        banners: nextBanners ?? banners
      })
    });
    const data = await res.json();
    if (data.success) {
      setPetCategories(data.petCategories);
      setProductCategories(data.productCategories);
      setBanners(data.banners);
    } else {
      alert(data?.message || 'Could not save categories and banners.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-lg border border-slate-800 flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-[#FFB703]/20 text-[#FFB703] flex items-center justify-center">
          <Layers className="w-6 h-6" />
        </div>
        <div>
          <h1 className="font-heading font-black text-xl sm:text-2xl">Categories & Home Banners</h1>
          <p className="text-xs text-slate-300">Manage Pet Filters, Food/Product Categories, and Home Page Banner Slides</p>
        </div>
      </div>

      {/* Pet Categories */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 space-y-3">
        <h2 className="font-bold text-slate-900 text-sm">Pet Categories (All Pets, Dogs, Cats...)</h2>
        <div className="flex flex-wrap gap-2">
          {petCategories.map((c) => (
            <span key={c.id} className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold flex items-center gap-2">
              {c.name}
              <button
                onClick={() => {
                  const next = petCategories.filter(x => x.id !== c.id);
                  saveAll(next, null, null);
                }}
                className="text-red-500 hover:text-red-700"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="New Pet Category (e.g. Rabbits)"
            value={newPetName}
            onChange={(e) => setNewPetName(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs flex-1"
          />
          <button
            onClick={() => {
              if (!newPetName.trim()) return;
              const next = [...petCategories, { id: newPetName.trim().toLowerCase().replace(/\s+/g, '-'), name: newPetName.trim(), icon: 'paw' }];
              setNewPetName('');
              saveAll(next, null, null);
            }}
            className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      </div>

      {/* Product / Food Categories */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 space-y-3">
        <h2 className="font-bold text-slate-900 text-sm">Food & Product Categories</h2>
        <div className="flex flex-wrap gap-2">
          {productCategories.map((cat) => (
            <span key={cat} className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold flex items-center gap-2">
              {cat}
              <button
                onClick={() => {
                  const next = productCategories.filter(x => x !== cat);
                  saveAll(null, next, null);
                }}
                className="text-red-500 hover:text-red-700"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="New Product Category (e.g. Supplements)"
            value={newProdCat}
            onChange={(e) => setNewProdCat(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs flex-1"
          />
          <button
            onClick={() => {
              if (!newProdCat.trim()) return;
              const next = [...productCategories, newProdCat.trim()];
              setNewProdCat('');
              saveAll(null, next, null);
            }}
            className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      </div>

      {/* App Home Page Banners (Clean Image Slides Only) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 space-y-3">
        <div>
          <h2 className="font-bold text-slate-900 text-sm">App Banner Slides ({banners.length})</h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Upload clean banner images for the mobile app home screen. No text overlays needed.
          </p>
        </div>
        <div className="space-y-2.5">
          {banners.map((b, idx) => (
            <div key={b.id || idx} className="p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {!!b.imageUrl && (
                  <img
                    src={b.imageUrl}
                    alt={`Banner ${idx + 1}`}
                    className="w-24 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-800">Banner #{idx + 1}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>{uploadingExistingBannerId === b.id ? 'Uploading...' : (b.imageUrl ? 'Change Image' : 'Upload Image')}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={Boolean(uploadingExistingBannerId)}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setUploadingExistingBannerId(b.id);
                          try {
                            const res = await api.uploadImage(file, 'pawnear/banners');
                            const uploadedUrl = res?.imageUrl || res?.url;
                            if (res?.success && uploadedUrl) {
                              const next = banners.map(x => x.id === b.id ? { id: x.id, imageUrl: uploadedUrl, badge: '', title: '', subtitle: '' } : x);
                              await saveAll(null, null, next);
                            } else {
                              alert(res?.message || 'Could not upload banner image.');
                            }
                          } catch (err) {
                            alert(err.message || 'Upload failed.');
                          } finally {
                            setUploadingExistingBannerId(null);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  const next = banners.filter(x => x.id !== b.id);
                  saveAll(null, null, next);
                }}
                className="p-2 rounded-lg bg-red-50 text-red-600 shrink-0 self-end sm:self-center"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3">
          <label className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
            uploadingBannerImg
              ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-wait'
              : 'bg-slate-900 hover:bg-slate-800 border-slate-900 text-white'
          }`}>
            <Upload className="w-3.5 h-3.5" />
            <span>{uploadingBannerImg ? 'Uploading...' : bannerImage ? 'Change Banner Image' : 'Upload Banner Image'}</span>
            <input
              type="file"
              accept="image/*"
              disabled={uploadingBannerImg}
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setUploadingBannerImg(true);
                try {
                  const res = await api.uploadImage(file, 'pawnear/banners');
                  const uploadedUrl = res?.imageUrl || res?.url;
                  if (res?.success && uploadedUrl) {
                    setBannerImage(uploadedUrl);
                  } else {
                    alert(res?.message || 'Could not upload banner image.');
                  }
                } catch (err) {
                  alert(err.message || 'Image upload failed.');
                } finally {
                  setUploadingBannerImg(false);
                }
              }}
            />
          </label>
          {bannerImage && (
            <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 rounded-xl px-2 py-1">
              <img src={bannerImage} alt="Banner Preview" className="w-10 h-6 rounded object-cover" />
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <button
                type="button"
                onClick={() => setBannerImage('')}
                className="text-slate-400 hover:text-red-600"
                title="Remove image"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <button
            disabled={uploadingBannerImg}
            onClick={() => {
              if (!bannerImage) {
                alert('Please upload a banner image.');
                return;
              }
              const next = [...banners, { id: `bnr-${Date.now()}`, badge: '', title: '', subtitle: '', imageUrl: bannerImage }];
              setBannerImage('');
              saveAll(null, null, next);
            }}
            className="px-4 py-2 bg-[#FFB703] text-slate-950 text-xs font-black rounded-xl flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" /> Add Banner Slide
          </button>
        </div>
      </div>

      {/* Platform Vendor Services (Onboarding & Vendor Service Expansion Requests) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 space-y-3">
        <div>
          <h2 className="font-bold text-slate-900 text-sm">Platform Store Services (Vendor Business Types)</h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Vendors can select these during onboarding or click &quot;Request New Services&quot; inside their Vendor Panel to request approval later.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {platformServices.map((srv) => (
            <span key={srv} className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-sky-900 flex items-center gap-2">
              {srv}
              <button
                onClick={async () => {
                  try {
                    const res = await fetch(`${API_BASE_URL}/platform/services?name=${encodeURIComponent(srv)}`, {
                      method: 'DELETE',
                      headers: { Authorization: `Bearer ${getToken()}` }
                    });
                    const d = await res.json();
                    if (d.success) setPlatformServices(d.services || []);
                  } catch (_) {}
                }}
                className="text-red-500 hover:text-red-700"
                title="Remove service"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Add New Platform Service (e.g. Pet Training & Walking)"
            value={newPlatformService}
            onChange={(e) => setNewPlatformService(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs flex-1"
          />
          <button
            onClick={async () => {
              const name = newPlatformService.trim();
              if (!name) return;
              try {
                const res = await fetch(`${API_BASE_URL}/platform/services`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
                  body: JSON.stringify({ name })
                });
                const d = await res.json();
                if (d.success) {
                  setPlatformServices(d.services || []);
                  setNewPlatformService('');
                }
              } catch (_) {}
            }}
            className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Service
          </button>
        </div>
      </div>
    </div>
  );
}
