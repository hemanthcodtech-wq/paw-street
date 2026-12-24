const express = require('express');
const router = express.Router();
const PetVanBooking = require('../models/PetVanBooking');
const PlatformCMS = require('../models/PlatformCMS');
const Vendor = require('../models/Vendor');
const Order = require('../models/Order');
const User = require('../models/User');
const WalletTransaction = require('../models/WalletTransaction');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { dispatchNotification } = require('../utils/notify');
const { getOrAssignUserDeliveryOtp } = require('../utils/deliveryPin');

const isVanObjectId = (id) => id && /^[a-f\d]{24}$/i.test(String(id));
const toLocalIsoDate = (d = new Date()) => {
  const dt = new Date(d);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};
const normalizeVanSlotKey = (s) =>
  String(s || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*(?:to|→|–|-)\s*/gi, ' - ')
    .toLowerCase();

const haversineKm = (lat1, lon1, lat2, lon2) => {
  if (!lat1 || !lon1 || !lat2 || !lon2) return 0;
  const R = 6371;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
};

const DEFAULT_PET_VAN_CATEGORIES = [
  'Baths',
  'Trims',
  'Add-Ons',
  'Grooming Packages',
  'Body Oiling'
];

const DEFAULT_PET_VAN_SUB_SERVICES = [
  // Baths
  { name: 'Basic Bath', category: 'Baths', description: 'Aroma Therapy Bath, Blow Dry, Brush Out, Ear Cleaning, Nail Trimming & Filing', pricingType: 'breed_tiers', defaultPrices: { small: 800, medium: 1000, large: 1150, extraLarge: 1350 } },
  { name: 'Medicated Bath', category: 'Baths', description: 'Ideal for Sensitive Skin. Medicated Formula Bath, Blow Dry, Brush Out, Ear Cleaning & Nail Trimming', pricingType: 'breed_tiers', defaultPrices: { small: 900, medium: 1100, large: 1250, extraLarge: 1450 } },
  { name: 'Anti-Tick Bath', category: 'Baths', description: 'Bath with Anti-Tick Shampoo, Finger Picking of Visible Ticks, Ear Cleaning & Nail Trimming', pricingType: 'breed_tiers', defaultPrices: { small: 900, medium: 1100, large: 1250, extraLarge: 1450 } },
  { name: 'Scrub Bath', category: 'Baths', description: 'Relaxing Oatmeal Bath, Blow Dry, Brush Out, Ear Cleaning & Nail Trimming', pricingType: 'breed_tiers', defaultPrices: { small: 900, medium: 1100, large: 1250, extraLarge: 1450 } },
  { name: 'Platinum Bath', category: 'Baths', description: 'Premium Hydra Bath, Blow Dry, Brush Out, Ear Cleaning & Nail Trimming', pricingType: 'breed_tiers', defaultPrices: { small: 1000, medium: 1300, large: 1500, extraLarge: 1800 } },
  // Trims
  { name: 'Basic Trim', category: 'Trims', description: 'Hair Trim near Eyes, Private Parts, Inner Paws, Paw Shaping, Face Shaping & Tail Shaping', pricingType: 'breed_tiers', defaultPrices: { small: 700, medium: 800, large: 900, extraLarge: 1000 } },
  { name: 'Full Body Trim', category: 'Trims', description: 'Full Body Trim in Desired Length / Teddy or Show Cut / Evening the Body', pricingType: 'breed_tiers', defaultPrices: { small: 1100, medium: 1350, large: 1500, extraLarge: 1800 } },
  { name: 'Zero Trim', category: 'Trims', description: 'Full Body Zero Trim', pricingType: 'breed_tiers', defaultPrices: { small: 1200, medium: 1350, large: 1500, extraLarge: 2000 } },
  // Add-Ons
  { name: 'De-Shedding', category: 'Add-Ons', description: 'Ideal for Dogs with immense hair fall problems. To be used post bath', pricingType: 'breed_tiers', defaultPrices: { small: 200, medium: 300, large: 400, extraLarge: 500 } },
  { name: 'Nail Trimming', category: 'Add-Ons', description: 'Gentle nail trimming & filing', pricingType: 'flat', defaultPrices: { flat: 300 } },
  { name: 'Ear Cleaning', category: 'Add-Ons', description: 'Hygienic ear cleaning', pricingType: 'flat', defaultPrices: { flat: 100 } },
  { name: 'Oral Hygiene', category: 'Add-Ons', description: 'Teeth brushing & mouth freshening', pricingType: 'flat', defaultPrices: { flat: 200 } },
  { name: 'De-Matting', category: 'Add-Ons', description: 'Safe detangling & mat removal', pricingType: 'flat', defaultPrices: { flat: 300 } },
  // Grooming Packages
  { name: 'Basic Grooming Package', category: 'Grooming Packages', description: 'Basic Bath & Basic Trim Included', pricingType: 'breed_tiers', defaultPrices: { small: 1400, medium: 1650, large: 1850, extraLarge: 2200 } },
  { name: 'Full Grooming Package', category: 'Grooming Packages', description: 'Basic Bath & Full Body Trim Included', pricingType: 'breed_tiers', defaultPrices: { small: 1800, medium: 2100, large: 2450, extraLarge: 2900 } },
  { name: 'Zero Grooming Package', category: 'Grooming Packages', description: 'Basic Bath & Zero Body Trim Included', pricingType: 'breed_tiers', defaultPrices: { small: 1900, medium: 2200, large: 2550, extraLarge: 2900 } },
  // Body Oiling
  { name: 'Body Oiling – Nourishment', category: 'Body Oiling', description: 'Relaxing Body Massage with Lozalo Nourishing Oil for 20-30 Mins', pricingType: 'breed_tiers', defaultPrices: { small: 250, medium: 300, large: 350, extraLarge: 400 } },
  { name: 'Body Oiling – Medicated', category: 'Body Oiling', description: 'Relaxing Body Massage with Flematic-Pro Skin Oil for 20-30 Mins (Suitable for Skin Issues)', pricingType: 'breed_tiers', defaultPrices: { small: 300, medium: 350, large: 400, extraLarge: 500 } },
];

const mergePetVanCategories = (cms) => {
  const base = Array.isArray(cms?.petVanCategories) && cms.petVanCategories.length > 0
    ? cms.petVanCategories
    : [];
  const fromSubs = (cms?.petVanSubServices || []).map((s) => String(s?.category || '').trim()).filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const cat of [...base, ...fromSubs]) {
    const clean = String(cat || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out.length > 0 ? out : [...DEFAULT_PET_VAN_CATEGORIES];
};

const ensurePetVanSubServices = async () => {
  let cms = await PlatformCMS.findOne();
  if (!cms) {
    cms = await PlatformCMS.create({
      petVanCategories: [...DEFAULT_PET_VAN_CATEGORIES],
      petVanSubServices: DEFAULT_PET_VAN_SUB_SERVICES
    });
    return cms;
  }
  let dirty = false;
  if (!Array.isArray(cms.petVanSubServices) || cms.petVanSubServices.length === 0) {
    cms.petVanSubServices = DEFAULT_PET_VAN_SUB_SERVICES;
    dirty = true;
  }
  if (!Array.isArray(cms.petVanCategories) || cms.petVanCategories.length === 0) {
    cms.petVanCategories = mergePetVanCategories({
      petVanCategories: DEFAULT_PET_VAN_CATEGORIES,
      petVanSubServices: cms.petVanSubServices
    });
    dirty = true;
  }
  if (dirty) {
    await cms.save();
  }
  return cms;
};

// Preset Doorstep Mobile Van Packages
const VAN_PACKAGES = [
  {
    id: 'van-spa-full',
    title: '🚐 Luxury Doorstep Pet Spa & Grooming Van',
    tagline: 'Complete hydro-bath, aromatic blowout & styling inside custom AC van',
    duration: '75 mins',
    price: 1299,
    originalPrice: 1799,
    image: 'https://images.unsplash.com/photo-1516734212186-a967f81ad0d7?auto=format&fit=crop&w=600&q=80',
    includes: [
      'Warm hydrotherapy bath & organic shampoo',
      'Blow dry & full coat de-shedding',
      'Nail clipping & paw pad sanitization',
      'Ear cleaning & aromatic mist perfume',
      'Zero salon stress - at your gate/driveway'
    ]
  },
  {
    id: 'van-vet-vaccine',
    title: '🚑 Doorstep Mobile Vet Health & Vaccination Van',
    tagline: 'Senior veterinary consultation, 9-in-1 vaccine & health passport',
    duration: '45 mins',
    price: 899,
    originalPrice: 1299,
    image: 'https://images.unsplash.com/photo-1628009368231-7bb7cfcb0def?auto=format&fit=crop&w=600&q=80',
    includes: [
      'Comprehensive veterinary physical checkup',
      'Annual DHPPi / Anti-Rabies vaccination',
      'Deworming syrup / tablet dose',
      'Digital health card & diet advisory',
      'No waiting in crowded clinic lobbies'
    ]
  },
  {
    id: 'van-medicated-flea',
    title: '🚿 Anti-Tick & Flea Medicated Wash Van',
    tagline: 'Clinical deep-cleansing medicated dip & tick removal therapy',
    duration: '60 mins',
    price: 1099,
    originalPrice: 1499,
    image: 'https://images.unsplash.com/photo-1548767797-d8c844163c4c?auto=format&fit=crop&w=600&q=80',
    includes: [
      'Doctor-approved herbal anti-tick bath',
      'Manual parasite extraction & skin inspection',
      'Soothing aloe-vera coat spray',
      'Flea prevention collar spray',
      'Safe ozone sterilization of van between pets'
    ]
  },
  {
    id: 'van-puppy-first-groom',
    title: '🐾 Puppy & Kitten First Gentle Groom Van',
    tagline: 'Soft, noise-free pampering designed for puppies & shy pets',
    duration: '45 mins',
    price: 799,
    originalPrice: 1199,
    image: 'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&w=600&q=80',
    includes: [
      'Gentle tearless baby shampoo wash',
      'Low-noise warm air dry & cuddling',
      'Paw balm & sanitary trim',
      'Fun treat rewards during grooming',
      'Free puppy bandanna gift'
    ]
  }
];

// Available daily time slots for scheduled doorstep visit
const VAN_SLOTS = [
  '09:00 AM - 10:30 AM',
  '11:00 AM - 12:30 PM',
  '01:30 PM - 03:00 PM',
  '03:30 PM - 05:00 PM',
  '05:30 PM - 07:00 PM'
];

// @route   GET /api/van-services/packages
// @desc    Get all available mobile van packages
router.get('/packages', (req, res) => {
  res.json({
    success: true,
    count: VAN_PACKAGES.length,
    packages: VAN_PACKAGES,
    slots: VAN_SLOTS
  });
});

// @route   GET /api/van-services/slots
// @desc    Get available slots for a selected date
router.get('/slots', async (req, res) => {
  try {
    const { date } = req.query;
    if (!date) {
      return res.status(400).json({ success: false, message: 'Please provide a date' });
    }

    // Find existing bookings for this date
    const booked = await PetVanBooking.find({
      'appointment.date': date,
      status: { $nin: ['cancelled'] }
    }).select('appointment.timeSlot');

    const bookedSlots = booked.map(b => b.appointment?.timeSlot);
    const availableSlots = VAN_SLOTS.map(slot => ({
      slot,
      available: !bookedSlots.includes(slot)
    }));

    res.json({
      success: true,
      date,
      slots: availableSlots
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/van-services/book
// @desc    Book a Pet Van appointment
router.post('/book', async (req, res) => {
  try {
    const {
      customerName,
      customerPhone,
      customerEmail,
      servicePackageId,
      petDetails,
      appointmentDate,
      timeSlot,
      address,
      paymentMethod
    } = req.body;

    const pkg = VAN_PACKAGES.find(p => p.id === servicePackageId) || VAN_PACKAGES[0];

    const bookingId = `VAN-${Date.now().toString().slice(-6)}`;
    const newBooking = await PetVanBooking.create({
      bookingId,
      user: req.user?._id || null,
      customerName: customerName || 'Pet Parent',
      customerPhone: customerPhone || '+91 98450 11223',
      customerEmail: customerEmail || '',
      servicePackage: {
        id: pkg.id,
        title: pkg.title,
        duration: pkg.duration,
        price: pkg.price
      },
      petDetails: petDetails || { name: 'Bruno', type: 'dog', breed: 'Labrador', ageYears: 2, weightKg: 18 },
      appointment: {
        date: appointmentDate || new Date().toISOString().split('T')[0],
        timeSlot: timeSlot || VAN_SLOTS[0]
      },
      address: {
        street: address?.street || '',
        city: address?.city || '',
        pincode: address?.pincode || '',
        parkingSpaceAvailable: address?.parkingSpaceAvailable !== false,
        lat: address?.lat ?? null,
        lng: address?.lng ?? null
      },
      pricing: {
        servicePrice: pkg.price,
        vanVisitCharge: 0,
        discount: 0,
        total: pkg.price
      },
      payment: {
        method: paymentMethod || 'RAZORPAY_ONLINE',
        status: paymentMethod === 'COD' ? 'pending' : 'paid'
      },
      status: 'confirmed',
      timeline: [
        {
          status: 'confirmed',
          notes: `Appointment confirmed for ${appointmentDate} (${timeSlot}). Cleaned AC Van assigned.`,
          timestamp: new Date()
        }
      ]
    });

    res.status(201).json({
      success: true,
      message: 'Pet Van appointment scheduled successfully! No salon travel needed.',
      booking: newBooking
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/van-services/my-bookings
// @desc    Get user bookings
router.get('/my-bookings', async (req, res) => {
  try {
    const phone = req.query.phone;
    let query = {};
    if (req.user) query.user = req.user._id;
    else if (phone) query.customerPhone = phone;

    const bookings = await PetVanBooking.find(query).sort({ createdAt: -1 });
    res.json({ success: true, count: bookings.length, bookings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PATCH /api/van-services/booking/:id/status
// @desc    Update van appointment status (van_on_way, van_arrived, service_completed)
router.patch('/booking/:id/status', async (req, res) => {
  try {
    const { status, notes } = req.body;
    const booking = await PetVanBooking.findOne({
      $or: [{ _id: req.params.id }, { bookingId: req.params.id }]
    });

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    booking.status = status || booking.status;
    booking.timeline.push({
      status: status || booking.status,
      notes: notes || `Van status updated to ${status}`,
      timestamp: new Date()
    });

    await booking.save();
    res.json({ success: true, message: `Van status updated to ${status}`, booking });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ========================================================
// ADMIN & VENDOR: MOBILE PET VAN SUB-SERVICES MANAGEMENT
// ========================================================

// GET all Admin-configured Mobile Pet Van categories & sub-services
router.get('/sub-services', async (req, res) => {
  try {
    const cms = await ensurePetVanSubServices();
    res.json({
      success: true,
      categories: mergePetVanCategories(cms),
      subServices: cms.petVanSubServices || []
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ADMIN: Add new Mobile Pet Van category
router.post('/categories', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const cms = await ensurePetVanSubServices();
    const cleanName = String(req.body?.name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ success: false, message: 'Category name is required' });
    }
    const existingCats = mergePetVanCategories(cms);
    if (existingCats.some((c) => c.toLowerCase() === cleanName.toLowerCase())) {
      return res.status(409).json({ success: false, message: `Category "${cleanName}" already exists` });
    }
    cms.petVanCategories = [...existingCats, cleanName];
    await cms.save();
    res.status(201).json({
      success: true,
      categories: mergePetVanCategories(cms),
      subServices: cms.petVanSubServices || []
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ADMIN: Edit / rename Mobile Pet Van category
router.put('/categories', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const cms = await ensurePetVanSubServices();
    const oldName = String(req.body?.oldName || '').trim();
    const newName = String(req.body?.newName || '').trim();
    if (!oldName || !newName) {
      return res.status(400).json({ success: false, message: 'Both existing and new category names are required' });
    }
    const existingCats = mergePetVanCategories(cms);
    const oldKey = oldName.toLowerCase();
    const newKey = newName.toLowerCase();
    if (oldKey !== newKey && existingCats.some((c) => c.toLowerCase() === newKey)) {
      return res.status(409).json({ success: false, message: `Category "${newName}" already exists` });
    }

    const updatedCats = existingCats.map((c) => (c.toLowerCase() === oldKey ? newName : c));
    if (!updatedCats.some((c) => c.toLowerCase() === newKey)) {
      updatedCats.push(newName);
    }
    cms.petVanCategories = updatedCats;

    (cms.petVanSubServices || []).forEach((s) => {
      if (String(s.category || '').trim().toLowerCase() === oldKey) {
        s.category = newName;
      }
    });
    (cms.petVanCustomRequests || []).forEach((r) => {
      if (String(r.category || '').trim().toLowerCase() === oldKey) {
        r.category = newName;
      }
    });
    await cms.save();

    // Keep vendor-saved petVanServices synced so Vendor & User apps show the renamed category
    const vendors = await Vendor.find({ 'petVanServices.0': { $exists: true } });
    for (const v of vendors) {
      let changed = false;
      v.petVanServices.forEach((svc) => {
        if (String(svc.category || '').trim().toLowerCase() === oldKey) {
          svc.category = newName;
          changed = true;
        }
      });
      if (changed) await v.save();
    }

    res.json({
      success: true,
      categories: mergePetVanCategories(cms),
      subServices: cms.petVanSubServices || []
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ADMIN: Delete Mobile Pet Van category (and remove sub-services under it)
router.delete('/categories/:name', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const cms = await ensurePetVanSubServices();
    const targetName = decodeURIComponent(String(req.params.name || '')).trim();
    if (!targetName) {
      return res.status(400).json({ success: false, message: 'Category name is required' });
    }
    const targetKey = targetName.toLowerCase();
    cms.petVanCategories = (cms.petVanCategories || []).filter(
      (c) => String(c || '').trim().toLowerCase() !== targetKey
    );
    cms.petVanSubServices = (cms.petVanSubServices || []).filter(
      (s) => String(s.category || '').trim().toLowerCase() !== targetKey
    );
    await cms.save();

    // Remove deleted category's services from vendors so deleted services don't appear in User App
    const vendors = await Vendor.find({ 'petVanServices.0': { $exists: true } });
    for (const v of vendors) {
      const before = v.petVanServices.length;
      v.petVanServices = v.petVanServices.filter(
        (svc) => String(svc.category || '').trim().toLowerCase() !== targetKey
      );
      if (v.petVanServices.length !== before) await v.save();
    }

    res.json({
      success: true,
      categories: cms.petVanCategories || [],
      subServices: cms.petVanSubServices || []
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ADMIN: Add new Mobile Pet Van sub-service
router.post('/sub-services', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const cms = await ensurePetVanSubServices();
    const { name, category, description, pricingType, defaultPrices } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Sub-service name is required' });
    }
    const cleanCat = String(category || '').trim() || 'Baths';
    const currentCats = mergePetVanCategories(cms);
    if (!currentCats.some((c) => c.toLowerCase() === cleanCat.toLowerCase())) {
      cms.petVanCategories = [...currentCats, cleanCat];
    }
    cms.petVanSubServices.push({
      name: name.trim(),
      category: cleanCat,
      description: description || '',
      pricingType: pricingType === 'flat' ? 'flat' : 'breed_tiers',
      defaultPrices: defaultPrices || {}
    });
    await cms.save();
    res.status(201).json({
      success: true,
      categories: mergePetVanCategories(cms),
      subServices: cms.petVanSubServices
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ADMIN: Edit Mobile Pet Van sub-service
router.put('/sub-services/:id', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const cms = await ensurePetVanSubServices();
    const item = cms.petVanSubServices.id(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: 'Sub-service not found' });
    const prevName = String(item.name || '');
    const { name, category, description, pricingType, defaultPrices } = req.body;
    if (name !== undefined) item.name = name.trim();
    if (category !== undefined) {
      const cleanCat = String(category || '').trim() || 'Baths';
      item.category = cleanCat;
      const currentCats = mergePetVanCategories(cms);
      if (!currentCats.some((c) => c.toLowerCase() === cleanCat.toLowerCase())) {
        cms.petVanCategories = [...currentCats, cleanCat];
      }
    }
    if (description !== undefined) item.description = description;
    if (pricingType !== undefined) item.pricingType = pricingType === 'flat' ? 'flat' : 'breed_tiers';
    if (defaultPrices !== undefined) item.defaultPrices = defaultPrices;
    await cms.save();

    // Sync edited sub-service fields to vendors so Vendor & User apps reflect the update immediately
    const targetId = String(req.params.id);
    const vendors = await Vendor.find({ 'petVanServices.0': { $exists: true } });
    for (const v of vendors) {
      let changed = false;
      v.petVanServices.forEach((svc) => {
        const matches =
          String(svc.subServiceId || '') === targetId ||
          (!svc.isCustom && String(svc.name || '').trim().toLowerCase() === prevName.trim().toLowerCase());
        if (matches) {
          svc.subServiceId = targetId;
          svc.name = item.name;
          svc.category = item.category;
          svc.description = item.description;
          svc.pricingType = item.pricingType;
          changed = true;
        }
      });
      if (changed) await v.save();
    }

    res.json({
      success: true,
      categories: mergePetVanCategories(cms),
      subServices: cms.petVanSubServices
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ADMIN: Delete Mobile Pet Van sub-service
router.delete('/sub-services/:id', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const cms = await ensurePetVanSubServices();
    const targetId = String(req.params.id);
    const removed = cms.petVanSubServices.id(targetId);
    const removedName = removed ? String(removed.name || '').trim().toLowerCase() : '';
    cms.petVanSubServices = cms.petVanSubServices.filter(
      (s) => s._id.toString() !== targetId
    );
    await cms.save();

    const vendors = await Vendor.find({ 'petVanServices.0': { $exists: true } });
    for (const v of vendors) {
      const before = v.petVanServices.length;
      v.petVanServices = v.petVanServices.filter((svc) => {
        const matchById = String(svc.subServiceId || '') === targetId;
        const matchByName =
          removedName &&
          !svc.isCustom &&
          String(svc.name || '').trim().toLowerCase() === removedName;
        return !(matchById || matchByName);
      });
      if (v.petVanServices.length !== before) await v.save();
    }

    res.json({
      success: true,
      categories: cms.petVanCategories || [],
      subServices: cms.petVanSubServices
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// VENDOR: Get master categories + sub-services + vendor's own saved pricing/enabled choices + custom requests
router.get('/vendor/my-services', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const cms = await ensurePetVanSubServices();
    const vendor = await Vendor.findOne({
      $or: [{ user: req.user._id }, { email: req.user.email?.toLowerCase() }]
    });
    const hasPetVan =
      !!vendor &&
      (vendor.businessTypes || []).some((t) =>
        String(t).toLowerCase().includes('van')
      );
    const vendorIdStr = vendor ? vendor._id.toString() : '';
    const customRequests = (cms.petVanCustomRequests || [])
      .filter((r) => vendorIdStr && String(r.vendorId) === vendorIdStr)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    res.json({
      success: true,
      hasPetVan,
      categories: mergePetVanCategories(cms),
      masterSubServices: cms.petVanSubServices || [],
      vendorServices: vendor?.petVanServices || [],
      customRequests
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// VENDOR: Save only the sub-services they offer with their own prices (preserves approved custom services)
router.put('/vendor/my-services', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const vendor = await Vendor.findOne({
      $or: [{ user: req.user._id }, { email: req.user.email?.toLowerCase() }]
    });
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor store not found' });
    }
    const items = Array.isArray(req.body.services) ? req.body.services : [];
    vendor.petVanServices = items.map((s) => ({
      subServiceId: s.subServiceId || s._id || '',
      name: s.name || '',
      category: s.category || 'Baths',
      description: s.description || '',
      pricingType: s.pricingType === 'flat' ? 'flat' : 'breed_tiers',
      isCustom: Boolean(s.isCustom || String(s.subServiceId || '').startsWith('custom-')),
      enabled: s.enabled !== false,
      prices: {
        small: Number(s.prices?.small) || 0,
        medium: Number(s.prices?.medium) || 0,
        large: Number(s.prices?.large) || 0,
        extraLarge: Number(s.prices?.extraLarge) || 0,
        flat: Number(s.prices?.flat) || 0
      }
    }));
    await vendor.save();
    res.json({
      success: true,
      message: 'Mobile Pet Van services & pricing saved!',
      vendorServices: vendor.petVanServices
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// VENDOR: Submit a custom Mobile Pet Van sub-service request for Admin approval
router.post('/vendor/custom-request', protect, authorizeRoles('vendor', 'admin'), async (req, res) => {
  try {
    const cms = await ensurePetVanSubServices();
    const vendor = await Vendor.findOne({
      $or: [{ user: req.user._id }, { email: req.user.email?.toLowerCase() }]
    });
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor store not found' });
    }

    const { name, category, description, pricingType, prices } = req.body;
    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ success: false, message: 'Custom service name is required.' });
    }

    const mode = pricingType === 'flat' ? 'flat' : 'breed_tiers';
    const cleanPrices = {
      small: Number(prices?.small) || 0,
      medium: Number(prices?.medium) || 0,
      large: Number(prices?.large) || 0,
      extraLarge: Number(prices?.extraLarge) || 0,
      flat: Number(prices?.flat) || 0
    };

    const hasValidPrice =
      mode === 'flat'
        ? cleanPrices.flat > 0
        : cleanPrices.small > 0 || cleanPrices.medium > 0 || cleanPrices.large > 0 || cleanPrices.extraLarge > 0;

    if (!hasValidPrice) {
      return res.status(400).json({ success: false, message: 'Please enter at least one price for your custom service.' });
    }

    if (!Array.isArray(cms.petVanCustomRequests)) {
      cms.petVanCustomRequests = [];
    }

    cms.petVanCustomRequests.push({
      vendorId: vendor._id,
      vendorName: vendor.storeName || req.user.name || 'Vendor Store',
      vendorEmail: vendor.email || req.user.email || '',
      name: cleanName,
      category: String(category || 'Baths').trim() || 'Baths',
      description: String(description || '').trim(),
      pricingType: mode,
      requestedPrices: cleanPrices,
      status: 'pending',
      createdAt: new Date()
    });
    await cms.save();

    const vendorIdStr = vendor._id.toString();
    const myRequests = cms.petVanCustomRequests
      .filter((r) => String(r.vendorId) === vendorIdStr)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    res.status(201).json({
      success: true,
      message: `"${cleanName}" sent for Admin approval!`,
      customRequests: myRequests
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ADMIN: List all vendor custom Mobile Pet Van service requests
router.get('/admin/custom-requests', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const cms = await ensurePetVanSubServices();
    const requests = [...(cms.petVanCustomRequests || [])].sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
    res.json({ success: true, requests });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ADMIN: Approve vendor custom Mobile Pet Van service request -> vendor keeps it live
router.put('/admin/custom-requests/:reqId/approve', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const cms = await ensurePetVanSubServices();
    const reqDoc = cms.petVanCustomRequests?.id(req.params.reqId);
    if (!reqDoc) {
      return res.status(404).json({ success: false, message: 'Custom service request not found' });
    }

    reqDoc.status = 'approved';
    reqDoc.rejectionReason = '';
    reqDoc.reviewedAt = new Date();
    const reqCat = String(reqDoc.category || '').trim();
    if (reqCat) {
      const cats = mergePetVanCategories(cms);
      if (!cats.some((c) => c.toLowerCase() === reqCat.toLowerCase())) {
        cms.petVanCategories = [...cats, reqCat];
      }
    }
    await cms.save();

    const vendor = await Vendor.findById(reqDoc.vendorId);
    if (vendor) {
      const customId = `custom-${reqDoc._id.toString()}`;
      const existingIdx = (vendor.petVanServices || []).findIndex(
        (s) => s.subServiceId === customId || String(s.name || '').toLowerCase() === reqDoc.name.toLowerCase()
      );
      const entry = {
        subServiceId: customId,
        name: reqDoc.name,
        category: reqDoc.category || 'Baths',
        description: reqDoc.description || '',
        pricingType: reqDoc.pricingType || 'breed_tiers',
        isCustom: true,
        enabled: true,
        prices: {
          small: Number(reqDoc.requestedPrices?.small) || 0,
          medium: Number(reqDoc.requestedPrices?.medium) || 0,
          large: Number(reqDoc.requestedPrices?.large) || 0,
          extraLarge: Number(reqDoc.requestedPrices?.extraLarge) || 0,
          flat: Number(reqDoc.requestedPrices?.flat) || 0
        }
      };
      if (existingIdx >= 0) {
        vendor.petVanServices[existingIdx] = entry;
      } else {
        vendor.petVanServices.push(entry);
      }
      await vendor.save();

      if (requestedWalletUsed > 0 && req.user?._id) {
      await WalletTransaction.create({
        ownerRole: 'customer',
        user: req.user._id,
        order: order._id,
        orderCode: order.orderId,
        type: 'debit',
        amount: requestedWalletUsed,
        category: 'checkout_debit',
        title: `Paid via Wallet - ${order.orderId}`,
        description: `Used ₹${requestedWalletUsed} wallet balance for Mobile Pet Van booking`,
      }).catch(() => {});
    }

    const io = req.app.get('io');
      dispatchNotification({
        io,
        recipientRole: 'vendor',
        vendorId: vendor._id,
        title: 'Custom Pet Van Service Approved',
        body: `Your custom Mobile Pet Van service "${reqDoc.name}" has been approved and added to your store!`,
        type: 'custom_service_approved'
      }).catch(() => {});
    }

    const requests = [...(cms.petVanCustomRequests || [])].sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
    res.json({ success: true, message: 'Custom service approved!', requests });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ADMIN: Reject vendor custom Mobile Pet Van service request
router.put('/admin/custom-requests/:reqId/reject', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const cms = await ensurePetVanSubServices();
    const reqDoc = cms.petVanCustomRequests?.id(req.params.reqId);
    if (!reqDoc) {
      return res.status(404).json({ success: false, message: 'Custom service request not found' });
    }

    reqDoc.status = 'rejected';
    reqDoc.rejectionReason = String(req.body?.reason || '').trim();
    reqDoc.reviewedAt = new Date();
    await cms.save();

    if (reqDoc.vendorId) {
      if (requestedWalletUsed > 0 && req.user?._id) {
      await WalletTransaction.create({
        ownerRole: 'customer',
        user: req.user._id,
        order: order._id,
        orderCode: order.orderId,
        type: 'debit',
        amount: requestedWalletUsed,
        category: 'checkout_debit',
        title: `Paid via Wallet - ${order.orderId}`,
        description: `Used ₹${requestedWalletUsed} wallet balance for Mobile Pet Van booking`,
      }).catch(() => {});
    }

    const io = req.app.get('io');
      dispatchNotification({
        io,
        recipientRole: 'vendor',
        vendorId: reqDoc.vendorId,
        title: 'Custom Pet Van Service Declined',
        body: `Your custom Mobile Pet Van service "${reqDoc.name}" was not approved.${reqDoc.rejectionReason ? ` Reason: ${reqDoc.rejectionReason}` : ''}`,
        type: 'custom_service_rejected'
      }).catch(() => {});
    }

    const requests = [...(cms.petVanCustomRequests || [])].sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
    res.json({ success: true, message: 'Custom service request declined.', requests });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ========================================================
// USER: NEARBY MOBILE PET VAN STORES & LIVE TRACKABLE BOOKING
// ========================================================

router.get('/nearby-stores', async (req, res) => {
  try {
    const userLat = Number(req.query.lat) || 0;
    const userLng = Number(req.query.lng) || 0;

    const vendors = await Vendor.find({
      status: 'approved',
      isStoreOpen: { $ne: false }
    }).populate('user', 'lat lng address city storeImage avatar');

    const vanStores = vendors
      .filter((v) => {
        const types = Array.isArray(v.businessTypes) ? v.businessTypes : [];
        const hasType = types.some((t) => String(t).toLowerCase().includes('van'));
        const enabledServices = (v.petVanServices || []).filter((s) => s.enabled !== false);
        return hasType || enabledServices.length > 0;
      })
      .map((v) => {
        const hasCustomVendorCoords =
          v.location?.lat &&
          v.location?.lng &&
          !(Math.abs(Number(v.location.lat) - 17.4156) < 0.0005 && Math.abs(Number(v.location.lng) - 78.435) < 0.0005);
        const sLat = hasCustomVendorCoords
          ? Number(v.location.lat)
          : Number(v.user?.lat || v.location?.lat || 0);
        const sLng = hasCustomVendorCoords
          ? Number(v.location.lng)
          : Number(v.user?.lng || v.location?.lng || 0);
        const distanceKm =
          userLat && userLng && sLat && sLng
            ? haversineKm(userLat, userLng, sLat, sLng)
            : null;
        const enabledServices = (v.petVanServices || []).filter((s) => s.enabled !== false);
        const rawPhotoCandidates = [
          v.photos?.storeFront,
          v.photos?.interior,
          v.photos?.profilePic,
          v.photos?.logo,
          v.user?.storeImage,
          v.user?.avatar,
          v.storeImage,
          Array.isArray(v.photos) ? v.photos[0] : ''
        ];
        const resolvedLogo =
          rawPhotoCandidates.find((u) => typeof u === 'string' && u.trim() && !u.startsWith('/images/')) || '';
        return {
          id: v._id.toString(),
          _id: v._id,
          storeName: v.storeName,
          address: v.address || v.location?.address || '',
          city: v.city || v.location?.city || 'Hyderabad',
          phone: v.phone || '',
          rating: v.rating || 4.8,
          logo: resolvedLogo,
          image: resolvedLogo,
          lat: sLat,
          lng: sLng,
          distanceKm,
          distanceText: distanceKm !== null ? `${distanceKm} km away` : 'Nearby',
          petVanServices: enabledServices
        };
      })
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

    res.json({ success: true, count: vanStores.length, stores: vanStores });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/van-services/booked-slots
// @desc    Get already booked scheduled time slots for a vendor's Mobile Pet Van on a given date
router.get('/booked-slots', async (req, res) => {
  try {
    const vendorId = String(req.query.vendorId || '').trim();
    const targetDate = String(req.query.date || toLocalIsoDate()).trim();
    if (!vendorId) {
      return res.json({ success: true, date: targetDate, bookedSlots: [] });
    }

    const existing = await Order.find({
      status: { $ne: 'cancelled' },
      ...(isVanObjectId(vendorId)
        ? { $or: [{ vendor: vendorId }, { 'items.vendorId': vendorId }] }
        : { 'items.vendorId': vendorId }),
      $and: [
        {
          $or: [
            { orderId: /^VAN-/i },
            { 'appointment.serviceCategory': /Mobile Pet Van/i }
          ]
        }
      ]
    })
      .select('appointment createdAt')
      .lean();

    const bookedSet = new Set();
    existing.forEach((ord) => {
      const bDate = String(ord?.appointment?.bookingDate || '').trim() || toLocalIsoDate(ord.createdAt);
      const slotLbl = String(ord?.appointment?.slotLabel || '').trim();
      if (bDate === targetDate && slotLbl) {
        bookedSet.add(slotLbl);
      }
    });

    res.json({
      success: true,
      date: targetDate,
      bookedSlots: Array.from(bookedSet),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Book a Vendor's Mobile Pet Van service as a real trackable Order (Vendor assigns Captain -> Live Map)
router.post('/book-vendor-van', protect, async (req, res) => {
  try {
    const {
      vendorId,
      serviceName,
      breedTier,
      price,
      selectedItems,
      scheduledDate,
      bookingDate,
      timeSlot,
      address,
      lat,
      lng,
      petName,
      paymentMethod,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature
    } = req.body;

    const multiItems = Array.isArray(selectedItems)
      ? selectedItems.filter((it) => it && it.serviceName && Number(it.price) > 0)
      : [];

    if (!vendorId || (multiItems.length === 0 && (!serviceName || !price))) {
      return res.status(400).json({
        success: false,
        message: 'Please select a store and at least one sub-service.'
      });
    }

    const vendor = await Vendor.findById(vendorId);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor store not found' });
    }
    if (vendor.status !== 'approved') {
      return res.status(409).json({
        success: false,
        message: 'This Mobile Pet Van store is currently deactivated or unavailable.'
      });
    }

    const displayDate = String(scheduledDate || 'Today').trim();
    const resolvedBookingDate = String(bookingDate || toLocalIsoDate()).trim();
    const displaySlot = String(timeSlot || '09:00 AM - 10:30 AM').trim();

    // Prevent double-booking of the exact same vendor Mobile Pet Van slot on the same date
    if (displaySlot && !/instant|asap/i.test(displaySlot)) {
      const candidates = await Order.find({
        vendor: vendor._id,
        status: { $ne: 'cancelled' },
        $or: [
          { orderId: /^VAN-/i },
          { 'appointment.serviceCategory': /Mobile Pet Van/i }
        ]
      })
        .select('appointment createdAt')
        .lean();

      const targetKey = normalizeVanSlotKey(displaySlot);
      const taken = candidates.some((ord) => {
        const bDate = String(ord?.appointment?.bookingDate || '').trim() || toLocalIsoDate(ord.createdAt);
        const slotKey = normalizeVanSlotKey(ord?.appointment?.slotLabel || '');
        return bDate === resolvedBookingDate && slotKey === targetKey;
      });
      if (taken) {
        return res.status(409).json({
          success: false,
          message: `The ${displaySlot} slot on ${displayDate} is already booked. Please choose another scheduled time slot.`
        });
      }
    }

    const vendorLogo =
      [
        vendor.photos?.storeFront,
        vendor.photos?.interior,
        vendor.photos?.profilePic,
        vendor.photos?.logo,
        vendor.storeImage
      ].find((u) => typeof u === 'string' && u.trim() && !u.startsWith('/images/')) || '';

    const orderItems =
      multiItems.length > 0
        ? multiItems.map((it) => {
            const lbl = it.breedTier ? `${it.serviceName} (${it.breedTier})` : it.serviceName;
            return {
              title: `🚐 Mobile Pet Van: ${lbl}`,
              name: `🚐 Mobile Pet Van: ${lbl}`,
              price: Number(it.price) || 0,
              quantity: 1,
              type: 'service',
              serviceMode: 'Mobile Pet Van',
              vendorId: vendor._id.toString(),
              vendorName: vendor.storeName,
              image: vendorLogo
            };
          })
        : [
            {
              title: `🚐 Mobile Pet Van: ${breedTier ? `${serviceName} (${breedTier})` : serviceName}`,
              name: `🚐 Mobile Pet Van: ${breedTier ? `${serviceName} (${breedTier})` : serviceName}`,
              price: Number(price) || 0,
              quantity: 1,
              type: 'service',
              serviceMode: 'Mobile Pet Van',
              vendorId: vendor._id.toString(),
              vendorName: vendor.storeName,
              image: vendorLogo
            }
          ];

    const amount = orderItems.reduce((sum, it) => sum + (Number(it.price) || 0), 0);
    const requestedWalletUsed = Math.min(amount, Math.max(0, Number(req.body?.walletUsed) || 0));
    let updatedCustomerWallet = null;
    if (requestedWalletUsed > 0) {
      const debitedUser = await User.findOneAndUpdate(
        { _id: req.user._id, walletBalance: { $gte: requestedWalletUsed } },
        { $inc: { walletBalance: -requestedWalletUsed } },
        { new: true }
      );
      if (!debitedUser) {
        return res.status(400).json({ success: false, message: 'Insufficient wallet balance for this booking.' });
      }
      updatedCustomerWallet = Number(debitedUser.walletBalance || 0);
    }

    const remainingAfterWallet = Math.max(0, amount - requestedWalletUsed);
    const vanCommissionRate = Number(vendor.commissionRate ?? 15);
    const vanPlatformCommission = Math.round((amount * vanCommissionRate) / 100);
    const vanVendorNet = Math.max(0, amount - vanPlatformCommission);
    const isPaidViaWallet = requestedWalletUsed > 0 && remainingAfterWallet <= 0;
    const isPaidOnline = isPaidViaWallet || (Boolean(razorpayPaymentId) && paymentMethod !== 'COD');
    const deliveryOtp = await getOrAssignUserDeliveryOtp({
      userId: req.user?._id,
      email: req.user?.email || '',
    });

    const order = await Order.create({
      orderId: `VAN-${Date.now().toString().slice(-6)}`,
      deliveryOtp,
      user: req.user._id,
      customerName: req.user.name || 'Pet Parent',
      customerEmail: req.user.email || '',
      customerPhone: req.user.phone || '+91 98450 11223',
      vendor: vendor._id,
      vendorName: vendor.storeName,
      items: orderItems,
      pricing: {
        subtotal: amount,
        deliveryFee: 0,
        walletUsed: requestedWalletUsed,
        onlinePaidAmount: remainingAfterWallet,
        total: amount
      },
      settlement: {
        vendorGrossAmount: amount,
        platformCommission: vanPlatformCommission,
        vendorNetAmount: vanVendorNet,
        commissionRate: vanCommissionRate,
        riderPayoutAmount: 0,
        riderTipAmount: 0,
        riderPayoutRate: 0.6
      },
      payment: {
        method: isPaidViaWallet ? 'WALLET' : isPaidOnline ? 'RAZORPAY_ONLINE' : 'COD',
        status: isPaidOnline ? 'paid' : 'pending',
        razorpayOrderId: razorpayOrderId || '',
        razorpayPaymentId: razorpayPaymentId || '',
        razorpaySignature: razorpaySignature || ''
      },
      status: 'confirmed',
      shippingAddress: {
        street: address || req.user.address || 'Doorstep Location',
        city: req.user.city || req.body.city || vendor.location?.city || 'Hyderabad',
        pincode: String(
          req.body.pincode ||
          req.user.pincode ||
          (/\b(\d{6})\b/.exec(String(address || ''))?.[1]) ||
          vendor.location?.pincode ||
          '500001'
        ).trim(),
        lat: Number(lat) || req.user.lat || null,
        lng: Number(lng) || req.user.lng || null
      },
      appointment: {
        mode: 'home_service',
        scheduledSlot: `${displayDate} • ${displaySlot}`,
        bookingDate: resolvedBookingDate,
        slotLabel: displaySlot,
        serviceCategory: 'Mobile Pet Van',
        serviceName: orderItems.map((i) => i.name).join(', '),
        notes: `Mobile Pet Van Booking | Date: ${displayDate} | Slot: ${displaySlot}${petName ? ` | Pet: ${petName}` : ''}`
      }
    });

    if (requestedWalletUsed > 0 && req.user?._id) {
      await WalletTransaction.create({
        ownerRole: 'customer',
        user: req.user._id,
        order: order._id,
        orderCode: order.orderId,
        type: 'debit',
        amount: requestedWalletUsed,
        category: 'checkout_debit',
        title: `Paid via Wallet - ${order.orderId}`,
        description: `Used ₹${requestedWalletUsed} wallet balance for Mobile Pet Van booking`,
      }).catch(() => {});
    }

    const io = req.app.get('io');
    dispatchNotification({
      io,
      recipientUserId: req.user?._id || order.user || null,
      recipientEmail: order.customerEmail || req.user?.email || '',
      recipientRole: 'customer',
      vendorId: vendor._id,
      orderId: order._id,
      orderCode: order.orderId,
      title: 'Order Confirmed',
      body: `Your Mobile Pet Van booking ${order.orderId} for ${displayDate} (${displaySlot}) is confirmed.`,
      type: 'order_confirmed'
    }).catch(() => {});

    dispatchNotification({
      io,
      recipientRole: 'vendor',
      vendorId: vendor._id,
      orderId: order._id,
      orderCode: order.orderId,
      title: 'New Order Received',
      body: `New Mobile Pet Van booking ${order.orderId} scheduled for ${displayDate} (${displaySlot}) from ${order.customerName || 'Pet Parent'} (₹${amount}).`,
      type: 'new_order'
    }).catch(() => {});

    res.status(201).json({
      success: true,
      message: 'Mobile Pet Van booked! Track your assigned captain live on the map.',
      order,
      ...(updatedCustomerWallet !== null ? { walletBalance: updatedCustomerWallet } : {})
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
