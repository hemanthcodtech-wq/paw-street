import React, { useEffect, useRef } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Animated, StyleSheet, View, Text, Platform, AppState, StatusBar as RNStatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { AuthProvider } from './src/context/AuthContext';
import { CartProvider, useCart } from './src/context/CartContext';
import { WishlistProvider } from './src/context/WishlistContext';
import { OrderProvider } from './src/context/OrderContext';
import { NotificationProvider } from './src/context/NotificationContext';
import AppNavigator from './src/navigation/AppNavigator';
import DeviceFrame from './src/components/DeviceFrame';
import BrandedAlertHost from './src/components/BrandedAlertHost';
import RazorpayModalHost from './src/components/RazorpayModalHost';
import { colors } from './src/theme/colors';
import { hydrateWarmCachesFromStorage, preloadAllStorefrontData } from './src/utils/mediaPreloader';
import { checkOtaUpdate } from './src/utils/otaCheck';

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const styleId = 'paw-user-style-reset';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.innerHTML = `
      html, body, #root {
        height: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        overflow: hidden !important;
        background-color: #090D16 !important;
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

function GlobalToast() {
  const { toastMessage } = useCart();
  const slideY = useRef(new Animated.Value(-24)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.9)).current;

  useEffect(() => {
    if (!toastMessage) return;
    slideY.setValue(-24);
    opacity.setValue(0);
    scale.setValue(0.9);
    Animated.parallel([
      Animated.spring(slideY, { toValue: 0, friction: 6, tension: 150, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [toastMessage, slideY, opacity, scale]);

  if (!toastMessage) return null;

  return (
    <Animated.View
      style={[
        styles.toastContainer,
        { opacity, transform: [{ translateY: slideY }, { scale }] },
      ]}
      pointerEvents="none"
    >
      <View style={styles.toast}>
        <View style={styles.toastDot} />
        <Text style={styles.toastText}>{toastMessage}</Text>
      </View>
    </Animated.View>
  );
}

export default function App() {
  // Keep system status bar transparent with crisp dark icons blending into the top gradient
  const syncStatusBarAppearance = () => {
    if (Platform.OS === 'web') return;
    try {
      RNStatusBar.setBarStyle('dark-content', true);
      if (Platform.OS === 'android' && typeof RNStatusBar.setBackgroundColor === 'function') {
        RNStatusBar.setBackgroundColor('transparent', true);
      }
    } catch (_) { }
  };

  // Warm cached storefront data + prefetch banner & product images immediately on app start
  useEffect(() => {
    syncStatusBarAppearance();
    hydrateWarmCachesFromStorage().finally(() => {
      preloadAllStorefrontData();
    });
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
          androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '899383879002-7sdgdaqu71ei184louvkbit3qiq1nig0.apps.googleusercontent.com',
          offlineAccess: true,
          forceCodeForRefreshToken: true,
          scopes: ['profile', 'email'],
        });

        // Sign out any previous session to ensure fresh login every time
        GoogleSignin.signOut().catch(() => { });
      } catch (error) {
        console.log('Google Sign In configuration error:', error);
      }
    }
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <NotificationProvider>
          <CartProvider>
            <WishlistProvider>
              <OrderProvider>
                <DeviceFrame isDark={false}>
                  <AppNavigator />
                  <GlobalToast />
                  <BrandedAlertHost />
                  <RazorpayModalHost />
                  <StatusBar style="dark" backgroundColor="transparent" translucent />
                </DeviceFrame>
              </OrderProvider>
            </WishlistProvider>
          </CartProvider>
        </NotificationProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  toastContainer: {
    position: 'absolute',
    top: 50,
    left: 20,
    right: 20,
    zIndex: 9999,
    alignItems: 'center',
  },
  toast: {
    backgroundColor: '#0F172A',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
    gap: 8,
  },
  toastDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
});

