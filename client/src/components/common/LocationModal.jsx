import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  MapPin,
  Navigation,
  Search,
  X,
  Link2,
  ArrowRight,
  ChevronRight,
  Loader2,
  AlertCircle
} from 'lucide-react';
import { useLocationContext } from '../../context/LocationContext';

function extractCoordsFromMapsLink(rawUrl) {
  const url = String(rawUrl || '').trim();
  const dMatch = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (dMatch) return { lat: Number(dMatch[1]), lng: Number(dMatch[2]) };

  const qMatch = url.match(/[?&](?:q|ll|query|center)=(-?\d+\.\d+)[,%2C]+(-?\d+\.\d+)/i);
  if (qMatch) return { lat: Number(qMatch[1]), lng: Number(qMatch[2]) };

  const atMatch = url.match(/[@?=](-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) return { lat: Number(atMatch[1]), lng: Number(atMatch[2]) };

  return null;
}

function hasPinnedCoords(loc) {
  return Boolean(loc && loc.lat != null && loc.lng != null && loc.id !== 'unpinned' && loc.id !== 'addr-default');
}

export default function LocationModal() {
  const {
    selectedLocation,
    isLocationModalOpen,
    isDetectingGPS,
    setIsLocationModalOpen,
    switchLocation,
    detectCurrentLocation
  } = useLocationContext();

  const [searchQuery, setSearchQuery] = useState('');
  const [mapsLink, setMapsLink] = useState('');
  const [pinning, setPinning] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [draftLocation, setDraftLocation] = useState(
    hasPinnedCoords(selectedLocation) ? selectedLocation : null
  );

  useEffect(() => {
    if (isLocationModalOpen) {
      setDraftLocation(hasPinnedCoords(selectedLocation) ? selectedLocation : null);
      setMapsLink('');
      setSearchQuery('');
      setErrorMsg('');
    }
  }, [isLocationModalOpen, selectedLocation]);

  if (!isLocationModalOpen) return null;

  const resolveLinkToLocation = async (rawUrl) => {
    let coords = null;
    let resolvedGeo = null;
    try {
      const res = await fetch('/api/auth/resolve-maps-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: rawUrl }),
      });
      const data = await res.json();
      if (data?.success && data?.lat && data?.lng) {
        coords = { lat: Number(data.lat), lng: Number(data.lng) };
        resolvedGeo = data;
      }
    } catch (_) {}

    if (!coords) {
      coords = extractCoordsFromMapsLink(rawUrl);
    }
    if (!coords || isNaN(coords.lat) || isNaN(coords.lng)) return null;

    let geo = resolvedGeo;
    if (!geo?.formattedAddress || !geo?.city || !geo?.pincode) {
      try {
        const revRes = await fetch(`/api/platform/reverse-geocode?lat=${coords.lat}&lng=${coords.lng}`);
        const revData = await revRes.json();
        if (revData?.success) {
          geo = {
            ...revData,
            area: geo?.area || revData.area,
            formattedAddress: geo?.formattedAddress || revData.formattedAddress,
            city: geo?.city || revData.city,
            pincode: geo?.pincode || revData.pincode,
          };
        }
      } catch (_) {}
    }

    const area = geo?.area || 'Pinned Location';
    const city = geo?.city || '';
    const pincode = geo?.pincode || '';
    const formattedAddress = geo?.formattedAddress || `${area}${city ? ', ' + city : ''}`;

    return {
      id: `pin-${Date.now()}`,
      type: 'Pinned Location',
      tag: 'Maps Link',
      addressLine1: formattedAddress,
      area,
      city,
      state: '',
      pincode,
      shortDisplay: area,
      formattedAddress,
      lat: Number(coords.lat.toFixed(6)),
      lng: Number(coords.lng.toFixed(6)),
    };
  };

  const resolveSearchToLocation = async (query) => {
    const res = await fetch(`/api/platform/geocode?q=${encodeURIComponent(query)}`);
    const data = await res.json();
    if (!data?.success || !data.lat || !data.lng) return null;

    const area = data.area || query;
    const city = data.city || '';
    const pincode = data.pincode || '';
    const formattedAddress = data.formattedAddress || `${area}${city ? ', ' + city : ''}`;

    return {
      id: `search-${Date.now()}`,
      type: 'Searched Location',
      tag: 'Pinned Area',
      addressLine1: formattedAddress,
      area,
      city,
      state: '',
      pincode,
      shortDisplay: area,
      formattedAddress,
      lat: data.lat,
      lng: data.lng,
    };
  };

  const handleUseCurrentLocation = async () => {
    setErrorMsg('');
    const result = await detectCurrentLocation({ autoConfirm: false });
    if (result?.success && result.location) {
      setDraftLocation(result.location);
      setMapsLink(`https://www.google.com/maps?q=${result.location.lat},${result.location.lng}`);
    } else if (result?.error) {
      setErrorMsg(result.error);
    }
  };

  const handlePinMapsLink = async () => {
    const raw = mapsLink.trim();
    if (!raw) return;
    setErrorMsg('');
    setPinning(true);
    try {
      const resolved = await resolveLinkToLocation(raw);
      if (!resolved) {
        setErrorMsg('Could not extract coordinates from this Google Maps link. Please try copying the full link.');
        return;
      }
      setDraftLocation(resolved);
      setMapsLink('');
    } catch (_) {
      setErrorMsg('Unable to resolve Google Maps link right now.');
    } finally {
      setPinning(false);
    }
  };

  const handleSearchArea = async (e) => {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setErrorMsg('');
    setPinning(true);
    try {
      const resolved = await resolveSearchToLocation(q);
      if (resolved) {
        setDraftLocation(resolved);
      } else {
        setErrorMsg(`Could not find "${q}". Try adding city name or paste a Google Maps link.`);
      }
    } catch (_) {
      setErrorMsg('Location search failed. Please check your connection and try again.');
    } finally {
      setPinning(false);
    }
  };

  const handleConfirmLocation = async () => {
    setErrorMsg('');
    let finalLoc = draftLocation;

    // If user pasted a link without tapping Pin first, auto-pin it on Confirm
    if (mapsLink.trim()) {
      const coordsInInput = extractCoordsFromMapsLink(mapsLink.trim());
      const matchesCurrentDraft =
        coordsInInput &&
        finalLoc?.lat != null &&
        Math.abs(coordsInInput.lat - finalLoc.lat) < 0.0001 &&
        Math.abs(coordsInInput.lng - finalLoc.lng) < 0.0001;

      if (!matchesCurrentDraft) {
        setPinning(true);
        try {
          const resolved = await resolveLinkToLocation(mapsLink.trim());
          if (!resolved) {
            setErrorMsg('Could not extract coordinates from the pasted Google Maps link.');
            setPinning(false);
            return;
          }
          finalLoc = resolved;
          setDraftLocation(resolved);
        } catch (_) {
          setErrorMsg('Unable to resolve the pasted Google Maps link.');
          setPinning(false);
          return;
        } finally {
          setPinning(false);
        }
      }
    } else if (!hasPinnedCoords(finalLoc) && searchQuery.trim()) {
      setPinning(true);
      try {
        const resolved = await resolveSearchToLocation(searchQuery.trim());
        if (resolved) {
          finalLoc = resolved;
          setDraftLocation(resolved);
        }
      } finally {
        setPinning(false);
      }
    }

    if (!hasPinnedCoords(finalLoc)) {
      setErrorMsg('Please use Current Device Location, search your colony, or paste a Google Maps link first.');
      return;
    }

    switchLocation(finalLoc);
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#FAF7F2] rounded-t-3xl sm:rounded-3xl w-full sm:max-w-lg shadow-2xl border border-amber-100 overflow-hidden max-h-[92vh] sm:max-h-[88vh] flex flex-col animate-in slide-in-from-bottom duration-300">
        {/* Mobile Grab Bar */}
        <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto my-2 sm:hidden shrink-0" />

        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-amber-100 flex items-center justify-between bg-gradient-to-r from-amber-500/10 to-orange-500/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-amber-400 text-slate-900 flex items-center justify-center shadow-sm shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-heading font-black text-slate-900 text-base sm:text-lg leading-tight">
                Pin Delivery Location
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5">
                Pin your exact delivery address using GPS or a Google Maps link
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsLocationModalOpen(false)}
            className="w-8 h-8 rounded-full bg-white hover:bg-slate-100 text-slate-600 flex items-center justify-center transition-colors shadow-xs"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          {/* GPS 1-Tap Auto Detect */}
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={isDetectingGPS || pinning}
            className="w-full flex items-center justify-between p-4 rounded-2xl bg-amber-400 hover:bg-amber-500 text-slate-900 transition-all shadow-sm disabled:opacity-70"
          >
            <div className="flex items-center gap-3 text-left">
              <div className="w-9 h-9 rounded-xl bg-white/40 text-slate-900 flex items-center justify-center shrink-0">
                {isDetectingGPS ? <Loader2 className="w-4 h-4 animate-spin" /> : <Navigation className="w-4 h-4" />}
              </div>
              <div>
                <div className="text-sm font-black text-slate-900">
                  {isDetectingGPS ? 'Detecting Your GPS Location...' : 'Use Current Device Location'}
                </div>
                <div className="text-[11px] text-slate-800 font-semibold">
                  Fastest • Auto-detects colony, pincode & nearby stores
                </div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-900 shrink-0" />
          </button>

          {errorMsg && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Divider */}
          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-slate-200" />
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
              OR PASTE GOOGLE MAPS LINK
            </span>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          {/* Google Maps Link Paste Section */}
          <div>
            <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
              Or Paste Google Maps Link 🔗
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={mapsLink}
                onChange={(e) => setMapsLink(e.target.value)}
                placeholder="https://maps.app.goo.gl/xyz or https://goo.gl/maps/abc"
                className="flex-1 px-3.5 py-2.5 text-xs bg-white rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 text-slate-800"
              />
              <button
                type="button"
                onClick={handlePinMapsLink}
                disabled={pinning || !mapsLink.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#023047] hover:bg-slate-800 text-white text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-50 shrink-0"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{pinning ? 'Pinning...' : 'Pin'}</span>
              </button>
            </div>
          </div>

          {/* Search Colony / Area */}
          <form onSubmit={handleSearchArea} className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Search colony, area or landmark (e.g. Almasguda)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 bg-white text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 text-slate-800"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
            <button
              type="submit"
              disabled={pinning || !searchQuery.trim()}
              className="px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-extrabold disabled:opacity-50 shrink-0"
            >
              Search
            </button>
          </form>

          {/* Selected Location Pin Box */}
          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-amber-600" />
              <span className="text-[11px] font-black text-amber-700 uppercase tracking-wider">
                Selected Location Pin
              </span>
            </div>

            {hasPinnedCoords(draftLocation) ? (
              <>
                <div className="text-sm font-black text-slate-900 leading-snug">
                  {draftLocation.formattedAddress || draftLocation.addressLine1 || draftLocation.area}
                </div>
                {(draftLocation.area || draftLocation.city || draftLocation.pincode) && (
                  <div className="text-xs font-semibold text-slate-600">
                    {[draftLocation.area, draftLocation.city, draftLocation.pincode].filter(Boolean).join(' • ')}
                  </div>
                )}
                <div className="text-[11px] font-bold text-slate-500 pt-0.5">
                  📍 Lat: {draftLocation.lat} | Lng: {draftLocation.lng}
                </div>
              </>
            ) : (
              <div className="text-xs text-slate-500 font-medium">
                No location pinned yet. Use Current Device Location, search your colony, or paste a Google Maps link above.
              </div>
            )}
          </div>

          {/* Confirm Button */}
          <button
            type="button"
            onClick={handleConfirmLocation}
            disabled={pinning || isDetectingGPS}
            className="w-full py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-500 text-slate-900 font-black text-sm flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-70"
          >
            <span>{pinning ? 'Saving Location...' : 'Confirm Location'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
