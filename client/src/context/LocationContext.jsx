import React, { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { api } from '../services/api';

const LocationContext = createContext();

const DEFAULT_LOCATION = {
  id: 'addr-default',
  type: 'Location',
  tag: 'Delivery Area',
  addressLine1: 'Select your delivery location',
  area: 'Banjara Hills',
  city: 'Hyderabad',
  state: 'Telangana',
  pincode: '500034',
  shortDisplay: 'Banjara Hills, Hyderabad',
  lat: 17.4156,
  lng: 78.4350
};

export function LocationProvider({ children }) {
  const { user } = useAuth();
  const [selectedLocation, setSelectedLocation] = useState(() => {
    try {
      const cached = localStorage.getItem('paw_selected_location');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.shortDisplay) return parsed;
      }
    } catch (_) {}
    return DEFAULT_LOCATION;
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
    city: address.city || 'Hyderabad',
    state: address.state || 'Telangana',
    pincode: address.pincode || '',
    landmark: address.area || '',
    lat: address.lat,
    lng: address.lng,
    isDefault: Boolean(address.isDefault)
  });

  useEffect(() => {
    if (Array.isArray(user?.addresses) && user.addresses.length > 0) {
      const remoteAddresses = user.addresses.map(toSavedAddress);
      setSavedAddresses(remoteAddresses);
      localStorage.setItem('paw_addresses', JSON.stringify(remoteAddresses));
    }
  }, [user?.addresses]);

  const switchLocation = (address) => {
    setSelectedLocation(address);
    try {
      localStorage.setItem('paw_selected_location', JSON.stringify(address));
    } catch (_) {}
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
    setSelectedLocation(created);
    try {
      localStorage.setItem('paw_selected_location', JSON.stringify(created));
    } catch (_) {}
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

  const detectCurrentLocation = ({ autoConfirm = true } = {}) => {
    return new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        resolve({ success: false, error: 'Browser geolocation is not supported on this device.' });
        return;
      }

      setIsDetectingGPS(true);
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));

          let geo = null;
          try {
            const res = await fetch(`/api/platform/reverse-geocode?lat=${lat}&lng=${lng}`);
            const data = await res.json();
            if (data?.success) geo = data;
          } catch (_) {}

          const area = geo?.area || 'Current Location';
          const city = geo?.city || 'Hyderabad';
          const pincode = geo?.pincode || '500034';
          const formattedAddress = geo?.formattedAddress || `${area}, ${city}`;

          const detected = {
            id: `addr-gps-${Date.now()}`,
            type: 'Current Location',
            tag: 'GPS Detected',
            addressLine1: formattedAddress,
            area,
            city,
            state: 'Telangana',
            pincode,
            shortDisplay: area,
            formattedAddress,
            lat,
            lng
          };

          setIsDetectingGPS(false);
          if (autoConfirm) {
            switchLocation(detected);
          }
          resolve({ success: true, location: detected });
        },
        (err) => {
          setIsDetectingGPS(false);
          const msg =
            err?.code === 1
              ? 'Location permission denied. Please allow location access in browser settings or paste a Google Maps link.'
              : 'Unable to detect GPS right now. Please search your area or paste a Google Maps link.';
          resolve({ success: false, error: msg });
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    });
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
