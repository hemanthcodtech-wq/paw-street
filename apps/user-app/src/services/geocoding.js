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
  return Math.round(R * c * 10) / 10;
};

function parseNominatimAddress(item, fallbackLabel = '') {
  if (!item) return null;
  const addr = item.address || {};
  const colony = addr.neighbourhood || addr.residential || addr.quarter || '';
  const suburb = addr.suburb || addr.village || addr.town || addr.city_district || '';
  const road = addr.road || '';
  const city = addr.city || addr.state_district || 'Hyderabad';
  const pincode = addr.postcode || '500034';

  const areaParts = [colony, suburb].filter((v, idx, arr) => v && arr.indexOf(v) === idx);
  const area = areaParts.join(', ') || road || fallbackLabel || 'Current Location';
  const fullParts = [road, colony, suburb, city, pincode].filter((v, idx, arr) => v && arr.indexOf(v) === idx);

  return {
    lat: item.lat !== undefined ? Number(Number(item.lat).toFixed(6)) : undefined,
    lng: item.lon !== undefined ? Number(Number(item.lon).toFixed(6)) : undefined,
    area,
    city,
    pincode,
    formattedAddress: fullParts.join(', ') || item.display_name?.split(',').slice(0, 4).join(', ') || `${area}, ${city}`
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

  // 1. Backend Hybrid Reverse Geocoding (Nominatim + Mapbox fallback) with fast 3s timeout
  try {
    const data = await fetchJsonWithTimeout(
      `${API_URL}/platform/reverse-geocode?lat=${pLat}&lng=${pLng}`,
      {},
      3000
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

  // 2. Direct Mapbox Reverse Geocoding (fast & avoids Nominatim 429 rate limits)
  if (MAPBOX_TOKEN) {
    try {
      const mbData = await fetchJsonWithTimeout(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${pLng},${pLat}.json?access_token=${MAPBOX_TOKEN}`,
        {},
        3000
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

  // 3. On-device Native Geocoder (Google Play Services / Android / Apple Geocoder)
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
        const part1 = [g.district, g.subregion].find((v) => v && !isPlusCode(v)) || '';
        const street = [g.name, g.street].find((v) => v && !isPlusCode(v) && !/unnamed/i.test(v)) || '';
        const city = g.city || g.region || 'Hyderabad';
        const pincode = g.postalCode || '';
        const area = part1 || street || city;
        const formatted = [street, part1, city, pincode]
          .filter((v, idx, arr) => v && arr.indexOf(v) === idx)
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

  // 4. Direct OpenStreetMap Nominatim Fallback
  try {
    const data = await fetchJsonWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?lat=${pLat}&lon=${pLng}&addressdetails=1&format=json`,
      { headers: { 'User-Agent': 'PawNear/1.0' } },
      4000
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
