import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { SEED_VENDOR, SEED_DELIVERY_RIDER } from '../data/mockPartnerData';
import { partnerApi } from '../services/api';

const PartnerAuthContext = createContext();

export function PartnerAuthProvider({ children }) {
  const [partnerRole, setPartnerRole] = useState('vendor'); // 'vendor' | 'delivery'
  const [partnerUser, setPartnerUser] = useState(SEED_VENDOR);
  const [isLoggedIn, setIsLoggedIn] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSavedSession();
  }, []);

  const loadSavedSession = async () => {
    try {
      const savedRole = await AsyncStorage.getItem('paw_partner_role');
      const savedUser = await AsyncStorage.getItem('paw_partner_user');

      if (savedRole) {
        setPartnerRole(savedRole);
      }

      if (savedUser) {
        setPartnerUser(JSON.parse(savedUser));
        setIsLoggedIn(true);
      } else {
        const defaultUser = (savedRole || 'vendor') === 'vendor' ? SEED_VENDOR : SEED_DELIVERY_RIDER;
        setPartnerUser(defaultUser);
        setIsLoggedIn(true);
      }
    } catch (e) {
      console.warn('Error reading partner session:', e);
    } finally {
      setLoading(false);
    }
  };

  const switchRole = async (role) => {
    setPartnerRole(role);
    const targetUser = role === 'vendor' ? SEED_VENDOR : SEED_DELIVERY_RIDER;
    setPartnerUser(targetUser);
    await AsyncStorage.setItem('paw_partner_role', role);
    await AsyncStorage.setItem('paw_partner_user', JSON.stringify(targetUser));
  };

  const loginPartner = async (email, password, role) => {
    const res = await partnerApi.partnerLogin(email, password, role);
    if (res.success && res.user) {
      setPartnerRole(role);
      setPartnerUser(res.user);
      setIsLoggedIn(true);
      await AsyncStorage.setItem('paw_partner_role', role);
      await AsyncStorage.setItem('paw_partner_user', JSON.stringify(res.user));
    }
    return res;
  };

  const loginPartnerWithTokenAndUser = async (token, user, role) => {
    const targetRole = role || 'vendor';
    setPartnerRole(targetRole);
    setPartnerUser(user);
    setIsLoggedIn(true);
    await AsyncStorage.setItem('paw_partner_token', token);
    await AsyncStorage.setItem('paw_partner_role', targetRole);
    await AsyncStorage.setItem('paw_partner_user', JSON.stringify(user));
  };

  const registerPartner = async (formData, role) => {
    const res = await partnerApi.partnerRegister(formData, role);
    if (res.pendingApproval || (role === 'vendor' && !res.token)) {
      await AsyncStorage.removeItem('paw_partner_token');
      await AsyncStorage.removeItem('paw_partner_user');
      setIsLoggedIn(false);
      return {
        success: true,
        pendingApproval: true,
        message: res.message || 'Your store application is pending admin verification & approval.'
      };
    }

    let newUser;
    if (role === 'vendor') {
      newUser = {
        ...res.user,
        storeName: formData.storeName || res.user?.name || 'My Pet Store',
        ownerName: formData.fullName || formData.name || res.user?.name || 'Store Owner',
        city: formData.city || 'Hyderabad'
      };
    } else {
      newUser = {
        ...res.user,
        name: formData.name || res.user?.name || 'Fleet Captain',
        vehicleType: formData.vehicleType || 'EV Bike',
        vehicleNumber: formData.vehicleNumber || 'TS 09 NEW 0001'
      };
    }

    setPartnerRole(role);
    setPartnerUser(newUser);
    setIsLoggedIn(true);
    await AsyncStorage.setItem('paw_partner_role', role);
    await AsyncStorage.setItem('paw_partner_user', JSON.stringify(newUser));
    return { success: true, user: newUser };
  };

  const logoutPartner = async () => {
    try {
      await GoogleSignin.signOut();
    } catch (e) {}
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const cacheKeys = allKeys.filter((k) => k.startsWith('paw_vendor_products_cache'));
      await AsyncStorage.multiRemove([
        'paw_partner_token',
        'paw_partner_user',
        'paw_partner_role',
        'partnerToken',
        'paw_vendor_token',
        'token',
        'paw_vendor_products_cache',
        ...cacheKeys
      ]);
    } catch (e) {}
    setPartnerUser(null);
    setIsLoggedIn(false);
  };

  return (
    <PartnerAuthContext.Provider
      value={{
        partnerRole,
        partnerUser,
        isLoggedIn,
        loading,
        switchRole,
        loginPartner,
        loginPartnerWithTokenAndUser,
        registerPartner,
        logoutPartner
      }}
    >
      {children}
    </PartnerAuthContext.Provider>
  );
}

export function usePartnerAuth() {
  const context = useContext(PartnerAuthContext);
  if (!context) throw new Error('usePartnerAuth must be within PartnerAuthProvider');
  return context;
}

