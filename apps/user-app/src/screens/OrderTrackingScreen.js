import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
  Image,
  Platform,
  UIManager,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { normalizeOrder } from '../context/OrderContext';
import { api } from '../services/api';
import { colors } from '../theme/colors';

const SOCKET_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api').replace(/\/api\/?$/, '');

const toValidCoords = (lat, lng) => {
  if (lat === null || lat === undefined || lng === null || lng === undefined || lat === '' || lng === '') {
    return null;
  }
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return null;
  if (nLat === 0 && nLng === 0) return null;
  if (nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) return null;
  return { latitude: nLat, longitude: nLng };
};

const isWebViewSupported = () => {
  if (Platform.OS === 'web') return false;
  try {
    return Boolean(
      UIManager?.getViewManagerConfig?.('RNCWebView') ||
      UIManager?.RNCWebView
    );
  } catch (_) {
    return false;
  }
};

function buildTrackingMapHtml(initialPayload) {
  const safeJson = JSON.stringify(initialPayload || {}).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body, #map { width: 100%; height: 100%; background: #F1F5F9; overflow: hidden; }
    .pin-wrap { display: flex; align-items: center; justify-content: center; }
    .pin-circle {
      width: 32px; height: 32px; border-radius: 50%;
      border: 2.5px solid #FFFFFF; box-shadow: 0 2px 8px rgba(15,23,42,0.35);
      display: flex; align-items: center; justify-content: center; color: #FFF;
      font-family: -apple-system, BlinkMacSystemFont, sans-serif; font-size: 14px; font-weight: 800;
    }
    .store-pin { background: #059669; }
    .cust-pin { background: #DC2626; }
    .rider-pin {
      width: 36px; height: 36px; border-radius: 50%;
      background: #FFB703; border: 2.5px solid #FFFFFF;
      box-shadow: 0 3px 10px rgba(15,23,42,0.4);
      display: flex; align-items: center; justify-content: center;
      color: #0F172A; font-size: 16px; font-weight: 900;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    (function() {
      var initData = ${safeJson};
      var center = initData.initialCenter || { latitude: 17.3850, longitude: 78.4867 };
      var map = L.map('map', { zoomControl: false, attributionControl: false }).setView([center.latitude, center.longitude], 15);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 19
      }).addTo(map);

      var storeMarker = null;
      var customerMarker = null;
      var riderMarker = null;
      var routeLine = null;
      var hasAutoFitted = false;

      map.on('dragstart', function() {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'USER_PANNED' }));
        }
      });

      function makeIcon(cls, html, size) {
        return L.divIcon({
          className: 'pin-wrap',
          html: '<div class="' + cls + '">' + html + '</div>',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2]
        });
      }

      function renderState(d, forceFit) {
        if (!d) return;
        if (d.storeCoords) {
          var sPos = [d.storeCoords.latitude, d.storeCoords.longitude];
          if (!storeMarker) {
            storeMarker = L.marker(sPos, { icon: makeIcon('pin-circle store-pin', '🏪', 32) }).addTo(map);
          } else {
            storeMarker.setLatLng(sPos);
          }
          storeMarker.bindTooltip(d.storeName || 'Pet Store', { direction: 'top', offset: [0, -14] });
        }

        if (d.customerCoords) {
          var cPos = [d.customerCoords.latitude, d.customerCoords.longitude];
          if (!customerMarker) {
            customerMarker = L.marker(cPos, { icon: makeIcon('pin-circle cust-pin', '🏠', 32) }).addTo(map);
          } else {
            customerMarker.setLatLng(cPos);
          }
          customerMarker.bindTooltip('Delivery Location', { direction: 'top', offset: [0, -14] });
        }

        if (d.riderPinCoords) {
          var rPos = [d.riderPinCoords.latitude, d.riderPinCoords.longitude];
          var rot = d.isOutForDelivery ? (Number(d.captainHeading) || 0) : 0;
          var rHtml = '<div style="transform:rotate(' + rot + 'deg)">🛵</div>';
          if (!riderMarker) {
            riderMarker = L.marker(rPos, { icon: makeIcon('rider-pin', rHtml, 36), zIndexOffset: 500 }).addTo(map);
          } else {
            riderMarker.setLatLng(rPos);
            riderMarker.setIcon(makeIcon('rider-pin', rHtml, 36));
          }
          riderMarker.bindTooltip(d.isOutForDelivery ? (d.riderName || 'Rider') : 'Waiting at Store', { direction: 'top', offset: [0, -16] });
        }

        if (d.riderPinCoords && d.customerCoords) {
          var pts = [
            [d.riderPinCoords.latitude, d.riderPinCoords.longitude],
            [d.customerCoords.latitude, d.customerCoords.longitude]
          ];
          if (!routeLine) {
            routeLine = L.polyline(pts, { color: '#F59E0B', weight: 4, dashArray: '7, 6', opacity: 0.9 }).addTo(map);
          } else {
            routeLine.setLatLngs(pts);
          }
        }

        if (forceFit || !hasAutoFitted) {
          var bounds = [];
          if (d.storeCoords) bounds.push([d.storeCoords.latitude, d.storeCoords.longitude]);
          if (d.customerCoords) bounds.push([d.customerCoords.latitude, d.customerCoords.longitude]);
          if (d.riderPinCoords) bounds.push([d.riderPinCoords.latitude, d.riderPinCoords.longitude]);
          if (bounds.length >= 2) {
            map.fitBounds(bounds, { padding: [38, 38], maxZoom: 16 });
            hasAutoFitted = true;
          } else if (bounds.length === 1) {
            map.setView(bounds[0], 15);
            hasAutoFitted = true;
          }
        } else if (d.isOutForDelivery && !d.userZoomedOrPanned && d.riderPinCoords) {
          map.panTo([d.riderPinCoords.latitude, d.riderPinCoords.longitude], { animate: true });
        }
      }

      window.updateTrackingMarkers = function(nextData) {
        renderState(nextData, false);
      };
      window.recenterTrackingMap = function(nextData) {
        renderState(nextData, true);
      };

      renderState(initData, true);
    })();
  </script>
</body>
</html>`;
}

export default function OrderTrackingScreen({ route }) {
  const insets = useSafeAreaInsets();
  const { user, selectedLocation } = useAuth();
  const rawOrderParam = route?.params?.order || (route?.params?.orderId ? { _id: route.params.orderId, orderId: route.params.orderId } : {});
  const initialOrder = normalizeOrder(rawOrderParam) || {};
  const [order, setOrder] = useState(initialOrder);
  const [captainCoords, setCaptainCoords] = useState(
    toValidCoords(initialOrder?.captainLat, initialOrder?.captainLon)
  );
  const [captainHeading, setCaptainHeading] = useState(Number(initialOrder?.captainHeading || 0) || 0);
  const [captainSpeed, setCaptainSpeed] = useState(Number(initialOrder?.captainSpeed || 0) || 0);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(initialOrder?.lastLocationUpdate || null);
  const [userZoomedOrPanned, setUserZoomedOrPanned] = useState(false);
  const [mapLoadFailed, setMapLoadFailed] = useState(false);
  const webMapRef = useRef(null);
  const canRenderWebView = useMemo(() => isWebViewSupported(), []);

  const dbOrderId = order?._id || order?.id;
  const codeOrderId = order?.orderId || order?.id || 'ORDER';
  const statusLower = String(order?.status || 'placed').toLowerCase().replace(/\s+/g, '_');
  const isOutForDelivery = ['picked_up', 'out_for_delivery', 'arrived', 'delivered'].includes(statusLower);
  const isRiderAssigned = ['assigned_rider', 'accepted', 'picked_up', 'out_for_delivery', 'arrived', 'delivered'].includes(statusLower);

  const statusHeadline =
    statusLower === 'delivered'
      ? 'Order Delivered'
      : statusLower === 'arrived'
        ? 'Rider Arrived at Your Location'
        : statusLower === 'out_for_delivery' || statusLower === 'picked_up'
          ? 'Live Delivery Tracking'
          : statusLower === 'assigned_rider' || statusLower === 'accepted'
            ? 'Rider Assigned • Waiting for Pickup'
            : statusLower === 'confirmed' || statusLower === 'store_preparing'
              ? 'Order Confirmed • Waiting for Pickup'
              : statusLower === 'cancelled'
                ? 'Order Cancelled'
                : 'Order Placed • Awaiting Store Confirmation';

  const customerCoords = useMemo(() => (
    toValidCoords(
      order?.shippingAddress?.lat ?? selectedLocation?.lat,
      order?.shippingAddress?.lng ?? selectedLocation?.lng
    )
  ), [order?.shippingAddress?.lat, order?.shippingAddress?.lng, selectedLocation?.lat, selectedLocation?.lng]);

  const storeCoords = useMemo(() => (
    toValidCoords(order?.store?.lat, order?.store?.lng)
  ), [order?.store?.lat, order?.store?.lng]);

  const fetchLatestOrder = useCallback(async () => {
    const lookupId = dbOrderId || codeOrderId;
    if (!lookupId || lookupId === 'ORDER') return;
    try {
      const fresh = await api.getOrderById(lookupId);
      if (fresh) {
        const norm = normalizeOrder(fresh);
        if (norm) {
          setOrder(norm);
          const nextCapt = toValidCoords(norm.captainLat, norm.captainLon);
          if (nextCapt) {
            setCaptainCoords(nextCapt);
            setCaptainHeading(Number(norm.captainHeading || 0) || 0);
            setCaptainSpeed(Number(norm.captainSpeed || 0) || 0);
            if (norm.lastLocationUpdate) setLastUpdatedAt(norm.lastLocationUpdate);
          }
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
    if (!dbOrderId && (!codeOrderId || codeOrderId === 'ORDER')) return;

    const socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
    const joinAll = () => {
      if (dbOrderId) socket.emit('join_order', String(dbOrderId));
      if (codeOrderId && String(codeOrderId) !== String(dbOrderId)) {
        socket.emit('join_order', String(codeOrderId));
      }
    };

    socket.on('connect', joinAll);

    socket.on('captain_location_changed', (payload) => {
      if (!payload) return;
      const matchesId =
        String(payload.orderId) === String(dbOrderId) ||
        String(payload.orderId) === String(codeOrderId) ||
        String(payload.code || '') === String(codeOrderId);
      if (!matchesId) return;

      const next = toValidCoords(payload.lat, payload.lon);
      if (!next) return;
      setCaptainCoords(next);
      if (payload.heading != null && Number.isFinite(Number(payload.heading))) setCaptainHeading(Number(payload.heading));
      if (payload.speed != null && Number.isFinite(Number(payload.speed))) setCaptainSpeed(Number(payload.speed));
      if (payload.lastLocationUpdate) setLastUpdatedAt(payload.lastLocationUpdate);
    });

    socket.on('order_status_changed', (payload) => {
      if (!payload) return;
      const matchesId =
        String(payload.orderId) === String(dbOrderId) ||
        String(payload.code || '') === String(codeOrderId);
      if (!matchesId) return;

      setOrder((prev) => ({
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
  }, [dbOrderId, codeOrderId, fetchLatestOrder]);

  const deliveryAddress =
    typeof order?.deliveryAddress === 'string' && order.deliveryAddress.trim()
      ? order.deliveryAddress
      : selectedLocation?.formattedAddress || selectedLocation?.area || 'Delivery address not specified';

  const otpCode = order?.deliveryOtp || order?.otp || '----';
  const riderName = order?.captainName || order?.riderName || 'Assigned Captain';
  const riderPhone = order?.captainPhone || order?.riderPhone || '';
  const vehicleInfo = order?.captainVehicle || 'Delivery Partner';

  const riderPinCoords = (isOutForDelivery && captainCoords) ? captainCoords : storeCoords;
  const initialMapCenter = (isOutForDelivery ? captainCoords : null) || storeCoords || customerCoords;

  const mapPayload = useMemo(() => ({
    initialCenter: initialMapCenter,
    storeCoords,
    customerCoords,
    riderPinCoords,
    storeName: order?.store?.name || 'Pet Store',
    riderName,
    isOutForDelivery,
    captainHeading,
    userZoomedOrPanned,
  }), [initialMapCenter, storeCoords, customerCoords, riderPinCoords, order?.store?.name, riderName, isOutForDelivery, captainHeading, userZoomedOrPanned]);

  const initialHtmlRef = useRef(null);
  if (!initialHtmlRef.current && initialMapCenter) {
    initialHtmlRef.current = buildTrackingMapHtml(mapPayload);
  }

  useEffect(() => {
    if (!canRenderWebView || !webMapRef.current || !initialMapCenter) return;
    const js = `window.updateTrackingMarkers && window.updateTrackingMarkers(${JSON.stringify(mapPayload)}); true;`;
    webMapRef.current.injectJavaScript(js);
  }, [canRenderWebView, initialMapCenter, mapPayload]);

  const handleRecenter = () => {
    setUserZoomedOrPanned(false);
    if (canRenderWebView && webMapRef.current) {
      const payload = { ...mapPayload, userZoomedOrPanned: false };
      webMapRef.current.injectJavaScript(`window.recenterTrackingMap && window.recenterTrackingMap(${JSON.stringify(payload)}); true;`);
    }
  };

  const openRiderInMaps = () => {
    const target = riderPinCoords || customerCoords || storeCoords;
    if (!target) return;
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${target.latitude},${target.longitude}`);
  };

  return (
    <View style={styles.screenRoot}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 16 }}
      >
        <View style={styles.mapCard}>
          <View style={styles.mapHeader}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.etaTitle}>{statusHeadline}</Text>
              <Text style={styles.orderCodeLabel}>
                Order #{codeOrderId}
                {isOutForDelivery && captainCoords ? ` • ${captainSpeed} km/h` : ''}
              </Text>
            </View>
            <View style={[styles.liveBadge, !isOutForDelivery && { backgroundColor: '#FEF3C7' }]}>
              <View style={[styles.liveDot, !isOutForDelivery && { backgroundColor: '#D97706' }]} />
              <Text style={[styles.liveText, !isOutForDelivery && { color: '#92400E' }]}>
                {statusLower === 'delivered' ? 'DONE' : statusLower === 'cancelled' ? 'CANCELLED' : isOutForDelivery ? 'LIVE' : 'ACTIVE'}
              </Text>
            </View>
          </View>

          {initialMapCenter && canRenderWebView && !mapLoadFailed && initialHtmlRef.current ? (
            <View style={styles.mapWrap}>
              <WebView
                ref={webMapRef}
                originWhitelist={['*']}
                source={{ html: initialHtmlRef.current }}
                style={styles.map}
                javaScriptEnabled
                domStorageEnabled
                scrollEnabled={false}
                nestedScrollEnabled
                onError={() => setMapLoadFailed(true)}
                onMessage={(e) => {
                  try {
                    const msg = JSON.parse(e?.nativeEvent?.data || '{}');
                    if (msg?.type === 'USER_PANNED') setUserZoomedOrPanned(true);
                  } catch (_) {}
                }}
              />
              {userZoomedOrPanned && (
                <TouchableOpacity style={styles.recenterBtn} onPress={handleRecenter}>
                  <Ionicons name="locate" size={16} color="#0F172A" />
                  <Text style={styles.recenterText}>Recenter</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : initialMapCenter ? (
            <View style={styles.mapFallbackCard}>
              <Ionicons name="map-outline" size={28} color="#D97706" />
              <Text style={styles.mapFallbackTitle}>Live Route Ready</Text>
              <Text style={styles.mapFallbackSub}>
                {riderPinCoords
                  ? `Store / Rider: ${riderPinCoords.latitude.toFixed(4)}, ${riderPinCoords.longitude.toFixed(4)}`
                  : `Delivery: ${initialMapCenter.latitude.toFixed(4)}, ${initialMapCenter.longitude.toFixed(4)}`}
              </Text>
              <TouchableOpacity style={styles.openMapFallbackBtn} onPress={openRiderInMaps}>
                <Ionicons name="navigate" size={15} color="#0F172A" />
                <Text style={styles.openMapFallbackText}>Open Live Map in Google Maps ↗</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <Text style={styles.etaSub}>Fetching store & delivery coordinates...</Text>
          )}

          {initialMapCenter && (
            <View style={styles.gpsMetaRow}>
              <Text style={styles.gpsMetaText}>
                {isOutForDelivery && captainCoords
                  ? `GPS: ${captainCoords.latitude.toFixed(5)}, ${captainCoords.longitude.toFixed(5)}${lastUpdatedAt ? ` • ${new Date(lastUpdatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''}`
                  : isRiderAssigned
                    ? `${riderName} assigned • Preparing pickup`
                    : `Store: ${order?.store?.name || 'Partner Store'}`}
              </Text>
              <TouchableOpacity onPress={openRiderInMaps}>
                <Text style={styles.openMapsLink}>Open in Maps ↗</Text>
              </TouchableOpacity>
            </View>
          )}

          {(!isOutForDelivery || !captainCoords) && (
            <Text style={styles.etaSub}>
              {isRiderAssigned
                ? `${riderName} is assigned and heading to pick up your order from ${order?.store?.name || 'the store'}.`
                : `Your order is active at ${order?.store?.name || 'the store'}. Live GPS moves automatically once the rider picks up.`}
            </Text>
          )}

          {otpCode !== '----' && statusLower !== 'cancelled' && (
            <View style={styles.otpBanner}>
              <Text style={styles.otpLabel}>Fixed Delivery Verification OTP</Text>
              <Text style={styles.otpValue}>{otpCode}</Text>
            </View>
          )}
        </View>

        {isRiderAssigned && (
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
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: colors.background,
  },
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
    backgroundColor: '#F1F5F9',
  },
  map: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  mapFallbackCard: {
    height: 170,
    borderRadius: 14,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 6,
  },
  mapFallbackTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  mapFallbackSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  openMapFallbackBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFB703',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  openMapFallbackText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  gpsMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  gpsMetaText: {
    flex: 1,
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '600',
    paddingRight: 8,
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
  etaTitle: {
    fontSize: 17,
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
    marginTop: 8,
    lineHeight: 17,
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
