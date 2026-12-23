import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { Platform, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { api } from '../services/api';
import { reverseGeocodeCoords, getFreshDeviceCoords } from '../services/geocoding';

const AUTO_REPIN_DISTANCE_METERS = 100;

const getDistanceMeters = (lat1, lon1, lat2, lon2) => {
  const p1 = Number(lat1);
  const l1 = Number(lon1);
  const p2 = Number(lat2);
  const l2 = Number(lon2);
  if ([p1, l1, p2, l2].some((v) => !Number.isFinite(v))) return null;
  const R = 6371000;
  const dLat = (p2 - p1) * (Math.PI / 180);
  const dLon = (l2 - l1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(p1 * (Math.PI / 180)) *
      Math.cos(p2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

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
  const selectedLocationRef = useRef(selectedLocation);
  const lastAutoLocCheckRef = useRef(0);
  const lastLocalPinUpdateRef = useRef(0);
  const autoLocBusyRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);

  useEffect(() => {
    selectedLocationRef.current = selectedLocation;
  }, [selectedLocation]);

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
          ...(loc.lat != null && loc.lng != null ? { lat: Number(loc.lat), lng: Number(loc.lng) } : {}),
          pinnedLocation: {
            area: loc.area || '',
            city: loc.city || '',
            pincode: loc.pincode || '',
            formattedAddress: loc.formattedAddress || '',
            mapsUrl: loc.mapsUrl || (loc.lat != null && loc.lng != null ? `https://www.google.com/maps?q=${loc.lat},${loc.lng}` : ''),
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

  const applyDetectedCoords = useCallback(async (curLat, curLng, accuracyMeters = null, bypassDistanceThreshold = false, maxAccuracyAllowed = 60) => {
    if (!Number.isFinite(curLat) || !Number.isFinite(curLng)) return false;
    const savedLoc = selectedLocationRef.current;
    const hasExistingCoords = savedLoc?.lat != null && savedLoc?.lng != null;
    const accNum = Number(accuracyMeters);
    // Reject noisy or unknown-accuracy fixes when user already has a valid saved pin
    if (hasExistingCoords && !bypassDistanceThreshold && (!Number.isFinite(accNum) || accNum <= 0 || accNum > maxAccuracyAllowed)) {
      return false;
    }
    if (accuracyMeters != null && Number.isFinite(accNum) && accNum > maxAccuracyAllowed) {
      return false; // Ignore noisy cell-tower jumps
    }

    const distMeters = hasExistingCoords
      ? getDistanceMeters(savedLoc.lat, savedLoc.lng, curLat, curLng)
      : null;

    const hasSuspectLabel =
      !savedLoc?.area ||
      savedLoc.area === 'Select Location' ||
      savedLoc.area.startsWith('Near ');

    // Never silently overwrite a user's manually pasted Google Maps link pin
    if (!bypassDistanceThreshold && savedLoc?.label === 'Pinned Location' && savedLoc?.lat != null && savedLoc?.lng != null) {
      return false;
    }

    // Silent auto-pin: first time (distMeters === null), moved >= 100m, or suspect fallback label
    if (!bypassDistanceThreshold && distMeters !== null && distMeters < AUTO_REPIN_DISTANCE_METERS && !hasSuspectLabel) {
      return false;
    }

    const geo = await reverseGeocodeCoords(curLat, curLng).catch(() => null);
    if (!geo) return false;
    const mapsUrl = `https://www.google.com/maps?q=${curLat},${curLng}`;
    const nextLoc = {
      label: 'Current Location',
      area: geo?.area || 'Current Location',
      city: geo?.city || '',
      pincode: geo?.pincode || '',
      lat: curLat,
      lng: curLng,
      mapsUrl,
      formattedAddress: geo?.formattedAddress || [geo?.area || 'Current Location', geo?.city].filter(Boolean).join(', '),
    };

    lastLocalPinUpdateRef.current = Date.now();
    selectedLocationRef.current = nextLoc;
    setSelectedLocation(nextLoc);
    setHasPinnedLocation(true);
    await AsyncStorage.setItem('paw_saved_location', JSON.stringify(nextLoc)).catch(() => {});
    syncLocationToServer(nextLoc);
    return true;
  }, []);

  const checkAndAutoUpdateLocation = useCallback(async ({ promptPermissionIfMissing = false, bypassCooldown = false, bypassDistanceThreshold = false } = {}) => {
    if (autoLocBusyRef.current) return;
    const now = Date.now();
    if (!bypassCooldown && now - lastAutoLocCheckRef.current < 3000) return;

    autoLocBusyRef.current = true;
    lastAutoLocCheckRef.current = now;
    try {
      const perm = await Location.getForegroundPermissionsAsync();
      let granted = perm.status === 'granted' || perm.granted;
      if (!granted && promptPermissionIfMissing && perm.canAskAgain !== false) {
        const req = await Location.requestForegroundPermissionsAsync().catch(() => null);
        granted = Boolean(req?.status === 'granted' || req?.granted);
      }
      if (!granted) return;

      const hasExistingPin = selectedLocationRef.current?.lat != null && selectedLocationRef.current?.lng != null;
      const maxAcc = hasExistingPin ? 60 : 150;
      const fresh = await getFreshDeviceCoords({
        maxAcceptableAccuracyMeters: maxAcc,
        allowBalancedFallback: !hasExistingPin,
      });
      if (!fresh) return;
      await applyDetectedCoords(fresh.lat, fresh.lng, fresh.accuracy, bypassDistanceThreshold, maxAcc);
    } catch (_) {
    } finally {
      autoLocBusyRef.current = false;
    }
  }, [applyDetectedCoords]);

  // Trigger silent 100m GPS auto-pin on app open, foreground resume, and 3s continuous watch while open
  useEffect(() => {
    if (loading) return;
    const saved = selectedLocationRef.current;
    const needsFirstPin = !isValidSavedLocation(saved) || saved?.lat == null || saved?.lng == null;
    checkAndAutoUpdateLocation({ promptPermissionIfMissing: needsFirstPin, bypassCooldown: true });

    let watchSub = null;
    let activeMounted = true;

    (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (!activeMounted || !(perm.status === 'granted' || perm.granted)) return;
        watchSub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            distanceInterval: 35,
            timeInterval: 3000,
          },
          (pos) => {
            if (!activeMounted || !pos?.coords || autoLocBusyRef.current) return;
            const cLat = Number(Number(pos.coords.latitude).toFixed(6));
            const cLng = Number(Number(pos.coords.longitude).toFixed(6));
            const acc = Number(pos.coords.accuracy);
            autoLocBusyRef.current = true;
            applyDetectedCoords(cLat, cLng, Number.isFinite(acc) ? acc : null, false, 50)
              .catch(() => {})
              .finally(() => {
                autoLocBusyRef.current = false;
              });
          }
        );
      } catch (_) {}
    })();

    const sub = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;
      if (prevState !== 'active' && nextState === 'active') {
        checkAndAutoUpdateLocation({ promptPermissionIfMissing: false, bypassCooldown: true });
      }
    });
    return () => {
      activeMounted = false;
      if (watchSub && typeof watchSub.remove === 'function') watchSub.remove();
      if (sub && typeof sub.remove === 'function') sub.remove();
    };
  }, [loading, isLoggedIn, checkAndAutoUpdateLocation, applyDetectedCoords]);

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
        let fcmToken = '';
        if (finalStatus === 'granted') {
          const [tokenObj, devTokenObj] = await Promise.all([
            Notifications.getExpoPushTokenAsync({ projectId: '9b36cf42-5c64-4ed2-9924-11e89605d6f7' }).catch(() =>
              Notifications.getExpoPushTokenAsync().catch(() => null)
            ),
            Notifications.getDevicePushTokenAsync().catch(() => null),
          ]);
          expoPushToken = tokenObj?.data || '';
          fcmToken =
            devTokenObj?.type === 'fcm' || Platform.OS === 'android'
              ? String(devTokenObj?.data || '')
              : '';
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
        if (authTok && (expoPushToken || fcmToken || (lat && lng))) {
          const base = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
          await fetch(`${base}/auth/profile`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authTok}`,
            },
            body: JSON.stringify({
              ...(expoPushToken ? { expoPushToken } : {}),
              ...(fcmToken ? { fcmToken } : {}),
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
            if (remoteUser) {
              setUser((prev) => {
                const merged = { ...(prev || {}), ...remoteUser };
                AsyncStorage.setItem('paw_user_profile', JSON.stringify(merged)).catch(() => {});
                return merged;
              });
            }
            // Prevent older server fetch from overwriting a fresher auto-pinned or manual pin
            if (Date.now() - lastLocalPinUpdateRef.current < 20000) return;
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
              const localNow = selectedLocationRef.current;
              const gapFromLocal =
                localNow?.lat != null && localNow?.lng != null && rp.lat != null && rp.lng != null
                  ? getDistanceMeters(localNow.lat, localNow.lng, rp.lat, rp.lng)
                  : null;
              // Always adopt server pinnedLocation when it differs (e.g. updated from website)
              if (!localNow || !isValidSavedLocation(localNow) || gapFromLocal === null || gapFromLocal >= 25) {
                selectedLocationRef.current = awsLoc;
                setSelectedLocation(awsLoc);
                setHasPinnedLocation(true);
                await AsyncStorage.setItem('paw_saved_location', JSON.stringify(awsLoc)).catch(() => {});
              }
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
    lastLocalPinUpdateRef.current = Date.now();
    selectedLocationRef.current = loc;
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
        checkAndAutoUpdateLocation,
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

