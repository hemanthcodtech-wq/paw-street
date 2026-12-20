const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

// Popular Delivery / Vendor Hubs in Hyderabad with precise verified coordinates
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
  { area: 'Manikonda / Puppalguda', city: 'Hyderabad', pincode: '500089', lat: 17.3990, lng: 78.3758 }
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
  const city = addr.city || addr.state_district || 'Hyderabad';
  const pincode = addr.postcode || '500034';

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

export const reverseGeocodeCoords = async (lat, lng) => {
  const pLat = Number(lat);
  const pLng = Number(lng);

  // 1. Backend Hybrid Reverse Geocoding (Nominatim colony + Mapbox fallback)
  try {
    const res = await fetch(`${API_URL}/platform/reverse-geocode?lat=${pLat}&lng=${pLng}`);
    const data = await res.json();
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

  // 2. Direct OpenStreetMap Nominatim Fallback
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${pLat}&lon=${pLng}&addressdetails=1&format=json`,
      { headers: { 'User-Agent': 'PawNear/1.0' } }
    );
    const data = await res.json();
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

  // 3. Fallback to nearest hub
  let nearest = HYDERABAD_HUBS[0];
  let minD = 99999;
  HYDERABAD_HUBS.forEach(hub => {
    const d = haversineDistanceKm(pLat, pLng, hub.lat, hub.lng);
    if (d < minD) {
      minD = d;
      nearest = hub;
    }
  });

  return {
    ...nearest,
    lat: pLat,
    lng: pLng,
    formattedAddress: `${nearest.area}, ${nearest.city} (${nearest.pincode})`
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
