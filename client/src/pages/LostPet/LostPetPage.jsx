import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  Plus,
  MapPin,
  LocateFixed,
  Phone,
  Upload,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Trash2,
  ShieldAlert
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLocationContext } from '../../context/LocationContext';
import { api } from '../../services/api';

const getStoredIdsKey = (uid) => (uid ? `paw_my_lost_pet_ids_${uid}` : 'paw_my_lost_pet_ids_guest');

function readStoredMyIds(uid) {
  try {
    const raw = localStorage.getItem(getStoredIdsKey(uid));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getWebToken() {
  return localStorage.getItem('paw_token') || localStorage.getItem('token') || '';
}

export default function LostPetPage() {
  const { user } = useAuth();
  const token = getWebToken();
  const currentUserId = String(user?._id || user?.id || '');
  const storageKey = getStoredIdsKey(currentUserId);
  const { selectedLocation } = useLocationContext();

  const [mode, setMode] = useState('browse');
  const [alerts, setAlerts] = useState([]);
  const [myAlerts, setMyAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userCoords, setUserCoords] = useState({
    lat: selectedLocation?.lat || null,
    lng: selectedLocation?.lng || null
  });

  const [petImage, setPetImage] = useState('');
  const [petType, setPetType] = useState('');
  const [breed, setBreed] = useState('');
  const [rewardPrice, setRewardPrice] = useState('');
  const [lastSeenAddress, setLastSeenAddress] = useState('');
  const [mapsLink, setMapsLink] = useState('');
  const [pinningLink, setPinningLink] = useState(false);
  const [lostCoords, setLostCoords] = useState({ lat: null, lng: null });
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [description, setDescription] = useState('');
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [myAlertIds, setMyAlertIds] = useState(() => readStoredMyIds(currentUserId));

  useEffect(() => {
    setMyAlertIds(readStoredMyIds(currentUserId));
  }, [currentUserId]);

  useEffect(() => {
    if (user?.phone && !contactPhone) {
      setContactPhone(user.phone);
    }
  }, [user?.phone]);

  useEffect(() => {
    if (selectedLocation?.lat && selectedLocation?.lng) {
      setUserCoords({ lat: selectedLocation.lat, lng: selectedLocation.lng });
    }
  }, [selectedLocation?.lat, selectedLocation?.lng]);

  const isOwnAlert = useCallback(
    (pet) => {
      if (!pet) return false;
      const id = String(pet._id || pet.id || '');
      const reporterId = pet.reporter && typeof pet.reporter === 'object'
        ? String(pet.reporter._id || pet.reporter.id || '')
        : String(pet.reporter || '');
      if (currentUserId && reporterId) {
        return reporterId === currentUserId;
      }
      if (id && myAlertIds.includes(id)) return true;
      const uPhone = String(user?.phone || '').replace(/\D/g, '').slice(-10);
      const pPhone = String(pet.contactPhone || '').replace(/\D/g, '').slice(-10);
      if (uPhone.length >= 10 && pPhone.length >= 10 && uPhone === pPhone) return true;
      return false;
    },
    [myAlertIds, currentUserId, user?.phone]
  );

  const fetchMyAlerts = useCallback(
    async (idsOverride) => {
      try {
        const liveToken = getWebToken() || token;
        const ids = Array.isArray(idsOverride) ? idsOverride : myAlertIds;
        const params = new URLSearchParams();
        if (ids.length > 0) params.set('ids', ids.join(','));
        if (user?.phone) params.set('phone', user.phone);
        const qs = params.toString() ? `?${params.toString()}` : '';
        const res = await fetch(`${api.getBaseUrl()}/lost-pets/mine${qs}`, {
          headers: liveToken ? { Authorization: `Bearer ${liveToken}` } : {}
        });
        const data = await res.json();
        const rawMine = data?.success && Array.isArray(data.alerts) ? data.alerts : [];
        const strictlyMine = currentUserId
          ? rawMine.filter((p) => {
              const rId = p.reporter && typeof p.reporter === 'object'
                ? String(p.reporter._id || p.reporter.id || '')
                : String(p.reporter || '');
              return !rId || rId === currentUserId;
            })
          : rawMine;
        setMyAlerts(strictlyMine);
      } catch {
        // ignore network hiccup
      }
    },
    [myAlertIds, token, currentUserId, user?.phone]
  );

  const fetchNearbyAlerts = useCallback(
    async (latOverride, lngOverride) => {
      setLoading(true);
      try {
        let lat = latOverride ?? selectedLocation?.lat ?? userCoords.lat;
        let lng = lngOverride ?? selectedLocation?.lng ?? userCoords.lng;

        if ((!lat || !lng) && navigator.geolocation) {
          const pos = await new Promise((resolve) => {
            navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { timeout: 5000 });
          });
          if (pos?.coords) {
            lat = pos.coords.latitude;
            lng = pos.coords.longitude;
            setUserCoords({ lat, lng });
          }
        }

        if (!lat || !lng) {
          setAlerts([]);
          return;
        }

        const params = new URLSearchParams({
          lat: String(lat),
          lng: String(lng),
          radius: '10'
        });
        if (myAlertIds.length > 0) params.set('excludeIds', myAlertIds.join(','));
        if (user?.phone) params.set('excludePhone', user.phone);

        const res = await fetch(`${api.getBaseUrl()}/lost-pets/nearby?${params.toString()}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const data = await res.json();
        const rawList = data?.success && Array.isArray(data.alerts) ? data.alerts : [];
        setAlerts(rawList.filter((p) => !isOwnAlert(p)));
      } catch {
        setAlerts([]);
      } finally {
        setLoading(false);
      }
    },
    [selectedLocation?.lat, selectedLocation?.lng, userCoords.lat, userCoords.lng, myAlertIds, user?.phone, token, isOwnAlert]
  );

  useEffect(() => {
    fetchNearbyAlerts();
    fetchMyAlerts();
  }, [fetchNearbyAlerts, fetchMyAlerts]);

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPetImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          setLostCoords({ lat, lng });
          const fallbackLink = `https://www.google.com/maps?q=${lat},${lng}`;
          setMapsLink(fallbackLink);
          try {
            const rev = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&addressdetails=1`
            ).then((r) => r.json());
            const a = rev?.address || {};
            const parts = [
              a.house_number,
              a.road,
              a.neighbourhood || a.suburb || a.residential || a.quarter,
              a.city || a.town || a.village,
              a.state,
              a.postcode
            ].filter(Boolean);
            setLastSeenAddress(parts.length > 0 ? parts.join(', ') : rev?.display_name || `${lat}, ${lng}`);
          } catch {
            setLastSeenAddress(`${lat}, ${lng}`);
          }
        } finally {
          setLocating(false);
        }
      },
      () => {
        alert('Please allow location access to auto-fill current address.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handlePinMapsLink = async () => {
    const trimmed = mapsLink.trim();
    if (!trimmed) return;
    setPinningLink(true);
    try {
      const data = await api.request('/auth/resolve-maps-link', {
        method: 'POST',
        body: JSON.stringify({ url: trimmed })
      });
      if (!data?.success || !data.lat || !data.lng) {
        alert(data?.message || 'Could not extract location from this Google Maps link.');
        return;
      }
      const pLat = Number(Number(data.lat).toFixed(6));
      const pLng = Number(Number(data.lng).toFixed(6));
      setLostCoords({ lat: pLat, lng: pLng });
      if (data.formattedAddress) {
        setLastSeenAddress(data.formattedAddress);
      } else {
        setLastSeenAddress(`${pLat}, ${pLng}`);
      }
    } catch (err) {
      alert(err.message || 'Could not resolve Google Maps link.');
    } finally {
      setPinningLink(false);
    }
  };

  const handleMarkFound = async (pet) => {
    if (!window.confirm('Mark this pet as found and remove the alert for all nearby users?')) return;
    const id = pet._id || pet.id;
    try {
      const liveToken = getWebToken() || token;
      const res = await fetch(`${api.getBaseUrl()}/lost-pets/${id}/reunite`, {
        method: 'PATCH',
        headers: liveToken ? { Authorization: `Bearer ${liveToken}` } : {}
      });
      const data = await res.json();
      if (data?.success) {
        setAlerts((prev) => prev.filter((a) => String(a._id || a.id) !== String(id)));
        setMyAlerts((prev) => prev.filter((a) => String(a._id || a.id) !== String(id)));
        const nextIds = myAlertIds.filter((x) => x !== String(id));
        setMyAlertIds(nextIds);
        localStorage.setItem(storageKey, JSON.stringify(nextIds));
        setStatusMessage('🎉 Alert closed! Pet marked as found.');
      } else {
        alert(data?.message || 'Could not close alert.');
      }
    } catch {
      alert('Network error while closing alert.');
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!petType.trim()) {
      alert('Please enter Pet Type (e.g. Dog, Cat).');
      return;
    }
    if (!lastSeenAddress.trim() || !contactPhone.trim()) {
      alert('Please enter Lost Location and Contact Phone.');
      return;
    }

    setSubmitting(true);
    setStatusMessage('');
    try {
      const lat = lostCoords.lat || userCoords.lat || selectedLocation?.lat || 17.4156;
      const lng = lostCoords.lng || userCoords.lng || selectedLocation?.lng || 78.435;
      const cleanType = petType.trim();

      const res = await fetch(`${api.getBaseUrl()}/lost-pets/report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          petName: breed.trim() ? `${breed.trim()} (${cleanType})` : `Lost ${cleanType}`,
          petType: cleanType,
          breed: breed.trim(),
          rewardAmount: Number(rewardPrice) || 0,
          lastSeenAddress: lastSeenAddress.trim(),
          lat,
          lng,
          contactName: user?.name || 'Pet Parent',
          contactPhone: contactPhone.trim(),
          specialMarksOrNotes: description.trim(),
          photos: petImage ? [petImage] : []
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        alert(data?.message || 'Could not submit alert.');
        return;
      }

      const createdId = data?.alert?._id || data?.pet?._id;
      let nextIds = myAlertIds;
      if (createdId) {
        nextIds = [...new Set([...myAlertIds, String(createdId)])];
        setMyAlertIds(nextIds);
        localStorage.setItem(storageKey, JSON.stringify(nextIds));
      }

      setPetImage('');
      setPetType('');
      setBreed('');
      setRewardPrice('');
      setLastSeenAddress('');
      setMapsLink('');
      setLostCoords({ lat: null, lng: null });
      setDescription('');
      await Promise.all([fetchNearbyAlerts(), fetchMyAlerts(nextIds)]);
      setStatusMessage('🚨 Alert broadcasted to nearby users within 10 km! Listed under Your Reported List.');
    } catch (err) {
      alert(err.message || 'Could not submit alert.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto pb-12 space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0F172A] via-[#18242B] to-[#023047] text-white rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 bg-amber-400/20 text-amber-300 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Live Community SOS • 10 km Radius</span>
          </div>
          <h1 className="font-heading font-black text-2xl sm:text-3xl">🚨 Lost Pet Alert</h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
            View active lost pet alerts strictly within 10 km of your location or broadcast an instant community SOS.
          </p>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="flex items-center bg-white/10 p-1.5 rounded-2xl gap-1.5 self-start md:self-center">
          <button
            type="button"
            onClick={() => setMode('browse')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
              mode === 'browse' ? 'bg-[#FFB703] text-slate-950 shadow-xs' : 'text-white hover:bg-white/10'
            }`}
          >
            Lost Near You ({alerts.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('report')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1 ${
              mode === 'report' ? 'bg-[#FFB703] text-slate-950 shadow-xs' : 'text-white hover:bg-white/10'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Report Lost Pet</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 rounded-2xl text-xs font-bold flex items-center justify-between">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage('')} className="underline text-[11px]">Dismiss</button>
        </div>
      )}

      {mode === 'browse' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Showing live alerts strictly within 10 km of{' '}
              <span className="font-bold text-slate-800">{selectedLocation?.shortDisplay || 'your current location'}</span>
            </p>
            <button
              type="button"
              onClick={() => fetchNearbyAlerts()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:border-amber-400"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white rounded-2xl border border-slate-200 p-4 animate-pulse space-y-3">
                  <div className="h-44 bg-slate-100 rounded-xl" />
                  <div className="h-4 bg-slate-100 rounded w-2/3" />
                  <div className="h-3 bg-slate-100 rounded w-full" />
                </div>
              ))}
            </div>
          ) : alerts.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="font-heading font-black text-slate-900 text-lg">No Active Lost Pet Alerts Within 10 km</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                There are currently no active community SOS alerts within 10 km of your selected location.
              </p>
              <button
                type="button"
                onClick={() => setMode('report')}
                className="px-5 py-2.5 rounded-xl bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Report a Lost Pet</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {alerts.map((pet) => {
                const img = pet.photos?.[0] || pet.image;
                const mapUrl = pet.lat && pet.lng ? `https://www.google.com/maps?q=${pet.lat},${pet.lng}` : null;
                return (
                  <div
                    key={pet._id || pet.id}
                    className="bg-white rounded-3xl border border-amber-200/90 shadow-xs overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow"
                  >
                    <div>
                      <div className="relative h-52 bg-slate-100">
                        {img ? (
                          <img src={img} alt={pet.petName || 'Lost Pet'} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs font-bold">
                            No Photo Provided
                          </div>
                        )}
                        <span className="absolute top-3 left-3 bg-[#023047] text-amber-300 text-[10px] font-black px-2.5 py-1 rounded-full shadow-xs">
                          🚨 LOST {String(pet.petType || 'PET').toUpperCase()}
                        </span>
                        {pet.distanceKm != null && (
                          <span className="absolute top-3 right-3 bg-slate-900/80 text-white text-[10px] font-bold px-2.5 py-1 rounded-full">
                            {pet.distanceKm} km away
                          </span>
                        )}
                      </div>

                      <div className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-heading font-black text-slate-900 text-base">
                            {pet.breed ? `${pet.breed} (${pet.petType})` : pet.petName || pet.petType}
                          </h3>
                          {Number(pet.rewardAmount) > 0 && (
                            <span className="shrink-0 bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black px-2 py-0.5 rounded-lg">
                              Reward ₹{pet.rewardAmount}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-600 flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <span>{pet.lastSeenAddress}</span>
                        </p>

                        {!!pet.specialMarksOrNotes && (
                          <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                            {pet.specialMarksOrNotes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <a
                        href={`tel:${pet.contactPhone}`}
                        className="flex-1 py-2 px-3 rounded-xl bg-[#023047] hover:bg-slate-800 text-white text-xs font-black flex items-center justify-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>{pet.contactPhone}</span>
                      </a>
                      {mapUrl && (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <span>Map</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Report Lost Pet Form */}
          <form
            onSubmit={handleReportSubmit}
            className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4 text-xs"
          >
            <h2 className="font-heading font-black text-slate-900 text-lg">Broadcast Lost Pet Alert (10 km)</h2>

            {/* Photo Upload */}
            <div>
              <label className="block font-bold text-slate-700 mb-1.5">Pet Photo</label>
              <label className="flex items-center justify-center border-2 border-dashed border-slate-200 hover:border-amber-400 rounded-2xl p-4 cursor-pointer bg-slate-50/70 transition-colors">
                {petImage ? (
                  <div className="flex items-center gap-4 w-full">
                    <img src={petImage} alt="Preview" className="w-24 h-24 rounded-xl object-cover border border-slate-200" />
                    <div className="space-y-1">
                      <p className="font-bold text-slate-800">Photo Selected</p>
                      <p className="text-[11px] text-amber-700 font-bold">Click to choose a different photo</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-slate-500 font-bold">
                    <Upload className="w-4 h-4 text-amber-600" />
                    <span>Click to Upload Pet Photo</span>
                  </div>
                )}
                <input type="file" accept="image/*" onChange={handlePhotoSelect} className="hidden" />
              </label>
            </div>

            {/* Manual Pet Type + Breed */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Pet Type *</label>
                <input
                  type="text"
                  required
                  value={petType}
                  onChange={(e) => setPetType(e.target.value)}
                  placeholder="Enter Pet Type (e.g. Dog, Cat, Bird)"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2.5 font-semibold bg-slate-50 focus:bg-white focus:border-amber-400 outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Breed / Pet Name</label>
                <input
                  type="text"
                  value={breed}
                  onChange={(e) => setBreed(e.target.value)}
                  placeholder="e.g. Golden Retriever / Bruno"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2.5 font-semibold bg-slate-50 focus:bg-white focus:border-amber-400 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Reward Price (₹) (Optional)</label>
                <input
                  type="number"
                  min="0"
                  value={rewardPrice}
                  onChange={(e) => setRewardPrice(e.target.value)}
                  placeholder="e.g. 5000"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2.5 font-semibold bg-slate-50 focus:bg-white focus:border-amber-400 outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Contact Phone *</label>
                <input
                  type="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2.5 font-semibold bg-slate-50 focus:bg-white focus:border-amber-400 outline-none"
                />
              </div>
            </div>

            {/* Lost Location + Locate Me + Google Maps Pin */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-700">Lost Location *</label>
                <button
                  type="button"
                  disabled={locating}
                  onClick={handleLocateMe}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px]"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>{locating ? 'Locating...' : 'Locate Me'}</span>
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={mapsLink}
                  onChange={(e) => setMapsLink(e.target.value)}
                  placeholder="Paste Google Maps link (short or long)"
                  className="flex-1 border border-slate-200 rounded-xl px-3 py-2 font-medium bg-slate-50 focus:bg-white outline-none"
                />
                <button
                  type="button"
                  disabled={pinningLink}
                  onClick={handlePinMapsLink}
                  className="px-4 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-black text-xs shrink-0"
                >
                  {pinningLink ? '...' : 'Pin'}
                </button>
              </div>

              <textarea
                rows={2}
                required
                value={lastSeenAddress}
                onChange={(e) => setLastSeenAddress(e.target.value)}
                placeholder="Colony, Plot No, Road, Area, City, Pincode"
                className="w-full border border-slate-200 rounded-xl px-3 py-2 font-semibold bg-slate-50 focus:bg-white focus:border-amber-400 outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Description / Special Marks</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Collar color, coat markings, last seen timing..."
                className="w-full border border-slate-200 rounded-xl px-3 py-2 font-medium bg-slate-50 focus:bg-white focus:border-amber-400 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-2xl bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-sm shadow-sm transition-colors"
            >
              {submitting ? 'Broadcasting...' : '🚨 Broadcast 10 km Lost Pet Alert'}
            </button>
          </form>

          {/* Right: Your Reported List */}
          <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-heading font-black text-slate-900 text-base">📋 Your Reported List</h2>
                <p className="text-[11px] text-slate-500">Alerts posted by you (hidden from your Lost Near You feed)</p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-black">{myAlerts.length}</span>
            </div>

            {myAlerts.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                You have no active reported lost pet alerts right now.
              </p>
            ) : (
              <div className="space-y-3">
                {myAlerts.map((pet) => (
                  <div key={pet._id || pet.id} className="rounded-2xl border border-slate-200 p-3.5 space-y-2 bg-slate-50/60">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-black text-slate-900 text-sm">
                          {pet.breed ? `${pet.breed} (${pet.petType})` : pet.petName || pet.petType}
                        </h4>
                        <p className="text-[11px] text-slate-600 mt-0.5">{pet.lastSeenAddress}</p>
                      </div>
                      {Number(pet.rewardAmount) > 0 && (
                        <span className="text-[10px] font-black bg-amber-100 text-amber-900 px-2 py-0.5 rounded">
                          ₹{pet.rewardAmount}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleMarkFound(pet)}
                      className="w-full py-2 rounded-xl bg-[#023047] hover:bg-slate-800 text-white font-black text-xs flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark as Found / Hide Alert</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
