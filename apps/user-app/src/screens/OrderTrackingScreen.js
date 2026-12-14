import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { normalizeOrder } from '../context/OrderContext';
import { api } from '../services/api';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';

const SOCKET_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api').replace(/\/api\/?$/, '');

export default function OrderTrackingScreen({ route }) {
  const { user, selectedLocation } = useAuth();
  const initialOrder = normalizeOrder(route.params?.order || {});
  const [order, setOrder] = useState(initialOrder);
  const [captainCoords, setCaptainCoords] = useState(
    initialOrder?.captainLat != null && initialOrder?.captainLon != null
      ? { latitude: Number(initialOrder.captainLat), longitude: Number(initialOrder.captainLon) }
      : null
  );
  const [captainHeading, setCaptainHeading] = useState(Number(initialOrder?.captainHeading || 0));
  const [captainSpeed, setCaptainSpeed] = useState(Number(initialOrder?.captainSpeed || 0));
  const [lastUpdatedAt, setLastUpdatedAt] = useState(initialOrder?.lastLocationUpdate || null);
  const [userZoomedOrPanned, setUserZoomedOrPanned] = useState(false);
  const mapRef = useRef(null);

  const dbOrderId = order?._id || order?.id;
  const codeOrderId = order?.orderId || order?.id;
  const statusLower = String(order?.status || '').toLowerCase().replace(/\s+/g, '_');
  const isLiveDelivery = ['assigned_rider', 'picked_up', 'out_for_delivery', 'arrived', 'delivered'].includes(statusLower);

  const customerCoords = (() => {
    const sLat = order?.shippingAddress?.lat ?? selectedLocation?.lat;
    const sLng = order?.shippingAddress?.lng ?? selectedLocation?.lng;
    if (sLat != null && sLng != null) {
      return { latitude: Number(sLat), longitude: Number(sLng) };
    }
    return null;
  })();

  const storeCoords = (() => {
    const st = order?.store;
    if (st?.lat != null && st?.lng != null) {
      return { latitude: Number(st.lat), longitude: Number(st.lng) };
    }
    return null;
  })();

  const fetchLatestOrder = useCallback(async () => {
    const lookupId = dbOrderId || codeOrderId;
    if (!lookupId) return;
    try {
      const fresh = await api.getOrderById(lookupId);
      if (fresh) {
        const norm = normalizeOrder(fresh);
        setOrder(norm);
        if (norm.captainLat != null && norm.captainLon != null) {
          setCaptainCoords({ latitude: norm.captainLat, longitude: norm.captainLon });
          setCaptainHeading(Number(norm.captainHeading || 0));
          setCaptainSpeed(Number(norm.captainSpeed || 0));
          if (norm.lastLocationUpdate) setLastUpdatedAt(norm.lastLocationUpdate);
        }
      }
    } catch (_) {}
  }, [dbOrderId, codeOrderId]);

  useEffect(() => {
    fetchLatestOrder();
    if (statusLower === 'delivered' || statusLower === 'cancelled') return;
    const poll = setInterval(fetchLatestOrder, 5000);
    return () => clearInterval(poll);
  }, [fetchLatestOrder, statusLower]);

  useEffect(() => {
    if (!dbOrderId && !codeOrderId) return;

    const socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
    const joinAll = () => {
      if (dbOrderId) socket.emit('join_order', String(dbOrderId));
      if (codeOrderId && String(codeOrderId) !== String(dbOrderId)) {
        socket.emit('join_order', String(codeOrderId));
      }
    };

    socket.on('connect', joinAll);

    socket.on('captain_location_changed', (payload) => {
      if (!payload || payload.lat == null || payload.lon == null) return;
      const matchesId =
        String(payload.orderId) === String(dbOrderId) ||
        String(payload.orderId) === String(codeOrderId) ||
        String(payload.code || '') === String(codeOrderId);
      if (!matchesId) return;

      const next = { latitude: Number(payload.lat), longitude: Number(payload.lon) };
      setCaptainCoords(next);
      if (payload.heading != null) setCaptainHeading(Number(payload.heading));
      if (payload.speed != null) setCaptainSpeed(Number(payload.speed));
      if (payload.lastLocationUpdate) setLastUpdatedAt(payload.lastLocationUpdate);

      if (!userZoomedOrPanned && mapRef.current) {
        mapRef.current.animateToRegion({
          ...next,
          latitudeDelta: 0.015,
          longitudeDelta: 0.015
        }, 500);
      }
    });

    socket.on('order_status_changed', (payload) => {
      if (!payload) return;
      const matchesId =
        String(payload.orderId) === String(dbOrderId) ||
        String(payload.code || '') === String(codeOrderId);
      if (!matchesId) return;

      setOrder(prev => ({
        ...prev,
        status: payload.status || prev?.status,
        captainName: payload.riderName || prev?.captainName,
        captainPhone: payload.riderPhone || prev?.captainPhone
      }));
      fetchLatestOrder();
    });

    return () => {
      socket.disconnect();
    };
  }, [dbOrderId, codeOrderId, userZoomedOrPanned, fetchLatestOrder]);

  const deliveryAddress =
    typeof order?.deliveryAddress === 'string' && order.deliveryAddress.trim()
      ? order.deliveryAddress
      : selectedLocation?.formattedAddress || selectedLocation?.area || 'Delivery address not specified';

  const otpCode = order?.deliveryOtp || order?.otp || '----';
  const riderName = order?.captainName || order?.riderName || 'Assigned Captain';
  const riderPhone = order?.captainPhone || order?.riderPhone || '';
  const vehicleInfo = order?.captainVehicle || 'Delivery Partner';

  const initialMapCenter = captainCoords || customerCoords || storeCoords;

  const handleRecenter = () => {
    setUserZoomedOrPanned(false);
    const target = captainCoords || customerCoords || storeCoords;
    if (target && mapRef.current) {
      mapRef.current.animateToRegion({
        ...target,
        latitudeDelta: 0.015,
        longitudeDelta: 0.015
      }, 400);
    }
  };

  const openRiderInMaps = () => {
    const target = captainCoords || customerCoords;
    if (!target) return;
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${target.latitude},${target.longitude}`);
  };

  return (
    <SafeScreen backgroundColor={colors.background}>
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
        {/* Live Map or Awaiting Dispatch */}
        {isLiveDelivery ? (
          <View style={styles.mapCard}>
            <View style={styles.mapHeader}>
              <View>
                <Text style={styles.etaTitle}>
                  {statusLower === 'delivered' ? 'Order Delivered' : 'Live Captain Tracking'}
                </Text>
                <Text style={styles.orderCodeLabel}>
                  Order #{codeOrderId} {captainCoords ? `• ${captainSpeed} km/h` : ''}
                </Text>
              </View>
              <View style={styles.liveBadge}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>{statusLower === 'delivered' ? 'DONE' : 'LIVE'}</Text>
              </View>
            </View>

            {initialMapCenter ? (
              <View style={styles.mapWrap}>
                <MapView
                  ref={mapRef}
                  style={styles.map}
                  initialRegion={{
                    latitude: initialMapCenter.latitude,
                    longitude: initialMapCenter.longitude,
                    latitudeDelta: 0.018,
                    longitudeDelta: 0.018
                  }}
                  onPanDrag={() => setUserZoomedOrPanned(true)}
                >
                  {storeCoords && (
                    <Marker coordinate={storeCoords} title={order?.store?.name || 'Pet Store'} pinColor="#10B981" />
                  )}
                  {customerCoords && (
                    <Marker coordinate={customerCoords} title="Your Delivery Pin" pinColor="#EF4444" />
                  )}
                  {captainCoords && customerCoords && (
                    <Polyline
                      coordinates={[captainCoords, customerCoords]}
                      strokeColor="#F59E0B"
                      strokeWidth={3}
                      lineDashPattern={[6, 4]}
                    />
                  )}
                  {captainCoords && (
                    <Marker
                      coordinate={captainCoords}
                      title={riderName}
                      description={`Speed: ${captainSpeed} km/h`}
                      rotation={captainHeading}
                      anchor={{ x: 0.5, y: 0.5 }}
                    >
                      <Image
                        source={require('../../assets/rider-avatar.jpg')}
                        style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: '#FFB703' }}
                        resizeMode="cover"
                      />
                    </Marker>
                  )}
                </MapView>
                {userZoomedOrPanned && (
                  <TouchableOpacity style={styles.recenterBtn} onPress={handleRecenter}>
                    <Ionicons name="locate" size={16} color="#0F172A" />
                    <Text style={styles.recenterText}>Recenter</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <Text style={styles.etaSub}>Waiting for captain GPS signal...</Text>
            )}

            {captainCoords ? (
              <View style={styles.gpsMetaRow}>
                <Text style={styles.gpsMetaText}>
                  GPS: {captainCoords.latitude.toFixed(5)}, {captainCoords.longitude.toFixed(5)}
                  {lastUpdatedAt ? ` • ${new Date(lastUpdatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''}
                </Text>
                <TouchableOpacity onPress={openRiderInMaps}>
                  <Text style={styles.openMapsLink}>Open in Maps ↗</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={styles.etaSub}>Captain is heading out — waiting for live GPS signal...</Text>
            )}

            <View style={styles.otpBanner}>
              <Text style={styles.otpLabel}>Delivery Verification Code</Text>
              <Text style={styles.otpValue}>{otpCode}</Text>
            </View>
          </View>
        ) : (
          <View style={styles.etaCard}>
            <View style={styles.etaHeader}>
              <Text style={styles.etaTitle}>Awaiting Captain Dispatch</Text>
            </View>
            <Text style={styles.etaSub}>
              Your order ({codeOrderId || 'Pending'}) is being prepared ({String(order?.status || 'placed').replace(/_/g, ' ')}). Live map tracking will appear once the captain starts delivery.
            </Text>
            {otpCode !== '----' && (
              <View style={styles.otpBanner}>
                <Text style={styles.otpLabel}>Delivery Verification Code</Text>
                <Text style={styles.otpValue}>{otpCode}</Text>
              </View>
            )}
          </View>
        )}

        {/* Rider Info Card (Only shown when assigned) */}
        {isLiveDelivery && (
          <View style={styles.riderCard}>
            <Image
              source={require('../../assets/rider-avatar.jpg')}
              style={styles.riderAvatarImg}
              resizeMode="cover"
            />
            <View style={styles.riderInfo}>
              <Text style={styles.riderName}>{riderName}</Text>
              <Text style={styles.riderSub}>{vehicleInfo}</Text>
            </View>
            {riderPhone ? (
              <TouchableOpacity
                style={styles.callBtn}
                onPress={() => Linking.openURL(`tel:${riderPhone}`)}
              >
                <Ionicons name="call" size={18} color="#FFF" />
              </TouchableOpacity>
            ) : null}
          </View>
        )}

        {/* Delivery Address */}
        <View style={styles.addressCard}>
          <Ionicons name="location" size={20} color={colors.primaryDark} />
          <View style={{ flex: 1 }}>
            <Text style={styles.addressTitle}>Delivery Location</Text>
            <Text style={styles.addressText}>{deliveryAddress}</Text>
            {user?.email ? (
              <Text style={styles.emailHint}>Account: {user.email}</Text>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: 16,
  },
  mapCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  mapHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  orderCodeLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    marginTop: 2,
  },
  mapWrap: {
    height: 250,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  map: {
    flex: 1,
  },
  gpsMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  gpsMetaText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  openMapsLink: {
    fontSize: 11,
    color: '#D97706',
    fontWeight: '800',
  },
  recenterBtn: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    backgroundColor: '#FFB703',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    elevation: 3,
  },
  recenterText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
  },
  etaCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  etaHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  etaTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#15803D',
  },
  liveText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#15803D',
  },
  etaSub: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 6,
  },
  otpBanner: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  otpLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  otpValue: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.textPrimary,
    letterSpacing: 4,
    marginTop: 2,
  },
  riderCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  riderAvatarImg: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#FFB703',
  },
  riderInfo: {
    flex: 1,
    marginLeft: 12,
  },
  riderName: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  riderSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  callBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addressCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  addressTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  addressText: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  emailHint: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 4,
  },
});
