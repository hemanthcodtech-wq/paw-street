import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, useLocation, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, MapPin, Package, PawPrint, ShoppingBag } from 'lucide-react';
import { api } from '../../services/api';
import { useLocationContext } from '../../context/LocationContext';
import { useCart } from '../../context/CartContext';

const NEARBY_RADIUS_KM = 5;

function haversineKm(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return null;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export default function BreedProductsPage() {
  const { breedName: rawBreedParam } = useParams();
  const routeLocation = useLocation();
  const navigate = useNavigate();
  const { selectedLocation } = useLocationContext();
  const { addToCart, totalItemCount, subtotal } = useCart();

  const routeBreed = routeLocation.state?.breed || null;
  const breedName = String(routeBreed?.name || decodeURIComponent(rawBreedParam || 'Breed')).trim();
  const breedLower = breedName.toLowerCase();

  const [breedMeta, setBreedMeta] = useState(routeBreed);
  const [allProducts, setAllProducts] = useState([]);
  const [subCategoriesMap, setSubCategoriesMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [nearbyOnly, setNearbyOnly] = useState(false);
  const [activeTab, setActiveTab] = useState('All');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, catRes] = await Promise.all([
        api.getProducts(),
        api.getAppCategories(),
      ]);
      if (prodRes?.success && Array.isArray(prodRes.products)) {
        const retail = prodRes.products.filter(
          (p) => p && p.type !== 'service' && !String(p.category || '').toLowerCase().includes('service')
        );
        setAllProducts(retail);
      }
      if (catRes?.success) {
        if (catRes.productSubCategories && typeof catRes.productSubCategories === 'object') {
          setSubCategoriesMap(catRes.productSubCategories);
        }
        if (!breedMeta && Array.isArray(catRes.shopByBreeds)) {
          const found = catRes.shopByBreeds.find(
            (b) => String(b?.name || '').trim().toLowerCase() === breedLower
          );
          if (found) setBreedMeta(found);
        }
      }
    } catch {
      setAllProducts([]);
    } finally {
      setLoading(false);
    }
  }, [breedLower, breedMeta]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const userLat = Number(selectedLocation?.lat);
  const userLng = Number(selectedLocation?.lng);
  const hasUserCoords =
    Number.isFinite(userLat) && Number.isFinite(userLng) && !(userLat === 0 && userLng === 0);

  // Match products tagged with this breed in suitableBreeds OR mentioning breedName in title/brand/breed/description
  const breedMatchedProducts = useMemo(() => {
    const matched = allProducts
      .filter((p) => {
        const catLower = String(p.category || '').toLowerCase();
        if (catLower.includes('pets for sale') || catLower.includes('pet-sale')) return false;
        const tagged = Array.isArray(p.suitableBreeds)
          ? p.suitableBreeds.some((b) => String(b || '').trim().toLowerCase() === breedLower)
          : false;
        const textHay = `${p.name || ''} ${p.title || ''} ${p.brand || ''} ${p.breed || ''} ${p.description || ''}`.toLowerCase();
        const textMatch = breedLower.length > 0 && textHay.includes(breedLower);
        return tagged || textMatch;
      })
      .map((p) => {
        const vendorObj = typeof p.vendor === 'object' && p.vendor ? p.vendor : null;
        const loc = p.effectiveLocation?.lat
          ? p.effectiveLocation
          : vendorObj?.location?.lat
            ? vendorObj.location
            : null;
        const distKm =
          hasUserCoords && loc?.lat && loc?.lng
            ? haversineKm(userLat, userLng, Number(loc.lat), Number(loc.lng))
            : null;
        return {
          ...p,
          id: String(p._id || p.id),
          name: p.name || p.title,
          image: p.primaryImage || p.image || (Array.isArray(p.images) ? p.images[0] : ''),
          storeName: vendorObj?.storeName || p.vendorName || p.brand || 'PAWS NEAR Store',
          _distanceKm: distKm,
        };
      });

    return matched.sort((a, b) => {
      if (a._distanceKm != null && b._distanceKm != null) return a._distanceKm - b._distanceKm;
      return 0;
    });
  }, [allProducts, breedLower, hasUserCoords, userLat, userLng]);

  // Build sub-category / category filter tabs cleanly (All | Dry Food | Wet Food | ... )
  const filterTabs = useMemo(() => {
    const out = ['All'];
    const seen = new Set(['all']);
    const push = (val) => {
      const clean = String(val || '').trim();
      const key = clean.toLowerCase();
      if (!clean || seen.has(key)) return;
      seen.add(key);
      out.push(clean);
    };
    Object.values(subCategoriesMap || {}).forEach((arr) => {
      if (Array.isArray(arr)) arr.forEach(push);
    });
    breedMatchedProducts.forEach((p) => {
      if (p.subCategory) push(p.subCategory);
      else if (p.category) push(p.category);
    });
    return out;
  }, [subCategoriesMap, breedMatchedProducts]);

  const displayedProducts = useMemo(() => {
    return breedMatchedProducts.filter((p) => {
      if (nearbyOnly && hasUserCoords) {
        if (!Number.isFinite(p._distanceKm) || p._distanceKm > NEARBY_RADIUS_KM) return false;
      }
      if (activeTab === 'All') return true;
      const tabLower = activeTab.toLowerCase();
      const prodSub = String(p.subCategory || '').trim().toLowerCase();
      const prodCat = String(p.category || '').trim().toLowerCase();
      const textHay = `${p.name || ''} ${p.title || ''}`.toLowerCase();
      return (
        prodSub === tabLower ||
        prodCat === tabLower ||
        (prodSub && prodSub.includes(tabLower)) ||
        (tabLower === 'dry food' && /dry|kibble/.test(textHay)) ||
        (tabLower === 'wet food' && /wet|gravy|pouch|can\b/.test(textHay))
      );
    });
  }, [breedMatchedProducts, nearbyOnly, hasUserCoords, activeTab]);

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-28 md:pb-12">
      {/* Dark Gradient Header matching User App BreedProductsScreen */}
      <div className="rounded-3xl bg-gradient-to-r from-[#0F172A] via-[#18242B] to-[#023047] text-white p-4 sm:p-6 flex items-center gap-3 shadow-md">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="w-9 h-9 rounded-xl bg-white text-slate-900 flex items-center justify-center shrink-0 hover:bg-amber-50 transition-colors"
          aria-label="Go Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        {breedMeta?.image ? (
          <img
            src={breedMeta.image}
            alt={breedName}
            className="w-11 h-11 rounded-full object-cover bg-white border-2 border-amber-400 shrink-0"
          />
        ) : (
          <div className="w-11 h-11 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
            <PawPrint className="w-5 h-5 text-amber-700" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="font-heading font-black text-lg sm:text-2xl truncate">{breedName}</h1>
          <p className="text-[11px] sm:text-xs text-white/80 line-clamp-1">
            Food, treats &amp; essentials for {breedName}
          </p>
        </div>
      </div>

      {/* Top Controls Bar: Product Count + All | Nearby toggle */}
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-xs sm:text-sm font-extrabold text-slate-700">
          {displayedProducts.length} {displayedProducts.length === 1 ? 'Product' : 'Products'}
        </span>

        <div className="flex items-center bg-slate-100 p-1 rounded-full border border-slate-200">
          <button
            type="button"
            onClick={() => setNearbyOnly(false)}
            className={`px-3 py-1 rounded-full text-xs font-extrabold transition-all ${
              !nearbyOnly ? 'bg-[#18242B] text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setNearbyOnly(true)}
            className={`px-3 py-1 rounded-full text-xs font-extrabold inline-flex items-center gap-1 transition-all ${
              nearbyOnly ? 'bg-[#FFB703] text-slate-950 shadow-xs' : 'text-slate-600'
            }`}
          >
            <MapPin className="w-3 h-3" />
            <span>Nearby</span>
          </button>
        </div>
      </div>

      {/* Category / Sub-Category Chips (All | Dry Food | Wet Food | ...) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {filterTabs.map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap border transition-all ${
                active
                  ? 'bg-[#18242B] text-white border-[#18242B]'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-amber-400'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {/* Products Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-64 rounded-2xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : displayedProducts.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 text-slate-500 space-y-2">
          <Package className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="font-heading font-black text-slate-800 text-base">
            {nearbyOnly ? `No nearby ${breedName} items found` : `No ${breedName} items in "${activeTab}"`}
          </p>
          <p className="text-xs">
            {nearbyOnly
              ? 'Switch to "All" to see products from all stores.'
              : 'Try selecting "All" tab above or check back as vendors add items.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {displayedProducts.map((prod) => {
            const outOfStock = typeof prod.stock === 'number' && prod.stock <= 0;
            const mrp = Number(prod.originalPrice || prod.mrp || 0);
            const price = Number(prod.price || 0);

            return (
              <div
                key={prod.id}
                onClick={() => navigate(`/product/${prod.id}`)}
                className="bg-white rounded-2xl border border-slate-200/90 hover:border-[#E5A015] p-3 flex flex-col justify-between gap-2 shadow-2xs hover:shadow-md transition-all cursor-pointer relative"
              >
                {Number.isFinite(prod._distanceKm) && prod._distanceKm < 200 && (
                  <span className="absolute top-2.5 left-2.5 z-10 bg-slate-900/80 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {prod._distanceKm} km
                  </span>
                )}

                <div>
                  <div className="w-full h-36 sm:h-40 rounded-xl bg-slate-50 overflow-hidden flex items-center justify-center mb-2.5">
                    {prod.image ? (
                      <img src={prod.image} alt={prod.name} className="w-full h-full object-contain p-1.5" />
                    ) : (
                      <Package className="w-8 h-8 text-slate-300" />
                    )}
                  </div>

                  <p className="text-[10px] font-bold text-amber-700 truncate">{prod.storeName}</p>
                  <h3 className="font-heading font-black text-slate-900 text-xs sm:text-sm line-clamp-2 mt-0.5">
                    {prod.name}
                  </h3>
                  {!!prod.subCategory && (
                    <span className="inline-block mt-1 bg-amber-50 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded-full border border-amber-200">
                      {prod.subCategory}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                  <div className="min-w-0">
                    <span className="font-heading font-black text-slate-900 text-sm sm:text-base block">
                      ₹{price}
                    </span>
                    {mrp > price && (
                      <span className="text-[10px] text-slate-400 line-through block">₹{mrp}</span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={outOfStock}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (outOfStock) return;
                      if (Array.isArray(prod.variants) && prod.variants.length > 0) {
                        navigate(`/product/${prod.id}`);
                        return;
                      }
                      addToCart(prod);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
                      outOfStock
                        ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                        : 'bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 active:scale-95'
                    }`}
                  >
                    {outOfStock ? 'OUT' : 'ADD'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Sticky Cart Bar matching User App */}
      {totalItemCount > 0 && (
        <div className="fixed bottom-16 md:bottom-5 left-3 right-3 md:left-auto md:right-6 md:w-80 z-40">
          <Link
            to="/cart"
            className="flex items-center justify-between bg-[#18242B] text-white px-4 py-3 rounded-2xl shadow-xl border border-amber-400/30"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="w-5 h-5 text-amber-400" />
              <div>
                <p className="text-xs font-black">{totalItemCount} Item{totalItemCount > 1 ? 's' : ''}</p>
                <p className="text-[11px] text-amber-300 font-bold">₹{Number(subtotal || 0).toFixed(0)}</p>
              </div>
            </div>
            <span className="text-xs font-black bg-[#FFB703] text-slate-950 px-3 py-1.5 rounded-xl">
              View Cart →
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}
