import { useEffect, useState } from 'react';
import { api } from '../services/api';

const ROAD_CACHE_TTL_MS = 60 * 60 * 1000;
const ROAD_CACHE_STORAGE_KEY = 'paw_web_road_distance_cache_v2';
const ROAD_CACHE_MAX_ENTRIES = 500;
const roadDistanceCache = new Map();
const inFlightRequests = new Map();
let hydrated = false;

function hydrateCache() {
  if (hydrated || typeof window === 'undefined') return;
  hydrated = true;
  try {
    const raw = window.localStorage.getItem(ROAD_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    const now = Date.now();
    Object.entries(parsed).forEach(([k, v]) => {
      if (v && Number.isFinite(Number(v.km)) && Number.isFinite(Number(v.ts))) {
        if (now - Number(v.ts) < 24 * 60 * 60 * 1000) {
          roadDistanceCache.set(k, { km: Number(v.km), ts: Number(v.ts) });
        }
      }
    });
  } catch (_) {}
}

function persistCache() {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(roadDistanceCache.entries())
      .sort((a, b) => (b[1]?.ts || 0) - (a[1]?.ts || 0))
      .slice(0, ROAD_CACHE_MAX_ENTRIES);
    const obj = {};
    for (const [k, v] of entries) obj[k] = v;
    window.localStorage.setItem(ROAD_CACHE_STORAGE_KEY, JSON.stringify(obj));
  } catch (_) {}
}

hydrateCache();

export function isValidCoordPair(lat, lng) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  return (
    lat !== null && lat !== undefined && lng !== null && lng !== undefined &&
    Number.isFinite(nLat) && Number.isFinite(nLng) &&
    !(nLat === 0 && nLng === 0) &&
    nLat >= -90 && nLat <= 90 && nLng >= -180 && nLng <= 180
  );
}

export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const p1 = Number(lat1);
  const l1 = Number(lon1);
  const p2 = Number(lat2);
  const l2 = Number(lon2);
  if (!isValidCoordPair(p1, l1) || !isValidCoordPair(p2, l2)) return null;
  const R = 6371;
  const dLat = (p2 - p1) * (Math.PI / 180);
  const dLon = (l2 - l1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(p1 * (Math.PI / 180)) * Math.cos(p2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const rawKm = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return rawKm < 1 ? Math.round(rawKm * 1000) / 1000 : Math.round(rawKm * 10) / 10;
}

export function formatDistanceLabel(km) {
  const val = Number(km);
  if (!Number.isFinite(val) || val < 0) return '';
  if (val < 1) {
    const meters = Math.round(val * 1000);
    if (meters <= 0) return '0m';
    if (meters < 10) return '< 10m';
    return `${Math.round(meters / 10) * 10}m`;
  }
  return `${val.toFixed(1)} km`;
}

export function extractTargetCoords(item) {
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

function getOriginGridKey(userLocation) {
  if (!userLocation || !isValidCoordPair(userLocation.lat, userLocation.lng)) return '';
  return `${Number(userLocation.lat).toFixed(3)},${Number(userLocation.lng).toFixed(3)}`;
}

function getDestCoordKey(lat, lng) {
  if (!isValidCoordPair(lat, lng)) return '';
  return `${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`;
}

export function getCachedRoadDistanceKm(userLocation, destLat, destLng, { allowStale = true } = {}) {
  hydrateCache();
  const oKey = getOriginGridKey(userLocation);
  const dKey = getDestCoordKey(destLat, destLng);
  if (!oKey || !dKey) return null;
  const entry = roadDistanceCache.get(`${oKey}|${dKey}`);
  if (!entry) return null;
  if (!allowStale && Date.now() - entry.ts > ROAD_CACHE_TTL_MS) return null;
  return entry.km;
}

export function getAccurateDistanceKm(userLocation, destLat, destLng) {
  const cached = getCachedRoadDistanceKm(userLocation, destLat, destLng);
  if (cached !== null) return cached;
  if (!userLocation || !isValidCoordPair(userLocation.lat, userLocation.lng) || !isValidCoordPair(destLat, destLng)) {
    return null;
  }
  return haversineDistanceKm(userLocation.lat, userLocation.lng, destLat, destLng);
}

export async function fetchRoadDistancesForTargets(userLocation, targets = []) {
  hydrateCache();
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
  if (inFlightRequests.has(sig)) return inFlightRequests.get(sig);

  const job = (async () => {
    let updatedAny = false;
    try {
      const apiBase = api.getBaseUrl();
      const res = await fetch(`${apiBase}/platform/road-distances`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: { lat: uLat, lng: uLng },
          destinations: batchList.map(([dKey, c]) => ({ key: dKey, lat: c.lat, lng: c.lng })),
        }),
      });
      const data = await res.json().catch(() => null);
      const mapDistances = data?.success && data?.distances ? data.distances : {};
      const now = Date.now();
      batchList.forEach(([dKey]) => {
        const meters = mapDistances[dKey];
        if (meters === null || meters === undefined || !Number.isFinite(Number(meters))) return;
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
          roadDistanceCache.set(`${oKey}|${dKey}`, { km, ts: now });
          updatedAny = true;
        }
      });
      if (updatedAny) persistCache();
    } catch (_) {}
    return updatedAny;
  })();

  inFlightRequests.set(sig, job);
  try {
    return await job;
  } finally {
    inFlightRequests.delete(sig);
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
    fetchRoadDistancesForTargets(userLocation, targets)
      .then((updated) => {
        if (active && updated) setVersion((v) => v + 1);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [originKey, destSig]);

  return version;
}
