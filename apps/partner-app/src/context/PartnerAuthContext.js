import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { partnerApi } from '../services/api';

const PartnerAuthContext = createContext();

export function PartnerAuthProvider({ children }) {
  const [partnerRole, setPartnerRole] = useState('vendor'); // 'vendor' | 'delivery'
  const [partnerUser, setPartnerUser] = useState(null);
  const [partnerToken, setPartnerToken] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSavedSession();
  }, []);

  const loadSavedSession = async () => {
    try {
      const explicitOut = await AsyncStorage.getItem('paw_partner_explicit_logout');
      if (explicitOut === 'true') {
        await AsyncStorage.multiRemove([
          'paw_partner_token',
          'paw_partner_user',
          'paw_partner_role',
          'partnerToken',
          'paw_vendor_token',
          'token'
        ]).catch(() => {});
        setPartnerUser(null);
        setPartnerToken(null);
        setIsLoggedIn(false);
        return;
      }

      const [savedRole, savedUser, savedToken] = await Promise.all([
        AsyncStorage.getItem('paw_partner_role'),
        AsyncStorage.getItem('paw_partner_user'),
        AsyncStorage.getItem('paw_partner_token'),
      ]);

      if (savedRole) {
        setPartnerRole(savedRole);
      }

      if (savedUser && savedToken) {
        setPartnerUser(JSON.parse(savedUser));
        setPartnerToken(savedToken);
        setIsLoggedIn(true);
      } else {
        setPartnerUser(null);
        setPartnerToken(null);
        setIsLoggedIn(false);
      }
    } catch (e) {
      console.warn('Error reading partner session:', e);
      setPartnerUser(null);
      setPartnerToken(null);
      setIsLoggedIn(false);
    } finally {
      setLoading(false);
    }
  };

  const switchRole = async (role) => {
    setPartnerRole(role);
    await AsyncStorage.setItem('paw_partner_role', role);
  };

  const loginPartner = async (email, password, role) => {
    const res = await partnerApi.partnerLogin(email, password, role);
    if (res.success && res.user) {
      await AsyncStorage.removeItem('paw_partner_explicit_logout').catch(() => {});
      const tok = await AsyncStorage.getItem('paw_partner_token');
      setPartnerRole(role);
      setPartnerUser(res.user);
      setPartnerToken(tok);
      setIsLoggedIn(true);
      await AsyncStorage.setItem('paw_partner_role', role);
      await AsyncStorage.setItem('paw_partner_user', JSON.stringify(res.user));
    }
    return res;
  };

  const loginPartnerWithTokenAndUser = async (token, user, role) => {
    const targetRole = role || 'vendor';
    await AsyncStorage.removeItem('paw_partner_explicit_logout').catch(() => {});
    setPartnerRole(targetRole);
    setPartnerUser(user);
    setPartnerToken(token);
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

    await AsyncStorage.removeItem('paw_partner_explicit_logout').catch(() => {});
    setPartnerRole(role);
    setPartnerUser(newUser);
    if (res.token) setPartnerToken(res.token);
    setIsLoggedIn(true);
    await AsyncStorage.setItem('paw_partner_role', role);
    await AsyncStorage.setItem('paw_partner_user', JSON.stringify(newUser));
    return { success: true, user: newUser };
  };

  const updatePartnerProfile = async (updatedFields) => {
    const updatedUser = { ...(partnerUser || {}), ...updatedFields };
    setPartnerUser(updatedUser);
    await AsyncStorage.setItem('paw_partner_user', JSON.stringify(updatedUser));
    try {
      const tok = partnerToken || (await AsyncStorage.getItem('paw_partner_token'));
      if (tok) {
        const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
        await fetch(`${baseUrl}/auth/profile`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify(updatedFields)
        });
      }
    } catch (_) {}
    return { success: true, user: updatedUser };
  };

  const logoutPartner = async () => {
    setPartnerUser(null);
    setPartnerToken(null);
    setIsLoggedIn(false);

    const authKeys = [
      'paw_partner_token',
      'paw_partner_user',
      'paw_partner_role',
      'partnerToken',
      'paw_vendor_token',
      'token',
      'paw_vendor_products_cache'
    ];
    try {
      await AsyncStorage.setItem('paw_partner_explicit_logout', 'true');
    } catch (e) {}
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const cacheKeys = allKeys.filter((k) => k.startsWith('paw_vendor_products_cache'));
      await AsyncStorage.multiRemove([...authKeys, ...cacheKeys]);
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

  return (
    <PartnerAuthContext.Provider
      value={{
        partnerRole,
        partnerUser,
        partnerToken,
        isLoggedIn,
        loading,
        switchRole,
        loginPartner,
        loginPartnerWithTokenAndUser,
        registerPartner,
        updatePartnerProfile,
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

