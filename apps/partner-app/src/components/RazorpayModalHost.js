import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Platform,
  UIManager,
  NativeModules,
  TurboModuleRegistry,
  Linking,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';

let CachedWebView = undefined;

/**
 * Safely resolves react-native-webview only when the native RNCWebView bridge
 * is compiled into the binary (returns null on web or older APK builds so OTA stays safe).
 */
export function getNativeWebView() {
  if (CachedWebView !== undefined) return CachedWebView;
  if (Platform.OS === 'web') {
    CachedWebView = null;
    return null;
  }
  try {
    const hasNativeBridge =
      Boolean(UIManager?.getViewManagerConfig?.('RNCWebView')) ||
      Boolean(NativeModules?.RNCWebViewModule) ||
      Boolean(NativeModules?.RNCWebView) ||
      Boolean(TurboModuleRegistry?.get?.('RNCWebViewModule'));
    if (!hasNativeBridge) {
      CachedWebView = null;
      return null;
    }
    const mod = require('react-native-webview');
    CachedWebView = mod?.WebView || mod?.default || null;
  } catch (_) {
    CachedWebView = null;
  }
  return CachedWebView;
}

let activeListener = null;
let pendingResolver = null;

/**
 * Opens the hosted Razorpay checkout page inside an in-app full-screen Modal.
 */
export function openInAppRazorpay(session) {
  return new Promise((resolve) => {
    if (!activeListener) {
      resolve({ status: 'unavailable' });
      return;
    }
    pendingResolver = resolve;
    activeListener(session);
  });
}

const finishActiveSession = (result) => {
  const res = pendingResolver;
  pendingResolver = null;
  if (activeListener) activeListener(null);
  if (typeof res === 'function') res(result);
};

export default function RazorpayModalHost() {
  const insets = useSafeAreaInsets();
  const [session, setSession] = useState(null);
  const [showLoaderOverlay, setShowLoaderOverlay] = useState(true);
  const loaderOpacity = useRef(new Animated.Value(1)).current;
  const sheetRevealOpacity = useRef(new Animated.Value(0)).current;
  const hasRevealedRef = useRef(false);
  const fallbackTimerRef = useRef(null);

  const clearFallbackTimer = () => {
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  };

  const revealWebViewSmoothly = useCallback(() => {
    if (hasRevealedRef.current) return;
    hasRevealedRef.current = true;
    clearFallbackTimer();
    Animated.parallel([
      Animated.timing(loaderOpacity, {
        toValue: 0,
        duration: 550,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(sheetRevealOpacity, {
        toValue: 1,
        duration: 550,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShowLoaderOverlay(false);
    });
  }, [loaderOpacity, sheetRevealOpacity]);

  useEffect(() => {
    activeListener = (nextSession) => {
      clearFallbackTimer();
      hasRevealedRef.current = false;
      if (nextSession) {
        loaderOpacity.setValue(1);
        sheetRevealOpacity.setValue(0);
        setShowLoaderOverlay(true);
      }
      setSession(nextSession);
    };
    return () => {
      clearFallbackTimer();
      activeListener = null;
      if (pendingResolver) {
        const r = pendingResolver;
        pendingResolver = null;
        r({ status: 'dismissed' });
      }
    };
  }, [loaderOpacity, sheetRevealOpacity]);

  const WebViewComp = getNativeWebView();
  if (!session || !WebViewComp) return null;

  const handleClose = () => {
    clearFallbackTimer();
    finishActiveSession({ status: 'dismissed' });
  };

  const handleMessage = (event) => {
    try {
      const payload = JSON.parse(event?.nativeEvent?.data || '{}');
      if (payload.status === 'ready') {
        revealWebViewSmoothly();
      } else if (payload.status === 'paid') {
        clearFallbackTimer();
        finishActiveSession(payload);
      } else if (payload.status === 'dismissed') {
        clearFallbackTimer();
        finishActiveSession({ status: 'dismissed' });
      }
    } catch (_) {}
  };

  const handleLoadEnd = () => {
    clearFallbackTimer();
    fallbackTimerRef.current = setTimeout(() => {
      revealWebViewSmoothly();
    }, 3200);
  };

  const handleNavIntercept = (req) => {
    const url = String(req?.url || '');
    if (!url || url.startsWith('http://') || url.startsWith('https://') || url.startsWith('about:') || url.startsWith('blob:')) {
      return true;
    }
    if (url.startsWith('pawnearpartner://')) {
      finishActiveSession({ status: 'redirect_done' });
      return false;
    }
    Linking.openURL(url).catch(() => {});
    return false;
  };

  return (
    <Modal
      visible={Boolean(session)}
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={[styles.container, { paddingTop: Math.max(insets.top, 12), paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Ionicons name="shield-checkmark" size={20} color="#16A34A" />
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle} numberOfLines={1}>Razorpay Secure Checkout</Text>
              <Text style={styles.headerSub} numberOfLines={1}>
                {session.description || 'Paws Near Partner Subscription'}
              </Text>
            </View>
          </View>
          <TouchableOpacity onPress={handleClose} style={styles.closeBtn} activeOpacity={0.8}>
            <Ionicons name="close" size={20} color="#0F172A" />
          </TouchableOpacity>
        </View>

        <View style={styles.webWrap}>
          <Animated.View style={{ flex: 1, opacity: sheetRevealOpacity }}>
            <WebViewComp
              source={{ uri: session.checkoutUrl }}
              javaScriptEnabled
              domStorageEnabled
              sharedCookiesEnabled
              thirdPartyCookiesEnabled
              setSupportMultipleWindows={false}
              originWhitelist={['*']}
              mixedContentMode="compatibility"
              onLoadEnd={handleLoadEnd}
              onMessage={handleMessage}
              onShouldStartLoadWithRequest={handleNavIntercept}
              style={{ flex: 1, backgroundColor: '#FFFFFF' }}
            />
          </Animated.View>

          {showLoaderOverlay && (
            <Animated.View
              pointerEvents="auto"
              style={[styles.loaderOverlay, { opacity: loaderOpacity }]}
            >
              <View style={styles.loaderCard}>
                <ActivityIndicator size="large" color={colors.primaryDark} />
                <Text style={styles.loaderText}>Opening Razorpay Secure Checkout...</Text>
                <Text style={styles.loaderSubText}>Preparing your subscription payment</Text>
              </View>
            </Animated.View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
  },
  headerSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  webWrap: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#FFFFFF',
  },
  loaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loaderCard: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 20,
    paddingHorizontal: 24,
  },
  loaderText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
    textAlign: 'center',
  },
  loaderSubText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
});
