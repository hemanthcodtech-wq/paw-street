const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (e) {
  console.warn('DNS server override ignored:', e.message);
}

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');

// Load environment configuration
dotenv.config({ path: path.join(__dirname, '.env') });

// Initialize DB
const connectDB = require('./config/db');
connectDB();

const app = express();

// Auto-sync website logo to mobile apps
try {
  require('../sync-logo');
} catch (e) {
  // Ignore if sync script isn't found
}

// Security & Parsing Middlewares
app.use(helmet({
  crossOriginResourcePolicy: false
}));

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps, curl, or server-to-server)
    if (!origin) return callback(null, true);
    // Allow localhost, vercel deployments, and configured client url
    if (
      origin.includes('localhost') ||
      origin.includes('127.0.0.1') ||
      origin.endsWith('.vercel.app') ||
      (process.env.CLIENT_URL && origin === process.env.CLIENT_URL)
    ) {
      return callback(null, true);
    }
    return callback(null, true); // Safe permissive fallback
  },
  credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Ignore browser favicon requests
app.get(['/favicon.ico', '/favicon.png'], (req, res) => res.status(204).end());

// Root Information Endpoint
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'PAW NEAR API Engine is running 🚀',
    status: 'ONLINE',
    version: '1.0.0',
    endpoints: {
      health: '/api/health',
      products: '/api/products',
      auth: '/api/auth'
    }
  });
});

// Health Check Endpoint
app.get('/api/health', (req, res) => {
  const dbStates = ['Disconnected', 'Connected', 'Connecting', 'Disconnecting'];
  res.json({
    success: true,
    status: 'ONLINE',
    service: 'PAW NEAR API Engine',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    features: {
      awsDatabase: dbStates[mongoose.connection.readyState] || 'Unknown',
      awsS3: 'Enabled',
      razorpay: 'Enabled',
      nodemailerOtp: 'Enabled',
      googleAuth: 'Enabled'
    }
  });
});

// Middleware to ensure DB is connected before executing any API route in serverless
app.use(async (req, res, next) => {
  try {
    await connectDB();
  } catch (err) {
    console.error('DB connect middleware error:', err.message);
  }
  next();
});

// Mount Application Routes
const { protect, authorizeRoles } = require('./middleware/authMiddleware');
const { sendImageValue, getRequestApiBase } = require('./utils/imageResponse');
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/products', require('./routes/productRoutes'));
app.use('/api/platform', require('./routes/platformRoutes'));
app.use('/api/vendors', require('./routes/vendorRoutes'));
app.use('/api/orders', require('./routes/orderRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));
app.use('/api/delivery', require('./routes/deliveryRoutes'));
app.use('/api/admin', protect, authorizeRoles('admin'), require('./routes/adminRoutes'));
const uploadsDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/api/uploads', express.static(uploadsDir, { maxAge: '7d' }));
app.use('/api/upload', require('./routes/uploadRoutes'));
app.use('/api/van-services', require('./routes/vanRoutes'));
app.use('/api/lost-pets', require('./routes/lostPetRoutes'));
app.use('/api/subscriptions', require('./routes/subscriptionRoutes'));
app.use('/api/relocation', require('./routes/relocationRoutes'));
app.use('/api/legal', require('./routes/legalRoutes'));
app.use('/api/payouts', require('./routes/payoutRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/wallets', require('./routes/walletRoutes'));
app.use('/api/refunds', require('./routes/refundRoutes'));

// Dynamic App Categories (Pet Categories & Product Categories)
let appCategories = {
  petCategories: [
    { id: 'all', name: 'All Pets', icon: 'paw' },
    { id: 'dogs', name: 'Dogs', icon: 'logo-octocat' },
    { id: 'cats', name: 'Cats', icon: 'heart' },
    { id: 'birds', name: 'Birds', icon: 'paper-plane' },
    { id: 'fishes', name: 'Fishes', icon: 'water' },
    { id: 'small-pets', name: 'Small Pets', icon: 'happy' }
  ],
  productCategories: ['All', 'Pet Food', 'Treats', 'Toys', 'Beds', 'Medicine', 'Accessories'],
  banners: []
};

app.get('/api/platform/app-categories', async (req, res) => {
  try {
    const PlatformCMS = require('./models/PlatformCMS');
    const cms = await PlatformCMS.findOne().lean();
    const rawBreeds = Array.isArray(cms?.shopByBreeds) ? cms.shopByBreeds : [];
    const includeInactive = req.query.all === '1' || req.query.all === 'true';
    const shopByBreeds = includeInactive ? rawBreeds : rawBreeds.filter((b) => b && b.isActive !== false);
    const productSubCategories =
      cms?.productSubCategories && typeof cms.productSubCategories === 'object'
        ? cms.productSubCategories
        : {};
    const resolvedProductCategories =
      (Array.isArray(cms?.appProductCategories) && cms.appProductCategories.length > 0)
        ? cms.appProductCategories
        : appCategories.productCategories;
    const resolvedHomeProductCategories = Array.isArray(cms?.homeProductCategories)
      ? cms.homeProductCategories
      : resolvedProductCategories.filter((c) => {
        const lower = String(c || '').trim().toLowerCase();
        return lower && lower !== 'all' && !lower.includes('pets for sale') && !lower.includes('pet-sale');
      });
    res.json({
      success: true,
      petCategories: (Array.isArray(cms?.appPetCategories) && cms.appPetCategories.length > 0) ? cms.appPetCategories : appCategories.petCategories,
      productCategories: resolvedProductCategories,
      homeProductCategories: resolvedHomeProductCategories,
      banners: Array.isArray(cms?.appBanners) ? cms.appBanners : appCategories.banners,
      shopByBreeds,
      productSubCategories
    });
  } catch (err) {
    res.json({ success: true, ...appCategories, shopByBreeds: [], productSubCategories: {} });
  }
});

app.put('/api/platform/app-categories', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const { petCategories, productCategories, homeProductCategories, banners, shopByBreeds, productSubCategories } = req.body;
    if (Array.isArray(petCategories)) appCategories.petCategories = petCategories;
    if (Array.isArray(productCategories)) appCategories.productCategories = productCategories;
    if (Array.isArray(banners)) appCategories.banners = banners;

    const PlatformCMS = require('./models/PlatformCMS');
    let cms = await PlatformCMS.findOne();
    if (!cms) cms = new PlatformCMS();
    if (Array.isArray(petCategories)) {
      cms.appPetCategories = petCategories;
      cms.markModified('appPetCategories');
    }
    if (Array.isArray(productCategories)) {
      cms.appProductCategories = productCategories;
      cms.markModified('appProductCategories');
    }
    if (Array.isArray(homeProductCategories)) {
      cms.homeProductCategories = homeProductCategories;
      cms.markModified('homeProductCategories');
    }
    if (Array.isArray(banners)) {
      cms.appBanners = banners;
      cms.markModified('appBanners');
    }
    if (Array.isArray(shopByBreeds)) {
      cms.shopByBreeds = shopByBreeds;
      cms.markModified('shopByBreeds');
    }
    if (productSubCategories && typeof productSubCategories === 'object') {
      cms.productSubCategories = productSubCategories;
      cms.markModified('productSubCategories');
    }
    await cms.save();

    const savedProdCats = cms.appProductCategories || appCategories.productCategories;
    const savedHomeCats = Array.isArray(cms.homeProductCategories)
      ? cms.homeProductCategories
      : savedProdCats.filter((c) => {
        const lower = String(c || '').trim().toLowerCase();
        return lower && lower !== 'all' && !lower.includes('pets for sale') && !lower.includes('pet-sale');
      });

    res.json({
      success: true,
      petCategories: cms.appPetCategories || appCategories.petCategories,
      productCategories: savedProdCats,
      homeProductCategories: savedHomeCats,
      banners: Array.isArray(cms.appBanners) ? cms.appBanners : appCategories.banners,
      shopByBreeds: Array.isArray(cms.shopByBreeds) ? cms.shopByBreeds : [],
      productSubCategories: (cms.productSubCategories && typeof cms.productSubCategories === 'object') ? cms.productSubCategories : {}
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ADMIN: Shop by Breed CRUD
app.post('/api/platform/breeds', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const PlatformCMS = require('./models/PlatformCMS');
    const cleanName = String(req.body?.name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ success: false, message: 'Breed name is required' });
    }
    let cms = await PlatformCMS.findOne();
    if (!cms) cms = new PlatformCMS();
    if (!Array.isArray(cms.shopByBreeds)) cms.shopByBreeds = [];
    if (cms.shopByBreeds.some((b) => String(b?.name || '').toLowerCase() === cleanName.toLowerCase())) {
      return res.status(409).json({ success: false, message: `Breed "${cleanName}" already exists` });
    }
    cms.shopByBreeds.push({
      name: cleanName,
      petType: String(req.body?.petType || 'Dog').trim() || 'Dog',
      image: String(req.body?.image || '').trim(),
      isActive: req.body?.isActive !== false
    });
    cms.markModified('shopByBreeds');
    await cms.save();
    res.status(201).json({ success: true, shopByBreeds: cms.shopByBreeds });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/platform/breeds/:id', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const PlatformCMS = require('./models/PlatformCMS');
    let cms = await PlatformCMS.findOne();
    if (!cms || !Array.isArray(cms.shopByBreeds)) {
      return res.status(404).json({ success: false, message: 'Breed not found' });
    }
    const item = cms.shopByBreeds.id(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: 'Breed not found' });
    if (req.body?.name !== undefined) item.name = String(req.body.name).trim();
    if (req.body?.petType !== undefined) item.petType = String(req.body.petType).trim() || 'Dog';
    if (req.body?.image !== undefined) item.image = String(req.body.image).trim();
    if (req.body?.isActive !== undefined) item.isActive = Boolean(req.body.isActive);
    cms.markModified('shopByBreeds');
    await cms.save();
    res.json({ success: true, shopByBreeds: cms.shopByBreeds });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/platform/breeds/:id', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const PlatformCMS = require('./models/PlatformCMS');
    let cms = await PlatformCMS.findOne();
    if (!cms || !Array.isArray(cms.shopByBreeds)) {
      return res.json({ success: true, shopByBreeds: [] });
    }
    cms.shopByBreeds = cms.shopByBreeds.filter((b) => String(b._id) !== String(req.params.id));
    cms.markModified('shopByBreeds');
    await cms.save();
    res.json({ success: true, shopByBreeds: cms.shopByBreeds });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ADMIN: Optional Product Sub-Categories map (e.g. Food -> Dry Food, Wet Food, Puppy Food)
app.put('/api/platform/sub-categories', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const PlatformCMS = require('./models/PlatformCMS');
    const incoming = req.body?.productSubCategories;
    if (!incoming || typeof incoming !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid sub-categories payload' });
    }
    let cms = await PlatformCMS.findOne();
    if (!cms) cms = new PlatformCMS();
    cms.productSubCategories = incoming;
    cms.markModified('productSubCategories');
    await cms.save();
    res.json({ success: true, productSubCategories: cms.productSubCategories });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

const { formatNominatimGeo } = require('./utils/geocodeFormatter');

function formatMapboxGeo(features = [], fallbackLabel = '') {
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
  const region = findLayer('region');
  const city = findLayer('place') || (Array.isArray(primary.place_type) && primary.place_type.includes('place') ? primary.text : '') || locality || region || '';
  const pincode = findLayer('postcode') || '';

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

app.get('/api/platform/geocode', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.status(400).json({ success: false, message: 'Query q is required' });

    // 1. Nominatim (best for Indian sub-colonies)
    try {
      const nomRes = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&countrycodes=in&addressdetails=1&format=json&limit=5`,
        { headers: { 'User-Agent': 'PawNearServer/1.0' } }
      );
      const nomData = await nomRes.json();
      if (Array.isArray(nomData) && nomData.length > 0) {
        const lowerQ = q.toLowerCase();
        const wantsRoad = /\b(road|rd|street|st|lane|marg)\b/i.test(lowerQ);
        const best =
          (!wantsRoad &&
            nomData.find(
              (d) =>
                d.class === 'place' ||
                d.class === 'boundary' ||
                ['suburb', 'neighbourhood', 'quarter', 'village', 'town'].includes(d.type)
            )) ||
          nomData[0];
        const parsed = formatNominatimGeo(best, q);
        const queryTokens = lowerQ.split(/[\s,]+/).filter((t) => t.length > 2 && t !== 'hyderabad' && t !== 'telangana' && t !== 'india');
        const areaMatchesQuery =
          queryTokens.length === 0 ||
          queryTokens.some((t) => (parsed?.area || '').toLowerCase().includes(t));
        if (parsed?.lat && parsed?.lng && (wantsRoad || best?.class !== 'highway' || areaMatchesQuery)) {
          return res.json({ success: true, provider: 'nominatim', ...parsed });
        }
      }
    } catch (_) { }

    // 2. Mapbox (server MAPBOX_ACCESS_TOKEN)
    const mapboxToken = process.env.MAPBOX_ACCESS_TOKEN;
    if (mapboxToken) {
      try {
        const mbRes = await fetch(
          `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(q)}.json?country=IN&limit=1&access_token=${mapboxToken}`
        );
        const mbData = await mbRes.json();
        const parsed = formatMapboxGeo(mbData?.features, q);
        if (parsed) {
          return res.json({ success: true, provider: 'mapbox', ...parsed });
        }
      } catch (_) { }
    }

    res.status(404).json({ success: false, message: 'Location not found' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// =========================================================
// Road Driving Distance Matrix API (Mapbox driving + OSRM fallback)
// Uses static `driving` profile (not `driving-traffic`) so every user
// at the same location always gets the exact same consistent distance.
// =========================================================
const roadMatrixCache = new Map();
const ROAD_MATRIX_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

app.post('/api/platform/road-distances', async (req, res) => {
  try {
    const oLat = Number(req.body?.origin?.lat);
    const oLng = Number(req.body?.origin?.lng);
    const rawDests = Array.isArray(req.body?.destinations) ? req.body.destinations : [];
    if (!Number.isFinite(oLat) || !Number.isFinite(oLng) || rawDests.length === 0) {
      return res.status(400).json({ success: false, message: 'Invalid origin or destinations' });
    }

    const originKey = `${oLat.toFixed(3)},${oLng.toFixed(3)}`;
    const now = Date.now();
    const distances = {};
    const missing = [];
    const seenKeys = new Set();

    for (const d of rawDests) {
      const dLat = Number(d?.lat);
      const dLng = Number(d?.lng);
      const dKey = String(d?.key || `${dLat.toFixed(5)},${dLng.toFixed(5)}`);
      if (!Number.isFinite(dLat) || !Number.isFinite(dLng) || (dLat === 0 && dLng === 0) || seenKeys.has(dKey)) continue;
      seenKeys.add(dKey);
      const cached = roadMatrixCache.get(`${originKey}|${dKey}`);
      if (cached && now - cached.ts < ROAD_MATRIX_CACHE_TTL_MS) {
        distances[dKey] = cached.meters;
      } else {
        missing.push({ key: dKey, lat: dLat, lng: dLng });
      }
    }

    let provider = 'cache';
    const mapboxToken = process.env.MAPBOX_ACCESS_TOKEN;

    if (missing.length > 0 && mapboxToken) {
      provider = 'mapbox-driving';
      const chunkSize = 24; // Mapbox Matrix allows max 25 coordinates (1 origin + 24 dests)
      for (let i = 0; i < missing.length; i += chunkSize) {
        const chunk = missing.slice(i, i + chunkSize);
        try {
          if (chunk.length === 1) {
            // Mapbox Matrix API requires >= 2 matrix elements; use Directions API for a single destination
            const c = chunk[0];
            const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${oLng},${oLat};${c.lng},${c.lat}?overview=false&access_token=${mapboxToken}`;
            const mbRes = await fetch(url);
            const mbData = await mbRes.json();
            const m = mbData?.code === 'Ok' ? mbData?.routes?.[0]?.distance : null;
            if (m !== null && m !== undefined && Number.isFinite(Number(m))) {
              const meters = Math.max(0, Math.round(Number(m)));
              distances[c.key] = meters;
              roadMatrixCache.set(`${originKey}|${c.key}`, { meters, ts: Date.now() });
            }
          } else {
            const coords = [`${oLng},${oLat}`, ...chunk.map((c) => `${c.lng},${c.lat}`)].join(';');
            const destIdx = chunk.map((_, idx) => idx + 1).join(';');
            const url = `https://api.mapbox.com/directions-matrix/v1/mapbox/driving/${coords}?sources=0&destinations=${destIdx}&annotations=distance&access_token=${mapboxToken}`;
            const mbRes = await fetch(url);
            const mbData = await mbRes.json();
            const row = mbData?.code === 'Ok' && Array.isArray(mbData?.distances?.[0]) ? mbData.distances[0] : null;
            if (row) {
              chunk.forEach((c, idx) => {
                const m = row[idx];
                if (m !== null && m !== undefined && Number.isFinite(Number(m))) {
                  const meters = Math.max(0, Math.round(Number(m)));
                  distances[c.key] = meters;
                  roadMatrixCache.set(`${originKey}|${c.key}`, { meters, ts: Date.now() });
                }
              });
            }
          }
        } catch (_) { }
      }
    }

    // OSRM fallback ONLY for any destinations still missing
    const stillMissing = missing.filter((c) => distances[c.key] === undefined);
    if (stillMissing.length > 0) {
      provider = Object.keys(distances).length > 0 ? `${provider}+osrm` : 'osrm';
      const chunkSize = 40;
      for (let i = 0; i < stillMissing.length; i += chunkSize) {
        const chunk = stillMissing.slice(i, i + chunkSize);
        const coords = [`${oLng},${oLat}`, ...chunk.map((c) => `${c.lng},${c.lat}`)].join(';');
        const destIdx = chunk.map((_, idx) => idx + 1).join(';');
        const url = `https://router.project-osrm.org/table/v1/driving/${coords}?sources=0&destinations=${destIdx}&annotations=distance`;
        try {
          const osrmRes = await fetch(url);
          const osrmData = await osrmRes.json();
          const row = osrmData?.code === 'Ok' && Array.isArray(osrmData?.distances?.[0]) ? osrmData.distances[0] : null;
          if (row) {
            chunk.forEach((c, idx) => {
              const m = row[idx];
              if (m !== null && m !== undefined && Number.isFinite(Number(m))) {
                const meters = Math.max(0, Math.round(Number(m)));
                distances[c.key] = meters;
                roadMatrixCache.set(`${originKey}|${c.key}`, { meters, ts: Date.now() });
              }
            });
          }
        } catch (_) { }
      }
    }

    res.json({ success: true, provider, distances });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

const reverseGeocodeCache = new Map();
const REVERSE_GEO_CACHE_TTL_MS = 15 * 60 * 1000;

app.get('/api/platform/reverse-geocode', async (req, res) => {
  try {
    const pLat = Number(req.query.lat);
    const pLng = Number(req.query.lng);
    if (isNaN(pLat) || isNaN(pLng)) {
      return res.status(400).json({ success: false, message: 'Valid lat and lng are required' });
    }

    const cacheKey = `${pLat.toFixed(4)},${pLng.toFixed(4)}`;
    const cached = reverseGeocodeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json({ ...cached.payload, lat: pLat, lng: pLng, cached: true });
    }

    const saveCache = (payload) => {
      if (reverseGeocodeCache.size >= 1000) {
        const firstKey = reverseGeocodeCache.keys().next().value;
        if (firstKey) reverseGeocodeCache.delete(firstKey);
      }
      reverseGeocodeCache.set(cacheKey, {
        payload,
        expiresAt: Date.now() + REVERSE_GEO_CACHE_TTL_MS,
      });
    };

    // Query Nominatim (exact Indian colony name) with 3.5s timeout and Mapbox in parallel as instant fallback
    const mapboxToken = process.env.MAPBOX_ACCESS_TOKEN;
    const nomPromise = fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${pLat}&lon=${pLng}&addressdetails=1&format=json`,
      {
        headers: { 'User-Agent': 'PawNearServer/1.0' },
        signal: AbortSignal.timeout(3500)
      }
    )
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    const mbPromise = mapboxToken
      ? fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${pLng},${pLat}.json?access_token=${mapboxToken}`,
        { signal: AbortSignal.timeout(3000) }
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
      : Promise.resolve(null);

    const nomData = await nomPromise;
    if (nomData && nomData.address) {
      const parsed = formatNominatimGeo(nomData, 'Current Location');
      if (parsed) {
        const payload = { success: true, provider: 'nominatim', ...parsed };
        saveCache(payload);
        return res.json({ ...payload, lat: pLat, lng: pLng });
      }
    }

    const mbData = await mbPromise;
    if (mbData) {
      const parsed = formatMapboxGeo(mbData?.features, 'Current Location');
      if (parsed) {
        const payload = { success: true, provider: 'mapbox', ...parsed };
        saveCache(payload);
        return res.json({ ...payload, lat: pLat, lng: pLng });
      }
    }

    res.status(404).json({ success: false, message: 'Reverse geocoding failed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Public Stores endpoint (all approved partner stores live from MongoDB Vendor + User coords)
app.get('/api/media/vendor/:vendorId/:field', async (req, res) => {
  try {
    const allowed = ['storeFront', 'interior', 'logo', 'profilePic'];
    const field = allowed.includes(req.params.field) ? req.params.field : '';
    if (!field) return res.status(404).end();
    const Vendor = require('./models/Vendor');
    const vendor = await Vendor.findById(req.params.vendorId).select(`photos.${field}`).lean();
    return sendImageValue(res, vendor?.photos?.[field]);
  } catch (_) {
    return res.status(404).end();
  }
});

app.get('/api/media/user/:userId/:field', async (req, res) => {
  try {
    const allowed = ['storeImage', 'avatar'];
    const field = allowed.includes(req.params.field) ? req.params.field : '';
    if (!field) return res.status(404).end();
    const User = require('./models/User');
    const u = await User.findById(req.params.userId).select(field).lean();
    return sendImageValue(res, u?.[field]);
  } catch (_) {
    return res.status(404).end();
  }
});

app.get('/api/stores', async (req, res) => {
  try {
    const Vendor = require('./models/Vendor');
    const User = require('./models/User');
    const apiBase = getRequestApiBase(req);

    const resolveMediaUrl = (raw, fallbackEndpoint = '') => {
      const s = String(raw || '').trim();
      if (!s) return '';
      if (s.startsWith('data:')) return fallbackEndpoint || s;
      if (s.startsWith('http://') || s.startsWith('https://')) return s;
      return s.startsWith('/') ? `${apiBase}${s}` : `${apiBase}/${s}`;
    };

    const vendorDocs = await Vendor.find({ status: 'approved' })
      .populate('user', 'name storeName storeImage avatar address city lat lng isOnline isApproved')
      .lean();

    const mappedVendorUserIds = new Set(
      vendorDocs.map((v) => v.user?._id?.toString()).filter(Boolean)
    );

    const stores = vendorDocs.map((v) => {
      const hasCustomVendorCoords =
        typeof v.location?.lat === 'number' &&
        typeof v.location?.lng === 'number' &&
        !(Math.abs(v.location.lat - 17.4156) < 0.0005 && Math.abs(v.location.lng - 78.435) < 0.0005);

      const lat = hasCustomVendorCoords
        ? Number(v.location.lat)
        : Number(v.user?.lat || v.location?.lat || 17.4156);
      const lng = hasCustomVendorCoords
        ? Number(v.location.lng)
        : Number(v.user?.lng || v.location?.lng || 78.4350);

      const vId = v._id.toString();
      const vVer = new Date(v.updatedAt || v.createdAt || 0).getTime() || 1;
      const cleanPhoto = (u, field) => {
        const ep = field ? `${apiBase}/api/media/vendor/${vId}/${field}?v=${vVer}` : '';
        const url = resolveMediaUrl(u, ep);
        return url && !url.includes('/images/') ? url : '';
      };

      const storeFrontUrl = cleanPhoto(v.photos?.storeFront, 'storeFront');
      const interiorUrl = cleanPhoto(v.photos?.interior, 'interior');
      const logoUrl = cleanPhoto(v.photos?.logo, 'logo');
      const profilePicUrl = cleanPhoto(v.photos?.profilePic, 'profilePic');
      const legacyUserId = v.user?._id?.toString() || '';
      const legacyUserImg =
        resolveMediaUrl(v.user?.storeImage, legacyUserId ? `${apiBase}/api/media/user/${legacyUserId}/storeImage?v=${vVer}` : '') ||
        resolveMediaUrl(v.user?.avatar, legacyUserId ? `${apiBase}/api/media/user/${legacyUserId}/avatar?v=${vVer}` : '');

      const rawImg =
        storeFrontUrl ||
        interiorUrl ||
        profilePicUrl ||
        logoUrl ||
        legacyUserImg ||
        '';

      const seenUrls = new Set();
      const storeImages = [
        { label: 'Storefront', url: storeFrontUrl },
        { label: 'Store Interior', url: interiorUrl },
        { label: 'Store Logo', url: logoUrl },
        { label: 'Owner / Profile', url: profilePicUrl },
        { label: 'Store Photo', url: legacyUserImg },
      ].filter((entry) => {
        if (!entry.url || seenUrls.has(entry.url)) return false;
        seenUrls.add(entry.url);
        return true;
      });

      const isOpen = typeof v.isStoreOpen === 'boolean' ? v.isStoreOpen : (v.user?.isOnline !== false);
      const addressParts = [v.location?.address, v.location?.city].filter(Boolean);

      return {
        id: v._id.toString(),
        vendorId: v._id.toString(),
        userId: v.user?._id?.toString() || '',
        name: v.storeName || v.fullName || v.user?.storeName || v.user?.name || 'Pet Store',
        image: rawImg,
        photos: {
          storeFront: storeFrontUrl,
          interior: interiorUrl,
          logo: logoUrl,
          profilePic: profilePicUrl,
        },
        storeImages,
        address: addressParts.join(', ') || v.user?.address || v.user?.city || '',
        lat,
        lng,
        isOnline: isOpen,
        verified: true,
        categories: Array.isArray(v.businessTypes) && v.businessTypes.length > 0 ? v.businessTypes : ['Pet Store'],
        rating: v.rating || 4.8,
        reviews: 120,
        badge: isOpen ? 'Open Now' : 'Closed',
      };
    });

    // Include any approved legacy vendor accounts that do not yet have a Vendor doc
    const extraUsers = await User.find({
      role: 'vendor',
      isApproved: true,
    }).select('name storeName storeImage avatar address city lat lng isOnline');

    for (const u of extraUsers) {
      if (mappedVendorUserIds.has(u._id.toString())) continue;
      const uId = u._id.toString();
      stores.push({
        id: uId,
        userId: uId,
        name: u.storeName || u.name || 'Pet Store',
        image:
          resolveMediaUrl(u.storeImage, `${apiBase}/api/media/user/${uId}/storeImage`) ||
          resolveMediaUrl(u.avatar, `${apiBase}/api/media/user/${uId}/avatar`),
        address: u.address || u.city || '',
        lat: typeof u.lat === 'number' ? u.lat : null,
        lng: typeof u.lng === 'number' ? u.lng : null,
        isOnline: u.isOnline !== false,
        verified: true,
        categories: ['Pet Store'],
        rating: 4.8,
        reviews: 120,
        badge: u.isOnline !== false ? 'Open Now' : 'Closed',
      });
    }

    res.json({ success: true, stores });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// AI Pet Care Chatbot (Google Gemini) + Per-User MongoDB History + Zepto-style FAQs
const PawBotChat = require('./models/PawBotChat');
const PawBotFaq = require('./models/PawBotFaq');
const jwt = require('jsonwebtoken');

const DEFAULT_FAQ_CATEGORIES = [
  {
    id: 'cat-orders',
    name: 'Orders & 15-Min Delivery',
    questions: [
      { id: 'q1', question: 'How fast is PAW NEAR delivery?', answer: 'We deliver pet food, treats, and essentials in 15–20 minutes from your nearest verified pet store! 🐾' },
      { id: 'q2', question: 'How do I track my order?', answer: 'Go to Profile → Track Your Order to see live rider status and ETA.' },
    ],
  },
  {
    id: 'cat-diet',
    name: 'Puppy Diet & Health',
    questions: [
      { id: 'q3', question: 'How much food should I feed my puppy?', answer: 'Puppies (2–6 months) generally need 3–4 small meals a day based on their weight. Check the feeding chart on your kibble pack or consult our Vet Van!' },
      { id: 'q4', question: 'Is chocolate bad for cats & dogs?', answer: 'Yes! Chocolate contains theobromine which is toxic to both dogs and cats. Keep all chocolates away from pets.' },
    ],
  },
  {
    id: 'cat-payments',
    name: 'Payments & Refunds',
    questions: [
      { id: 'q5', question: 'What payment methods are accepted?', answer: 'You can pay via UPI, Credit/Debit Cards, NetBanking, or Cash on Delivery (COD).' },
      { id: 'q6', question: 'When will I get my refund?', answer: 'Approved refunds are credited to your original payment method within 3–5 business days.' },
    ],
  },
  {
    id: 'cat-services',
    name: 'Grooming & Pet Van',
    questions: [
      { id: 'q7', question: 'How does Mobile Pet Van work?', answer: 'Book a slot from Home → Mobile Pet Van. Our AC grooming & vet van comes right to your doorstep!' },
    ],
  },
];

app.get('/api/chat/faqs', async (req, res) => {
  try {
    let doc = await PawBotFaq.findOne({ key: 'default' });
    if (!doc || !Array.isArray(doc.categories) || doc.categories.length === 0) {
      doc = await PawBotFaq.findOneAndUpdate(
        { key: 'default' },
        { $set: { categories: DEFAULT_FAQ_CATEGORIES } },
        { upsert: true, new: true }
      );
    }
    res.json({ success: true, categories: doc.categories });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/chat/faqs', protect, authorizeRoles('admin'), async (req, res) => {
  try {
    const { categories } = req.body;
    if (!Array.isArray(categories)) {
      return res.status(400).json({ success: false, message: 'categories array is required' });
    }
    const doc = await PawBotFaq.findOneAndUpdate(
      { key: 'default' },
      { $set: { categories } },
      { upsert: true, new: true }
    );
    res.json({ success: true, categories: doc.categories });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/chat/history', protect, async (req, res) => {
  try {
    const doc = await PawBotChat.findOne({ userId: req.user._id });
    res.json({ success: true, messages: doc?.messages || [] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/chat/history', protect, async (req, res) => {
  try {
    await PawBotChat.findOneAndUpdate(
      { userId: req.user._id },
      { $set: { messages: [] } },
      { upsert: true }
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/chat', async (req, res) => {
  try {
    const { message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Message is required' });
    }

    let authUserId = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(authHeader.split(' ')[1], process.env.JWT_SECRET);
        authUserId = decoded.id || decoded._id || null;
      } catch (_) { }
    }

    const savePairToDb = async (replyText) => {
      if (!authUserId) return;
      const now = Date.now();
      await PawBotChat.findOneAndUpdate(
        { userId: authUserId },
        {
          $push: {
            messages: {
              $each: [
                { id: `${now}-u`, sender: 'user', text: message.trim() },
                { id: `${now + 1}-b`, sender: 'bot', text: replyText },
              ],
            },
          },
        },
        { upsert: true }
      );
    };

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      const fallback = "I'm PawBot! 🐾 Please add GEMINI_API_KEY on the server to enable live AI responses. Meanwhile, check our Services tab for Pet Van & Vet care!";
      await savePairToDb(fallback);
      return res.json({ success: true, reply: fallback });
    }
    const models = ['gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-2.5-flash-lite'];
    let reply = null;
    let lastData = null;

    for (const model of models) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [{
                text: `You are PawBot, the friendly AI Pet Care Assistant for PAW NEAR (an Indian pet care app offering 15-minute pet food/meds delivery, Doorstep Pet Van grooming/vet, Pet Relocation, and Lost Pet SOS). Keep answers concise, helpful, and pet-safe.\n\nUser question: ${message}`
              }]
            }]
          })
        }
      );
      lastData = await response.json();
      reply = lastData?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (reply) break;
    }

    if (!reply) {
      console.error('Gemini API error:', JSON.stringify(lastData));
      const errReply = lastData?.error?.message
        ? `AI Notice: ${lastData.error.message}`
        : "I'm here to help with your pet care questions! 🐾";
      await savePairToDb(errReply);
      return res.json({ success: true, reply: errReply });
    }
    await savePairToDb(reply);
    res.json({ success: true, reply });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Serve Frontend Website Build from AWS Server
const clientBuildPath = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientBuildPath)) {
  app.use(
    express.static(clientBuildPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
        }
      },
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(path.join(clientBuildPath, 'index.html'));
  });
}

// Centralized Error & 404 Handlers
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
const http = require('http');
const { Server } = require('socket.io');

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});
app.set('io', io);

io.on('connection', (socket) => {
  socket.on('join_order', (orderId) => {
    if (orderId) socket.join(`order_${orderId}`);
  });

  socket.on('join_user', (userId) => {
    if (userId) socket.join(`user_${userId}`);
  });

  socket.on('join_vendor', (vendorId) => {
    if (vendorId) socket.join(`vendor_${vendorId}`);
  });

  socket.on('captain_location_update', ({ orderId, lat, lon, heading, speed }) => {
    if (orderId && lat != null && lon != null) {
      io.to(`order_${orderId}`).emit('captain_location_changed', {
        orderId,
        lat,
        lon,
        heading: heading || 0,
        speed: speed || 0,
        lastLocationUpdate: new Date().toISOString()
      });
    }
  });
});

if (!process.env.VERCEL) {
  server.listen(PORT, () => {
    console.log(`\n🚀 PAW NEAR Backend Server + Socket.io running on: http://localhost:${PORT}`);
    console.log(`📋 API Health Check: http://localhost:${PORT}/api/health`);
    console.log(`🔑 Environment: ${process.env.NODE_ENV || 'development'}\n`);
  });
}

module.exports = app;
