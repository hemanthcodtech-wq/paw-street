import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { api } from '../services/api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [pets, setPets] = useState([]);
  const [hasPinnedLocation, setHasPinnedLocation] = useState(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState({
    city: '',
    area: 'Select Location',
    pincode: '',
    lat: null,
    lng: null,
    label: ''
  });
  const [loading, setLoading] = useState(true);
  const explicitLoggedOutRef = useRef(false);

  const isValidSavedLocation = (loc) =>
    Boolean(loc && ((loc.lat != null && loc.lng != null) || (loc.area && loc.area !== 'Select Location')));

  const syncLocationToServer = async (loc) => {
    if (!isValidSavedLocation(loc)) return;
    try {
      const authTok =
        (await AsyncStorage.getItem('paw_user_token')) ||
        (await AsyncStorage.getItem('paw_token')) ||
        (await AsyncStorage.getItem('token'));
      if (!authTok) return;
      const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
      await fetch(`${baseUrl}/auth/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authTok}`,
        },
        body: JSON.stringify({
          pinnedLocation: {
            area: loc.area || '',
            city: loc.city || '',
            pincode: loc.pincode || '',
            formattedAddress: loc.formattedAddress || '',
            lat: loc.lat,
            lng: loc.lng,
          },
        }),
      }).catch(() => {});
    } catch (_) {}
  };

  useEffect(() => {
    loadSavedSession();
  }, []);

  // Register Expo Push Token & sync latest GPS coords for 10 km Lost Pet Alerts
  useEffect(() => {
    (async () => {
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('lost-pet-alerts', {
            name: 'Lost Pet Alerts',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: '#DC2626',
          });
        }
        const { status: existing } = await Notifications.getPermissionsAsync();
        let finalStatus = existing;
        if (existing !== 'granted') {
          const { status } = await Notifications.requestPermissionsAsync();
          finalStatus = status;
        }
        let expoPushToken = '';
        if (finalStatus === 'granted') {
          const tokenObj = await Notifications.getExpoPushTokenAsync().catch(() => null);
          expoPushToken = tokenObj?.data || '';
        }

        let lat = selectedLocation?.lat || null;
        let lng = selectedLocation?.lng || null;
        if (!lat || !lng) {
          const locPerm = await Location.getForegroundPermissionsAsync();
          if (locPerm.granted) {
            const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
            if (pos?.coords) {
              lat = pos.coords.latitude;
              lng = pos.coords.longitude;
            }
          }
        }

        const authTok =
          (await AsyncStorage.getItem('paw_user_token')) ||
          (await AsyncStorage.getItem('paw_token')) ||
          (await AsyncStorage.getItem('token'));
        if (authTok && (expoPushToken || (lat && lng))) {
          const base = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
          await fetch(`${base}/auth/profile`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authTok}`,
            },
            body: JSON.stringify({
              ...(expoPushToken ? { expoPushToken } : {}),
              ...(lat && lng ? { lat, lng } : {}),
            }),
          }).catch(() => {});
        }
      } catch (_) {}
    })();
  }, [isLoggedIn, selectedLocation?.lat, selectedLocation?.lng]);

  const loadSavedSession = async () => {
    try {
      const explicitOut = await AsyncStorage.getItem('paw_explicit_logout');
      if (explicitOut === 'true') {
        explicitLoggedOutRef.current = true;
        await AsyncStorage.multiRemove([
          'paw_user_token',
          'paw_user_profile',
          'paw_token',
          'token',
          'paw_user'
        ]).catch(() => {});
        setUser(null);
        setIsLoggedIn(false);
        setPets([]);
        return;
      }

      const [savedUser, savedLocRaw, tok1, tok2, tok3] = await Promise.all([
        AsyncStorage.getItem('paw_user_profile'),
        AsyncStorage.getItem('paw_saved_location'),
        AsyncStorage.getItem('paw_user_token'),
        AsyncStorage.getItem('paw_token'),
        AsyncStorage.getItem('token'),
      ]);
      const authTok = tok1 || tok2 || tok3;

      let localPinned = null;
      if (savedLocRaw) {
        try {
          const parsedLoc = JSON.parse(savedLocRaw);
          if (isValidSavedLocation(parsedLoc)) {
            localPinned = parsedLoc;
            setSelectedLocation(parsedLoc);
            setHasPinnedLocation(true);
          }
        } catch (_) {}
      }

      if (savedUser && authTok) {
        const parsed = JSON.parse(savedUser);
        setUser(parsed);
        setIsLoggedIn(true);
        setPets(Array.isArray(parsed.pets) ? parsed.pets : []);
        if (!localPinned && isValidSavedLocation(parsed?.pinnedLocation)) {
          const awsLoc = {
            ...parsed.pinnedLocation,
            label: 'Saved Location',
          };
          setSelectedLocation(awsLoc);
          setHasPinnedLocation(true);
          await AsyncStorage.setItem('paw_saved_location', JSON.stringify(awsLoc)).catch(() => {});
        }
      } else {
        setUser(null);
        setIsLoggedIn(false);
        setPets([]);
      }

      // Refresh AWS profile to sync saved pinnedLocation across devices
      if (authTok) {
        const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
        fetch(`${baseUrl}/auth/me`, {
          headers: { Authorization: `Bearer ${authTok}` },
        })
          .then((r) => r.json())
          .then(async (res) => {
            if (explicitLoggedOutRef.current) return;
            const remoteUser = res?.user || res?.data;
            const rp = remoteUser?.pinnedLocation;
            if (isValidSavedLocation(rp)) {
              const awsLoc = {
                label: 'Saved Location',
                area: rp.area || '',
                city: rp.city || '',
                pincode: rp.pincode || '',
                formattedAddress: rp.formattedAddress || `${rp.area || ''}, ${rp.city || ''}`,
                lat: Number(rp.lat),
                lng: Number(rp.lng),
              };
              setSelectedLocation(awsLoc);
              setHasPinnedLocation(true);
              await AsyncStorage.setItem('paw_saved_location', JSON.stringify(awsLoc)).catch(() => {});
            } else if (localPinned) {
              syncLocationToServer(localPinned);
            }
          })
          .catch(() => {});
      }
    } catch (e) {
      console.warn('Error reading user session:', e);
    } finally {
      setLoading(false);
    }
  };

  const applyServerLocationOnAuth = async (userData) => {
    const rp = userData?.pinnedLocation;
    if (isValidSavedLocation(rp)) {
      const awsLoc = {
        label: 'Saved Location',
        area: rp.area || '',
        city: rp.city || '',
        pincode: rp.pincode || '',
        formattedAddress: rp.formattedAddress || `${rp.area || ''}, ${rp.city || ''}`,
        lat: Number(rp.lat),
        lng: Number(rp.lng),
      };
      setSelectedLocation(awsLoc);
      setHasPinnedLocation(true);
      await AsyncStorage.setItem('paw_saved_location', JSON.stringify(awsLoc)).catch(() => {});
    } else if (isValidSavedLocation(selectedLocation)) {
      syncLocationToServer(selectedLocation);
    }
  };

  const login = async (emailOrPhone, password) => {
    const res = await api.login(emailOrPhone, password);
    if (res.success && res.user) {
      explicitLoggedOutRef.current = false;
      await AsyncStorage.removeItem('paw_explicit_logout').catch(() => {});
      setUser(res.user);
      setIsLoggedIn(true);
      setPets(Array.isArray(res.user.pets) ? res.user.pets : []);
      if (res.token) await AsyncStorage.setItem('paw_user_token', res.token);
      await AsyncStorage.setItem('paw_user_profile', JSON.stringify(res.user));
      await applyServerLocationOnAuth(res.user);
    }
    return res;
  };

  const loginWithTokenAndUser = async (token, userData) => {
    explicitLoggedOutRef.current = false;
    await AsyncStorage.removeItem('paw_explicit_logout').catch(() => {});
    setUser(userData);
    setIsLoggedIn(true);
    setPets(Array.isArray(userData.pets) ? userData.pets : []);
    await AsyncStorage.setItem('paw_user_token', token);
    await AsyncStorage.setItem('paw_user_profile', JSON.stringify(userData));
    await applyServerLocationOnAuth(userData);
  };

  const register = async (userData) => {
    const res = await api.register(userData);
    explicitLoggedOutRef.current = false;
    await AsyncStorage.removeItem('paw_explicit_logout').catch(() => {});
    const savedUser = {
      ...res.user,
      pets: userData.petName ? [{
        id: `pet-${Date.now()}`,
        name: userData.petName,
        species: userData.species || 'Dog',
        breed: userData.breed || 'Companion',
        age: userData.age || '1 Year',
        gender: userData.gender || 'Male',
        weight: '10 kg'
      }] : (Array.isArray(res.user?.pets) ? res.user.pets : [])
    };
    setUser(savedUser);
    setIsLoggedIn(true);
    setPets(savedUser.pets);
    if (res.token) {
      await AsyncStorage.setItem('paw_user_token', res.token);
    }
    await AsyncStorage.setItem('paw_user_profile', JSON.stringify(savedUser));
    return { success: true, user: savedUser };
  };

  const logout = async () => {
    explicitLoggedOutRef.current = true;
    setIsLoggedIn(false);
    setUser(null);
    setPets([]);

    const authKeys = [
      'paw_user_token',
      'paw_user_profile',
      'paw_token',
      'token',
      'paw_user'
    ];
    try {
      await AsyncStorage.setItem('paw_explicit_logout', 'true');
    } catch (e) {}
    try {
      await AsyncStorage.multiRemove(authKeys);
    } catch (e) {
      await Promise.all(authKeys.map((k) => AsyncStorage.removeItem(k).catch(() => {})));
    }
    try {
      await Promise.race([
        GoogleSignin.signOut().catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);
    } catch (e) {}
  };

  const addPet = async (petData) => {
    const newPet = {
      id: `pet-${Date.now()}`,
      ...petData
    };
    const updatedPets = [...pets, newPet];
    setPets(updatedPets);
    const updatedUser = { ...(user || {}), pets: updatedPets };
    setUser(updatedUser);
    await AsyncStorage.setItem('paw_user_profile', JSON.stringify(updatedUser));
  };

  const updateUserProfile = async (updatedFields) => {
    const updatedUser = { ...(user || {}), ...updatedFields };
    setUser(updatedUser);
    await AsyncStorage.setItem('paw_user_profile', JSON.stringify(updatedUser));
    try {
      const token = await AsyncStorage.getItem('paw_user_token');
      if (token) {
        const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
        await fetch(`${baseUrl}/auth/profile`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(updatedFields)
        });
      }
    } catch (e) {}
    return { success: true, user: updatedUser };
  };

  const updateLocation = async (loc) => {
    if (!loc) return;
    setSelectedLocation(loc);
    setHasPinnedLocation(true);
    setIsLocationModalOpen(false);
    try {
      await AsyncStorage.setItem('paw_saved_location', JSON.stringify(loc));
    } catch (_) {}
    syncLocationToServer(loc);
  };

  const openLocationModal = () => {
    setIsLocationModalOpen(true);
  };

  const closeLocationModal = () => {
    setIsLocationModalOpen(false);
    setHasPinnedLocation(true);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoggedIn,
        pets,
        addPet,
        updateUserProfile,
        selectedLocation,
        updateLocation,
        hasPinnedLocation,
        isLocationModalOpen,
        openLocationModal,
        closeLocationModal,
        login,
        loginWithTokenAndUser,
        register,
        logout,
        loading
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be within AuthProvider');
  return context;
}

