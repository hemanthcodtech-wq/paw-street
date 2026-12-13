import React, { useState, useEffect } from 'react';
import { Layers, Plus, Trash2, Save, Image as ImageIcon } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export default function AdminCategoriesPage() {
  const [petCategories, setPetCategories] = useState([]);
  const [productCategories, setProductCategories] = useState([]);
  const [banners, setBanners] = useState([]);
  const [newPetName, setNewPetName] = useState('');
  const [newProdCat, setNewProdCat] = useState('');
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerBadge, setBannerBadge] = useState('');
  const [bannerImage, setBannerImage] = useState('');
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

      {/* Home Page Banners */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 space-y-3">
        <h2 className="font-bold text-slate-900 text-sm">Home Page Banner Slides ({banners.length})</h2>
        <div className="space-y-2">
          {banners.map((b) => (
            <div key={b.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-black text-amber-600">{b.badge}</p>
                <p className="text-sm font-bold text-slate-900">{b.title}</p>
                <p className="text-xs text-slate-500">{b.subtitle}</p>
              </div>
              <button
                onClick={() => {
                  const next = banners.filter(x => x.id !== b.id);
                  saveAll(null, null, next);
                }}
                className="p-2 rounded-lg bg-red-50 text-red-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
          <input type="text" placeholder="Badge (e.g. MEGA PET CARNIVAL)" value={bannerBadge} onChange={(e) => setBannerBadge(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
          <input type="text" placeholder="Title (e.g. Up to 40% OFF)" value={bannerTitle} onChange={(e) => setBannerTitle(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
          <input type="text" placeholder="Subtitle" value={bannerSubtitle} onChange={(e) => setBannerSubtitle(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
          <input type="text" placeholder="Image URL" value={bannerImage} onChange={(e) => setBannerImage(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
        </div>
        <button
          onClick={() => {
            if (!bannerTitle.trim()) return;
            const next = [...banners, { id: `bnr-${Date.now()}`, badge: bannerBadge.trim(), title: bannerTitle.trim(), subtitle: bannerSubtitle.trim(), imageUrl: bannerImage.trim() }];
            setBannerBadge(''); setBannerTitle(''); setBannerSubtitle(''); setBannerImage('');
            saveAll(null, null, next);
          }}
          className="px-4 py-2 bg-[#FFB703] text-slate-950 text-xs font-black rounded-xl flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add Banner Slide
        </button>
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
