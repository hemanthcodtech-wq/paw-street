import { useEffect, useState } from 'react';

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

// Popular Delivery / Vendor Hubs across Greater Hyderabad with verified coordinates
export const HYDERABAD_HUBS = [
  { area: 'Banjara Hills', city: 'Hyderabad', pincode: '500034', lat: 17.4156, lng: 78.4350 },
  { area: 'Jubilee Hills', city: 'Hyderabad', pincode: '500033', lat: 17.4319, lng: 78.4073 },
  { area: 'Madhapur / Hitec City', city: 'Hyderabad', pincode: '500081', lat: 17.4483, lng: 78.3915 },
  { area: 'Gachibowli', city: 'Hyderabad', pincode: '500032', lat: 17.4401, lng: 78.3489 },
  { area: 'Kondapur', city: 'Hyderabad', pincode: '500084', lat: 17.4699, lng: 78.3578 },
  { area: 'Kukatpally', city: 'Hyderabad', pincode: '500072', lat: 17.4947, lng: 78.3996 },
  { area: 'Begumpet', city: 'Hyderabad', pincode: '500016', lat: 17.4447, lng: 78.4664 },
  { area: 'Secunderabad', city: 'Hyderabad', pincode: '500003', lat: 17.4399, lng: 78.4983 },
  { area: 'Ameerpet', city: 'Hyderabad', pincode: '500038', lat: 17.4375, lng: 78.4482 },
  { area: 'Manikonda / Puppalguda', city: 'Hyderabad', pincode: '500089', lat: 17.3990, lng: 78.3758 },
  { area: 'Dilsukhnagar', city: 'Hyderabad', pincode: '500060', lat: 17.3688, lng: 78.5247 },
  { area: 'LB Nagar', city: 'Hyderabad', pincode: '500074', lat: 17.3457, lng: 78.5522 },
  { area: 'Vanasthalipuram', city: 'Hyderabad', pincode: '500070', lat: 17.3302, lng: 78.5678 },
  { area: 'Almasguda / Badangpet', city: 'Ranga Reddy', pincode: '500097', lat: 17.3131, lng: 78.5453 },
  { area: 'Hasthinapuram / BN Reddy', city: 'Hyderabad', pincode: '500079', lat: 17.3234, lng: 78.5580 },
  { area: 'Kharmanghat / Saroornagar', city: 'Hyderabad', pincode: '500079', lat: 17.3418, lng: 78.5318 },
  { area: 'Uppal', city: 'Hyderabad', pincode: '500039', lat: 17.4058, lng: 78.5591 },
  { area: 'Neredmet / Sainikpuri', city: 'Hyderabad', pincode: '500056', lat: 17.4695, lng: 78.5354 },
  { area: 'Miyapur', city: 'Hyderabad', pincode: '500049', lat: 17.4968, lng: 78.3614 },
  { area: 'Mehdipatnam', city: 'Hyderabad', pincode: '500028', lat: 17.3951, lng: 78.4404 },
];

export const haversineDistanceKm = (lat1, lon1, lat2, lon2) => {
  const p1 = Number(lat1);
  const l1 = Number(lon1);
  const p2 = Number(lat2);
  const l2 = Number(lon2);
  if (isNaN(p1) || isNaN(l1) || isNaN(p2) || isNaN(l2)) return 3.2;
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
  if (!Number.isFinite(val)) return '';
  if (val < 1) {
    return `${Math.round(val * 1000)}m`;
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
  const city = addr.city || addr.state_district || 'Hyderabad';
  const pincode = addr.postcode || '500034';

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
        city: data.city || 'Hyderabad',
        pincode: data.pincode || '500034',
        formattedAddress: data.formattedAddress || `${data.area || trimmed}, ${data.city || 'Hyderabad'}`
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

  // 3. Match against known Hyderabad Hubs
  const lower = trimmed.toLowerCase();
  const match = HYDERABAD_HUBS.find(h => lower.includes(h.area.toLowerCase()) || h.area.toLowerCase().includes(lower));
  if (match) return { ...match, formattedAddress: `${match.area}, ${match.city} (${match.pincode})` };

  return {
    lat: 17.4156,
    lng: 78.4350,
    area: trimmed,
    city: 'Hyderabad',
    pincode: '500034',
    formattedAddress: `${trimmed}, Hyderabad`
  };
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
  const city = findLayer('place') || (Array.isArray(primary.place_type) && primary.place_type.includes('place') ? primary.text : '') || 'Hyderabad';
  const pincode = findLayer('postcode') || '500034';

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
        city: data.city || 'Hyderabad',
        pincode: data.pincode || '500034',
        formattedAddress: data.formattedAddress || `${data.area}, ${data.city || 'Hyderabad'}`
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
        const city = g.city || g.region || 'Hyderabad';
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
            pincode: pincode || '500034',
            formattedAddress: formatted || `${area}, ${city}`,
          };
        }
      }
    }
  } catch (_) {}

  // 5. Hub fallback ONLY if genuinely within 3 km of a hub (never falsely label 15 km away!)
  let nearest = HYDERABAD_HUBS[0];
  let minD = 99999;
  HYDERABAD_HUBS.forEach(hub => {
    const d = haversineDistanceKm(pLat, pLng, hub.lat, hub.lng);
    if (d < minD) {
      minD = d;
      nearest = hub;
    }
  });

  if (minD <= 3.5) {
    return {
      ...nearest,
      lat: pLat,
      lng: pLng,
      formattedAddress: `${nearest.area}, ${nearest.city} (${nearest.pincode})`
    };
  }

  return {
    area: `Near ${nearest.area}`,
    city: nearest.city,
    pincode: '',
    lat: pLat,
    lng: pLng,
    formattedAddress: `${pLat.toFixed(5)}, ${pLng.toFixed(5)} (Near ${nearest.area})`
  };
};

export const getFreshDeviceCoords = async ({ maxAcceptableAccuracyMeters = 250 } = {}) => {
  const Location = require('expo-location');

  const isAccurate = (pos, maxAcc = maxAcceptableAccuracyMeters) => {
    if (!pos?.coords) return false;
    const acc = Number(pos.coords.accuracy);
    if (Number.isFinite(acc) && acc > maxAcc) return false;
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
      new Promise((resolve) => setTimeout(() => resolve(null), 4500)),
    ]).catch(() => null);
  }

  if (!isAccurate(pos)) {
    const balPos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise((resolve) => setTimeout(() => resolve(null), 3500)),
    ]).catch(() => null);
    if (isAccurate(balPos)) pos = balPos;
  }

  if (!isAccurate(pos)) {
    const lastPos = await Location.getLastKnownPositionAsync({
      maxAge: 60000,
      requiredAccuracy: Math.min(150, maxAcceptableAccuracyMeters),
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
// Road Driving Distance Helper (OSRM Table API + cached Haversine fallback)
// =========================================================================
const ROAD_CACHE_TTL_MS = 5 * 60 * 1000;
const roadDistanceCache = new Map(); // `${originKey}|${destKey}` -> { km, ts }
const inFlightRoadRequests = new Map();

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
  return `${Number(userLocation.lat).toFixed(4)},${Number(userLocation.lng).toFixed(4)}`;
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

export function getCachedRoadDistanceKm(userLocation, destLat, destLng) {
  const oKey = getOriginGridKey(userLocation);
  const dKey = getDestCoordKey(destLat, destLng);
  if (!oKey || !dKey) return null;
  const entry = roadDistanceCache.get(`${oKey}|${dKey}`);
  if (!entry) return null;
  if (Date.now() - entry.ts > ROAD_CACHE_TTL_MS) {
    roadDistanceCache.delete(`${oKey}|${dKey}`);
    return null;
  }
  return entry.km;
}

export function getAccurateDistanceKm(userLocation, destLat, destLng) {
  const cachedRoad = getCachedRoadDistanceKm(userLocation, destLat, destLng);
  if (cachedRoad !== null) return cachedRoad;
  if (!userLocation || !isValidCoordPair(userLocation.lat, userLocation.lng) || !isValidCoordPair(destLat, destLng)) {
    return 3.2;
  }
  return haversineDistanceKm(userLocation.lat, userLocation.lng, destLat, destLng);
}

export async function fetchRoadDistancesForTargets(userLocation, targets = []) {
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
    if (getCachedRoadDistanceKm(userLocation, coords.lat, coords.lng) === null) {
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
    const chunkSize = 40;
    for (let i = 0; i < batchList.length; i += chunkSize) {
      const chunk = batchList.slice(i, i + chunkSize);
      const coordStrings = [`${uLng},${uLat}`, ...chunk.map(([, c]) => `${c.lng},${c.lat}`)];
      const destIndices = chunk.map((_, idx) => idx + 1).join(';');
      const url = `https://router.project-osrm.org/table/v1/driving/${coordStrings.join(';')}?sources=0&destinations=${destIndices}&annotations=distance`;
      const data = await fetchJsonWithTimeout(url, {}, 5000);
      const row = data?.code === 'Ok' && Array.isArray(data?.distances?.[0]) ? data.distances[0] : null;
      if (!row) continue;

      const now = Date.now();
      chunk.forEach(([dKey], idx) => {
        const meters = row[idx];
        if (meters !== null && meters !== undefined && Number.isFinite(Number(meters))) {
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
          roadDistanceCache.set(`${oKey}|${dKey}`, { km, ts: now });
          updatedAny = true;
        }
      });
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
    fetchRoadDistancesForTargets(userLocation, targets)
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
