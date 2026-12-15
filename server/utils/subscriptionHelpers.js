const VendorSubscription = require('../models/VendorSubscription');

const isPetSaleCategory = (category = '', subCategory = '') => {
  const combined = `${category || ''} ${subCategory || ''}`.toLowerCase().trim();
  return combined === 'pet-sale' || combined.includes('pet-sale') || combined.includes('pets for sale') || combined.includes('pet for sale');
};

const parseCalendarDateBoundary = (input, isEndOfDay = false) => {
  if (!input) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : new Date(input.getTime());
  }
  const str = String(input).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return new Date(`${str}${isEndOfDay ? 'T23:59:59.999' : 'T00:00:00.000'}+05:30`);
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * Computes exact calendar expiry date:
 * - If manualEndDate is passed -> honors exact calendar end date
 * - If unit === 'days' -> adds exact calendar days (e.g. 1 day = +24h)
 * - If unit === 'months' -> adds true calendar months (handles 28/29/30/31 day months accurately)
 */
const calculateSubscriptionEndDate = (startInput, durationValue = 1, durationUnit = 'months', manualEndDate = null) => {
  if (manualEndDate) {
    const fixed = parseCalendarDateBoundary(manualEndDate, true);
    if (fixed) return fixed;
  }

  const start = startInput ? new Date(startInput) : new Date();
  const end = new Date(start.getTime());
  const val = Math.max(1, Math.floor(Number(durationValue) || 1));

  if (durationUnit === 'days') {
    end.setDate(end.getDate() + val);
    return end;
  }

  // True calendar months: preserves day-of-month (clamping month-end like Jan 31 -> Feb 28/29)
  const origDay = end.getDate();
  end.setMonth(end.getMonth() + val);
  if (end.getDate() !== origDay) {
    end.setDate(0);
  }
  return end;
};

const syncExpiredPetSaleSubscriptions = async (vendorId = null) => {
  const now = new Date();
  const filter = {
    subscriptionType: 'pet_sale',
    status: 'active',
    endDate: { $lte: now },
    ...(vendorId ? { vendor: vendorId } : {})
  };
  await VendorSubscription.updateMany(filter, { $set: { status: 'expired' } }).catch(() => {});
};

/**
 * Returns the currently active, non-expired Pet-for-Sale subscription for a vendor (or null).
 * Zero free fallback — strictly requires an active paid/admin-granted subscription within validity window.
 */
const getActivePetSaleSubscription = async (vendorId) => {
  if (!vendorId) return null;
  await syncExpiredPetSaleSubscriptions(vendorId);
  const now = new Date();
  return VendorSubscription.findOne({
    vendor: vendorId,
    subscriptionType: 'pet_sale',
    status: 'active',
    startDate: { $lte: now },
    endDate: { $gt: now }
  }).sort({ endDate: -1 });
};

/**
 * Returns a Set of vendorId strings that currently hold an active Pet-for-Sale subscription.
 */
const getActivePetSaleVendorIds = async () => {
  await syncExpiredPetSaleSubscriptions(null);
  const now = new Date();
  const activeSubs = await VendorSubscription.find({
    subscriptionType: 'pet_sale',
    status: 'active',
    startDate: { $lte: now },
    endDate: { $gt: now }
  }).select('vendor').lean();

  return new Set(activeSubs.map((s) => String(s.vendor)));
};

module.exports = {
  isPetSaleCategory,
  parseCalendarDateBoundary,
  calculateSubscriptionEndDate,
  syncExpiredPetSaleSubscriptions,
  getActivePetSaleSubscription,
  getActivePetSaleVendorIds
};
