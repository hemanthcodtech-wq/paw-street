export const MAPBOX_ACCESS_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN || '';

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

  // 1. OpenStreetMap Nominatim (preserves Indian sub-colony & locality accuracy)
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(trimmed)}&countrycodes=in&addressdetails=1&format=json&limit=5`,
      { headers: { 'User-Agent': 'PawNear/1.0' } }
    );
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      const lowerQ = trimmed.toLowerCase();
      const wantsRoad = /\b(road|rd|street|st|lane|marg)\b/i.test(lowerQ);
      const best =
        (!wantsRoad &&
          data.find(
            (d) =>
              d.class === 'place' ||
              d.class === 'boundary' ||
              ['suburb', 'neighbourhood', 'quarter', 'village', 'town'].includes(d.type)
          )) ||
        data[0];
      const parsed = parseNominatimAddress(best, trimmed);
      const queryTokens = lowerQ.split(/[\s,]+/).filter((t) => t.length > 2 && t !== 'hyderabad' && t !== 'telangana' && t !== 'india');
      const areaMatchesQuery =
        queryTokens.length === 0 ||
        queryTokens.some((t) => (parsed?.area || '').toLowerCase().includes(t));
      const isAccurateNomMatch = parsed?.lat && parsed?.lng && (wantsRoad || best?.class !== 'highway' || areaMatchesQuery);
      if (isAccurateNomMatch) return parsed;
    }
  } catch (err) {
    console.warn('Nominatim Geocode err:', err);
  }

  // 2. Mapbox Geocoding API (fast search with full neighborhood + locality context)
  if (MAPBOX_ACCESS_TOKEN) {
    try {
      const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(trimmed)}.json?country=IN&limit=1&access_token=${MAPBOX_ACCESS_TOKEN}`;
      const res = await fetch(url);
      const data = await res.json();
      const parsed = parseMapboxFeatures(data?.features, trimmed);
      if (parsed) return parsed;
    } catch (err) {
      console.warn('Mapbox Geocode err:', err);
    }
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

  // 1. OpenStreetMap Nominatim (returns colony/neighbourhood + locality + exact pincode)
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

  // 2. Mapbox Reverse Geocoding API (multi-layer hierarchy for neighborhood + locality + postcode)
  if (MAPBOX_ACCESS_TOKEN) {
    try {
      const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${pLng},${pLat}.json?access_token=${MAPBOX_ACCESS_TOKEN}`;
      const res = await fetch(url);
      const data = await res.json();
      const parsed = parseMapboxFeatures(data?.features, 'Current Location');
      if (parsed) {
        return {
          ...parsed,
          lat: pLat,
          lng: pLng
        };
      }
    } catch (err) {
      console.warn('Mapbox reverseGeocode err:', err);
    }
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
