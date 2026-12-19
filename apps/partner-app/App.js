import React, { useEffect } from 'react';
import './src/services/backgroundLocationService';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View, Text, Platform, AppState, StatusBar as RNStatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { PartnerAuthProvider } from './src/context/PartnerAuthContext';
import { PartnerNotificationProvider } from './src/context/PartnerNotificationContext';
import { VendorProvider } from './src/context/VendorContext';
import { DeliveryProvider } from './src/context/DeliveryContext';
import PartnerNavigator from './src/navigation/PartnerNavigator';
import DeviceFrame from './src/components/DeviceFrame';
import BrandedAlertHost from './src/components/BrandedAlertHost';
import RazorpayModalHost from './src/components/RazorpayModalHost';
import { colors } from './src/theme/colors';
import { checkOtaUpdate } from './src/utils/otaCheck';

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const styleId = 'paw-partner-style-reset';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.innerHTML = `
      html, body, #root {
        height: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        overflow: hidden !important;
        background-color: #05070B !important;
      }
      *, *::before, *::after, input, textarea, select, button, [tabindex], [role="button"] {
        outline: none !important;
        box-shadow: none !important;
        -webkit-tap-highlight-color: transparent !important;
      }
      input::-ms-reveal, input::-ms-clear {
        display: none !important;
      }
      ::-webkit-scrollbar {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
      }
      * {
        scrollbar-width: none !important;
        -ms-overflow-style: none !important;
      }
    `;
    document.head.appendChild(style);
  }
}

export default function App() {
  const syncStatusBarAppearance = () => {
    if (Platform.OS === 'web') return;
    try {
      RNStatusBar.setBarStyle('light-content', true);
      if (Platform.OS === 'android' && typeof RNStatusBar.setBackgroundColor === 'function') {
        RNStatusBar.setBackgroundColor(colors.statusBarBg || '#18242B', true);
      }
    } catch (_) {}
  };

  useEffect(() => {
    syncStatusBarAppearance();
    checkOtaUpdate({ reloadImmediately: true });
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        syncStatusBarAppearance();
        checkOtaUpdate({ reloadImmediately: true });
      }
    });
    return () => {
      if (sub && typeof sub.remove === 'function') sub.remove();
    };
  }, []);

  // Configure Google Sign In on app start
  useEffect(() => {
    if (Platform.OS !== 'web') {
      try {
        GoogleSignin.configure({
          webClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || '899383879002-podgjhf439dkmj18lo5jkkoisr83e7r3.apps.googleusercontent.com',
          androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '899383879002-fbbgpfge3sgbr9n7r0hco35rbgh8pvt8.apps.googleusercontent.com',
          offlineAccess: true,
          forceCodeForRefreshToken: true,
          scopes: ['profile', 'email'],
        });
      } catch (error) {
        console.log('Google Sign In configuration error:', error);
      }
    }
  }, []);

  return (
    <SafeAreaProvider>
      <PartnerAuthProvider>
        <PartnerNotificationProvider>
          <VendorProvider>
            <DeliveryProvider>
              <DeviceFrame isDark={false}>
                <PartnerNavigator />
                <RazorpayModalHost />
                <BrandedAlertHost />
                <StatusBar style="light" backgroundColor={colors.statusBarBg || '#18242B'} translucent />
              </DeviceFrame>
            </DeliveryProvider>
          </VendorProvider>
        </PartnerNotificationProvider>
      </PartnerAuthProvider>
    </SafeAreaProvider>
  );
}
