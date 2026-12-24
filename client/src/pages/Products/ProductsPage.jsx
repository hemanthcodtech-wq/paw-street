import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams, useParams, useNavigate } from 'react-router-dom';
import {
  Search,
  Grid,
  List,
  X,
  RefreshCw,
  ShoppingBag,
  PawPrint,
  LayoutGrid,
  Utensils,
  HeartHandshake,
  Gamepad2,
  Bed,
  Pill,
  Tag,
  Heart,
  Feather,
  Fish,
  Smile,
  ArrowUpDown,
  MapPin
} from 'lucide-react';
import ProductCard from '../../components/product/ProductCard';
import { api } from '../../services/api';
import { useLocationContext } from '../../context/LocationContext';
import {
  getAccurateDistanceKm,
  formatDistanceLabel,
  extractTargetCoords,
  useRoadDistances
} from '../../utils/distance';

const DEFAULT_ESSENTIAL_CATEGORIES = ['All', 'Food', 'Medicine', 'Treats', 'Toys', 'Beds', 'Accessories'];

const DEFAULT_PET_CATEGORIES = [
  { id: 'all', name: 'All Pets' },
  { id: 'dogs', name: 'Dogs' },
  { id: 'cats', name: 'Cats' },
  { id: 'birds', name: 'Birds' },
  { id: 'fishes', name: 'Fishes' },
  { id: 'small-pets', name: 'Small Pets' }
];

function getEssentialIcon(catName) {
  const c = String(catName || '').toLowerCase();
  if (c === 'all') return LayoutGrid;
  if (c.includes('food')) return Utensils;
  if (c.includes('treat')) return HeartHandshake;
  if (c.includes('toy')) return Gamepad2;
  if (c.includes('bed')) return Bed;
  if (c.includes('med')) return Pill;
  if (c.includes('accessor')) return ShoppingBag;
  return Tag;
}

function getPetTypeIcon(idOrName) {
  const s = String(idOrName || '').toLowerCase();
  if (s.includes('all')) return PawPrint;
  if (s.includes('dog')) return PawPrint;
  if (s.includes('cat')) return Heart;
  if (s.includes('bird')) return Feather;
  if (s.includes('fish')) return Fish;
  return Smile;
}

function normalizePetValue(val) {
  const s = String(val || 'all').toLowerCase().trim();
  if (s === 'all' || s === 'all pets') return 'all';
  if (s.startsWith('dog') || s.startsWith('pupp')) return 'dog';
  if (s.startsWith('cat') || s.startsWith('kitt')) return 'cat';
  if (s.startsWith('bird')) return 'bird';
  if (s.startsWith('fish')) return 'fish';
  if (s.startsWith('rabbit') || s.startsWith('small')) return 'small';
  return s;
}

function normalizeProduct(p) {
  const vendorObj = typeof p.vendor === 'object' && p.vendor ? p.vendor : null;
  const vendorId = vendorObj?._id || p.vendor || '';
  const vendorStoreName = vendorObj?.storeName || p.vendorName || 'PAWS NEAR Store';
  return {
    id: p._id || p.id,
    _id: p._id || p.id,
    name: p.title || p.name || 'Pet Item',
    shortName: (p.title || p.name || '').slice(0, 40),
    brand: vendorStoreName || p.brand || 'PAWS NEAR',
    category: p.category?.toLowerCase() || 'food',
    subcategory: p.subCategory || p.subcategory || '',
    petType: p.petType || 'All Pets',
    breed: p.breed || '',
    ageYears: p.ageYears,
    price: p.price || 0,
    mrp: p.mrp || p.price || 0,
    discountPercent: p.mrp && p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0,
    rating: p.rating || 4.8,
    reviewsCount: p.reviewsCount || 0,
    isTopPick: p.isFeatured || false,
    isInstantDelivery: p.type !== 'service',
    deliveryTimeMinutes: 20,
    storeId: vendorId || 'store-1',
    storeName: vendorStoreName,
    storeDistance: '',
    storeClosed: p.storeClosed === true || vendorObj?.isStoreOpen === false || vendorObj?.isOpen === false,
    storeOperatingHours: p.storeOperatingHours || vendorObj?.operatingHours || '',
    serviceLocation: p.serviceLocation || null,
    vendorLocation: vendorObj?.location || p.vendorLocation || null,
    image: p.primaryImage || (p.images && p.images[0]) || '/images/prod_pedigree.jpg',
    gallery: p.images || [p.primaryImage || '/images/prod_pedigree.jpg'],
    type: p.type || 'product',
    isService: p.type === 'service',
    description: p.description || '',
    inStock: (p.stock || 0) > 0,
    stockCount: p.stock || 0,
    variants: Array.isArray(p.variants) ? p.variants : [],
    isFlashDeal: p.isFlashDeal || false,
    createdAt: p.createdAt,
    vendor: vendorObj || vendorId,
    vendorId: vendorId ? vendorId.toString() : ''
  };
}

function SkeletonCard() {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-3 animate-pulse">
      <div className="bg-slate-100 rounded-xl h-40 mb-3" />
      <div className="bg-slate-100 rounded-lg h-3 mb-2 w-3/4" />
      <div className="bg-slate-100 rounded-lg h-3 mb-3 w-1/2" />
      <div className="bg-slate-100 rounded-lg h-8 w-full" />
    </div>
  );
}

export default function ProductsPage() {
  const navigate = useNavigate();
  const { selectedLocation } = useLocationContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const { categoryId } = useParams();

  const searchQuery = searchParams.get('search') || '';
  const urlCategory = categoryId || searchParams.get('category') || '';
  const activeVendorId = searchParams.get('vendorId') || '';
  const activeStoreName = searchParams.get('storeName') || '';

  const isPetSaleUrl = useMemo(() => {
    const lc = urlCategory.toLowerCase();
    return lc === 'pet-sale' || lc.includes('pets for sale') || lc.includes('pet for sale');
  }, [urlCategory]);

  const [shopTab, setShopTab] = useState(isPetSaleUrl ? 'pets' : 'essentials');
  const [selectedCategory, setSelectedCategory] = useState(() => {
    if (!urlCategory || isPetSaleUrl) return 'All';
    return urlCategory;
  });
  const [selectedPet, setSelectedPet] = useState('all');

  const [products, setProducts] = useState([]);
  const roadRev = useRoadDistances(selectedLocation, products);
  const [essentialCategories, setEssentialCategories] = useState(DEFAULT_ESSENTIAL_CATEGORIES);
  const [petCategories, setPetCategories] = useState(DEFAULT_PET_CATEGORIES);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedSort, setSelectedSort] = useState('popular');
  const [nearbyOnly, setNearbyOnly] = useState(() => searchParams.get('nearby') === 'true');
  const [viewMode, setViewMode] = useState('grid');

  useEffect(() => {
    if (isPetSaleUrl) {
      setShopTab('pets');
      setSelectedPet('all');
    } else if (urlCategory) {
      setShopTab('essentials');
      setSelectedCategory(urlCategory);
    }
  }, [isPetSaleUrl, urlCategory]);

  const fetchProducts = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.set('search', searchQuery);
      if (activeVendorId) params.set('vendorId', activeVendorId);

      const res = await api.getProducts(params.toString());
      if (res?.success && Array.isArray(res.products)) {
        const retailOnly = res.products.filter(
          (p) => p && p.type !== 'service' && !String(p.category || '').toLowerCase().startsWith('service')
        );
        setProducts(retailOnly.map(normalizeProduct));
      } else {
        setError('Could not load products. Please try again.');
      }
    } catch {
      setError('Failed to connect to server.');
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, activeVendorId]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    fetch(`${api.getBaseUrl()}/platform/app-categories?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (!d?.success) return;
        if (Array.isArray(d.petCategories) && d.petCategories.length > 0) {
          const hasAll = d.petCategories.some((p) => String(p.id).toLowerCase() === 'all');
          setPetCategories(hasAll ? d.petCategories : [{ id: 'all', name: 'All Pets' }, ...d.petCategories]);
        }
        if (Array.isArray(d.productCategories) && d.productCategories.length > 0) {
          const clean = d.productCategories.filter((c) => {
            const lc = String(c || '').trim().toLowerCase();
            return c && lc !== 'all' && lc !== 'grooming' && !lc.includes('pets for sale') && !lc.includes('pet-sale');
          });
          if (!clean.some((c) => String(c).toLowerCase().includes('accessor'))) {
            clean.push('Accessories');
          }
          const nextCats = ['All', ...clean];
          setEssentialCategories(nextCats);
          setSelectedCategory((prev) => {
            const match = nextCats.find((c) => c.toLowerCase() === String(prev || '').toLowerCase());
            return match || (String(prev || '').toLowerCase().includes('accessor') ? 'Accessories' : prev || 'All');
          });
        }
      })
      .catch(() => {});
  }, []);

  const filteredProducts = useMemo(() => {
    let list = [...products];

    if (activeVendorId) {
      list = list.filter((p) => String(p.vendorId || p.vendor || '') === String(activeVendorId));
    }

    const isPetSaleItem = (p) => {
      const cat = String(p.category || '').toLowerCase();
      return cat.includes('pet-sale') || cat.includes('pets for sale') || cat.includes('pet for sale');
    };

    if (shopTab === 'pets') {
      list = list.filter(isPetSaleItem);
      const selPet = normalizePetValue(selectedPet);
      if (selPet !== 'all') {
        list = list.filter((p) => {
          const prodPet = normalizePetValue(p.petType);
          return prodPet === selPet || prodPet === 'all';
        });
      }
    } else {
      list = list.filter((p) => !isPetSaleItem(p));
      const selCat = String(selectedCategory || 'All').toLowerCase();
      if (selCat !== 'all') {
        list = list.filter((p) => {
          const prodCat = String(p.category || '').toLowerCase();
          return (
            prodCat === selCat ||
            prodCat.includes(selCat) ||
            selCat.includes(prodCat) ||
            (selCat.includes('food') && prodCat.includes('food')) ||
            (selCat.includes('accessor') && prodCat.includes('accessor'))
          );
        });
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          String(p.name || '').toLowerCase().includes(q) ||
          String(p.brand || '').toLowerCase().includes(q) ||
          String(p.category || '').toLowerCase().includes(q) ||
          String(p.breed || '').toLowerCase().includes(q)
      );
    }

    list = list.map((p) => {
      const dest = extractTargetCoords(p);
      const distKm = dest ? getAccurateDistanceKm(selectedLocation, dest.lat, dest.lng) : null;
      return {
        ...p,
        _distanceKm: distKm,
        _distanceLabel: distKm !== null && distKm < 200 ? formatDistanceLabel(distKm) : '',
      };
    });

    if (nearbyOnly && selectedLocation?.lat != null && selectedLocation?.lng != null) {
      list = list.filter((p) => Number.isFinite(p._distanceKm) && p._distanceKm <= 5);
    }

    list.sort((a, b) => {
      if (selectedSort === 'price_asc') return a.price - b.price;
      if (selectedSort === 'price_desc') return b.price - a.price;
      if (selectedSort === 'newest') return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      const da = Number.isFinite(a._distanceKm) ? a._distanceKm : Number.POSITIVE_INFINITY;
      const db = Number.isFinite(b._distanceKm) ? b._distanceKm : Number.POSITIVE_INFINITY;
      if (da !== db) return da - db;
      return (b.isTopPick ? 1 : 0) - (a.isTopPick ? 1 : 0);
    });

    return list;
  }, [products, activeVendorId, shopTab, selectedPet, selectedCategory, searchQuery, selectedSort, nearbyOnly, selectedLocation?.lat, selectedLocation?.lng, roadRev]);

  const rightHeading = useMemo(() => {
    if (shopTab === 'pets') {
      const found = petCategories.find((p) => p.id === selectedPet);
      return found ? found.name : 'All Pets';
    }
    return selectedCategory === 'All' ? 'All Essentials' : selectedCategory;
  }, [shopTab, petCategories, selectedPet, selectedCategory]);

  const handleSelectEssentialCat = (cat) => {
    setSelectedCategory(cat);
    if (categoryId) {
      navigate(cat === 'All' ? '/products' : `/products?category=${encodeURIComponent(cat)}`, { replace: true });
    } else {
      const next = new URLSearchParams(searchParams);
      if (cat === 'All') next.delete('category');
      else next.set('category', cat);
      setSearchParams(next, { replace: true });
    }
  };

  const handleSwitchShopTab = (tab) => {
    setShopTab(tab);
    if (tab === 'pets') {
      setSelectedPet('all');
    } else {
      setSelectedCategory('All');
      if (categoryId) navigate('/products', { replace: true });
    }
  };

  return (
    <div className="max-w-7xl mx-auto w-full overflow-x-hidden space-y-4 sm:space-y-5 pb-12">
      {/* Top Bar: Title + Pet Essentials / Pets for Sale Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading font-black text-slate-900 text-xl sm:text-2xl md:text-3xl">
            {activeVendorId && activeStoreName ? `${activeStoreName}` : 'Pet Store'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {shopTab === 'pets'
              ? 'Verified breeders & healthy pets available near you'
              : 'Pet food, treats, toys, beds & accessories from local pet stores'}
          </p>
        </div>

        {/* Main 2 Mode Tabs matching User App */}
        <div className="flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200 self-start sm:self-center">
          <button
            type="button"
            onClick={() => handleSwitchShopTab('essentials')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
              shopTab === 'essentials'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 text-amber-500" />
            <span>Pet Essentials</span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchShopTab('pets')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
              shopTab === 'pets'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PawPrint className="w-3.5 h-3.5 text-amber-500" />
            <span>Pets for Sale</span>
          </button>
        </div>
      </div>

      {/* Search Bar + Active Store Filter */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={shopTab === 'pets' ? 'Search pets, breeds...' : 'Search food, treats, meds, toys...'}
              value={searchQuery}
              onChange={(e) => {
                const next = new URLSearchParams(searchParams);
                if (e.target.value) next.set('search', e.target.value);
                else next.delete('search');
                setSearchParams(next);
              }}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-2xl text-xs font-semibold text-slate-800 placeholder-slate-400 outline-none focus:border-[#E5A015] shadow-2xs"
            />
          </div>

          <button
            type="button"
            onClick={fetchProducts}
            className="p-2.5 bg-white hover:bg-amber-50 border border-slate-200 rounded-2xl text-slate-600 hover:text-amber-600 shadow-2xs transition-colors shrink-0"
            title="Refresh products"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {activeVendorId && (
          <div className="flex items-center justify-between px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs">
            <span className="font-bold text-amber-900">
              Showing products from: <strong>{activeStoreName || 'Selected Store'}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.delete('vendorId');
                next.delete('storeName');
                setSearchParams(next);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-200/70 hover:bg-amber-200 text-amber-950 font-black text-[11px]"
            >
              <span>Show All</span>
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* Mobile Horizontal Category Chips (Prevents horizontal overflow & gives full width to 2-col grid) */}
      <div className="flex sm:hidden items-center gap-2 overflow-x-auto pb-1 no-scrollbar -mx-1 px-1">
        {shopTab === 'essentials'
          ? essentialCategories.map((cat) => {
              const active = selectedCategory.toLowerCase() === cat.toLowerCase();
              const IconComp = getEssentialIcon(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleSelectEssentialCat(cat)}
                  className={`shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-extrabold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#FFB703] border-amber-500 text-slate-950 shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <IconComp className="w-3.5 h-3.5 shrink-0" />
                  <span>{cat}</span>
                </button>
              );
            })
          : petCategories.map((petCat) => {
              const active = selectedPet === petCat.id;
              const IconComp = getPetTypeIcon(petCat.id || petCat.name);
              return (
                <button
                  key={petCat.id}
                  type="button"
                  onClick={() => setSelectedPet(petCat.id)}
                  className={`shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-extrabold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#FFB703] border-amber-500 text-slate-950 shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <IconComp className="w-3.5 h-3.5 shrink-0" />
                  <span>{petCat.name}</span>
                </button>
              );
            })}
      </div>

      {/* Desktop/Tablet Split Layout: Left Vertical Sidebar + Right Grid */}
      <div className="flex items-start gap-3 sm:gap-5 w-full min-w-0">
        {/* Left Vertical Categories Sidebar (Hidden on mobile so 2-col grid has full width) */}
        <aside className="hidden sm:block sm:w-52 lg:w-60 shrink-0 bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden sticky top-24">
          <div className="bg-[#0F172A] text-white px-2.5 sm:px-4 py-3 flex items-center justify-center sm:justify-start gap-2">
            <LayoutGrid className="w-4 h-4 text-[#FFB703] shrink-0" />
            <span className="font-heading font-black text-[11px] sm:text-xs uppercase tracking-wider truncate">
              {shopTab === 'pets' ? 'Pet Types' : 'Categories'}
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[72vh] overflow-y-auto">
            {shopTab === 'essentials'
              ? essentialCategories.map((cat) => {
                  const active = selectedCategory.toLowerCase() === cat.toLowerCase();
                  const IconComp = getEssentialIcon(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleSelectEssentialCat(cat)}
                      className={`w-full relative flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 px-2 sm:px-3.5 py-3 text-center sm:text-left transition-colors ${
                        active ? 'bg-amber-50/90 text-slate-950' : 'hover:bg-slate-50 text-slate-600'
                      }`}
                    >
                      {active && (
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[#FFB703] rounded-r-full" />
                      )}
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          active ? 'bg-[#FFB703]/25 text-amber-800' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        <IconComp className="w-4 h-4" />
                      </div>
                      <span
                        className={`text-[11px] sm:text-xs leading-tight line-clamp-2 ${
                          active ? 'font-black text-slate-950' : 'font-semibold text-slate-700'
                        }`}
                      >
                        {cat}
                      </span>
                    </button>
                  );
                })
              : petCategories.map((petCat) => {
                  const active = selectedPet === petCat.id;
                  const IconComp = getPetTypeIcon(petCat.id || petCat.name);
                  return (
                    <button
                      key={petCat.id}
                      type="button"
                      onClick={() => setSelectedPet(petCat.id)}
                      className={`w-full relative flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 px-2 sm:px-3.5 py-3 text-center sm:text-left transition-colors ${
                        active ? 'bg-amber-50/90 text-slate-950' : 'hover:bg-slate-50 text-slate-600'
                      }`}
                    >
                      {active && (
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[#FFB703] rounded-r-full" />
                      )}
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          active ? 'bg-[#FFB703]/25 text-amber-800' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        <IconComp className="w-4 h-4" />
                      </div>
                      <span
                        className={`text-[11px] sm:text-xs leading-tight line-clamp-2 ${
                          active ? 'font-black text-slate-950' : 'font-semibold text-slate-700'
                        }`}
                      >
                        {petCat.name}
                      </span>
                    </button>
                  );
                })}
          </div>
        </aside>

        {/* Right Product Grid Area */}
        <main className="flex-1 min-w-0 w-full space-y-3 sm:space-y-4">
          {/* Right Header Row: Active Heading + Count + Nearby + Sort + Grid/List */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 sm:px-4 py-2.5 sm:py-3 rounded-2xl border border-slate-200/80 shadow-2xs min-w-0">
            <div className="min-w-0">
              <h2 className="font-heading font-black text-slate-900 text-sm sm:text-base truncate">{rightHeading}</h2>
              {!isLoading && (
                <p className="text-[11px] text-slate-500">
                  {filteredProducts.length} {filteredProducts.length === 1 ? 'listing' : 'listings'}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setNearbyOnly((v) => !v)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-xl border text-[11px] sm:text-xs font-extrabold flex items-center gap-1 transition-all shrink-0 ${
                  nearbyOnly
                    ? 'bg-[#FFB703] border-amber-500 text-slate-950'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-amber-400'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>Nearby</span>
              </button>
              <div className="relative flex items-center shrink-0">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-500 absolute left-2 pointer-events-none" />
                <select
                  value={selectedSort}
                  onChange={(e) => setSelectedSort(e.target.value)}
                  className="pl-7 pr-2 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] sm:text-xs font-bold text-slate-700 outline-none focus:border-amber-400 max-w-[140px] sm:max-w-none"
                >
                  <option value="popular">Sort: Nearest</option>
                  <option value="price_asc">Low → High</option>
                  <option value="price_desc">High → Low</option>
                  <option value="newest">Newest</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
                className="p-1.5 sm:p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-colors shrink-0"
                title="Toggle View"
              >
                {viewMode === 'grid' ? <List className="w-4 h-4" /> : <Grid className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && !isLoading && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-8 text-center space-y-3">
              <p className="text-rose-700 font-bold text-sm">{error}</p>
              <button
                type="button"
                onClick={fetchProducts}
                className="px-4 py-2 bg-rose-600 text-white rounded-xl text-xs font-bold hover:bg-rose-700"
              >
                Try Again
              </button>
            </div>
          )}

          {isLoading && (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          )}

          {!isLoading && !error && filteredProducts.length === 0 && (
            <div className="bg-white rounded-3xl p-10 sm:p-12 text-center border border-slate-200 space-y-2">
              <p className="font-heading font-extrabold text-slate-800 text-base sm:text-lg">
                {shopTab === 'pets' ? 'No pets listed here yet' : 'No products available yet'}
              </p>
              <p className="text-xs text-slate-500">
                {shopTab === 'pets'
                  ? 'Switch pet type on the left sidebar or check back soon.'
                  : 'Try selecting another category on the left sidebar.'}
              </p>
            </div>
          )}

          {!isLoading && !error && filteredProducts.length > 0 && (
            <div
              className={
                viewMode === 'grid'
                  ? 'grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4 w-full min-w-0'
                  : 'space-y-3 w-full min-w-0'
              }
            >
              {filteredProducts.map((product) => (
                <div key={product.id} className="min-w-0 w-full">
                  <ProductCard product={product} layout={viewMode} />
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
