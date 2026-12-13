import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { USER_SEED } from '../data/mockData';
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
  const [user, setUser] = useState(USER_SEED);
  const [isLoggedIn, setIsLoggedIn] = useState(true);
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
      const savedUser = await AsyncStorage.getItem('paw_user_profile');
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        setUser(parsed);
        setIsLoggedIn(true);
        setPets(Array.isArray(parsed.pets) ? parsed.pets : []);
      } else {
        setUser(USER_SEED);
        setIsLoggedIn(true);
        setPets([]);
      }
    } catch (e) {
      console.warn('Error reading user session:', e);
    } finally {
      setLoading(false);
    }
  };

  const login = async (emailOrPhone, password) => {
    const res = await api.login(emailOrPhone, password);
    if (res.success && res.user) {
      setUser(res.user);
      setIsLoggedIn(true);
      setPets(Array.isArray(res.user.pets) ? res.user.pets : []);
      await AsyncStorage.setItem('paw_user_profile', JSON.stringify(res.user));
    }
    return res;
  };

  const loginWithTokenAndUser = async (token, userData) => {
    setUser(userData);
    setIsLoggedIn(true);
    setPets(Array.isArray(userData.pets) ? userData.pets : []);
    await AsyncStorage.setItem('paw_user_token', token);
    await AsyncStorage.setItem('paw_user_profile', JSON.stringify(userData));
  };

  const register = async (userData) => {
    const res = await api.register(userData);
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
    await AsyncStorage.setItem('paw_user_profile', JSON.stringify(savedUser));
    return { success: true, user: savedUser };
  };

  const logout = async () => {
    try {
      await GoogleSignin.signOut();
    } catch (e) {}
    try {
      await AsyncStorage.multiRemove([
        'paw_user_token',
        'paw_user_profile',
        'paw_token',
        'token',
        'paw_user'
      ]);
    } catch (e) {}
    setIsLoggedIn(false);
    setUser(null);
    setPets([]);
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

  const updateLocation = (loc) => {
    setSelectedLocation(loc);
    setHasPinnedLocation(true);
    setIsLocationModalOpen(false);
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

