export const extractCartVendorId = (item) => {
  if (!item) return '';
  const raw = item.vendorId !== undefined && item.vendorId !== '' ? item.vendorId : item.vendor;
  if (!raw) return '';
  if (typeof raw === 'object') return String(raw._id || raw.id || '');
  const s = String(raw).trim();
  return s === '[object Object]' ? '' : s;
};

export const extractCartStoreName = (item) => {
  if (!item) return '';
  if (item.storeName) return String(item.storeName).trim();
  if (item.vendorName) return String(item.vendorName).trim();
  if (item.vendor && typeof item.vendor === 'object' && item.vendor.storeName) {
    return String(item.vendor.storeName).trim();
  }
  return '';
};

/**
 * Computes GST strictly per vendor on that vendor's net product amount only (never on delivery
 * and never bleeding one vendor's GST/delivery settings onto another vendor's products).
 */
export function computePerVendorBilling(items = [], billingMap = {}, discountAmount = 0) {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      deliveryFee: 0,
      gstRate: 0,
      gstAmount: 0,
      vendorBillingBreakdown: [],
    };
  }

  const byVendorId = billingMap?.byVendorId || {};
  const byStoreName = billingMap?.byStoreName || {};
  const groupsMap = new Map();
  let totalCartSubtotal = 0;

  for (const item of items) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const lineTotal = (Number(item.price) || 0) * qty;
    totalCartSubtotal += lineTotal;

    const vid = extractCartVendorId(item);
    const sName = extractCartStoreName(item);
    const sLower = sName.toLowerCase();
    const isValidVid = /^[a-f\d]{24}$/i.test(vid);

    let key = 'default';
    if (isValidVid) {
      key = `id:${vid}`;
    } else if (sLower) {
      const resolvedByName = byStoreName[sLower];
      key = resolvedByName?.vendorId ? `id:${resolvedByName.vendorId}` : `name:${sLower}`;
    }

    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        vendorKey: key,
        vendorId: isValidVid ? vid : (byStoreName[sLower]?.vendorId || ''),
        storeName: sName || byVendorId[vid]?.storeName || 'Store',
        subtotal: 0,
      });
    }
    const grp = groupsMap.get(key);
    grp.subtotal += lineTotal;
    if ((!grp.storeName || grp.storeName === 'Store') && sName) {
      grp.storeName = sName;
    }
  }

  const safeDiscount = Math.max(0, Number(discountAmount) || 0);
  const breakdown = [];
  let totalGst = 0;
  let totalDelivery = 0;

  for (const grp of groupsMap.values()) {
    const sLower = String(grp.storeName || '').trim().toLowerCase();
    const cfg =
      (grp.vendorId && byVendorId[grp.vendorId]) ||
      (sLower && byStoreName[sLower]) ||
      { deliveryCharge: 0, gstRate: 0 };

    const gRate = Math.max(0, Number(cfg.gstRate) || 0);
    const gDelivery = Math.max(0, Number(cfg.deliveryCharge) || 0);
    const proportionalDiscount =
      totalCartSubtotal > 0 ? (safeDiscount * grp.subtotal) / totalCartSubtotal : 0;
    const netProductAmount = Math.max(0, grp.subtotal - proportionalDiscount);
    const rawGst = gRate > 0 ? (netProductAmount * gRate) / 100 : 0;
    const gGst = gRate > 0 ? Math.round(rawGst * 100) / 100 : 0;

    totalGst += gGst;
    totalDelivery += gDelivery;

    breakdown.push({
      vendorKey: grp.vendorKey,
      vendorId: grp.vendorId || cfg.vendorId || '',
      storeName: cfg.storeName || grp.storeName || 'Store',
      subtotal: grp.subtotal,
      gstRate: gRate,
      gstAmount: gGst,
      deliveryFee: gDelivery,
    });
  }

  const roundedTotalGst = Math.round(totalGst * 100) / 100;
  const effectiveGstRate =
    breakdown.length === 1
      ? breakdown[0].gstRate
      : totalCartSubtotal > 0 && roundedTotalGst > 0
        ? Math.round((roundedTotalGst / Math.max(1, totalCartSubtotal - safeDiscount)) * 1000) / 10
        : 0;

  return {
    deliveryFee: totalDelivery,
    gstRate: effectiveGstRate,
    gstAmount: roundedTotalGst,
    vendorBillingBreakdown: breakdown,
  };
}
