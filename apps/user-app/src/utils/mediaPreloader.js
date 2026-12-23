import { Image } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCachedRoadDistanceKm } from '../services/geocoding';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
export const HOME_CACHE_KEY = 'paw_home_cache_v2';
export const CATALOG_CACHE_KEY = 'paw_catalog_cache';
export const STORES_CACHE_KEY = 'paw_stores_cache';
export const SERVICES_CACHE_KEY = 'paw_services_cache';

const prefetchedUrls = new Set();

const warmState = {
  home: null,
  catalog: null,
  stores: null,
};

let inflightPreload = null;

export function getWarmSnapshot() {
  return warmState;
}

export function normalizeMediaUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('http://') || s.startsWith('https://') || s.startsWith('data:')) return s;
  return s.startsWith('/') ? `https://pawsnear.com${s}` : `https://pawsnear.com/${s}`;
}

export function prefetchImageUrls(urls = []) {
  const unique = [];
  for (const u of urls) {
    const clean = normalizeMediaUrl(u);
    if (!clean || clean.startsWith('data:') || prefetchedUrls.has(clean)) continue;
    prefetchedUrls.add(clean);
    unique.push(clean);
  }
  if (unique.length === 0) return Promise.resolve();
  return Promise.all(unique.map((url) => Image.prefetch(url).catch(() => false)));
}

export function transformProductsPayload(data) {
  const list = Array.isArray(data?.products) ? data.products : Array.isArray(data) ? data : [];
  const retail = [];
  const services = [];

  list.forEach((p) => {
    const isSvc = p.type === 'service' || (p.category || '').toLowerCase().includes('service');
    const resolvedImg = normalizeMediaUrl(
      p.image || p.primaryImage || (Array.isArray(p.images) && p.images[0]) || ''
    );
    if (isSvc) {
      services.push({
        ...p,
        id: p._id || p.id,
        title: p.title || p.name || 'Pet Service',
        category: p.serviceCategory || (p.category || '').replace(/^Service\s*-\s*/i, '') || 'Care Service',
        provider: p.vendorName || p.vendor?.storeName || 'Verified Pet Center',
        vendorId: p.vendor?._id || p.vendor || p.vendorId || '',
        price: p.price || 0,
        image: resolvedImg,
        consultationContact: p.consultationContact || null,
        availableSlots: Array.isArray(p.availableSlots) ? p.availableSlots : [],
        boardingConfig: p.boardingConfig || null,
        serviceLocation: p.serviceLocation || null,
        vendorLocation: p.vendor?.location || null,
      });
    } else {
      const hasVars = Array.isArray(p.variants) && p.variants.length > 0;
      const minVar = hasVars
        ? p.variants.reduce(
            (min, v) =>
              Number(v.price) > 0 && (!(Number(min.price) > 0) || Number(v.price) < Number(min.price)) ? v : min,
            p.variants[0]
          )
        : null;
      const resolvedPrice = minVar ? Number(minVar.price) || 0 : p.price || 0;
      const resolvedMrp = minVar ? Number(minVar.mrp) || resolvedPrice : p.mrp || resolvedPrice;
      retail.push({
        ...p,
        id: p._id || p.id,
        name: p.name || p.title || 'Pet Product',
        image: resolvedImg,
        brand: p.brand || p.vendorName || 'PAWS NEAR',
        vendorId: String(p.vendor?._id || p.vendor || p.vendorId || ''),
        storeName: p.vendor?.storeName || p.vendorName || p.storeName || '',
        vendorLocation: p.vendor?.location || p.vendorLocation || null,
        vendorOperatingHours: p.vendor?.operatingHours || p.vendorOperatingHours || '',
        vendorIsStoreOpen: typeof p.vendor?.isStoreOpen === 'boolean' ? p.vendor.isStoreOpen : true,
        petType: (p.petType || 'all').toLowerCase(),
        category: p.category || 'Food',
        weight: p.weight || p.packSize || '',
        price: resolvedPrice,
        mrp: resolvedMrp,
        originalPrice: resolvedMrp > resolvedPrice ? resolvedMrp : null,
      });
    }
  });

  return { retail, services };
}

export function getDistanceKm(lat1, lng1, lat2, lng2) {
  const aLat = Number(lat1);
  const aLng = Number(lng1);
  const bLat = Number(lat2);
  const bLng = Number(lng2);
  if (
    lat1 === null || lat1 === undefined || lng1 === null || lng1 === undefined ||
    lat2 === null || lat2 === undefined || lng2 === null || lng2 === undefined ||
    !Number.isFinite(aLat) || !Number.isFinite(aLng) ||
    !Number.isFinite(bLat) || !Number.isFinite(bLng) ||
    (aLat === 0 && aLng === 0) || (bLat === 0 && bLng === 0)
  ) {
    return Infinity;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function getProductDistanceKm(product, userLocation) {
  const validLoc = (l) => l && Number.isFinite(Number(l.lat)) && Number.isFinite(Number(l.lng)) && !(Number(l.lat) === 0 && Number(l.lng) === 0);
  const loc =
    (validLoc(product?.serviceLocation) && product.serviceLocation) ||
    (validLoc(product?.effectiveLocation) && product.effectiveLocation) ||
    (validLoc(product?.vendorLocation) && product.vendorLocation) ||
    (validLoc(product?.vendor?.location) && product.vendor.location) ||
    null;
  if (!loc || !userLocation) return Infinity;
  const cachedRoad = getCachedRoadDistanceKm(userLocation, loc.lat, loc.lng);
  if (cachedRoad !== null) return cachedRoad;
  return getDistanceKm(userLocation.lat, userLocation.lng, loc.lat, loc.lng);
}

export function sortProductsNearestFirst(products = [], userLocation) {
  if (!Array.isArray(products)) return [];
  return [...products]
    .map((p) => ({
      ...p,
      _distanceKm: getProductDistanceKm(p, userLocation),
    }))
    .sort((a, b) => {
      if (a._distanceKm !== b._distanceKm) {
        return a._distanceKm - b._distanceKm;
      }
      const boostA = a.isPopularEssential || a.isFeatured ? 1 : 0;
      const boostB = b.isPopularEssential || b.isFeatured ? 1 : 0;
      if (boostA !== boostB) return boostB - boostA;
      const tA = new Date(a.updatedAt || a.createdAt || 0).getTime() || 0;
      const tB = new Date(b.updatedAt || b.createdAt || 0).getTime() || 0;
      return tB - tA;
    });
}

export function extractProductCategories(rawCats = []) {
  const cleanProdCats = rawCats.filter((c) => {
    const lc = String(c || '').trim().toLowerCase();
    return c && lc !== 'all' && !lc.includes('pets for sale');
  });
  if (!cleanProdCats.some((c) => String(c).toLowerCase().includes('accessor'))) {
    cleanProdCats.push('Accessories');
  }
  return cleanProdCats;
}

export function saveWarmHome(partial) {
  warmState.home = { ...(warmState.home || {}), ...partial };
  AsyncStorage.setItem(HOME_CACHE_KEY, JSON.stringify(warmState.home)).catch(() => {});
}

export function saveWarmCatalog(retail) {
  if (!Array.isArray(retail)) return;
  warmState.catalog = retail;
  AsyncStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(retail)).catch(() => {});
}

export function saveWarmStores(stores) {
  if (!Array.isArray(stores)) return;
  warmState.stores = stores;
  AsyncStorage.setItem(STORES_CACHE_KEY, JSON.stringify(stores)).catch(() => {});
}

export async function hydrateWarmCachesFromStorage() {
  try {
    const [homeRaw, catRaw, storesRaw] = await Promise.all([
      AsyncStorage.getItem(HOME_CACHE_KEY),
      AsyncStorage.getItem(CATALOG_CACHE_KEY),
      AsyncStorage.getItem(STORES_CACHE_KEY),
    ]);
    if (homeRaw) {
      const parsedHome = JSON.parse(homeRaw);
      if (parsedHome && typeof parsedHome === 'object') {
        warmState.home = parsedHome;
        const urls = [
          ...(parsedHome.banners || []).map((b) => b?.imageUrl),
          ...(parsedHome.liveProducts || []).slice(0, 35).map((p) => p?.image),
          ...(parsedHome.liveServices || []).slice(0, 15).map((s) => s?.image),
        ];
        prefetchImageUrls(urls);
      }
    }
    if (catRaw) {
      const parsedCat = JSON.parse(catRaw);
      if (Array.isArray(parsedCat) && parsedCat.length > 0) {
        warmState.catalog = parsedCat;
      }
    }
    if (storesRaw) {
      const parsedStores = JSON.parse(storesRaw);
      if (Array.isArray(parsedStores) && parsedStores.length > 0) {
        warmState.stores = parsedStores;
        prefetchImageUrls(parsedStores.map((s) => s?.image));
      }
    }
  } catch (_) {}
  return warmState;
}

export function preloadAllStorefrontData() {
  if (inflightPreload) return inflightPreload;

  inflightPreload = Promise.all([
    fetch(`${API_URL}/platform/app-categories`, { headers: { 'Cache-Control': 'no-cache' } })
      .then((r) => r.json())
      .then((data) => {
        if (!data?.success) return;
        const nextHome = {
          ...(warmState.home || {}),
          ...(Array.isArray(data.petCategories) && data.petCategories.length > 0
            ? { petCategories: data.petCategories }
            : {}),
          ...(Array.isArray(data.productCategories) && data.productCategories.length > 0
            ? { productCategories: extractProductCategories(data.productCategories) }
            : {}),
          ...(Array.isArray(data.banners) ? { banners: data.banners } : {}),
        };
        saveWarmHome(nextHome);
        if (Array.isArray(data.banners)) {
          prefetchImageUrls(data.banners.map((b) => b?.imageUrl));
        }
      })
      .catch(() => {}),

    fetch(`${API_URL}/products`, { headers: { 'Cache-Control': 'no-cache' } })
      .then((r) => r.json())
      .then((data) => {
        const { retail, services } = transformProductsPayload(data);
        saveWarmHome({ liveProducts: retail, liveServices: services });
        saveWarmCatalog(retail);
        prefetchImageUrls([
          ...retail.slice(0, 40).map((p) => p.image),
          ...services.slice(0, 20).map((s) => s.image),
        ]);
      })
      .catch(() => {}),

    fetch(`${API_URL}/stores`, { headers: { 'Cache-Control': 'no-cache' } })
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.stores)) {
          saveWarmStores(data.stores);
          prefetchImageUrls(data.stores.map((s) => s.image));
        }
      })
      .catch(() => {}),
  ]).finally(() => {
    inflightPreload = null;
  });

  return inflightPreload;
}
