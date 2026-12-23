import React, { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { api } from '../services/api';
import { getBestBrowserPosition } from '../utils/gps';

const LocationContext = createContext();

const EMPTY_LOCATION = {
  id: 'unpinned',
  type: 'Location',
  tag: '',
  addressLine1: '',
  area: '',
  city: '',
  state: '',
  pincode: '',
  shortDisplay: 'Select Location',
  formattedAddress: '',
  lat: null,
  lng: null
};

function isValidRealLocation(loc) {
  if (!loc || typeof loc !== 'object') return false;
  if (loc.id === 'unpinned' || loc.id === 'addr-default') return false;
  return Boolean((loc.lat != null && loc.lng != null) || (loc.area && loc.area !== 'Select Location'));
}

export function LocationProvider({ children }) {
  const { user } = useAuth();
  const [selectedLocation, setSelectedLocation] = useState(() => {
    try {
      const cached = localStorage.getItem('paw_selected_location');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (isValidRealLocation(parsed)) return parsed;
        localStorage.removeItem('paw_selected_location');
      }
    } catch (_) {}
    return EMPTY_LOCATION;
  });

  const [savedAddresses, setSavedAddresses] = useState(() => {
    try {
      const saved = localStorage.getItem('paw_addresses');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [];
  });

  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isDetectingGPS, setIsDetectingGPS] = useState(false);

  const toSavedAddress = (address) => ({
    ...address,
    id: address.id || address._id,
    type: address.type || address.label || 'Home',
    tag: address.tag || address.label || 'Home',
    addressLine1: address.addressLine1 || address.street || '',
    area: address.area || address.landmark || '',
    shortDisplay: address.shortDisplay || `${address.area || address.landmark || address.city || ''}, ${address.city || ''}`
  });

  const toProfileAddress = (address) => ({
    ...(address._id ? { _id: address._id } : {}),
    label: address.type || address.tag || 'Home',
    street: address.addressLine1 || '',
    apartment: address.apartment || '',
    city: address.city || '',
    state: address.state || '',
    pincode: address.pincode || '',
    landmark: address.area || '',
    lat: address.lat,
    lng: address.lng,
    isDefault: Boolean(address.isDefault)
  });

  // Sync saved location & addresses with AWS MongoDB when user signs in
  useEffect(() => {
    if (Array.isArray(user?.addresses) && user.addresses.length > 0) {
      const remoteAddresses = user.addresses.map(toSavedAddress);
      setSavedAddresses(remoteAddresses);
      localStorage.setItem('paw_addresses', JSON.stringify(remoteAddresses));
    }

    const remotePin = user?.pinnedLocation;
    if (remotePin && remotePin.lat != null && remotePin.lng != null) {
      const synced = {
        id: 'aws-pinned',
        type: 'Pinned Location',
        tag: 'Saved',
        addressLine1: remotePin.formattedAddress || remotePin.area || '',
        area: remotePin.area || '',
        city: remotePin.city || '',
        state: remotePin.state || '',
        pincode: remotePin.pincode || '',
        shortDisplay: remotePin.area || remotePin.city || 'Pinned Location',
        formattedAddress: remotePin.formattedAddress || `${remotePin.area || ''}, ${remotePin.city || ''}`,
        lat: Number(remotePin.lat),
        lng: Number(remotePin.lng),
      };
      setSelectedLocation(synced);
      try {
        localStorage.setItem('paw_selected_location', JSON.stringify(synced));
      } catch (_) {}
    } else if (user?.isLoggedIn && isValidRealLocation(selectedLocation)) {
      // Guest pinned before login -> persist to AWS automatically
      api.updateProfile({
        pinnedLocation: {
          area: selectedLocation.area || '',
          city: selectedLocation.city || '',
          pincode: selectedLocation.pincode || '',
          formattedAddress: selectedLocation.formattedAddress || selectedLocation.addressLine1 || '',
          lat: selectedLocation.lat,
          lng: selectedLocation.lng,
        }
      }).catch(() => {});
    }
  }, [user?.id, user?._id, user?.pinnedLocation?.lat, user?.pinnedLocation?.lng]);

  // Auto-open Location popup once per browser session on customer pages so users can confirm/update their location
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const path = window.location.pathname || '/';
    if (
      path.startsWith('/vendor') ||
      path.startsWith('/admin') ||
      path.startsWith('/delivery') ||
      path.startsWith('/login') ||
      path.startsWith('/register') ||
      path.startsWith('/auth-bridge')
    ) {
      return;
    }
    const role = String(user?.role || 'customer').toLowerCase();
    if (user?.isLoggedIn && role !== 'customer') return;
    if (sessionStorage.getItem('paw_loc_prompted_session') === '1') return;

    const timer = setTimeout(() => {
      if (sessionStorage.getItem('paw_loc_prompted_session') === '1') return;
      sessionStorage.setItem('paw_loc_prompted_session', '1');
      setIsLocationModalOpen(true);
    }, 600);

    return () => clearTimeout(timer);
  }, [user?.isLoggedIn, user?.role]);

  const switchLocation = (address) => {
    if (!address) return;
    setSelectedLocation(address);
    try {
      localStorage.setItem('paw_selected_location', JSON.stringify(address));
    } catch (_) {}

    const token = localStorage.getItem('paw_token');
    if (token && address.lat != null && address.lng != null) {
      api.updateProfile({
        pinnedLocation: {
          area: address.area || '',
          city: address.city || '',
          pincode: address.pincode || '',
          formattedAddress: address.formattedAddress || address.addressLine1 || '',
          lat: address.lat,
          lng: address.lng,
        }
      }).catch(() => {});
    }

    setIsLocationModalOpen(false);
  };

  const addAddress = (newAddr) => {
    const created = {
      ...newAddr,
      id: `addr-${Date.now()}`,
      shortDisplay: `${newAddr.area || newAddr.addressLine1}, ${newAddr.city}`
    };
    setSavedAddresses(prev => {
      const updated = [created, ...prev];
      localStorage.setItem('paw_addresses', JSON.stringify(updated));
      api.updateProfile({ addresses: updated.map(toProfileAddress) }).catch(() => {});
      return updated;
    });
    switchLocation(created);
    return created;
  };

  const deleteAddress = (id) => {
    setSavedAddresses(prev => {
      const updated = prev.filter(a => a.id !== id);
      localStorage.setItem('paw_addresses', JSON.stringify(updated));
      api.updateProfile({ addresses: updated.map(toProfileAddress) }).catch(() => {});
      return updated;
    });
  };

  const detectCurrentLocation = async ({ autoConfirm = true } = {}) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return { success: false, error: 'Browser geolocation is not supported on this device.' };
    }

    setIsDetectingGPS(true);
    try {
      const pos = await getBestBrowserPosition({ maxWaitMs: 5000, targetAccuracyMeters: 20, timeoutMs: 12000 });
      const { lat, lng, accuracy } = pos;

      let geo = null;
      try {
        const res = await fetch(`/api/platform/reverse-geocode?lat=${lat}&lng=${lng}`);
        const data = await res.json();
        if (data?.success) geo = data;
      } catch (_) {}

      const area = geo?.area || 'Current Location';
      const city = geo?.city || '';
      const pincode = geo?.pincode || '';
      const formattedAddress = geo?.formattedAddress || `${area}${city ? ', ' + city : ''}`;

      const detected = {
        id: `addr-gps-${Date.now()}`,
        type: 'Current Location',
        tag: 'GPS Detected',
        addressLine1: formattedAddress,
        area,
        city,
        state: geo?.state || '',
        pincode,
        shortDisplay: area,
        formattedAddress,
        lat,
        lng,
        accuracy
      };

      setIsDetectingGPS(false);
      if (autoConfirm) {
        switchLocation(detected);
      }
      return {
        success: true,
        location: detected,
        accuracy,
        lowAccuracy: accuracy != null && accuracy > 50
      };
    } catch (err) {
      setIsDetectingGPS(false);
      const msg =
        err?.code === 1
          ? 'Location permission denied. Please allow location access in browser settings or paste a Google Maps link.'
          : 'Unable to detect GPS right now. Please search your area or paste a Google Maps link.';
      return { success: false, error: msg };
    }
  };

  return (
    <LocationContext.Provider
      value={{
        selectedLocation,
        savedAddresses,
        isLocationModalOpen,
        isDetectingGPS,
        setIsLocationModalOpen,
        switchLocation,
        addAddress,
        deleteAddress,
        detectCurrentLocation
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useLocationContext() {
  const context = useContext(LocationContext);
  if (!context) throw new Error('useLocationContext must be used within LocationProvider');
  return context;
}
