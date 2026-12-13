const express = require('express');
const router = express.Router();
const PlatformCMS = require('../models/PlatformCMS');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const DEFAULT_BUSINESS_SERVICES = [
  'Pet Store & Retail',
  'Veterinary Clinic & Hospital',
  'Pet Grooming & Spa',
  'Pet Boarding & Daycare',
  'Mobile Pet Van Services'
];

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

router.get('/services', async (req, res) => {
  try {
    let cms = await PlatformCMS.findOne();
    if (!cms) {
      cms = await PlatformCMS.create({ businessServices: DEFAULT_BUSINESS_SERVICES });
    } else if (!Array.isArray(cms.businessServices) || cms.businessServices.length === 0) {
      cms.businessServices = DEFAULT_BUSINESS_SERVICES;
      await cms.save();
    }
    res.json({ success: true, services: cms.businessServices });
  } catch (error) {
    res.json({ success: true, services: DEFAULT_BUSINESS_SERVICES });
  }
});

router.post('/services', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const raw = (req.body?.name || '').trim();
    if (!raw) {
      return res.status(400).json({ success: false, message: 'Service name is required.' });
    }
    let cms = await PlatformCMS.findOne();
    if (!cms) {
      cms = await PlatformCMS.create({ businessServices: DEFAULT_BUSINESS_SERVICES });
    }
    const existing = Array.isArray(cms.businessServices) && cms.businessServices.length
      ? cms.businessServices
      : [...DEFAULT_BUSINESS_SERVICES];
    if (!existing.some((s) => s.toLowerCase() === raw.toLowerCase())) {
      cms.businessServices = [...existing, raw];
      await cms.save();
    }
    res.status(201).json({ success: true, services: cms.businessServices });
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
    let cms = await PlatformCMS.findOne();
    if (!cms) {
      cms = await PlatformCMS.create({ businessServices: DEFAULT_BUSINESS_SERVICES });
    }
    const existing = Array.isArray(cms.businessServices) ? cms.businessServices : DEFAULT_BUSINESS_SERVICES;
    cms.businessServices = existing.filter((s) => s.toLowerCase() !== target.toLowerCase());
    await cms.save();
    res.json({ success: true, services: cms.businessServices });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
