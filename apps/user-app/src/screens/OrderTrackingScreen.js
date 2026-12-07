import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker } from 'react-native-maps';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';

const SOCKET_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api').replace(/\/api\/?$/, '');

export default function OrderTrackingScreen({ route }) {
  const { user, selectedLocation } = useAuth();
  const initialOrder = route.params?.order || {};
  const [order, setOrder] = useState(initialOrder);
  const [captainCoords, setCaptainCoords] = useState(
    initialOrder.captainLat && initialOrder.captainLon
      ? { latitude: Number(initialOrder.captainLat), longitude: Number(initialOrder.captainLon) }
      : null
  );
  const [userZoomedOrPanned, setUserZoomedOrPanned] = useState(false);
  const mapRef = useRef(null);

  const orderId = order._id || order.id;
  const statusLower = (order.status || '').toLowerCase().replace(/\s+/g, '_');
  const isLiveDelivery = ['out_for_delivery', 'arrived', 'delivered'].includes(statusLower);

  useEffect(() => {
    if (!orderId) return;

    const socket = io(SOCKET_URL, { transports: ['websocket'] });
    socket.on('connect', () => {
      socket.emit('join_order', orderId);
    });

    socket.on('captain_location_changed', (payload) => {
      if (payload && String(payload.orderId) === String(orderId) && payload.lat != null && payload.lon != null) {
        const next = { latitude: Number(payload.lat), longitude: Number(payload.lon) };
        setCaptainCoords(next);
        // Only auto-center if user hasn't manually zoomed/panned
        if (!userZoomedOrPanned && mapRef.current) {
          mapRef.current.animateToRegion({
            ...next,
            latitudeDelta: 0.015,
            longitudeDelta: 0.015
          }, 500);
        }
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [orderId, userZoomedOrPanned]);

  const deliveryAddress =
    order.deliveryAddress ||
    selectedLocation?.formattedAddress ||
    selectedLocation?.area ||
    'Delivery address not specified';

  const otpCode = order.deliveryOtp || order.otp || '----';
  const riderName = order.captainName || order.riderName || 'Assigned Captain';
  const riderPhone = order.captainPhone || order.riderPhone || '';
  const vehicleInfo = order.captainVehicle || 'Delivery Partner';

  const handleRecenter = () => {
    setUserZoomedOrPanned(false);
    if (captainCoords && mapRef.current) {
      mapRef.current.animateToRegion({
        ...captainCoords,
        latitudeDelta: 0.015,
        longitudeDelta: 0.015
      }, 400);
    }
  };

  return (
    <SafeScreen backgroundColor={colors.background}>
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
        {/* Live Map or Awaiting Dispatch */}
        {isLiveDelivery ? (
          <View style={styles.mapCard}>
            <View style={styles.mapHeader}>
              <Text style={styles.etaTitle}>
                {statusLower === 'delivered' ? 'Order Delivered' : 'Live Captain Tracking'}
              </Text>
              <View style={styles.liveBadge}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>LIVE</Text>
              </View>
            </View>

            {captainCoords ? (
              <View style={styles.mapWrap}>
                <MapView
                  ref={mapRef}
                  style={styles.map}
                  initialRegion={{
                    latitude: captainCoords.latitude,
                    longitude: captainCoords.longitude,
                    latitudeDelta: 0.015,
                    longitudeDelta: 0.015
                  }}
                  onPanDrag={() => setUserZoomedOrPanned(true)}
                  onRegionChangeComplete={() => {}}
                >
                  <Marker coordinate={captainCoords} title={riderName} description="Delivery Captain">
                    <Image
                      source={require('../../assets/rider-avatar.jpg')}
                      style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: '#FFB703' }}
                      resizeMode="cover"
                    />
                  </Marker>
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
              Your order ({orderId || 'Pending'}) is being prepared. Live map tracking will appear once the captain starts delivery.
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
  mapWrap: {
    height: 240,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  map: {
    flex: 1,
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
  riderIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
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
