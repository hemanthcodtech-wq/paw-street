const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const LostPet = require('../models/LostPet');
const User = require('../models/User');
const { dispatchNotification } = require('../utils/notify');

const attachUserIfPresent = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || 'pawnear_super_secure_jwt_token_secret_key_2026_pawstreet'
      );
      const userId = decoded?.id || decoded?._id || decoded?.userId;
      if (userId && /^[a-f\d]{24}$/i.test(String(userId))) {
        req.user = await User.findById(userId).select('_id phone name');
      }
    }
  } catch (_) {}
  next();
};

const normPhoneDigits = (p) => String(p || '').replace(/\D/g, '').slice(-10);

// Helper: Haversine distance
const haversineKm = (lat1, lon1, lat2, lon2) => {
  if (!lat1 || !lon1 || !lat2 || !lon2) return 999;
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

// Notify all users within 10 km (DB in-app notification + Socket.io + Direct FCM v1 push)
const notifyNearbyUsers = async (alert, io = null) => {
  try {
    const aLat = Number(alert?.lat);
    const aLng = Number(alert?.lng);
    if (!Number.isFinite(aLat) || !Number.isFinite(aLng) || aLat === 0 || aLng === 0) return;

    const users = await User.find({
      $or: [{ role: 'customer' }, { role: 'user' }, { role: { $exists: false } }],
    }).select('_id email phone role lat lng pinnedLocation');

    const reporterPhone = normPhoneDigits(alert.contactPhone);
    const tasks = [];

    for (const u of users) {
      if (alert.reporter && String(u._id) === String(alert.reporter)) continue;
      const uPhone = normPhoneDigits(u.phone);
      if (reporterPhone.length >= 10 && uPhone.length >= 10 && reporterPhone === uPhone) continue;

      const pinLat = Number(u.pinnedLocation?.lat);
      const pinLng = Number(u.pinnedLocation?.lng);
      const uLat = Number.isFinite(pinLat) && pinLat !== 0 ? pinLat : Number(u.lat);
      const uLng = Number.isFinite(pinLng) && pinLng !== 0 ? pinLng : Number(u.lng);
      if (!Number.isFinite(uLat) || !Number.isFinite(uLng) || uLat === 0 || uLng === 0) continue;

      const dist = haversineKm(aLat, aLng, uLat, uLng);
      if (dist <= 10) {
        const title = `🚨 Lost ${alert.petType || 'Pet'} Nearby (${dist} km away)`;
        const body = `${alert.petName || alert.breed || 'Pet'} last seen at ${alert.lastSeenAddress}${alert.rewardAmount ? ` • Reward ₹${alert.rewardAmount}` : ''}`;
        tasks.push(
          dispatchNotification({
            io,
            recipientUserId: u._id,
            recipientEmail: u.email || '',
            recipientRole: 'customer',
            title,
            body,
            type: 'lost_pet_alert',
            channelId: 'lost-pet-alerts',
            extraData: {
              alertId: alert._id.toString(),
              screen: 'LostPet',
            },
          }).catch(() => null)
        );
      }
    }

    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  } catch (err) {
    console.warn('notifyNearbyUsers error:', err.message);
  }
};

// @route   GET /api/lost-pets/mine
// @desc    Get active lost pet alerts reported ONLY by the current user (shown in Report Lost Pet -> Reported List)
router.get('/mine', attachUserIfPresent, async (req, res) => {
  try {
    const rawIds = String(req.query.ids || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[a-f\d]{24}$/i.test(s));
    const userPhone = normPhoneDigits(req.user?.phone || req.query.phone || '');
    const reqUserId = req.user?._id ? String(req.user._id) : '';

    let candidates = [];
    if (reqUserId) {
      const orClauses = [{ reporter: req.user._id }];
      if (rawIds.length > 0) {
        orClauses.push({
          reporter: null,
          _id: { $in: rawIds.map((id) => new mongoose.Types.ObjectId(id)) }
        });
      }
      const docs = await LostPet.find({ status: { $ne: 'reunited' }, $or: orClauses }).sort({ createdAt: -1 });
      candidates = docs;

      if (userPhone.length >= 10) {
        const legacyUnowned = await LostPet.find({ status: { $ne: 'reunited' }, reporter: null }).sort({ createdAt: -1 });
        const seen = new Set(candidates.map((d) => String(d._id)));
        legacyUnowned.forEach((doc) => {
          if (!seen.has(String(doc._id)) && normPhoneDigits(doc.contactPhone) === userPhone) {
            candidates.push(doc);
            seen.add(String(doc._id));
          }
        });
      }

      // Guarantee strict ownership isolation: never return alerts belonging to another reporter
      candidates = candidates.filter((doc) => !doc.reporter || String(doc.reporter) === reqUserId);
    } else if (rawIds.length > 0) {
      candidates = await LostPet.find({
        status: { $ne: 'reunited' },
        reporter: null,
        _id: { $in: rawIds.map((id) => new mongoose.Types.ObjectId(id)) }
      }).sort({ createdAt: -1 });
    }

    res.json({
      success: true,
      count: candidates.length,
      alerts: candidates
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/lost-pets/nearby
// @desc    Get nearby lost pet alerts from OTHER users strictly within 10 km
router.get('/nearby', attachUserIfPresent, async (req, res) => {
  try {
    const userLat = Number(req.query.lat);
    const userLng = Number(req.query.lng);
    const maxRadius = Math.min(10, Math.max(1, Number(req.query.radius) || 10)); // strictly capped at 10 km
    const excludeIdSet = new Set(
      String(req.query.excludeIds || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
    const excludePhone = normPhoneDigits(req.user?.phone || req.query.excludePhone || '');

    const hasValidViewerCoords =
      Number.isFinite(userLat) &&
      Number.isFinite(userLng) &&
      userLat >= -90 &&
      userLat <= 90 &&
      userLng >= -180 &&
      userLng <= 180 &&
      userLat !== 0 &&
      userLng !== 0;

    if (!hasValidViewerCoords) {
      return res.json({
        success: true,
        count: 0,
        radiusKm: maxRadius,
        requiresLocation: true,
        alerts: []
      });
    }

    const pets = await LostPet.find({ status: { $ne: 'reunited' } }).sort({ createdAt: -1 });

    const enriched = pets
      .filter((p) => {
        if (excludeIdSet.has(String(p._id))) return false;
        if (req.user?._id && p.reporter && String(p.reporter) === String(req.user._id)) return false;
        if (excludePhone && normPhoneDigits(p.contactPhone) === excludePhone) return false;
        return true;
      })
      .map((p) => {
        const pLat = Number(p.lat);
        const pLng = Number(p.lng);
        const validAlertCoords = Number.isFinite(pLat) && Number.isFinite(pLng) && pLat !== 0 && pLng !== 0;
        const dist = validAlertCoords ? haversineKm(userLat, userLng, pLat, pLng) : 9999;
        return {
          ...p.toObject(),
          distanceKm: dist,
          distanceText: `${dist} km away`
        };
      })
      .filter((p) => p.distanceKm <= maxRadius)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    res.json({
      success: true,
      count: enriched.length,
      radiusKm: maxRadius,
      alerts: enriched
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/lost-pets/report
// @desc    Upload / report a lost pet
router.post('/report', attachUserIfPresent, async (req, res) => {
  try {
    const {
      petName,
      petType,
      breed,
      color,
      gender,
      photos,
      lastSeenAddress,
      lastSeenCity,
      lat,
      lng,
      lastSeenDate,
      hasCollar,
      collarDetails,
      isMicrochipped,
      rewardAmount,
      contactName,
      contactPhone,
      secondaryPhone,
      specialMarksOrNotes
    } = req.body;

    const resolvedAddress = lastSeenAddress || req.body.location || '';
    const resolvedNotes = specialMarksOrNotes || req.body.description || '';
    const resolvedPhotos =
      Array.isArray(photos) && photos.length > 0
        ? photos
        : req.body.image
          ? [req.body.image]
          : [];
    const resolvedPetName = petName || breed || petType || 'Lost Pet';

    if (!resolvedAddress) {
      return res.status(400).json({
        success: false,
        message: 'Please provide the Last Seen Location.'
      });
    }

    const newAlert = await LostPet.create({
      reporter: req.user?._id || null,
      petName: resolvedPetName,
      petType: String(petType || 'Dog').trim() || 'Dog',
      breed: String(breed || '').trim(),
      color: String(color || '').trim(),
      gender: String(gender || '').trim(),
      photos: resolvedPhotos,
      lastSeenAddress: resolvedAddress,
      lastSeenCity: lastSeenCity || 'Hyderabad',
      lat: Number(lat) || 17.4156,
      lng: Number(lng) || 78.4350,
      lastSeenDate: lastSeenDate || 'Just Now',
      hasCollar: hasCollar !== false,
      collarDetails: collarDetails || '',
      isMicrochipped: !!isMicrochipped,
      rewardAmount: Number(rewardAmount || req.body.rewardPrice) || 0,
      contactName: contactName || 'Pet Parent',
      contactPhone: contactPhone || 'Not provided',
      secondaryPhone: secondaryPhone || '',
      specialMarksOrNotes: resolvedNotes,
      status: 'lost'
    });

    notifyNearbyUsers(newAlert, req.app.get('io')).catch(() => {});

    res.status(201).json({
      success: true,
      message: '🚨 SOS Alert Broadcasted! Pet owners and delivery captains in this radius have been alerted.',
      alert: newAlert
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/lost-pets/:id/sight
// @desc    Report pet sighting by community member / delivery captain
router.post('/:id/sight', async (req, res) => {
  try {
    const { reporterName, reporterPhone, locationNote, photo } = req.body;
    const pet = await LostPet.findById(req.params.id);

    if (!pet) {
      return res.status(404).json({ success: false, message: 'Pet alert not found' });
    }

    pet.sightings.push({
      reporterName: reporterName || 'Community Member',
      reporterPhone: reporterPhone || '',
      locationNote: locationNote || 'Spotted nearby',
      photo: photo || '',
      spottedAt: new Date()
    });
    pet.status = 'spotted';

    await pet.save();

    res.json({
      success: true,
      message: 'Sighting reported! Thank you for helping reunite this pet.',
      pet
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PATCH /api/lost-pets/:id/reunite
// @desc    Mark pet as safely reunited
router.patch('/:id/reunite', async (req, res) => {
  try {
    const pet = await LostPet.findById(req.params.id);
    if (!pet) {
      return res.status(404).json({ success: false, message: 'Pet alert not found' });
    }

    pet.status = 'reunited';
    await pet.save();

    res.json({
      success: true,
      message: '🎉 Fantastic news! Pet marked as Reunited with family.',
      pet
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
