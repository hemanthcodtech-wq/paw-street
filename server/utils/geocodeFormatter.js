/**
 * Cleanly formats an OpenStreetMap Nominatim item into structured address fields
 * preserving landmarks/POIs (e.g. bus stops, clinics) and town/mandal names.
 */
function dedupeAddressParts(parts = []) {
  const out = [];
  for (const raw of parts) {
    const val = String(raw || '').trim();
    if (!val) continue;
    const low = val.toLowerCase();
    const exists = out.some((existing) => existing.toLowerCase() === low);
    if (!exists) out.push(val);
  }
  return out;
}

function formatNominatimGeo(item, fallbackLabel = '') {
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
    formattedAddress:
      fullParts.join(', ') ||
      item.display_name?.split(',').slice(0, 5).join(', ') ||
      `${area}, ${city}`
  };
}

module.exports = {
  dedupeAddressParts,
  formatNominatimGeo
};
