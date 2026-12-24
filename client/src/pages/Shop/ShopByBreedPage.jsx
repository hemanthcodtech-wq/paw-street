import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Search, X, PawPrint } from 'lucide-react';
import { api } from '../../services/api';

const PASTEL_BGS = [
  'bg-amber-50 border-amber-200',
  'bg-pink-50 border-pink-200',
  'bg-emerald-50 border-emerald-200',
  'bg-blue-50 border-blue-200',
  'bg-purple-50 border-purple-200',
  'bg-orange-50 border-orange-200',
];

export default function ShopByBreedPage() {
  const navigate = useNavigate();
  const [breeds, setBreeds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [petFilter, setPetFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const loadBreeds = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAppCategories();
      if (res?.success) {
        setBreeds(Array.isArray(res.shopByBreeds) ? res.shopByBreeds.filter((b) => b && b.isActive !== false) : []);
      }
    } catch {
      setBreeds([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBreeds();
  }, [loadBreeds]);

  const petTypes = useMemo(
    () => ['All', ...new Set(breeds.map((b) => String(b.petType || 'Dog').trim()).filter(Boolean))],
    [breeds]
  );

  const filteredBreeds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return breeds.filter((b) => {
      const matchType = petFilter === 'All' || String(b.petType || 'Dog').toLowerCase() === petFilter.toLowerCase();
      const matchSearch = !q || String(b.name || '').toLowerCase().includes(q);
      return matchType && matchSearch;
    });
  }, [breeds, petFilter, searchQuery]);

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-24 md:pb-12">
      {/* Dark Gradient Header matching User App ShopByBreedScreen */}
      <div className="rounded-3xl bg-gradient-to-r from-[#0F172A] via-[#18242B] to-[#023047] text-white p-4 sm:p-6 flex items-center gap-3 shadow-md">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="w-9 h-9 rounded-xl bg-white text-slate-900 flex items-center justify-center shrink-0 hover:bg-amber-50 transition-colors"
          aria-label="Go Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          <h1 className="font-heading font-black text-lg sm:text-2xl truncate">Shop by Breed</h1>
          <p className="text-[11px] sm:text-xs text-white/80 line-clamp-1">
            Tap any breed to view food, treats &amp; essentials
          </p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search breed (e.g. Golden Retriever, Persian)..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-10 pr-9 py-2.5 bg-white border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-800 outline-none focus:border-[#E5A015] shadow-2xs"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Pet Type Filter Pills */}
      {petTypes.length > 2 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {petTypes.map((pt) => {
            const active = petFilter === pt;
            return (
              <button
                key={pt}
                type="button"
                onClick={() => setPetFilter(pt)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap border transition-all ${
                  active
                    ? 'bg-[#18242B] text-white border-[#18242B]'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-amber-400'
                }`}
              >
                {pt}
              </button>
            );
          })}
        </div>
      )}

      {/* Breeds Grid */}
      {loading ? (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-36 rounded-2xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : filteredBreeds.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 text-slate-500 space-y-2">
          <PawPrint className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="font-heading font-black text-slate-800 text-base">No breeds found</p>
          <p className="text-xs">Try clearing your search or selecting All.</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {filteredBreeds.map((b, idx) => (
            <Link
              key={b._id || b.name || idx}
              to={`/breed/${encodeURIComponent(b.name)}`}
              state={{ breed: b }}
              className={`rounded-2xl p-3 border ${PASTEL_BGS[idx % PASTEL_BGS.length]} flex flex-col items-center justify-between text-center shadow-2xs hover:shadow-md transition-all`}
            >
              <span className="text-xs font-black text-slate-900 line-clamp-2 mb-2">{b.name}</span>
              {b.image ? (
                <img src={b.image} alt={b.name} className="w-16 h-16 sm:w-20 sm:h-20 object-contain" />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white/70 flex items-center justify-center text-amber-700 font-black text-lg">
                  {String(b.name || 'P').charAt(0).toUpperCase()}
                </div>
              )}
              <span className="mt-2 text-[10px] font-bold text-slate-600 bg-white/80 px-2 py-0.5 rounded-full">
                {b.petType || 'Dog'}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
