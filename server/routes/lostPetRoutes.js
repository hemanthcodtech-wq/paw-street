const express = require('express');
const router = express.Router();
const LostPet = require('../models/LostPet');
const User = require('../models/User');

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

// Send Expo Push Notifications to all users within 10 km
const notifyNearbyUsers = async (alert) => {
  try {
    if (!alert.lat || !alert.lng) return;
    const users = await User.find({ expoPushToken: { $exists: true, $ne: '' } }).select('expoPushToken lat lng pinnedLocation');
    const messages = [];
    for (const u of users) {
      if (!u.expoPushToken || !u.expoPushToken.startsWith('ExponentPushToken')) continue;
      const uLat = Number(u.pinnedLocation?.lat ?? u.lat);
      const uLng = Number(u.pinnedLocation?.lng ?? u.lng);
      if (!Number.isFinite(uLat) || !Number.isFinite(uLng) || uLat === 0 || uLng === 0) continue;
      const dist = haversineKm(alert.lat, alert.lng, uLat, uLng);
      if (dist <= 10) {
        messages.push({
          to: u.expoPushToken,
          sound: 'default',
          title: `🚨 Lost ${alert.petType || 'Pet'} Nearby (${dist} km away)`,
          body: `${alert.petName || alert.breed || 'Pet'} last seen at ${alert.lastSeenAddress}${alert.rewardAmount ? ` • Reward ₹${alert.rewardAmount}` : ''}`,
          data: { type: 'lost_pet_alert', alertId: alert._id.toString(), screen: 'LostPet' }
        });
      }
    }
    if (messages.length > 0 && typeof fetch === 'function') {
      await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(messages)
      }).catch(() => {});
    }
  } catch (_) {}
};

// @route   GET /api/lost-pets/nearby
// @desc    Get nearby lost pet alerts strictly within 10 km (zero hardcoded seeds)
router.get('/nearby', async (req, res) => {
  try {
    const userLat = Number(req.query.lat);
    const userLng = Number(req.query.lng);
    const maxRadius = Math.min(10, Math.max(1, Number(req.query.radius) || 10)); // strictly capped at 10 km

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
router.post('/report', async (req, res) => {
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

    notifyNearbyUsers(newAlert);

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
