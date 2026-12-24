import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, Linking, Platform, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { io } from 'socket.io-client';
import { useDelivery } from '../../context/DeliveryContext';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';
import BackgroundGpsDisclosureModal from '../../components/BackgroundGpsDisclosureModal';
import {
  startBackgroundLocationTracking,
  stopBackgroundLocationTracking,
  hasLocationPermissionsGranted,
  requestBackgroundLocationPermissions,
} from '../../services/backgroundLocationService';
import {
  canDrawOverlays,
  requestOverlayPermission,
  showFloatingTripOverlay,
  hideFloatingTripOverlay,
} from '../../services/floatingOverlay';

const SOCKET_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api').replace(/\/api\/?$/, '');
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

const calcLocalBearingDeg = (from, to) => {
  if (!from || !to) return 0;
  const toRad = (d) => (d * Math.PI) / 180;
  const lat1 = toRad(from.latitude);
  const lat2 = toRad(to.latitude);
  const dLon = toRad(to.longitude - from.longitude);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360) % 360;
};

export default function ActiveDeliveryScreen({ navigation }) {
  const { activeTask, pickupOrder, markArrived, deliverOrder, refreshDeliveryOrders } = useDelivery();
  const [otpInput, setOtpInput] = useState('');
  const [codCollected, setCodCollected] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [gpsDisclosureVisible, setGpsDisclosureVisible] = useState(false);
  const [requestingGps, setRequestingGps] = useState(false);

  const prevCoordsRef = useRef(null);
  const lastBearingRef = useRef(0);
  const pendingOverlayNavRef = useRef(false);
  const gpsPromptedHereRef = useRef(false);

  useEffect(() => {
    setCodCollected(Boolean(activeTask?.isCodCollected));
    setOtpInput('');
    setErrorMsg('');
  }, [activeTask?.orderId, activeTask?.isCodCollected]);

  const trackingOrderId = activeTask?._dbOrderId || activeTask?.orderId;

  const beginLiveWatchers = useCallback(async (orderId) => {
    if (!orderId) return null;
    await startBackgroundLocationTracking([orderId]).catch(() => {});
    const fg = await Location.getForegroundPermissionsAsync();
    if (fg.status !== 'granted') return null;

    const socket = io(SOCKET_URL, { transports: ['websocket'] });
    const sub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1500, distanceInterval: 4 },
      (pos) => {
        const { latitude, longitude, heading, speed } = pos.coords;
        const speedKmh = speed && speed > 0 ? Math.round(speed * 3.6) : 0;

        let resolvedHeading = lastBearingRef.current;
        const prev = prevCoordsRef.current;
        if (
          prev &&
          (Math.abs(latitude - prev.latitude) > 0.000025 ||
            Math.abs(longitude - prev.longitude) > 0.000025)
        ) {
          resolvedHeading =
            heading != null && Number.isFinite(heading) && heading > 0
              ? Math.round(heading)
              : calcLocalBearingDeg(prev, { latitude, longitude });
          prevCoordsRef.current = { latitude, longitude };
        } else {
          if (!prev) prevCoordsRef.current = { latitude, longitude };
          if (heading != null && Number.isFinite(heading) && heading > 0) {
            resolvedHeading = Math.round(heading);
          }
        }
        lastBearingRef.current = resolvedHeading;

        if (socket.connected) {
          socket.emit('captain_location_update', {
            orderId,
            lat: latitude,
            lon: longitude,
            heading: resolvedHeading,
            speed: speedKmh
          });
        }

        fetch(`${API_URL}/orders/${orderId}/location`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lat: latitude,
            lon: longitude,
            heading: resolvedHeading,
            speed: speedKmh
          })
        }).catch(() => {});
      }
    );

    return () => {
      if (sub) sub.remove();
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!trackingOrderId) return;
    let cleanupFn = null;
    let cancelled = false;

    (async () => {
      const perm = await hasLocationPermissionsGranted();
      if (cancelled) return;
      if (!perm.allGranted && !gpsPromptedHereRef.current) {
        gpsPromptedHereRef.current = true;
        setGpsDisclosureVisible(true);
        if (perm.foreground) {
          cleanupFn = await beginLiveWatchers(trackingOrderId);
        }
      } else {
        cleanupFn = await beginLiveWatchers(trackingOrderId);
      }
    })();

    return () => {
      cancelled = true;
      if (typeof cleanupFn === 'function') cleanupFn();
    };
  }, [trackingOrderId, beginLiveWatchers]);

  const openGoogleMaps = useCallback(() => {
    const dest =
      activeTask?.dropLat && activeTask?.dropLng
        ? `${activeTask.dropLat},${activeTask.dropLng}`
        : encodeURIComponent(activeTask?.dropAddress || 'Hyderabad');
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${dest}`);
  }, [activeTask?.dropLat, activeTask?.dropLng, activeTask?.dropAddress]);

  const launchOverlayAndMaps = useCallback(async () => {
    let authToken = '';
    for (const k of ['paw_partner_token', 'partnerToken', 'token']) {
      authToken = (await AsyncStorage.getItem(k).catch(() => null)) || '';
      if (authToken) break;
    }
    await showFloatingTripOverlay({
      apiBaseUrl: API_URL,
      authToken,
      targetOrderId: trackingOrderId || '',
      orderCode: activeTask?.orderId || 'ACTIVE TRIP',
      customerName: activeTask?.customerName || 'Pet Parent',
      dropAddress: activeTask?.dropAddress || 'Delivery Location',
      paymentLabel: activeTask?.paymentType || '',
      isArrived: Boolean(activeTask?.isArrived),
    });
    openGoogleMaps();
  }, [
    trackingOrderId,
    activeTask?.orderId,
    activeTask?.customerName,
    activeTask?.dropAddress,
    activeTask?.paymentType,
    activeTask?.isArrived,
    openGoogleMaps,
  ]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state === 'active') {
        refreshDeliveryOrders?.();
        if (pendingOverlayNavRef.current) {
          pendingOverlayNavRef.current = false;
          const allowed = await canDrawOverlays();
          if (allowed === true) {
            await launchOverlayAndMaps();
            return;
          }
        }
        hideFloatingTripOverlay().catch(() => {});
      }
    });
    return () => {
      if (sub && typeof sub.remove === 'function') sub.remove();
    };
  }, [refreshDeliveryOrders, launchOverlayAndMaps]);

  const handleAllowGpsDisclosure = async () => {
    setRequestingGps(true);
    try {
      await requestBackgroundLocationPermissions();
      if (trackingOrderId) {
        await startBackgroundLocationTracking([trackingOrderId]).catch(() => {});
      }
    } finally {
      setRequestingGps(false);
      setGpsDisclosureVisible(false);
    }
  };

  const handleNavigatePress = async () => {
    if (trackingOrderId) {
      await startBackgroundLocationTracking([trackingOrderId]).catch(() => {});
    }
    if (Platform.OS === 'android') {
      const overlayAllowed = await canDrawOverlays();
      if (overlayAllowed === true) {
        await launchOverlayAndMaps();
        return;
      }
      if (overlayAllowed === null) {
        openGoogleMaps();
        return;
      }
      Alert.alert(
        'Display Over Other Apps (PiP)',
        'Allow Paws Near Partner to show a compact floating delivery card over Google Maps so you can mark Arrived or return with 1 tap.',
        [
          { text: 'Maps Only', style: 'cancel', onPress: openGoogleMaps },
          {
            text: 'Allow',
            onPress: async () => {
              pendingOverlayNavRef.current = true;
              await requestOverlayPermission();
            }
          }
        ]
      );
    } else {
      openGoogleMaps();
    }
  };

  if (!activeTask) {
    return (
      <SafeScreen backgroundColor={colors.background} edges={['top', 'bottom']}>
      <View style={styles.emptyContainer}>
        <Ionicons name="bicycle-outline" size={64} color={colors.textMuted} />
        <Text style={styles.emptyTitle}>No Active Delivery Trip</Text>
        <Text style={styles.emptySub}>
          Head over to the Duty Dashboard to accept incoming pet delivery orders!
        </Text>
        <TouchableOpacity
          style={styles.goDashboardBtn}
          onPress={() => navigation.navigate('MainTabs', { screen: 'DutyTab' })}
        >
          <Text style={styles.goDashboardText}>View Available Trips</Text>
        </TouchableOpacity>
      </View>
      </SafeScreen>
    );
  }

  const isVanService = Boolean(activeTask.isVanService);

  const openStoreMaps = () => {
    const dest =
      activeTask?.storeLat && activeTask?.storeLng
        ? `${activeTask.storeLat},${activeTask.storeLng}`
        : encodeURIComponent(activeTask?.pickupStore || activeTask?.pickupAddress || 'Hyderabad');
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${dest}`);
  };

  const handleDeliver = async () => {
    const cleanOtp = String(otpInput || '').trim();
    if (!cleanOtp) {
      setErrorMsg('Please enter customer 4-digit OTP');
      return;
    }
    if (activeTask.otp && cleanOtp !== String(activeTask.otp).trim()) {
      setErrorMsg('Invalid customer delivery OTP. Wrong OTP cannot be accepted.');
      return;
    }
    if (activeTask.isCod && !codCollected) {
      setErrorMsg('Please tap "Mark Cash Collected" after verifying the OTP.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await deliverOrder(otpInput, activeTask.isCod ? 'COD' : 'ONLINE');
      if (!res.success) {
        setErrorMsg(res.message);
      } else {
        stopBackgroundLocationTracking();
        hideFloatingTripOverlay().catch(() => {});
        Alert.alert(
          isVanService ? 'Service Completed! 🎉' : 'Trip Completed! 🎉',
          isVanService ? 'PetVan service marked as Completed Service successfully.' : 'Order marked as Delivered successfully.'
        );
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.navigate('MainTabs', { screen: 'DutyTab' });
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeScreen backgroundColor={colors.background} rawTop edges={['bottom']}>
      {/* Header */}
      <HeaderGradient style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <TouchableOpacity
            onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('MainTabs', { screen: 'DutyTab' }))}
            style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(24,36,43,0.12)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="arrow-back" size={20} color="#18242B" />
          </TouchableOpacity>
          <View>
            <Text style={styles.headerTitle}>Active Delivery Trip</Text>
            <Text style={styles.headerSubtitle}>Order {activeTask.orderId}</Text>
          </View>
        </View>
        <View style={styles.payoutBadge}>
          <Text style={styles.payoutText}>{activeTask.estimatedFee}</Text>
        </View>
      </HeaderGradient>
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>

      {(activeTask.isVanService || !!activeTask.scheduledSlot) && (
        <View style={styles.vanScheduleCard}>
          <Ionicons name={activeTask.isVanService ? 'car-sport' : 'time-outline'} size={18} color="#B45309" />
          <View style={{ flex: 1 }}>
            <Text style={styles.vanScheduleTitle}>
              {activeTask.isVanService ? '🚐 Mobile Pet Van Trip • Scheduled Slot' : '📅 Scheduled Arrival Time'}
            </Text>
            <Text style={styles.vanScheduleValue}>
              {activeTask.scheduledSlot || 'Reach Customer in Mobile Pet Van'}
            </Text>
          </View>
        </View>
      )}

      {/* Stage Tracker */}
      <View style={styles.stageCard}>
        <View style={styles.stageRow}>
          <View style={[styles.stageDot, styles.dotDone]}>
            <Ionicons name="checkmark" size={12} color={colors.white} />
          </View>
          <View style={[styles.stageLine, activeTask.status === 'picked_up' && styles.lineDone]} />
          <View style={[styles.stageDot, activeTask.status === 'picked_up' && styles.dotDone]}>
            <Ionicons name={activeTask.status === 'picked_up' ? 'checkmark' : 'bicycle'} size={12} color={colors.white} />
          </View>
          <View style={[styles.stageLine, activeTask.isArrived && styles.lineDone]} />
          <View style={[styles.stageDot, activeTask.isArrived && styles.dotDone]}>
            <Ionicons name="flag" size={12} color={colors.white} />
          </View>
        </View>
        <View style={styles.stageLabels}>
          <Text style={styles.stageLabel}>Store Pickup</Text>
          <Text style={styles.stageLabel}>In Transit</Text>
          <Text style={styles.stageLabel}>Arrived</Text>
        </View>
      </View>

      {/* Step 1: Store Pickup */}
      <View style={styles.stepCard}>
        <View style={styles.stepHeader}>
          <View style={styles.stepNumberBadge}>
            <Text style={styles.stepNum}>1</Text>
          </View>
          <Text style={styles.stepTitle}>
            {isVanService ? 'Prepare Mobile Pet Van' : 'Pick Up Package from Store'}
          </Text>
        </View>

        <Text style={styles.nameText}>{activeTask.pickupStore}</Text>
        <Text style={styles.addressText}>{activeTask.pickupAddress}</Text>

        {activeTask.status === 'assigned' ? (
          <TouchableOpacity
            style={styles.pickupActionBtn}
            onPress={pickupOrder}
          >
            <Ionicons name="cube" size={16} color={colors.white} />
            <Text style={styles.actionBtnText}>
              {isVanService ? 'Van Ready • Start to Customer Location' : 'Picked Up & Start to Deliver Location'}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.completedTag}>
            <Ionicons name="checkmark-circle" size={16} color="#22C55E" />
            <Text style={styles.completedTagText}>
              {isVanService ? 'Van Ready • Live GPS Active' : 'Picked Up • Live GPS Active'}
            </Text>
          </View>
        )}
      </View>

      {/* Step 2: Customer Drop-off & OTP */}
      <View style={styles.stepCard}>
        <View style={styles.stepHeader}>
          <View style={[styles.stepNumberBadge, { backgroundColor: colors.delivery }]}>
            <Text style={styles.stepNum}>2</Text>
          </View>
          <Text style={styles.stepTitle}>
            {isVanService ? 'Reach Pet Parent & Complete Service' : 'Deliver to Pet Parent'}
          </Text>
        </View>

        <View style={styles.customerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.nameText}>{activeTask.customerName}</Text>
            <Text style={styles.addressText}>{activeTask.dropAddress}</Text>
            {!!activeTask.customerPhone && (
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0F172A', marginTop: 4 }}>
                📞 {activeTask.customerPhone}
              </Text>
            )}
          </View>
          {!!activeTask.customerPhone && (
            <TouchableOpacity
              style={[styles.callBtn, { width: 'auto', paddingHorizontal: 14, flexDirection: 'row', gap: 5 }]}
              onPress={() => {
                const clean = String(activeTask.customerPhone).replace(/[^+\d]/g, '');
                if (clean) Linking.openURL(`tel:${clean}`).catch(() => {});
              }}
            >
              <Ionicons name="call" size={16} color={colors.white} />
              <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}>Call</Text>
            </TouchableOpacity>
          )}
        </View>

        {activeTask.status !== 'assigned' ? (
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: '#0284C7', marginBottom: 12 }]}
            onPress={handleNavigatePress}
            activeOpacity={0.85}
          >
            <Ionicons name="navigate" size={16} color={colors.white} />
            <Text style={styles.actionBtnText}>Navigate in Google Maps (Live GPS)</Text>
          </TouchableOpacity>
        ) : (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              backgroundColor: '#F8FAFC',
              borderWidth: 1,
              borderColor: '#E2E8F0',
              borderRadius: 10,
              paddingHorizontal: 11,
              paddingVertical: 9,
              marginBottom: 12,
            }}
          >
            <Ionicons name="lock-closed-outline" size={15} color="#64748B" />
            <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: '#475569' }}>
              {isVanService
                ? 'Tap "Van Ready • Start to Customer Location" in Step 1 first to unlock Google Maps navigation & notify customer.'
                : 'Tap "Picked Up & Start to Deliver Location" in Step 1 first to unlock Google Maps navigation & notify customer.'}
            </Text>
          </View>
        )}

        {/* Payment Status Banner */}
        <View
          style={[
            styles.paymentNote,
            {
              backgroundColor: activeTask.isCod ? '#FEF3C7' : '#DCFCE7',
              borderWidth: 1,
              borderColor: activeTask.isCod ? '#F59E0B' : '#22C55E',
            },
          ]}
        >
          <Ionicons
            name={activeTask.isCod ? 'cash' : 'checkmark-circle'}
            size={18}
            color={activeTask.isCod ? '#B45309' : '#15803D'}
          />
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.paymentNoteText,
                { color: activeTask.isCod ? '#92400E' : '#166534' },
              ]}
            >
              {activeTask.isCod
                ? activeTask.tipAmount > 0
                  ? `Cash on Delivery • Collect ₹${activeTask.totalAmount || 0} Cash (Keep ₹${activeTask.tipAmount} Tip • Give ₹${Math.max(0, (activeTask.totalAmount || 0) - activeTask.tipAmount)} to Store)`
                  : `Payment Status: Cash on Delivery • Collect ₹${activeTask.totalAmount || 0}`
                : `Payment Status: Online Paid${activeTask.totalAmount ? ` (₹${activeTask.totalAmount})` : ''} • Do Not Collect Cash`}
            </Text>
          </View>
        </View>

        {activeTask.status === 'picked_up' && !activeTask.isArrived && (
          <TouchableOpacity
            style={styles.arrivedBtn}
            onPress={markArrived}
            activeOpacity={0.85}
          >
            <Ionicons name="location" size={16} color={colors.white} />
            <Text style={styles.actionBtnText}>Arrived at Location</Text>
          </TouchableOpacity>
        )}

        {activeTask.isArrived && (
          <>
            <View style={styles.completedTag}>
              <Ionicons name="checkmark-circle" size={16} color="#22C55E" />
              <Text style={styles.completedTagText}>Marked Arrived at Customer Location</Text>
            </View>

            {/* OTP -> Mark Cash Collected (COD only) -> Mark Order Delivered */}
            <View style={styles.otpCard}>
              <Text style={styles.otpHeading}>
                {isVanService ? 'Customer Service OTP' : 'Customer Delivery OTP'}
              </Text>
              <Text style={styles.otpHint}>
                {activeTask.isCod
                  ? 'Step 1: Enter customer 4-digit OTP first, then tap "Mark Cash Collected" before marking delivered.'
                  : isVanService
                    ? 'Ask customer for their 4-digit OTP on My Orders / Tracking screen to complete PetVan service'
                    : 'Ask customer for the 4-digit code shown on their My Orders / Tracking screen'}
              </Text>
              <TextInput
                style={styles.otpInput}
                placeholder="e.g. 4821"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                maxLength={6}
                value={otpInput}
                onChangeText={(val) => {
                  const clean = val.replace(/[^0-9]/g, '');
                  setOtpInput(clean);
                  setErrorMsg('');
                  if (codCollected && activeTask.otp && clean !== String(activeTask.otp).trim()) {
                    setCodCollected(false);
                  }
                }}
              />
              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

              {activeTask.isCod && (
                codCollected ? (
                  <View style={[styles.completedTag, { marginTop: 6, marginBottom: 8 }]}>
                    <Ionicons name="checkmark-done-circle" size={18} color="#16A34A" />
                    <Text style={[styles.completedTagText, { color: '#16A34A' }]}>
                      Cash Collected (₹{activeTask.totalAmount || 0}) • Ready to Deliver
                    </Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={[styles.arrivedBtn, { backgroundColor: '#D97706', marginTop: 6, marginBottom: 8 }]}
                    onPress={() => {
                      const clean = String(otpInput || '').trim();
                      if (!clean) {
                        setErrorMsg('Please enter customer 4-digit OTP first.');
                        return;
                      }
                      if (activeTask.otp && clean !== String(activeTask.otp).trim()) {
                        setErrorMsg('Invalid customer delivery OTP. Wrong OTP cannot be accepted.');
                        return;
                      }
                      setCodCollected(true);
                      setErrorMsg('');
                    }}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="cash-outline" size={17} color={colors.white} />
                    <Text style={styles.actionBtnText}>
                      Mark Cash Collected (₹{activeTask.totalAmount || 0})
                    </Text>
                  </TouchableOpacity>
                )
              )}

              <TouchableOpacity
                style={[
                  styles.completeBtn,
                  (submitting || (activeTask.isCod && !codCollected)) && { opacity: 0.45 },
                ]}
                onPress={handleDeliver}
                disabled={submitting || (activeTask.isCod && !codCollected)}
              >
                <Ionicons name="checkmark-done" size={18} color={colors.white} />
                <Text style={styles.completeBtnText}>
                  {submitting ? 'Completing...' : isVanService ? 'Completed Service' : 'Mark Order Delivered'}
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
    <BackgroundGpsDisclosureModal
      visible={gpsDisclosureVisible}
      requesting={requestingGps}
      onAllow={handleAllowGpsDisclosure}
      onCancel={() => setGpsDisclosureVisible(false)}
    />
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.headerText,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 2,
  },
  payoutBadge: {
    backgroundColor: '#18242B',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  payoutText: {
    fontSize: 13,
    fontWeight: '900',
    color: colors.primary,
  },
  vanScheduleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  vanScheduleTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
  },
  vanScheduleValue: {
    fontSize: 13,
    fontWeight: '900',
    color: '#78350F',
    marginTop: 1,
  },
  stageCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    marginBottom: 14,
  },
  stageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: {
    backgroundColor: colors.delivery,
  },
  stageLine: {
    flex: 1,
    height: 2,
    backgroundColor: colors.surfaceBorder,
    marginHorizontal: 8,
  },
  lineDone: {
    backgroundColor: colors.delivery,
  },
  stageLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  stageLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  stepCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    marginBottom: 14,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  stepNumberBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.vendor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNum: {
    fontSize: 11,
    fontWeight: '900',
    color: colors.white,
  },
  stepTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  nameText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  addressText: {
    fontSize: 12,
    color: colors.textSecondary,
    marginVertical: 4,
  },
  pickupActionBtn: {
    backgroundColor: colors.vendor,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 10,
    gap: 6,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    gap: 8,
  },
  actionBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  completedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 6,
  },
  completedTagText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#22C55E',
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  callBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.delivery,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentNote: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceLight,
    padding: 8,
    borderRadius: 8,
    gap: 6,
    marginVertical: 10,
  },
  paymentNoteText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  otpCard: {
    backgroundColor: colors.surfaceLight,
    borderRadius: 12,
    padding: 14,
    marginTop: 8,
  },
  otpHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  otpHint: {
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 2,
    marginBottom: 8,
  },
  otpInput: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 10,
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 4,
    color: colors.textPrimary,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  errorText: {
    color: colors.danger,
    fontSize: 11,
    marginTop: 6,
    textAlign: 'center',
  },
  completeBtn: {
    backgroundColor: colors.delivery,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 12,
    gap: 6,
  },
  completeBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  storeNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 8,
    gap: 6,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  storeNavBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  arrivedBtn: {
    backgroundColor: '#7C3AED',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    marginBottom: 8,
    gap: 6,
  },
  paymentModeRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  paymentModePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  paymentModePillActive: {
    backgroundColor: colors.delivery,
    borderColor: colors.delivery,
  },
  paymentModeText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  paymentModeTextActive: {
    color: colors.white,
  },
  emptyContainer: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 16,
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  goDashboardBtn: {
    backgroundColor: colors.delivery,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  goDashboardText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
});

