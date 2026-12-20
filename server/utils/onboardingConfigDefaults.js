const DEFAULT_SERVICES = [
  {
    id: 'Pet Store',
    name: 'Pet Store',
    description: 'Food, Accessories & Medicine',
    icon: 'store',
    enabled: true,
    supportsDeliveryChannels: false
  },
  {
    id: 'Veterinary Clinic',
    name: 'Veterinary Clinic',
    description: 'Doctor & Medical Check',
    icon: 'stethoscope',
    enabled: true,
    supportsDeliveryChannels: true
  },
  {
    id: 'Pet Grooming',
    name: 'Pet Grooming',
    description: 'Wash, Cut & Spa',
    icon: 'scissors',
    enabled: true,
    supportsDeliveryChannels: true
  },
  {
    id: 'Pet Boarding',
    name: 'Pet Boarding',
    description: 'Hostel & Sitting',
    icon: 'home',
    enabled: true,
    supportsDeliveryChannels: false
  },
  {
    id: 'Mobile Pet Van Services',
    name: 'Mobile Pet Van Services',
    description: 'Doorstep Grooming Van',
    icon: 'truck',
    enabled: true,
    supportsDeliveryChannels: false
  }
];

const LEGACY_CANONICAL_SERVICE_MAP = {
  'pet store & retail': 'Pet Store',
  'pet store': 'Pet Store',
  'pet food & retail store': 'Pet Store',
  'veterinary clinic & hospital': 'Veterinary Clinic',
  'veterinary clinic': 'Veterinary Clinic',
  'pet grooming & spa': 'Pet Grooming',
  'pet grooming spa': 'Pet Grooming',
  'pet grooming': 'Pet Grooming',
  'pet boarding & daycare': 'Pet Boarding',
  'pet boarding': 'Pet Boarding',
  'mobile pet van': 'Mobile Pet Van Services',
  'mobile pet van services': 'Mobile Pet Van Services'
};

function normalizeLegacyServiceObject(raw) {
  const rawId = typeof raw === 'object' ? String(raw?.id || raw?.name || '').trim() : String(raw || '').trim();
  const rawName = typeof raw === 'object' ? String(raw?.name || raw?.id || '').trim() : rawId;
  const canonicalKey =
    LEGACY_CANONICAL_SERVICE_MAP[rawId.toLowerCase()] ||
    LEGACY_CANONICAL_SERVICE_MAP[rawName.toLowerCase()];

  if (canonicalKey) {
    const preset = DEFAULT_SERVICES.find((d) => d.id === canonicalKey);
    const rawDesc = (typeof raw === 'object' && raw?.description) ? String(raw.description).trim() : '';
    const resolvedDesc =
      canonicalKey === 'Pet Store' && (!rawDesc || /^food\s*&\s*accessories$/i.test(rawDesc))
        ? preset.description
        : (rawDesc || preset.description);
    return {
      ...preset,
      description: resolvedDesc,
      icon: (typeof raw === 'object' && raw?.icon) ? raw.icon : preset.icon,
      enabled: typeof raw === 'object' && raw?.enabled !== undefined ? raw.enabled !== false : true,
      supportsDeliveryChannels:
        typeof raw === 'object' && typeof raw?.supportsDeliveryChannels === 'boolean'
          ? raw.supportsDeliveryChannels
          : preset.supportsDeliveryChannels
    };
  }

  return {
    id: rawId || rawName,
    name: rawName || rawId,
    description: (typeof raw === 'object' && raw?.description) ? raw.description : 'Platform Care Service',
    icon: (typeof raw === 'object' && raw?.icon) ? raw.icon : 'sparkles',
    enabled: typeof raw === 'object' ? raw?.enabled !== false : true,
    supportsDeliveryChannels:
      typeof raw === 'object' && typeof raw?.supportsDeliveryChannels === 'boolean'
        ? raw.supportsDeliveryChannels
        : /vet|groom/i.test(rawId || rawName)
  };
}

const DEFAULT_SECTIONS = {
  basic: {
    title: 'Step 1: Store & Owner Information',
    subtitle: 'Provide your official business identity and registered authorized manager contact.',
    enabled: true
  },
  kyc: {
    title: 'Step 2: Store Licence Details, PAN & Aadhaar',
    subtitle: 'Required verification documents for compliant payouts and municipal trade approvals.',
    enabled: true
  },
  bank: {
    title: 'Step 3: Bank Account & Payout Settlement Information',
    subtitle: 'Provide your verified bank details and UPI ID for automated disbursements of customer orders.',
    enabled: true
  },
  location: {
    title: 'Step 4: Real-Time Store Location Capture (Google Maps / GPS)',
    subtitle: 'Pin your physical store location so nearby pet parents discover you accurately.',
    enabled: true
  },
  photos: {
    title: 'Step 5: Store Photographs & Branding',
    subtitle: 'High-quality photographs of your storefront and shelves build trust with nearby pet parents.',
    enabled: true
  }
};

const DEFAULT_FIELDS = [
  { key: 'fullName', section: 'basic', label: 'Owner Full Legal Name', placeholder: 'e.g. Rajesh Kumar Sharma', enabled: true, required: true },
  { key: 'email', section: 'basic', label: 'Official Email Address', placeholder: 'e.g. store@pawnear.com', enabled: true, required: true },
  { key: 'phone', section: 'basic', label: 'Primary Phone Number', placeholder: '+91 98765 43210', enabled: true, required: true },
  { key: 'password', section: 'basic', label: 'Account Password', placeholder: 'Min 6 characters', enabled: true, required: true },
  { key: 'storeName', section: 'basic', label: 'Registered Store / Clinic Name', placeholder: 'e.g. Paw Street Central Superstore', enabled: true, required: true },
  { key: 'profilePic', section: 'basic', label: 'Vendor Profile Picture', placeholder: 'Upload store owner photo', enabled: true, required: false },
  { key: 'businessTypes', section: 'basic', label: 'Select Your Business Types & Offered Services', placeholder: '', enabled: true, required: true },

  { key: 'storeLicenceNumber', section: 'kyc', label: 'Store Licence / Trade Certificate No.', placeholder: 'DL-PET-2024-88492', enabled: true, required: true },
  { key: 'gstin', section: 'kyc', label: 'GSTIN Number', placeholder: '36AABCP1234F1Z8', enabled: true, required: false },
  { key: 'panNumber', section: 'kyc', label: 'Individual / Business PAN Number', placeholder: 'ABCPS1234D', enabled: true, required: true },
  { key: 'aadhaarNumber', section: 'kyc', label: 'Owner Aadhaar Number', placeholder: 'XXXX-XXXX-8921', enabled: true, required: true },
  { key: 'kycDocs.tradeLicenceUrl', section: 'kyc', label: 'Trade Licence Document', placeholder: 'Upload Trade Licence proof', enabled: true, required: true },
  { key: 'kycDocs.panCardUrl', section: 'kyc', label: 'PAN Card Proof', placeholder: 'Upload PAN Card image', enabled: true, required: true },
  { key: 'kycDocs.aadhaarUrl', section: 'kyc', label: 'Aadhaar Document Proof', placeholder: 'Upload Aadhaar proof', enabled: true, required: true },

  { key: 'bankDetails.accountHolderName', section: 'bank', label: 'Account Holder Name', placeholder: 'As per bank records', enabled: true, required: true },
  { key: 'bankDetails.bankName', section: 'bank', label: 'Bank Name', placeholder: 'e.g. HDFC Bank Ltd.', enabled: true, required: true },
  { key: 'bankDetails.accountNumber', section: 'bank', label: 'Bank Account Number', placeholder: 'Enter Bank Account Number', enabled: true, required: true },
  { key: 'bankDetails.ifscCode', section: 'bank', label: 'Bank IFSC Code', placeholder: 'e.g. HDFC0001248', enabled: true, required: true },
  { key: 'bankDetails.upiId', section: 'bank', label: 'UPI VPA ID', placeholder: 'e.g. yourname@okhdfcbank', enabled: true, required: false },

  { key: 'location.address', section: 'location', label: 'Full Street Address', placeholder: 'Complete shop address & building', enabled: true, required: true },
  { key: 'location.landmark', section: 'location', label: 'Nearby Landmark', placeholder: 'e.g. Near Apollo Hospital', enabled: true, required: false },
  { key: 'location.city', section: 'location', label: 'City', placeholder: 'e.g. Hyderabad', enabled: true, required: true },
  { key: 'location.pincode', section: 'location', label: 'Pincode', placeholder: 'e.g. 500034', enabled: true, required: true },

  { key: 'photos.storeFront', section: 'photos', label: 'Storefront Exterior (Signboard)', placeholder: 'Upload storefront photo', enabled: true, required: true },
  { key: 'photos.interior', section: 'photos', label: 'Store Interior & Shelves', placeholder: 'Upload interior photo', enabled: true, required: true },
  { key: 'photos.logo', section: 'photos', label: 'Store Brand Logo Icon', placeholder: 'Upload store logo', enabled: true, required: false }
];

function buildNormalizedOnboardingConfig(cms) {
  const saved = cms?.onboardingConfig && typeof cms.onboardingConfig === 'object' ? cms.onboardingConfig : {};
  const businessList = Array.isArray(cms?.businessServices) && cms.businessServices.length > 0
    ? cms.businessServices
    : DEFAULT_SERVICES.map((s) => s.id);

  let services = [];
  const seenKeys = new Set();
  const pushUniqueService = (item) => {
    const norm = normalizeLegacyServiceObject(item);
    const idKey = String(norm.id || '').trim().toLowerCase();
    const nameKey = String(norm.name || '').trim().toLowerCase();
    if (!idKey && !nameKey) return;
    if ((idKey && seenKeys.has(idKey)) || (nameKey && seenKeys.has(nameKey))) return;
    if (idKey) seenKeys.add(idKey);
    if (nameKey) seenKeys.add(nameKey);
    services.push(norm);
  };

  if (Array.isArray(saved.services) && saved.services.length > 0) {
    for (const s of saved.services) pushUniqueService(s);
  } else {
    for (const bs of businessList) pushUniqueService(bs);
  }

  const deletedSectionsList = Array.isArray(saved.deletedSections)
    ? saved.deletedSections.map((k) => String(k || '').trim()).filter(Boolean)
    : [];
  const deletedSectionSet = new Set(deletedSectionsList);

  const deletedFieldsList = Array.isArray(saved.deletedFields)
    ? saved.deletedFields.map((k) => String(k || '').trim()).filter(Boolean)
    : [];
  const deletedFieldSet = new Set(deletedFieldsList);

  const savedSections = saved.sections && typeof saved.sections === 'object' ? saved.sections : {};
  const sections = {};
  for (const key of Object.keys(DEFAULT_SECTIONS)) {
    if (deletedSectionSet.has(key)) continue;
    sections[key] = {
      ...DEFAULT_SECTIONS[key],
      ...(savedSections[key] || {}),
      enabled: savedSections[key]?.enabled !== false,
      isCustom: false
    };
  }
  for (const key of Object.keys(savedSections)) {
    if (Object.prototype.hasOwnProperty.call(DEFAULT_SECTIONS, key)) continue;
    if (deletedSectionSet.has(key)) continue;
    const rawSec = savedSections[key] || {};
    sections[key] = {
      title: String(rawSec.title || 'Custom Section').trim() || 'Custom Section',
      subtitle: String(rawSec.subtitle || '').trim(),
      enabled: rawSec.enabled !== false,
      isCustom: true
    };
  }

  const rawOrder = Array.isArray(saved.sectionOrder) ? saved.sectionOrder : [];
  const sectionOrder = [];
  const seenOrder = new Set();
  for (const k of rawOrder) {
    if (sections[k] && !seenOrder.has(k)) {
      seenOrder.add(k);
      sectionOrder.push(k);
    }
  }
  for (const k of Object.keys(sections)) {
    if (!seenOrder.has(k)) {
      seenOrder.add(k);
      sectionOrder.push(k);
    }
  }

  const savedFields = Array.isArray(saved.fields) ? saved.fields : [];
  const fields = DEFAULT_FIELDS
    .filter((df) => !deletedFieldSet.has(df.key) && Boolean(sections[df.section]))
    .map((df) => {
      const override = savedFields.find((f) => f.key === df.key) || {};
      return {
        ...df,
        ...override,
        section: sections[override.section] ? override.section : df.section,
        enabled: override.enabled !== undefined ? Boolean(override.enabled) : df.enabled,
        required: override.required !== undefined ? Boolean(override.required) : df.required
      };
    });

  const customFields = Array.isArray(saved.customFields)
    ? saved.customFields.map((cf, idx) => ({
        id: cf.id || `custom_${idx + 1}`,
        section: sections[cf.section] ? cf.section : (sectionOrder[0] || 'basic'),
        label: (cf.label || '').trim(),
        placeholder: cf.placeholder || '',
        fieldType: cf.fieldType || 'text',
        options: Array.isArray(cf.options) ? cf.options : [],
        required: Boolean(cf.required),
        enabled: cf.enabled !== false
      })).filter((cf) => cf.label)
    : [];

  return {
    heroTitle: saved.heroTitle || 'Vendor Partner Application',
    heroSubtitle: saved.heroSubtitle || 'Apply to list your pet store, veterinary clinic or grooming center on PAW NEAR',
    pendingTitle: saved.pendingTitle || 'Application Submitted for Admin Approval!',
    pendingMessage: saved.pendingMessage || 'Your store is under verification by the PAW NEAR compliance team. You can log in once approved.',
    declarationText: saved.declarationText || 'I declare that the store details, licences, bank account, tax PAN/Aadhaar and location provided above are genuine and accurate as per local municipal trade regulations.',
    onboardingFeeAmount: saved.onboardingFeeAmount !== undefined
      ? Number(saved.onboardingFeeAmount)
      : Number(cms?.onboardingPricing?.vendorDepositFee ?? 2499),
    showOnboardingFee: saved.showOnboardingFee !== false,
    services,
    sections,
    sectionOrder,
    deletedSections: deletedSectionsList,
    deletedFields: deletedFieldsList,
    fields,
    customFields
  };
}

function getCanonicalServiceGroup(value) {
  const s = String(value || '').toLowerCase();
  if (!s) return null;
  if (s.includes('store') || s.includes('retail') || s.includes('food')) return 'store';
  if (s.includes('vet') || s.includes('clinic')) return 'vet';
  if (s.includes('groom') || s.includes('spa')) return 'grooming';
  if (s.includes('board') || s.includes('hostel') || s.includes('daycare')) return 'boarding';
  if (s.includes('van')) return 'van';
  return null;
}

function doesBusinessTypeMatchService(ownedValue, targetService) {
  const owned = String(ownedValue || '').trim().toLowerCase();
  if (!owned) return false;
  const targetName = typeof targetService === 'object'
    ? String(targetService?.name || targetService?.id || '').trim().toLowerCase()
    : String(targetService || '').trim().toLowerCase();
  const targetId = typeof targetService === 'object'
    ? String(targetService?.id || targetService?.name || '').trim().toLowerCase()
    : targetName;

  if (owned === targetName || owned === targetId) return true;
  const ownedGroup = getCanonicalServiceGroup(owned);
  const targetGroup = getCanonicalServiceGroup(targetName) || getCanonicalServiceGroup(targetId);
  return Boolean(ownedGroup && targetGroup && ownedGroup === targetGroup);
}

function normalizeBusinessTypesList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const trimmed = String(item || '').trim();
    if (!trimmed) continue;
    const canonical = LEGACY_CANONICAL_SERVICE_MAP[trimmed.toLowerCase()] || trimmed;
    const key = canonical.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(canonical);
    }
  }
  return out;
}

module.exports = {
  DEFAULT_SERVICES,
  DEFAULT_SECTIONS,
  DEFAULT_FIELDS,
  buildNormalizedOnboardingConfig,
  getCanonicalServiceGroup,
  doesBusinessTypeMatchService,
  normalizeBusinessTypesList
};
