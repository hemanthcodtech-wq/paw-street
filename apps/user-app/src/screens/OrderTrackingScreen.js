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
import { copyToClipboard } from '../utils/clipboard';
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
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css" />
  <script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body, #map { width: 100%; height: 100%; background: #E5E7EB; overflow: hidden; }
    .paw-pin-wrap { background: transparent; border: none; }
    .paw-pin-col {
      display: flex; flex-direction: column; align-items: center;
      transform: translate(-50%, -100%);
      pointer-events: none;
    }
    .paw-label {
      color: #FFFFFF; font-family: -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
      font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 999px;
      white-space: nowrap; margin-bottom: 3px; box-shadow: 0 2px 6px rgba(15,23,42,0.35);
      border: 1px solid rgba(255,255,255,0.65);
    }
    .paw-circle {
      width: 34px; height: 34px; border-radius: 50%;
      border: 2.5px solid #FFFFFF; box-shadow: 0 3px 10px rgba(15,23,42,0.4);
      display: flex; align-items: center; justify-content: center;
    }
    .paw-rider-circle {
      width: 38px; height: 38px; border-radius: 50%;
      background: #FFB703; border: 2.5px solid #FFFFFF;
      box-shadow: 0 4px 12px rgba(15,23,42,0.45);
      display: flex; align-items: center; justify-content: center;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    (function() {
      var initData = ${safeJson};
      if (typeof L === 'undefined') {
        document.getElementById('map').innerHTML = '<div style="padding:20px;font-family:sans-serif;color:#475569;text-align:center;">Map library loading failed. Tap Open in Maps below.</div>';
        return;
      }
      var center = initData.initialCenter || initData.customerCoords || initData.storeCoords || { latitude: 17.3850, longitude: 78.4867 };
      var map = L.map('map', { zoomControl: false, attributionControl: false }).setView([center.latitude, center.longitude], 16);

      // Google Street Raster Tiles (keyless, fast, crisp Indian street detail)
      L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
        subdomains: ['0', '1', '2', '3'],
        maxZoom: 20
      }).addTo(map);

      var storeMarker = null;
      var customerMarker = null;
      var riderMarker = null;
      var routeLine = null;
      var hasAutoFitted = false;
      var lastSignature = '';

      map.on('dragstart', function() {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'USER_PANNED' }));
        }
      });

      var HOME_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="#FFFFFF"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>';
      var STORE_HOME_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="#FFFFFF"><path d="M12 3L2 12h3v8h6v-5h2v5h6v-8h3L12 3z"/></svg>';
      var RIDER_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="#0F172A"><path d="M19 7c0-1.1-.9-2-2-2h-3v2h3v2.65L13.52 14H10V9H6c-2.21 0-4 1.79-4 4v3h2c0 1.66 1.34 3 3 3s3-1.34 3-3h4.48L19 10.35V7zM7 17c-.55 0-1-.45-1-1h2c0 .55-.45 1-1 1zm12-4c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3zm0 4c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1z"/></svg>';

      function makeBadgeIcon(bg, svgHtml, labelText, labelBg, offsetX) {
        var shift = offsetX ? ('margin-left:' + offsetX + 'px;') : '';
        return L.divIcon({
          className: 'paw-pin-wrap',
          html: '<div class="paw-pin-col" style="' + shift + '">' +
            '<div class="paw-label" style="background:' + (labelBg || '#0F172A') + '">' + String(labelText || '').replace(/</g, '&lt;') + '</div>' +
            '<div class="paw-circle" style="background:' + bg + '">' + svgHtml + '</div>' +
          '</div>',
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });
      }

      function makeRiderIcon(labelText, rotDeg) {
        return L.divIcon({
          className: 'paw-pin-wrap',
          html: '<div class="paw-pin-col">' +
            '<div class="paw-label" style="background:#0F172A;color:#FFB703">' + String(labelText || 'Rider').replace(/</g, '&lt;') + '</div>' +
            '<div class="paw-rider-circle" style="transform:rotate(' + (Number(rotDeg) || 0) + 'deg)">' + RIDER_SVG + '</div>' +
          '</div>',
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });
      }

      function isVeryClose(a, b) {
        if (!a || !b) return false;
        return Math.abs(a.latitude - b.latitude) < 0.00025 && Math.abs(a.longitude - b.longitude) < 0.00025;
      }

      function renderState(d, forceFit) {
        if (!d) return;

        var overlapStoreUser = isVeryClose(d.storeCoords, d.customerCoords);

        if (d.storeCoords) {
          var sPos = [d.storeCoords.latitude, d.storeCoords.longitude];
          var sIcon = makeBadgeIcon('#059669', STORE_HOME_SVG, d.storeName || 'Store', '#065F46', overlapStoreUser ? -22 : 0);
          if (!storeMarker) {
            storeMarker = L.marker(sPos, { icon: sIcon, zIndexOffset: 200 }).addTo(map);
          } else {
            storeMarker.setLatLng(sPos);
            storeMarker.setIcon(sIcon);
          }
        }

        if (d.customerCoords) {
          var cPos = [d.customerCoords.latitude, d.customerCoords.longitude];
          var cIcon = makeBadgeIcon('#2563EB', HOME_SVG, 'You', '#1D4ED8', overlapStoreUser ? 22 : 0);
          if (!customerMarker) {
            customerMarker = L.marker(cPos, { icon: cIcon, zIndexOffset: 300 }).addTo(map);
          } else {
            customerMarker.setLatLng(cPos);
            customerMarker.setIcon(cIcon);
          }
        }

        if (d.isRiderAssigned && d.riderPinCoords) {
          var rPos = [d.riderPinCoords.latitude, d.riderPinCoords.longitude];
          var rLabel = d.captainCoords ? (d.riderName || 'Live Rider') : (d.riderName || 'Rider Assigned');
          var rIcon = makeRiderIcon(rLabel, d.captainCoords ? d.captainHeading : 0);
          if (!riderMarker) {
            riderMarker = L.marker(rPos, { icon: rIcon, zIndexOffset: 600 }).addTo(map);
          } else {
            riderMarker.setLatLng(rPos);
            riderMarker.setIcon(rIcon);
          }
        } else if (riderMarker) {
          map.removeLayer(riderMarker);
          riderMarker = null;
        }

        // Draw crisp road-following Blue route line from active Rider/Store to User Location
        var startCoord = (d.isRiderAssigned && d.captainCoords) ? d.captainCoords : (d.storeCoords || d.riderPinCoords);
        if (startCoord && d.customerCoords) {
          var pts = (Array.isArray(d.routeCoords) && d.routeCoords.length >= 2)
            ? d.routeCoords
            : [
                [startCoord.latitude, startCoord.longitude],
                [d.customerCoords.latitude, d.customerCoords.longitude]
              ];
          if (!routeLine) {
            routeLine = L.polyline(pts, {
              color: '#2563EB',
              weight: 5,
              opacity: 0.92,
              lineJoin: 'round',
              lineCap: 'round'
            }).addTo(map);
          } else {
            routeLine.setLatLngs(pts);
          }
        }

        var bounds = [];
        if (d.storeCoords) bounds.push([d.storeCoords.latitude, d.storeCoords.longitude]);
        if (d.customerCoords) bounds.push([d.customerCoords.latitude, d.customerCoords.longitude]);
        if (d.isRiderAssigned && d.captainCoords) bounds.push([d.captainCoords.latitude, d.captainCoords.longitude]);
        if (Array.isArray(d.routeCoords) && d.routeCoords.length >= 2) {
          for (var i = 0; i < d.routeCoords.length; i += Math.max(1, Math.floor(d.routeCoords.length / 12))) {
            bounds.push(d.routeCoords[i]);
          }
        }

        var sig = (d.storeCoords ? 'S' : '') + (d.customerCoords ? 'C' : '') + (d.captainCoords ? 'R' : '') + (Array.isArray(d.routeCoords) && d.routeCoords.length >= 2 ? 'P' : '');

        if (forceFit || !hasAutoFitted || (sig !== lastSignature && !d.userZoomedOrPanned)) {
          lastSignature = sig;
          if (bounds.length >= 2 && !isVeryClose(bounds[0], bounds[1])) {
            map.fitBounds(bounds, { padding: [52, 52], maxZoom: 16 });
            hasAutoFitted = true;
          } else if (bounds.length >= 1) {
            map.setView(bounds[0], 16);
            hasAutoFitted = true;
          }
        } else if (d.isRiderAssigned && d.captainCoords && !d.userZoomedOrPanned) {
          map.panTo([d.captainCoords.latitude, d.captainCoords.longitude], { animate: true });
        }
      }

      window.updateTrackingMarkers = function(nextData) {
        renderState(nextData, false);
      };
      window.recenterTrackingMap = function(nextData) {
        renderState(nextData, true);
      };

      renderState(initData, true);
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'MAP_READY' }));
      }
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
  const [roadRoutePoints, setRoadRoutePoints] = useState([]);
  const [roadDistanceKm, setRoadDistanceKm] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const webMapRef = useRef(null);
  const lastRoutedRef = useRef({ sLat: null, sLng: null, eLat: null, eLng: null, at: 0 });
  const canRenderWebView = useMemo(() => isWebViewSupported(), []);

  const dbOrderId = order?._id || order?.id;
  const codeOrderId = order?.orderId || order?.id || 'ORDER';
  const statusLower = String(order?.status || 'placed').toLowerCase().replace(/\s+/g, '_');
  const isOutForDelivery = ['picked_up', 'out_for_delivery', 'arrived', 'delivered'].includes(statusLower);
  const isRiderAssigned = Boolean(
    order?.assignedRider ||
    order?.assignedDeliveryBoyId ||
    ['assigned_rider', 'accepted', 'picked_up', 'out_for_delivery', 'arrived', 'delivered'].includes(statusLower)
  );

  const statusHeadline =
    statusLower === 'delivered'
      ? 'Order Delivered'
      : statusLower === 'arrived'
        ? 'Rider Arrived at Your Location'
        : statusLower === 'out_for_delivery' || statusLower === 'picked_up'
          ? 'Live Delivery Tracking'
          : isRiderAssigned
            ? 'Rider Assigned • Live Tracking Active'
            : statusLower === 'confirmed' || statusLower === 'store_preparing'
              ? 'Order Confirmed • Preparing Order'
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

  const riderPinCoords = (isRiderAssigned && captainCoords) ? captainCoords : storeCoords;
  const routeStartCoord = (isRiderAssigned && captainCoords) ? captainCoords : storeCoords;
  const initialMapCenter = (isRiderAssigned ? captainCoords : null) || storeCoords || customerCoords;

  useEffect(() => {
    if (!routeStartCoord || !customerCoords) return;
    const prev = lastRoutedRef.current;
    const movedStart =
      prev.sLat === null ||
      Math.abs(routeStartCoord.latitude - prev.sLat) > 0.00025 ||
      Math.abs(routeStartCoord.longitude - prev.sLng) > 0.00025;
    const movedEnd =
      prev.eLat === null ||
      Math.abs(customerCoords.latitude - prev.eLat) > 0.00025 ||
      Math.abs(customerCoords.longitude - prev.eLng) > 0.00025;
    const enoughTime = Date.now() - prev.at > 4500 || prev.sLat === null;

    if (!movedStart && !movedEnd) return;
    if (prev.sLat !== null && !movedEnd && !enoughTime) return;

    let cancelled = false;
    lastRoutedRef.current = {
      sLat: routeStartCoord.latitude,
      sLng: routeStartCoord.longitude,
      eLat: customerCoords.latitude,
      eLng: customerCoords.longitude,
      at: Date.now(),
    };

    const url = `https://router.project-osrm.org/route/v1/driving/${routeStartCoord.longitude},${routeStartCoord.latitude};${customerCoords.longitude},${customerCoords.latitude}?overview=full&geometries=geojson`;
    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const route = data?.routes?.[0];
        const coords = route?.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length >= 2) {
          setRoadRoutePoints(coords.map(([lon, lat]) => [lat, lon]));
          if (Number.isFinite(Number(route.distance))) {
            setRoadDistanceKm(Number((Number(route.distance) / 1000).toFixed(1)));
          }
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [routeStartCoord?.latitude, routeStartCoord?.longitude, customerCoords?.latitude, customerCoords?.longitude]);

  const mapPayload = useMemo(() => ({
    initialCenter: initialMapCenter,
    storeCoords,
    customerCoords,
    riderPinCoords,
    captainCoords: isRiderAssigned ? captainCoords : null,
    routeCoords: roadRoutePoints,
    storeName: order?.store?.name || 'Pet Store',
    riderName,
    isOutForDelivery,
    isRiderAssigned,
    captainHeading,
    userZoomedOrPanned,
  }), [initialMapCenter, storeCoords, customerCoords, riderPinCoords, captainCoords, roadRoutePoints, order?.store?.name, riderName, isOutForDelivery, isRiderAssigned, captainHeading, userZoomedOrPanned]);

  const pushMapUpdate = useCallback((recenter = false) => {
    if (!canRenderWebView || !webMapRef.current || !initialMapCenter) return;
    const fn = recenter ? 'recenterTrackingMap' : 'updateTrackingMarkers';
    const js = `window.${fn} && window.${fn}(${JSON.stringify(mapPayload)}); true;`;
    webMapRef.current.injectJavaScript(js);
  }, [canRenderWebView, initialMapCenter, mapPayload]);

  const initialHtmlRef = useRef(null);
  if (!initialHtmlRef.current && initialMapCenter) {
    initialHtmlRef.current = buildTrackingMapHtml(mapPayload);
  }

  useEffect(() => {
    pushMapUpdate(false);
  }, [pushMapUpdate]);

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
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                <Text style={[styles.orderCodeLabel, { marginTop: 0 }]} selectable>
                  Order #{codeOrderId}
                  {roadDistanceKm != null ? ` • ${roadDistanceKm} km by road` : ''}
                  {isRiderAssigned && captainCoords ? ` • ${captainSpeed} km/h` : ''}
                </Text>
                {!!codeOrderId && codeOrderId !== 'ORDER' && (
                  <TouchableOpacity
                    style={[styles.copyIdMini, copiedCode && { backgroundColor: '#DCFCE7', borderColor: '#BBF7D0' }]}
                    onPress={async () => {
                      const ok = await copyToClipboard(codeOrderId);
                      if (ok) {
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 1800);
                      }
                    }}
                    activeOpacity={0.8}
                  >
                    <Ionicons name={copiedCode ? 'checkmark' : 'copy-outline'} size={11} color={copiedCode ? '#15803D' : '#0F172A'} />
                    <Text style={[styles.copyIdMiniText, copiedCode && { color: '#15803D' }]}>
                      {copiedCode ? 'Copied' : 'Copy'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
            <View style={[styles.liveBadge, !isRiderAssigned && { backgroundColor: '#FEF3C7' }]}>
              <View style={[styles.liveDot, !isRiderAssigned && { backgroundColor: '#D97706' }]} />
              <Text style={[styles.liveText, !isRiderAssigned && { color: '#92400E' }]}>
                {statusLower === 'delivered' ? 'DONE' : statusLower === 'cancelled' ? 'CANCELLED' : isRiderAssigned ? 'LIVE' : 'ACTIVE'}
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
                onLoadEnd={() => pushMapUpdate(true)}
                onError={() => setMapLoadFailed(true)}
                onMessage={(e) => {
                  try {
                    const msg = JSON.parse(e?.nativeEvent?.data || '{}');
                    if (msg?.type === 'USER_PANNED') setUserZoomedOrPanned(true);
                    if (msg?.type === 'MAP_READY') pushMapUpdate(true);
                  } catch (_) {}
                }}
              />
              <TouchableOpacity style={styles.recenterBtn} onPress={handleRecenter}>
                <Ionicons name="locate" size={16} color="#0F172A" />
                <Text style={styles.recenterText}>Recenter</Text>
              </TouchableOpacity>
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

          {/* Pin Legend */}
          {initialMapCenter && (
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#059669' }]} />
                <Text style={styles.legendText}>Store</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#2563EB' }]} />
                <Text style={styles.legendText}>Your Location</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#FFB703' }]} />
                <Text style={styles.legendText}>{isRiderAssigned ? 'Rider (Live)' : 'Rider Pending'}</Text>
              </View>
            </View>
          )}

          {initialMapCenter && (
            <View style={styles.gpsMetaRow}>
              <Text style={styles.gpsMetaText}>
                {isRiderAssigned && captainCoords
                  ? `GPS: ${captainCoords.latitude.toFixed(5)}, ${captainCoords.longitude.toFixed(5)}${lastUpdatedAt ? ` • ${new Date(lastUpdatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''}`
                  : isRiderAssigned
                    ? `${riderName} assigned • Awaiting rider GPS ping`
                    : `Store: ${order?.store?.name || 'Partner Store'}`}
              </Text>
              <TouchableOpacity onPress={openRiderInMaps}>
                <Text style={styles.openMapsLink}>Open in Maps ↗</Text>
              </TouchableOpacity>
            </View>
          )}

          {(!isRiderAssigned || !captainCoords) && (
            <Text style={styles.etaSub}>
              {isRiderAssigned
                ? `${riderName} is assigned and live tracking begins automatically as their GPS updates.`
                : `Your order is active at ${order?.store?.name || 'the store'}. Live rider tracking starts as soon as a captain is assigned.`}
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
  copyIdMini: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  copyIdMiniText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0F172A',
  },
  mapWrap: {
    height: 260,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#E5E7EB',
  },
  map: {
    flex: 1,
    backgroundColor: '#E5E7EB',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 10,
    paddingHorizontal: 2,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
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
    marginTop: 8,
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
