import React, { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { 
  Store, 
  Star, 
  MapPin, 
  Clock, 
  Zap, 
  ShieldCheck, 
  Phone, 
  Search, 
  CheckCircle2,
  ArrowRight,
  Navigation
} from 'lucide-react';
import { api } from '../../services/api';
import ProductCard from '../../components/product/ProductCard';
import { useLocationContext } from '../../context/LocationContext';

export default function StoresPage() {
  const { storeId } = useParams();
  const [searchQuery, setSearchQuery] = useState('');
  
  const [stores, setStores] = useState([]);
  const [store, setStore] = useState(null);
  const [storeProducts, setStoreProducts] = useState([]);
  const [selectedStoreCat, setSelectedStoreCat] = useState('All');
  const [filterNearbyOnly, setFilterNearbyOnly] = useState(false);
  const { selectedLocation, setIsLocationModalOpen } = useLocationContext();
  const [loading, setLoading] = useState(true);

  const normalizeStore = (v) => {
    const cleanImg = (u) => {
      const s = String(u || '').trim();
      return s && !s.includes('/images/') ? s : '';
    };
    const seen = new Set();
    const storeImages = [
      { label: 'Storefront', url: cleanImg(v.photos?.storeFront) },
      { label: 'Store Interior', url: cleanImg(v.photos?.interior) },
      { label: 'Store Logo', url: cleanImg(v.photos?.logo) },
      { label: 'Owner / Profile', url: cleanImg(v.photos?.profilePic) },
    ].filter((entry) => {
      if (!entry.url || seen.has(entry.url)) return false;
      seen.add(entry.url);
      return true;
    });
    return {
      id: v._id,
      name: v.storeName || 'Unknown Store',
      isVerified: v.status === 'approved',
      category: v.category || 'Pet Store',
      address: v.location?.address || 'Hyderabad',
      rating: v.rating || 4.5,
      reviewsCount: v.reviewsCount || 0,
      distance: v.location?.city || '1.5 km',
      eta: '15-20 mins',
      timing: v.isStoreOpen ? 'Open Now' : 'Closed',
      featuredTags: v.businessTypes || [],
      image: storeImages[0]?.url || '/images/hero_pets.jpg',
      storeImages,
      freeDeliveryAbove: v.serviceDeliveryModes?.homeServiceFee || 199
    };
  };

  // Normalize backend product doc into product UI object
  const normalizeProduct = (p) => {
    const rawCat = String(p.category || 'Essentials').trim();
    const categoryLabel =
      rawCat.toLowerCase() === 'pet-sale' || rawCat.toLowerCase().includes('pets for sale')
        ? 'Pets for Sale'
        : rawCat.charAt(0).toUpperCase() + rawCat.slice(1);
    return {
      id: p._id,
      name: p.title,
      brand: p.vendorName || 'PAW NEAR',
      category: rawCat,
      categoryLabel,
      price: p.price,
      mrp: p.mrp || p.price,
      discountPercent: p.mrp && p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0,
      rating: p.rating || 4.5,
      reviewsCount: p.reviewsCount || 0,
      isTopPick: p.isFeatured || false,
      isInstantDelivery: p.type !== 'service',
      deliveryTimeMinutes: 20,
      storeId: p.vendor?._id || p.vendor,
      storeName: p.vendorName,
      image: p.primaryImage || '/images/prod_pedigree.jpg',
      variants: Array.isArray(p.variants) ? p.variants : [],
      isService: p.type === 'service',
    };
  };

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      if (storeId) {
        try {
          const res = await api.getVendorById(storeId);
          if (res?.success && res.vendor) {
            setStore(normalizeStore(res.vendor));
          }
          
          const pRes = await api.getProducts(`vendorId=${storeId}`);
          if (pRes?.success && pRes.products) {
            const retailOnly = pRes.products.filter(
              (p) => p.type !== 'service' && !String(p.category || '').toLowerCase().includes('service')
            );
            setStoreProducts(retailOnly.map(normalizeProduct));
            setSelectedStoreCat('All');
          }
        } catch (err) {
          console.error(err);
        }
      } else {
        try {
          const res = await api.getVendors();
          if (res?.success && res.vendors) {
            setStores(res.vendors.map(normalizeStore));
          }
        } catch (err) {
          console.error(err);
        }
      }
      setLoading(false);
    }
    
    fetchData();
  }, [storeId]);

  if (loading) {
    return <div className="flex justify-center p-12"><div className="animate-spin w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full"></div></div>;
  }

  // If a specific storeId is provided, show that store's detailed showcase
  if (storeId && store) {
    const storeCatNames = ['All', ...Array.from(new Set(storeProducts.map((p) => p.categoryLabel || 'Essentials')))];
    const visibleProducts =
      selectedStoreCat === 'All'
        ? storeProducts
        : storeProducts.filter((p) => p.categoryLabel === selectedStoreCat);
    const groupedProducts = Object.entries(
      visibleProducts.reduce((acc, item) => {
        const key = item.categoryLabel || 'Essentials';
        if (!acc[key]) acc[key] = [];
        acc[key].push(item);
        return acc;
      }, {})
    );

    return (
      <div className="space-y-6 pb-24 md:pb-12">
        {/* Store Profile Header */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs relative overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <img
                src={store.image}
                alt={store.name}
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-contain bg-slate-50 p-1 border border-amber-200 shrink-0"
              />
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h1 className="font-heading font-black text-slate-900 text-xl sm:text-2xl">{store.name}</h1>
                  {store.isVerified && (
                    <span className="p-1 rounded-full bg-emerald-100 text-emerald-600" title="Verified Store">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500">{store.category} • {store.address}</p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                  <span className="flex items-center gap-1 bg-amber-50 text-amber-800 px-2 py-0.5 rounded-md font-bold">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {store.rating} ({store.reviewsCount} reviews)
                  </span>
                  <span className="font-semibold text-slate-600 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-amber-500" />
                    {store.distance}
                  </span>
                  <span className="font-bold text-emerald-600 flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" />
                    {store.eta} instant delivery
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 text-xs">
                <span className="font-bold text-amber-900 block">Timings</span>
                <span className="text-slate-600">{store.timing}</span>
              </div>
            </div>
          </div>

          {/* Store Specialities */}
          <div className="flex flex-wrap gap-2 pt-6 mt-6 border-t border-slate-100">
            {store.featuredTags.map((tag, idx) => (
              <span key={idx} className="text-xs font-semibold px-3 py-1 bg-slate-50 rounded-xl text-slate-700 border border-slate-200">
                {tag}
              </span>
            ))}
          </div>
        </div>

        {/* Horizontally Scrollable Store Onboarding Photos */}
        {Array.isArray(store.storeImages) && store.storeImages.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-heading font-black text-slate-900 text-lg">
                Store Photos ({store.storeImages.length})
              </h2>
              <span className="text-xs font-semibold text-amber-700">Scroll horizontally →</span>
            </div>
            <div className="flex overflow-x-auto gap-4 pb-2 snap-x hide-scrollbar">
              {store.storeImages.map((imgObj, idx) => (
                <div
                  key={idx}
                  className="w-72 sm:w-80 h-48 shrink-0 snap-start bg-white rounded-2xl border border-slate-200 p-2 relative overflow-hidden shadow-xs"
                >
                  <img
                    src={imgObj.url}
                    alt={imgObj.label}
                    className="w-full h-full object-contain rounded-xl bg-slate-50"
                  />
                  <span className="absolute bottom-3 left-3 bg-slate-900/80 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg">
                    {imgObj.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Store Catalog (Category-wise) */}
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading font-black text-slate-900 text-xl">
              Products at {store.name} ({storeProducts.length})
            </h2>
            <Link to="/stores" className="text-xs font-bold text-amber-600 hover:underline">
              ← Back to Stores
            </Link>
          </div>

          {storeCatNames.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {storeCatNames.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedStoreCat(cat)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                    selectedStoreCat === cat
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-amber-400'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {groupedProducts.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
              No products added by this store yet.
            </div>
          ) : (
            groupedProducts.map(([catLabel, items]) => (
              <div key={catLabel} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-heading font-extrabold text-slate-900 text-lg">{catLabel}</h3>
                  <span className="text-xs font-bold bg-amber-50 text-amber-800 px-2.5 py-1 rounded-full border border-amber-200">
                    {items.length} items
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  {items.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // Directory of all stores
  const parseDistKm = (d) => {
    const num = parseFloat(String(d || '').replace(/[^\d.]/g, ''));
    return Number.isFinite(num) ? num : 999;
  };
  const filteredStores = stores.filter(s =>
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.address.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const nearbyStores = filteredStores.filter((s) => parseDistKm(s.distance) <= 10);
  const displayStores = filterNearbyOnly ? nearbyStores : filteredStores;

  return (
    <div className="space-y-5 pb-24 md:pb-12">
      {/* Header matching StoresScreen in User App on mobile */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-heading font-black text-slate-900 text-2xl sm:text-3xl">
              <span className="md:hidden">Pet Stores</span>
              <span className="hidden md:inline">Nearby Verified Pet Stores</span>
            </h1>
            <button
              type="button"
              onClick={() => setIsLocationModalOpen(true)}
              className="md:hidden inline-flex items-center gap-1 bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-1 rounded-full text-[11px] font-bold max-w-[160px] truncate"
            >
              <MapPin className="w-3 h-3 text-amber-600 shrink-0" />
              <span className="truncate">{selectedLocation?.area || 'Change Pin'}</span>
            </button>
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            <span className="md:hidden">
              {filterNearbyOnly
                ? `Showing stores within 10 km of ${selectedLocation?.area || 'your location'}`
                : `All partner stores • ${filteredStores.length} listed`}
            </span>
            <span className="hidden md:inline">
              Instant 15-20 min delivery from local pet shops &amp; pharmacies near you
            </span>
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <input
            type="text"
            placeholder="Search stores by name or area..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-amber-500"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        </div>
      </div>

      {/* All Stores vs Nearby Filter Tabs (App Parity) */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterNearbyOnly(false)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold border transition ${
            !filterNearbyOnly
              ? 'bg-[#023047] text-white border-[#023047] shadow-2xs'
              : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'
          }`}
        >
          <Store className="w-3.5 h-3.5" />
          <span>All Stores ({filteredStores.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setFilterNearbyOnly(true)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold border transition ${
            filterNearbyOnly
              ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-2xs'
              : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'
          }`}
        >
          <Navigation className="w-3.5 h-3.5" />
          <span>Nearby ({nearbyStores.length})</span>
        </button>
      </div>

      {/* Mobile 2-Column App-Style Grid */}
      <div className="grid grid-cols-2 gap-3 md:hidden">
        {displayStores.map((store) => (
          <Link
            key={store.id}
            to={`/store/${store.id}`}
            className="bg-white rounded-2xl p-3 border border-slate-200/90 shadow-2xs flex flex-col justify-between active:scale-[0.98] transition-transform"
          >
            <div>
              <div className="w-full h-24 rounded-xl bg-slate-50 border border-slate-100 p-1.5 flex items-center justify-center relative mb-2.5 overflow-hidden">
                <img
                  src={store.image}
                  alt={store.name}
                  className="w-full h-full object-contain"
                />
                <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 bg-amber-50 text-amber-800 px-1.5 py-0.5 rounded-md text-[10px] font-black border border-amber-200">
                  <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                  {store.rating}
                </span>
              </div>
              <h3 className="font-heading font-extrabold text-slate-900 text-xs leading-snug line-clamp-1">
                {store.name}
              </h3>
              <p className="text-[10px] text-slate-500 truncate mt-0.5">{store.address || store.category}</p>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] font-bold">
              <span className="text-slate-600 flex items-center gap-0.5 truncate">
                <MapPin className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                {store.distance}
              </span>
              <span className="text-emerald-600 shrink-0">{store.eta}</span>
            </div>
          </Link>
        ))}
      </div>

      {/* Desktop Detailed Grid */}
      <div className="hidden md:grid grid-cols-1 md:grid-cols-2 gap-4">
        {displayStores.map((store) => (
          <div
            key={store.id}
            className="bg-white rounded-3xl p-5 border border-slate-200/80 hover:border-amber-400 hover:shadow-lg transition-all flex flex-col justify-between group"
          >
            <div>
              <div className="flex items-start gap-4">
                <img
                  src={store.image}
                  alt={store.name}
                  className="w-20 h-20 rounded-2xl object-contain bg-slate-50 p-1 border border-slate-100 shrink-0 group-hover:scale-105 transition-transform"
                />
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-heading font-bold text-slate-900 text-base group-hover:text-amber-600 transition-colors truncate">
                      {store.name}
                    </h3>
                    <span className="flex items-center gap-1 bg-amber-50 text-amber-800 px-2 py-0.5 rounded-lg text-xs font-bold shrink-0">
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                      {store.rating}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate">{store.category}</p>
                  <p className="text-[11px] text-slate-400 truncate">{store.address}</p>
                  <div className="flex items-center gap-3 pt-1 text-xs font-semibold">
                    <span className="text-slate-600 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-amber-500" /> {store.distance}
                    </span>
                    <span className="text-emerald-600 flex items-center gap-1 font-bold">
                      <Zap className="w-3 h-3" /> {store.eta}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 mt-4 pt-3 border-t border-slate-100">
                {store.featuredTags.map((tag, idx) => (
                  <span key={idx} className="text-[10px] font-semibold bg-amber-50/70 text-amber-900 px-2 py-0.5 rounded-md">
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">Free delivery on ₹{store.freeDeliveryAbove}+</span>
              <Link
                to={`/store/${store.id}`}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1 group-hover:gap-1.5"
              >
                <span>View Store Catalog</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
