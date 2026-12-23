/**
 * Parse a vendor operatingHours string such as:
 *   "9:00 AM - 9:00 PM"
 *   "10 AM to 8:30 PM"
 *   "09:00 - 21:00"
 *   "24/7" / "24 Hours"
 * Returns { startMin, endMin, openText } or null when unparseable / 24x7.
 */
function parseTimeToMinutes(token) {
  if (!token) return null;
  const cleaned = String(token).trim().toUpperCase().replace(/\./g, '');
  const m = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/);
  if (!m) return null;
  let hours = Number(m[1]);
  const minutes = m[2] ? Number(m[2]) : 0;
  const ampm = m[3];
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || minutes > 59) return null;
  if (ampm) {
    if (hours < 1 || hours > 12) return null;
    if (ampm === 'PM' && hours !== 12) hours += 12;
    if (ampm === 'AM' && hours === 12) hours = 0;
  } else if (hours > 23) {
    return null;
  }
  return hours * 60 + minutes;
}

export function parseOperatingHours(hoursStr) {
  const raw = String(hoursStr || '').trim();
  if (!raw) return null;
  if (/24\s*\/\s*7|24\s*hours|always\s*open/i.test(raw)) return null;

  const parts = raw.split(/\s*(?:-|–|—|\bto\b)\s*/i);
  if (parts.length < 2) return null;

  const startMin = parseTimeToMinutes(parts[0]);
  const endMin = parseTimeToMinutes(parts[1]);
  if (startMin === null || endMin === null || startMin === endMin) return null;

  return {
    startMin,
    endMin,
    openText: parts[0].trim(),
    closeText: parts[1].trim(),
  };
}

/**
 * Evaluate whether a product's store is currently open.
 * Returns { isOpen, label, openText }.
 */
export function getStoreAvailability(product, nowDate = new Date()) {
  if (!product) return { isOpen: true, label: '', openText: '' };

  if (product.vendorIsStoreOpen === false || product.vendor?.isStoreOpen === false) {
    return {
      isOpen: false,
      label: 'Available Tomorrow',
      openText: '',
    };
  }

  const hoursStr = product.vendorOperatingHours || product.vendor?.operatingHours || '';
  const parsed = parseOperatingHours(hoursStr);
  if (!parsed) return { isOpen: true, label: '', openText: '' };

  const curMin = nowDate.getHours() * 60 + nowDate.getMinutes();
  const isOpen =
    parsed.endMin > parsed.startMin
      ? curMin >= parsed.startMin && curMin < parsed.endMin
      : curMin >= parsed.startMin || curMin < parsed.endMin;

  if (isOpen) {
    return { isOpen: true, label: '', openText: parsed.openText };
  }
  return {
    isOpen: false,
    label: 'Available Tomorrow',
    openText: parsed.openText,
  };
}
