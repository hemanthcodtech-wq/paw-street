import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN || '';

const fetchJsonWithTimeout = async (url, options = {}, timeoutMs = 4500) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

export const haversineDistanceKm = (lat1, lon1, lat2, lon2) => {
  const p1 = Number(lat1);
  const l1 = Number(lon1);
  const p2 = Number(lat2);
  const l2 = Number(lon2);
  if (isNaN(p1) || isNaN(l1) || isNaN(p2) || isNaN(l2)) return null;
  const R = 6371; // km
  const dLat = (p2 - p1) * (Math.PI / 180);
  const dLon = (l2 - l1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(p1 * (Math.PI / 180)) * Math.cos(p2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const rawKm = R * c;
  return rawKm < 1 ? Math.round(rawKm * 1000) / 1000 : Math.round(rawKm * 10) / 10;
};

export const formatDistanceLabel = (km) => {
  const val = Number(km);
  if (!Number.isFinite(val) || val < 0) return '';
  if (val < 1) {
    const meters = Math.round(val * 1000);
    if (meters <= 0) return '0m';
    if (meters < 10) return '< 10m';
    return `${Math.round(meters / 10) * 10}m`;
  }
  return `${val.toFixed(1)} km`;
};

function dedupeAddressParts(parts = []) {
  const out = [];
  for (const raw of parts) {
    const val = String(raw || '').trim();
    if (!val) continue;
    const low = val.toLowerCase();
    if (!out.some((item) => item.toLowerCase() === low)) {
      out.push(val);
    }
  }
  return out;
}

function parseNominatimAddress(item, fallbackLabel = '') {
  if (!item) return null;
  const addr = item.address || {};
  const poi =
    item.name ||
    addr.amenity ||
    addr.highway ||
    addr.shop ||
    addr.tourism ||
    addr.building ||
    '';
  const colony = addr.neighbourhood || addr.residential || addr.quarter || '';
  const suburb = addr.suburb || addr.village || addr.town || addr.city_district || '';
  const road = addr.road || '';
  const townOrCounty = String(addr.town || addr.county || '')
    .replace(/\bmandal\b/gi, '')
    .trim();
  const city = addr.city || addr.state_district || townOrCounty || '';
  const pincode = addr.postcode || '';

  const cleanPoi = poi && poi.toLowerCase() !== road.toLowerCase() ? poi : '';
  const areaParts = dedupeAddressParts([cleanPoi, colony, suburb, townOrCounty]);
  const area = areaParts.slice(0, 2).join(', ') || road || fallbackLabel || 'Current Location';
  const fullParts = dedupeAddressParts([cleanPoi, road, colony, suburb, townOrCounty, city, pincode]);

  return {
    lat: item.lat !== undefined ? Number(Number(item.lat).toFixed(6)) : undefined,
    lng: item.lon !== undefined ? Number(Number(item.lon).toFixed(6)) : undefined,
    area,
    city,
    pincode,
    formattedAddress: fullParts.join(', ') || item.display_name?.split(',').slice(0, 5).join(', ') || `${area}, ${city}`
  };
}

export const geocodeAddress = async (query) => {
  if (!query || !query.trim()) return null;
  const trimmed = query.trim();

  // 1. Backend Hybrid Geocoding (Nominatim colony accuracy + Mapbox fallback)
  try {
    const res = await fetch(`${API_URL}/platform/geocode?q=${encodeURIComponent(trimmed)}`);
    const data = await res.json();
    if (data?.success && data.lat && data.lng) {
      return {
        lat: data.lat,
        lng: data.lng,
        area: data.area || trimmed,
        city: data.city || '',
        pincode: data.pincode || '',
        formattedAddress: data.formattedAddress || `${data.area || trimmed}${data.city ? ', ' + data.city : ''}`
      };
    }
  } catch (err) {
    console.warn('Platform Geocode err:', err);
  }

  // 2. Direct OpenStreetMap Nominatim Fallback
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(trimmed)}&countrycodes=in&addressdetails=1&format=json&limit=1`,
      { headers: { 'User-Agent': 'PawNear/1.0' } }
    );
    const data = await res.json();
    if (Array.isArray(data) && data[0]) {
      const parsed = parseNominatimAddress(data[0], trimmed);
      if (parsed?.lat && parsed?.lng) return parsed;
    }
  } catch (err) {
    console.warn('Nominatim Geocode err:', err);
  }

  return null;
};

function parseMapboxFeatures(features = [], fallbackLabel = '') {
  if (!Array.isArray(features) || features.length === 0) return null;
  const primary = features[0];
  const center = primary?.center;
  if (!Array.isArray(center) || center.length < 2) return null;

  const findLayer = (prefix) => {
    const top = features.find((f) => Array.isArray(f.place_type) && f.place_type.includes(prefix));
    if (top?.text) return top.text;
    const ctx = (primary.context || []).find((c) => String(c.id || '').startsWith(`${prefix}.`));
    return ctx?.text || '';
  };

  const street = Array.isArray(primary.place_type) && primary.place_type.includes('address') ? primary.text : '';
  const neighborhood = findLayer('neighborhood') || (Array.isArray(primary.place_type) && primary.place_type.includes('neighborhood') ? primary.text : '');
  const locality = findLayer('locality') || (Array.isArray(primary.place_type) && primary.place_type.includes('locality') ? primary.text : '');
  const region = findLayer('region');
  const city = findLayer('place') || (Array.isArray(primary.place_type) && primary.place_type.includes('place') ? primary.text : '') || locality || region || '';
  const pincode = findLayer('postcode') || '';

  const areaParts = [neighborhood, locality].filter((v, idx, arr) => v && arr.indexOf(v) === idx);
  const area = areaParts.join(', ') || street || fallbackLabel || city;
  const fullParts = [street, neighborhood, locality, city, pincode].filter((v, idx, arr) => v && arr.indexOf(v) === idx);

  return {
    lat: Number(Number(center[1]).toFixed(6)),
    lng: Number(Number(center[0]).toFixed(6)),
    area,
    city,
    pincode,
    formattedAddress: fullParts.join(', ') || primary.place_name || area
  };
}

export const reverseGeocodeCoords = async (lat, lng) => {
  const pLat = Number(lat);
  const pLng = Number(lng);

  // 1. Backend Hybrid Reverse Geocoding (Nominatim colony accuracy + Mapbox fallback)
  try {
    const data = await fetchJsonWithTimeout(
      `${API_URL}/platform/reverse-geocode?lat=${pLat}&lng=${pLng}`,
      {},
      6000
    );
    if (data?.success && data.area) {
      return {
        lat: pLat,
        lng: pLng,
        area: data.area,
        city: data.city || '',
        pincode: data.pincode || '',
        formattedAddress: data.formattedAddress || `${data.area}${data.city ? ', ' + data.city : ''}`
      };
    }
  } catch (err) {
    console.warn('Platform reverseGeocode err:', err);
  }

  // 2. Direct OpenStreetMap Nominatim (preserves Indian colony names when backend request times out)
  try {
    const data = await fetchJsonWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?lat=${pLat}&lon=${pLng}&addressdetails=1&format=json`,
      { headers: { 'User-Agent': 'PawNear/1.0' } },
      4500
    );
    if (data && data.address) {
      const parsed = parseNominatimAddress(data, 'Current Location');
      if (parsed) {
        return {
          ...parsed,
          lat: pLat,
          lng: pLng
        };
      }
    }
  } catch (err) {
    console.warn('Nominatim reverseGeocode err:', err);
  }

  // 3. Direct Mapbox Reverse Geocoding fallback
  if (MAPBOX_TOKEN) {
    try {
      const mbData = await fetchJsonWithTimeout(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${pLng},${pLat}.json?access_token=${MAPBOX_TOKEN}`,
        {},
        3500
      );
      const parsed = parseMapboxFeatures(mbData?.features, 'Current Location');
      if (parsed && parsed.area) {
        return {
          ...parsed,
          lat: pLat,
          lng: pLng
        };
      }
    } catch (_) {}
  }

  // 4. On-device Native Geocoder (Google Play Services / Android / Apple Geocoder)
  try {
    const LocationMod = require('expo-location');
    if (LocationMod?.reverseGeocodeAsync) {
      const list = await Promise.race([
        LocationMod.reverseGeocodeAsync({ latitude: pLat, longitude: pLng }),
        new Promise((resolve) => setTimeout(() => resolve([]), 3500)),
      ]).catch(() => []);
      const g = Array.isArray(list) && list[0] ? list[0] : null;
      if (g) {
        const isPlusCode = (v) => /^[0-9A-Z]{4,8}\+[0-9A-Z]{2,4}$/i.test(String(v || '').trim());
        const part1 = [g.sublocality, g.district, g.subregion].find((v) => v && !isPlusCode(v)) || '';
        const street = [g.name, g.street].find((v) => v && !isPlusCode(v) && !/unnamed/i.test(v)) || '';
        const city = g.city || g.subregion || g.region || '';
        const pincode = g.postalCode || '';
        const area = part1 || street || city;
        const formatted = [street, g.sublocality, g.district, g.subregion, city, pincode]
          .filter((v, idx, arr) => v && !isPlusCode(v) && arr.indexOf(v) === idx)
          .join(', ');
        if (area && area !== 'Current Location') {
          return {
            lat: pLat,
            lng: pLng,
            area,
            city,
            pincode,
            formattedAddress: formatted || [area, city].filter(Boolean).join(', '),
          };
        }
      }
    }
  } catch (_) {}

  // 5. Coordinate fallback when all geocoders are unreachable (no dummy city/hub assumptions)
  return {
    area: 'Pinned Location',
    city: '',
    pincode: '',
    lat: pLat,
    lng: pLng,
    formattedAddress: `${pLat.toFixed(5)}, ${pLng.toFixed(5)}`
  };
};

export const getFreshDeviceCoords = async ({ maxAcceptableAccuracyMeters = 250, allowBalancedFallback = true } = {}) => {
  const Location = require('expo-location');

  const isAccurate = (pos, maxAcc = maxAcceptableAccuracyMeters) => {
    if (!pos?.coords) return false;
    const acc = Number(pos.coords.accuracy);
    if (!Number.isFinite(acc) || acc <= 0 || acc > maxAcc) return false;
    return Number.isFinite(Number(pos.coords.latitude)) && Number.isFinite(Number(pos.coords.longitude));
  };

  // Fast warm-GPS check (< 15s old & <= 60m accuracy) for instant response on app open
  let pos = await Location.getLastKnownPositionAsync({
    maxAge: 15000,
    requiredAccuracy: Math.min(60, maxAcceptableAccuracyMeters),
  }).catch(() => null);

  if (!isAccurate(pos, Math.min(60, maxAcceptableAccuracyMeters))) {
    pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise((resolve) => setTimeout(() => resolve(null), 5000)),
    ]).catch(() => null);
  }

  if (allowBalancedFallback && !isAccurate(pos)) {
    const balPos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise((resolve) => setTimeout(() => resolve(null), 3500)),
    ]).catch(() => null);
    if (isAccurate(balPos)) pos = balPos;
  }

  if (!isAccurate(pos)) {
    const lastPos = await Location.getLastKnownPositionAsync({
      maxAge: 60000,
      requiredAccuracy: Math.min(allowBalancedFallback ? 150 : 60, maxAcceptableAccuracyMeters),
    }).catch(() => null);
    if (isAccurate(lastPos)) pos = lastPos;
  }

  if (!isAccurate(pos)) return null;
  return {
    lat: Number(Number(pos.coords.latitude).toFixed(6)),
    lng: Number(Number(pos.coords.longitude).toFixed(6)),
    accuracy: Number(pos.coords.accuracy || 0),
  };
};

export const buildFullColonyAddress = async (lat, lng, deviceGeo = null) => {
  const pLat = Number(Number(lat).toFixed(6));
  const pLng = Number(Number(lng).toFixed(6));
  const geo = await reverseGeocodeCoords(pLat, pLng).catch(() => null);

  const isUseful = (val) => {
    const s = String(val || '').trim();
    if (!s) return false;
    if (/unnamed road/i.test(s)) return false;
    if (/^[0-9A-Z]{4,8}\+[0-9A-Z]{2,4}$/i.test(s)) return false;
    return true;
  };

  const candidates = [];
  if (deviceGeo) {
    [
      deviceGeo.name,
      deviceGeo.street,
      deviceGeo.sublocality,
    ].forEach((c) => { if (isUseful(c)) candidates.push(String(c).trim()); });
  }
  if (geo?.area) {
    String(geo.area).split(',').forEach((c) => {
      if (isUseful(c)) candidates.push(c.trim());
    });
  }
  if (geo?.formattedAddress) {
    String(geo.formattedAddress).split(',').forEach((c) => {
      if (isUseful(c)) candidates.push(c.trim());
    });
  }
  if (deviceGeo) {
    [
      deviceGeo.district || deviceGeo.subregion,
      deviceGeo.city,
      deviceGeo.region,
      deviceGeo.postalCode,
    ].forEach((c) => { if (isUseful(c)) candidates.push(String(c).trim()); });
  } else {
    if (isUseful(geo?.city)) candidates.push(String(geo.city).trim());
    if (isUseful(geo?.pincode)) candidates.push(String(geo.pincode).trim());
  }

  const deduped = [];
  for (const part of candidates) {
    const low = part.toLowerCase();
    const alreadyExists = deduped.some((d) => {
      const dl = d.toLowerCase();
      return dl === low || dl.includes(low);
    });
    if (!alreadyExists) deduped.push(part);
  }

  return {
    formattedAddress: deduped.join(', ') || geo?.formattedAddress || `${pLat}, ${pLng}`,
    mapsLink: `https://www.google.com/maps?q=${pLat},${pLng}`,
    area: geo?.area || deviceGeo?.sublocality || deviceGeo?.district || '',
    lat: pLat,
    lng: pLng,
  };
};

// =========================================================================
// Road Driving Distance Helper (Mapbox Matrix via backend + OSRM fallback)
// Persisted in AsyncStorage so cold starts NEVER flash straight-line Haversine
// =========================================================================
const ROAD_CACHE_TTL_MS = 60 * 60 * 1000;
const ROAD_CACHE_STORAGE_KEY = 'paw_road_distance_cache_v2';
const ROAD_CACHE_MAX_ENTRIES = 500;
const roadDistanceCache = new Map(); // `${originKey}|${destKey}` -> { km, ts }
const inFlightRoadRequests = new Map();
let roadCacheHydrated = false;
let roadCacheHydratePromise = null;
let roadCachePersistTimer = null;

function ensureRoadCacheHydrated() {
  if (roadCacheHydrated) return Promise.resolve(false);
  if (roadCacheHydratePromise) return roadCacheHydratePromise;
  roadCacheHydratePromise = AsyncStorage.getItem(ROAD_CACHE_STORAGE_KEY)
    .then((raw) => {
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return false;
      const now = Date.now();
      let loaded = false;
      Object.entries(parsed).forEach(([k, val]) => {
        if (val && Number.isFinite(Number(val.km)) && Number.isFinite(Number(val.ts))) {
          if (now - Number(val.ts) < 24 * 60 * 60 * 1000 && !roadDistanceCache.has(k)) {
            roadDistanceCache.set(k, { km: Number(val.km), ts: Number(val.ts) });
            loaded = true;
          }
        }
      });
      return loaded;
    })
    .catch(() => false)
    .finally(() => {
      roadCacheHydrated = true;
    });
  return roadCacheHydratePromise;
}

function scheduleRoadCachePersist() {
  if (roadCachePersistTimer) return;
  roadCachePersistTimer = setTimeout(() => {
    roadCachePersistTimer = null;
    try {
      const entries = Array.from(roadDistanceCache.entries())
        .sort((a, b) => (b[1]?.ts || 0) - (a[1]?.ts || 0))
        .slice(0, ROAD_CACHE_MAX_ENTRIES);
      const obj = {};
      for (const [k, v] of entries) obj[k] = v;
      AsyncStorage.setItem(ROAD_CACHE_STORAGE_KEY, JSON.stringify(obj)).catch(() => {});
    } catch (_) {}
  }, 500);
}

// Start hydrating immediately on module import so Home/Shop cards get cached values fast
ensureRoadCacheHydrated();

function isValidCoordPair(lat, lng) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  return (
    lat !== null && lat !== undefined && lng !== null && lng !== undefined &&
    Number.isFinite(nLat) && Number.isFinite(nLng) &&
    !(nLat === 0 && nLng === 0) &&
    nLat >= -90 && nLat <= 90 && nLng >= -180 && nLng <= 180
  );
}

function getOriginGridKey(userLocation) {
  if (!userLocation || !isValidCoordPair(userLocation.lat, userLocation.lng)) return '';
  return `${Number(userLocation.lat).toFixed(3)},${Number(userLocation.lng).toFixed(3)}`;
}

function getDestCoordKey(lat, lng) {
  if (!isValidCoordPair(lat, lng)) return '';
  return `${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`;
}

function extractTargetCoords(item) {
  if (!item) return null;
  const candidate =
    (item.serviceLocation && isValidCoordPair(item.serviceLocation.lat, item.serviceLocation.lng) && item.serviceLocation) ||
    (item.effectiveLocation && isValidCoordPair(item.effectiveLocation.lat, item.effectiveLocation.lng) && item.effectiveLocation) ||
    (item.vendorLocation && isValidCoordPair(item.vendorLocation.lat, item.vendorLocation.lng) && item.vendorLocation) ||
    (item.vendor?.location && isValidCoordPair(item.vendor.location.lat, item.vendor.location.lng) && item.vendor.location) ||
    (item.location && isValidCoordPair(item.location.lat, item.location.lng) && item.location) ||
    (isValidCoordPair(item.lat, item.lng) ? { lat: item.lat, lng: item.lng } : null);
  if (!candidate) return null;
  return { lat: Number(candidate.lat), lng: Number(candidate.lng) };
}

export function getCachedRoadDistanceKm(userLocation, destLat, destLng, { allowStale = true } = {}) {
  const oKey = getOriginGridKey(userLocation);
  const dKey = getDestCoordKey(destLat, destLng);
  if (!oKey || !dKey) return null;
  const entry = roadDistanceCache.get(`${oKey}|${dKey}`);
  if (!entry) return null;
  if (!allowStale && Date.now() - entry.ts > ROAD_CACHE_TTL_MS) {
    return null;
  }
  return entry.km;
}

export function getAccurateDistanceKm(userLocation, destLat, destLng) {
  const cachedRoad = getCachedRoadDistanceKm(userLocation, destLat, destLng);
  if (cachedRoad !== null) return cachedRoad;
  if (!userLocation || !isValidCoordPair(userLocation.lat, userLocation.lng) || !isValidCoordPair(destLat, destLng)) {
    return null;
  }
  return haversineDistanceKm(userLocation.lat, userLocation.lng, destLat, destLng);
}

export async function fetchRoadDistancesForTargets(userLocation, targets = []) {
  await ensureRoadCacheHydrated();
  const oKey = getOriginGridKey(userLocation);
  if (!oKey || !Array.isArray(targets) || targets.length === 0) return false;

  const uLat = Number(userLocation.lat);
  const uLng = Number(userLocation.lng);

  const uniqueMissing = new Map();
  for (const item of targets) {
    const coords = extractTargetCoords(item);
    if (!coords) continue;
    const dKey = getDestCoordKey(coords.lat, coords.lng);
    if (!dKey || uniqueMissing.has(dKey)) continue;
    if (getCachedRoadDistanceKm(userLocation, coords.lat, coords.lng, { allowStale: false }) === null) {
      uniqueMissing.set(dKey, coords);
    }
  }

  if (uniqueMissing.size === 0) return false;

  const batchList = Array.from(uniqueMissing.entries());
  const sig = `${oKey}::${batchList.map(([k]) => k).sort().join(';')}`;
  if (inFlightRoadRequests.has(sig)) {
    return inFlightRoadRequests.get(sig);
  }

  const job = (async () => {
    let updatedAny = false;
    const storeMeters = (dKey, meters) => {
      if (meters === null || meters === undefined || !Number.isFinite(Number(meters))) return;
      const cacheKey = `${oKey}|${dKey}`;
      const existing = roadDistanceCache.get(cacheKey);
      // Keep stable distance within same ~110m grid cell until TTL expires
      if (existing && Date.now() - existing.ts < ROAD_CACHE_TTL_MS) return;
      const metersNum = Number(meters);
      let km;
      if (metersNum > 0 && metersNum < 1000) {
        km = Math.round(metersNum) / 1000;
      } else if (metersNum === 0) {
        const [dLat, dLng] = dKey.split(',').map(Number);
        km = haversineDistanceKm(uLat, uLng, dLat, dLng);
      } else {
        km = Math.round((metersNum / 1000) * 10) / 10;
      }
      if (km !== null) {
        roadDistanceCache.set(cacheKey, { km, ts: Date.now() });
        scheduleRoadCachePersist();
        updatedAny = true;
      }
    };

    // 1. Primary: Backend Mapbox driving-traffic Matrix API (closest match to Google Maps)
    const remainingForOsrm = [];
    try {
      const apiData = await fetchJsonWithTimeout(
        `${API_URL}/platform/road-distances`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            origin: { lat: uLat, lng: uLng },
            destinations: batchList.map(([dKey, c]) => ({ key: dKey, lat: c.lat, lng: c.lng })),
          }),
        },
        10000
      );
      const mapDistances = apiData?.success && apiData?.distances ? apiData.distances : {};
      batchList.forEach(([dKey, c]) => {
        if (mapDistances[dKey] !== undefined) {
          storeMeters(dKey, mapDistances[dKey]);
        } else {
          remainingForOsrm.push([dKey, c]);
        }
      });
    } catch (_) {
      remainingForOsrm.push(...batchList);
    }

    // 2. Fallback: Direct OSRM ONLY for any destinations not returned by backend
    const chunkSize = 40;
    for (let i = 0; i < remainingForOsrm.length; i += chunkSize) {
      const chunk = remainingForOsrm.slice(i, i + chunkSize);
      const coordStrings = [`${uLng},${uLat}`, ...chunk.map(([, c]) => `${c.lng},${c.lat}`)];
      const destIndices = chunk.map((_, idx) => idx + 1).join(';');
      const url = `https://router.project-osrm.org/table/v1/driving/${coordStrings.join(';')}?sources=0&destinations=${destIndices}&annotations=distance`;
      const data = await fetchJsonWithTimeout(url, {}, 5000);
      const row = data?.code === 'Ok' && Array.isArray(data?.distances?.[0]) ? data.distances[0] : null;
      if (!row) continue;
      chunk.forEach(([dKey], idx) => storeMeters(dKey, row[idx]));
    }
    return updatedAny;
  })();

  inFlightRoadRequests.set(sig, job);
  try {
    return await job;
  } finally {
    inFlightRoadRequests.delete(sig);
  }
}

export function useRoadDistances(userLocation, targets = []) {
  const [version, setVersion] = useState(0);
  const originKey = getOriginGridKey(userLocation);

  const uniqueDestKeys = [];
  const seen = new Set();
  if (Array.isArray(targets)) {
    for (const item of targets) {
      const coords = extractTargetCoords(item);
      if (!coords) continue;
      const k = getDestCoordKey(coords.lat, coords.lng);
      if (k && !seen.has(k)) {
        seen.add(k);
        uniqueDestKeys.push(k);
      }
    }
  }
  const destSig = uniqueDestKeys.sort().join(';');

  useEffect(() => {
    if (!originKey || !destSig) return;
    let active = true;
    ensureRoadCacheHydrated()
      .then((loaded) => {
        if (active && loaded) {
          setVersion((v) => v + 1);
        }
        return fetchRoadDistancesForTargets(userLocation, targets);
      })
      .then((updated) => {
        if (active && updated) {
          setVersion((v) => v + 1);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [originKey, destSig]);

  return version;
}
