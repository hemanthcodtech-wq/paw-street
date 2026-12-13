const express = require('express');
const router = express.Router();
const PlatformCMS = require('../models/PlatformCMS');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const {
  DEFAULT_SERVICES,
  buildNormalizedOnboardingConfig
} = require('../utils/onboardingConfigDefaults');

const DEFAULT_BUSINESS_SERVICES = DEFAULT_SERVICES.map((s) => s.id);

const defaultCms = {
  topAnnouncement: {
    text: 'PAW FEST 2026: Flat 20% OFF on pet food and services!',
    badge: 'OFFER',
    linkText: 'Claim Offer',
    link: '/products',
    isActive: true
  },
  heroBanners: [
    {
      id: 'BNR-01',
      title: 'Everything Your Pet Needs, Near You!',
      subTitle: 'Food, accessories, medicines and services delivered fast.',
      tag: 'FLASH DELIVERY',
      image: '/images/hero_pets.jpg',
      link: '/products',
      ctaText: 'Explore',
      bgColor: 'from-amber-400 to-amber-500',
      isActive: true
    }
  ],
  featuredSections: {
    flashDealsEnabled: true,
    popularNearYouEnabled: true,
    homeServicesFeaturedEnabled: true,
    trendingCategoriesEnabled: true,
    emergencyVetBannerEnabled: true
  },
  coupons: [
    {
      code: 'PAWFEST20',
      discountPercent: 20,
      minOrderValue: 799,
      maxDiscount: 300,
      description: '20% off on pet food and services',
      isActive: true
    }
  ]
};

async function ensurePlatformCmsDoc() {
  let cms = await PlatformCMS.findOne();
  if (!cms) {
    cms = await PlatformCMS.create({ businessServices: DEFAULT_BUSINESS_SERVICES });
  }
  const normalizedConfig = buildNormalizedOnboardingConfig(cms);
  const canonicalServices = (normalizedConfig.services || [])
    .filter((s) => s.enabled !== false)
    .map((s) => s.name || s.id);
  const existingCats = Array.isArray(cms.foodCategories) ? cms.foodCategories : ['All', 'Food', 'Treats', 'Grooming', 'Toys', 'Beds'];
  const catsChanged = !existingCats.some((c) => String(c).toLowerCase() === 'medicine');
  if (catsChanged) {
    cms.foodCategories = [...existingCats, 'Medicine'];
    cms.markModified('foodCategories');
  }
  const needsSync =
    catsChanged ||
    JSON.stringify(cms.businessServices || []) !== JSON.stringify(canonicalServices) ||
    !cms.onboardingConfig ||
    JSON.stringify(cms.onboardingConfig?.services || []) !== JSON.stringify(normalizedConfig.services || []);
  if (needsSync) {
    cms.onboardingConfig = normalizedConfig;
    cms.businessServices = canonicalServices;
    cms.markModified('onboardingConfig');
    cms.markModified('businessServices');
    await cms.save();
  }
  return cms;
}

router.get('/cms', async (req, res) => {
  try {
    const cms = await PlatformCMS.findOne().lean();
    res.json({
      success: true,
      cms: cms || defaultCms
    });
  } catch (error) {
    res.json({
      success: true,
      cms: defaultCms,
      fallback: true
    });
  }
});

// Get full editable vendor onboarding form configuration & active services
router.get('/onboarding-config', async (req, res) => {
  try {
    const cms = await ensurePlatformCmsDoc();
    const config = buildNormalizedOnboardingConfig(cms);
    const activeServices = (config.services || [])
      .filter((s) => s.enabled !== false)
      .map((s) => s.name || s.id);
    res.json({
      success: true,
      config,
      services: activeServices
    });
  } catch (error) {
    const config = buildNormalizedOnboardingConfig(null);
    res.json({
      success: true,
      config,
      services: DEFAULT_BUSINESS_SERVICES,
      fallback: true
    });
  }
});

// Admin: Save complete vendor onboarding form configuration & services
router.put('/onboarding-config', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const cms = await ensurePlatformCmsDoc();
    const nextConfig = buildNormalizedOnboardingConfig({
      ...(cms.toObject ? cms.toObject() : cms),
      onboardingConfig: req.body?.config || req.body
    });

    cms.onboardingConfig = nextConfig;
    cms.businessServices = (nextConfig.services || [])
      .filter((s) => s.enabled !== false)
      .map((s) => s.name || s.id);
    if (nextConfig.onboardingFeeAmount !== undefined && !isNaN(Number(nextConfig.onboardingFeeAmount))) {
      cms.onboardingPricing = {
        ...(cms.onboardingPricing || {}),
        vendorDepositFee: Number(nextConfig.onboardingFeeAmount)
      };
    }
    cms.markModified('onboardingConfig');
    cms.markModified('businessServices');
    await cms.save();

    res.json({
      success: true,
      message: 'Onboarding form configuration & services updated!',
      config: nextConfig,
      services: cms.businessServices
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.get('/services', async (req, res) => {
  try {
    const cms = await ensurePlatformCmsDoc();
    const config = buildNormalizedOnboardingConfig(cms);
    const activeServices = (config.services || [])
      .filter((s) => s.enabled !== false)
      .map((s) => s.name || s.id);
    res.json({
      success: true,
      services: activeServices,
      serviceItems: config.services
    });
  } catch (error) {
    res.json({
      success: true,
      services: DEFAULT_BUSINESS_SERVICES,
      serviceItems: DEFAULT_SERVICES
    });
  }
});

router.post('/services', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const rawName = (req.body?.name || req.body?.id || '').trim();
    if (!rawName) {
      return res.status(400).json({ success: false, message: 'Service name is required.' });
    }
    const cms = await ensurePlatformCmsDoc();
    const config = buildNormalizedOnboardingConfig(cms);
    const idValue = (req.body?.id || rawName).trim();

    if (!config.services.some((s) => s.id.toLowerCase() === idValue.toLowerCase())) {
      config.services.push({
        id: idValue,
        name: rawName,
        description: (req.body?.description || 'Platform Care Service').trim(),
        icon: req.body?.icon || 'sparkles',
        enabled: req.body?.enabled !== false,
        supportsDeliveryChannels: Boolean(req.body?.supportsDeliveryChannels)
      });
    }

    cms.onboardingConfig = config;
    cms.businessServices = config.services.filter((s) => s.enabled !== false).map((s) => s.name || s.id);
    cms.markModified('onboardingConfig');
    cms.markModified('businessServices');
    await cms.save();

    res.status(201).json({
      success: true,
      services: cms.businessServices,
      serviceItems: config.services
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/services', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const oldId = (req.body?.oldId || req.body?.id || '').trim();
    const nextName = (req.body?.name || '').trim();
    if (!oldId) {
      return res.status(400).json({ success: false, message: 'Existing service ID/name is required.' });
    }
    const cms = await ensurePlatformCmsDoc();
    const config = buildNormalizedOnboardingConfig(cms);

    config.services = config.services.map((s) => {
      if (s.id.toLowerCase() !== oldId.toLowerCase()) return s;
      const updatedId = (req.body?.newId || (nextName && nextName !== s.name ? nextName : s.id)).trim();
      return {
        ...s,
        id: updatedId,
        name: nextName || s.name,
        description: req.body?.description !== undefined ? String(req.body.description).trim() : s.description,
        icon: req.body?.icon !== undefined ? req.body.icon : s.icon,
        enabled: req.body?.enabled !== undefined ? Boolean(req.body.enabled) : s.enabled,
        supportsDeliveryChannels: req.body?.supportsDeliveryChannels !== undefined
          ? Boolean(req.body.supportsDeliveryChannels)
          : s.supportsDeliveryChannels
      };
    });

    cms.onboardingConfig = config;
    cms.businessServices = config.services.filter((s) => s.enabled !== false).map((s) => s.name || s.id);
    cms.markModified('onboardingConfig');
    cms.markModified('businessServices');
    await cms.save();

    res.json({
      success: true,
      services: cms.businessServices,
      serviceItems: config.services
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.delete('/services', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const target = (req.body?.name || req.query?.name || '').trim();
    if (!target) {
      return res.status(400).json({ success: false, message: 'Service name is required.' });
    }
    const cms = await ensurePlatformCmsDoc();
    const config = buildNormalizedOnboardingConfig(cms);

    config.services = config.services.filter(
      (s) => s.id.toLowerCase() !== target.toLowerCase() && s.name.toLowerCase() !== target.toLowerCase()
    );
    cms.onboardingConfig = config;
    cms.businessServices = config.services.filter((s) => s.enabled !== false).map((s) => s.name || s.id);
    cms.markModified('onboardingConfig');
    cms.markModified('businessServices');
    await cms.save();

    res.json({
      success: true,
      services: cms.businessServices,
      serviceItems: config.services
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
