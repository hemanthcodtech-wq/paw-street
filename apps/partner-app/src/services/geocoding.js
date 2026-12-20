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

function dedupeParts(parts = []) {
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
  const areaParts = dedupeParts([cleanPoi, colony, suburb, townOrCounty]);
  const area = areaParts.slice(0, 2).join(', ') || road || fallbackLabel || 'Current Location';
  const fullParts = dedupeParts([cleanPoi, road, colony, suburb, townOrCounty, city, pincode]);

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
        formattedAddress: data.formattedAddress || [data.area || trimmed, data.city].filter(Boolean).join(', ')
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

export const reverseGeocodeCoords = async (lat, lng) => {
  const pLat = Number(lat);
  const pLng = Number(lng);

  // 1. Backend Hybrid Reverse Geocoding (Nominatim colony + Mapbox fallback)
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
        formattedAddress: data.formattedAddress || [data.area, data.city].filter(Boolean).join(', ')
      };
    }
  } catch (err) {
    console.warn('Platform reverseGeocode err:', err);
  }

  // 2. Direct OpenStreetMap Nominatim Fallback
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
      const primary = Array.isArray(mbData?.features) ? mbData.features[0] : null;
      if (primary) {
        const ctx = primary.context || [];
        const findCtx = (prefix) => (ctx.find((c) => String(c.id || '').startsWith(`${prefix}.`))?.text || '');
        const area = findCtx('neighborhood') || findCtx('locality') || primary.text || 'Pinned Location';
        const city = findCtx('place') || findCtx('locality') || findCtx('region') || '';
        const pincode = findCtx('postcode') || '';
        return {
          lat: pLat,
          lng: pLng,
          area,
          city,
          pincode,
          formattedAddress: primary.place_name || [area, city, pincode].filter(Boolean).join(', ')
        };
      }
    } catch (_) {}
  }

  // 4. On-device Native Geocoder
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
            formattedAddress: formatted || [area, city].filter(Boolean).join(', ')
          };
        }
      }
    }
  } catch (_) {}

  // 5. Coordinate fallback when all geocoders fail (never fake a city/hub)
  return {
    area: 'Pinned Location',
    city: '',
    pincode: '',
    lat: pLat,
    lng: pLng,
    formattedAddress: `${pLat.toFixed(5)}, ${pLng.toFixed(5)}`
  };
};

export const resolveGoogleMapsLink = async (rawInput) => {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return null;

  let coords = null;
  let formattedAddress = '';
  let area = '';
  let city = '';
  let pincode = '';

  // 1. Always resolve via backend first so Google place title (/maps/place/, og:title, share prefix)
  // and exact !3d!4d pin + enriched Nominatim address are preserved.
  try {
    const res = await fetch(`${API_URL}/auth/resolve-maps-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: trimmed })
    });
    const data = await res.json().catch(() => null);
    if (data?.success && data.lat && data.lng) {
      coords = { lat: Number(data.lat), lng: Number(data.lng) };
      const rawAddr = String(data.formattedAddress || '').trim();
      const isOnlyCoords = /^-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+$/.test(rawAddr);
      formattedAddress = isOnlyCoords ? '' : rawAddr;
      area = String(data.area || '').trim();
      city = String(data.city || '').trim();
      pincode = String(data.pincode || '').trim();
    }
  } catch (_) {}

  // 2. Offline / direct URL fallback
  if (!coords) {
    coords = extractCoordsFromMapsLink(trimmed);
  }
  if (!coords) return null;

  // 3. Only reverse-geocode when formattedAddress or city/pincode are still missing
  if (!formattedAddress || !city || !pincode) {
    try {
      const geo = await reverseGeocodeCoords(coords.lat, coords.lng);
      if (!formattedAddress) {
        formattedAddress = geo?.formattedAddress || geo?.area || '';
      }
      if (!area) area = geo?.area || '';
      if (!city) city = geo?.city || '';
      if (!pincode) pincode = geo?.pincode || '';
    } catch (_) {}
  }

  return {
    lat: coords.lat,
    lng: coords.lng,
    area,
    city,
    pincode,
    formattedAddress: formattedAddress || `${coords.lat}, ${coords.lng}`
  };
};

export const extractCoordsFromMapsLink = (url) => {
  try {
    const str = String(url || '').trim();
    if (!str) return null;
    const pinMatch = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(str);
    if (pinMatch) return { lat: parseFloat(pinMatch[1]), lng: parseFloat(pinMatch[2]) };
    const qMatch = /[?&](?:q|query|ll|center)=(-?\d+(?:\.\d+)?)(?:,|%2C)(-?\d+(?:\.\d+)?)/i.exec(str);
    if (qMatch) return { lat: parseFloat(qMatch[1]), lng: parseFloat(qMatch[2]) };
    const atMatch = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(str);
    if (atMatch) return { lat: parseFloat(atMatch[1]), lng: parseFloat(atMatch[2]) };
    const coordMatch = /(-?\d{1,3}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/.exec(str);
    if (coordMatch) return { lat: parseFloat(coordMatch[1]), lng: parseFloat(coordMatch[2]) };
    return null;
  } catch (_) {
    return null;
  }
};
