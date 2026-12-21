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
import { RIDER_MAP_AVATAR_URI, VAN_MAP_AVATAR_URI } from '../assets/mapAvatars';

const SOCKET_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api').replace(/\/api\/?$/, '');

const computeBearingDeg = (from, to) => {
  if (!from || !to) return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const lat1 = toRad(from.latitude);
  const lat2 = toRad(to.latitude);
  const dLon = toRad(to.longitude - from.longitude);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return (Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360)) % 360;
};

const computeHaversineMeters = (from, to) => {
  if (!from || !to) return null;
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(to.latitude - from.latitude);
  const dLon = toRad(to.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(from.latitude)) * Math.cos(toRad(to.latitude)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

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

function buildTrackingMapHtml(initialPayload, riderUri = RIDER_MAP_AVATAR_URI, vanUri = VAN_MAP_AVATAR_URI) {
  const safeJson = JSON.stringify(initialPayload || {}).replace(/</g, '\\u003c');
  const safeRiderUri = JSON.stringify(riderUri || '');
  const safeVanUri = JSON.stringify(vanUri || '');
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
    .paw-vehicle-anchor {
      position: relative;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      transform: translate(-50%, -50%);
      pointer-events: none;
    }
    .paw-vehicle-label {
      position: absolute;
      bottom: calc(100% + 2px);
      left: 50%;
      transform: translateX(-50%);
      background: #0F172A;
      color: #FFB703;
      font-family: -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
      font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: 999px;
      white-space: nowrap;
      box-shadow: 0 2px 6px rgba(15,23,42,0.38);
      border: 1px solid rgba(255,255,255,0.75);
      z-index: 2;
    }
    .paw-vehicle-img {
      display: block;
      object-fit: contain;
      filter: drop-shadow(0 4px 7px rgba(15,23,42,0.42));
      transition: transform 0.65s ease-out;
      transform-origin: center center;
      will-change: transform;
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
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    (function() {
      var initData = ${safeJson};
      var RIDER_AVATAR = ${safeRiderUri};
      var VAN_AVATAR = ${safeVanUri};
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
      var currentVehicleKind = '';
      var currentAngle = 0;
      var slideRaf = null;

      map.on('dragstart', function() {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'USER_PANNED' }));
        }
      });

      var HOME_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="#FFFFFF"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>';
      var STORE_HOME_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="#FFFFFF"><path d="M12 3L2 12h3v8h6v-5h2v5h6v-8h3L12 3z"/></svg>';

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

      function computeShortestAngle(prevDeg, targetDeg) {
        var normTarget = ((Number(targetDeg) || 0) % 360 + 360) % 360;
        var currentMod = ((prevDeg % 360) + 360) % 360;
        var delta = normTarget - currentMod;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        return prevDeg + delta;
      }

      function makeVehicleIcon(labelText, rotDeg, isVan) {
        var imgSrc = isVan ? VAN_AVATAR : RIDER_AVATAR;
        var px = isVan ? 50 : 46;
        return L.divIcon({
          className: 'paw-pin-wrap',
          html: '<div class="paw-vehicle-anchor">' +
            '<div class="paw-vehicle-label">' + String(labelText || (isVan ? 'Pet Van' : 'Rider')).replace(/</g, '&lt;') + '</div>' +
            '<img class="paw-vehicle-img" src="' + imgSrc + '" style="width:' + px + 'px;height:' + px + 'px;transform:rotate(' + rotDeg + 'deg)" />' +
          '</div>',
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });
      }

      function snapPointToPolyline(lat, lng, pts) {
        if (!Array.isArray(pts) || pts.length < 2) return null;
        var cosLat = Math.cos((lat * Math.PI) / 180) || 1;
        var bestDistSq = Infinity;
        var bestLat = lat;
        var bestLng = lng;
        var bestIdx = 0;

        for (var i = 0; i < pts.length - 1; i++) {
          var aLat = pts[i][0];
          var aLng = pts[i][1];
          var bLat = pts[i + 1][0];
          var bLng = pts[i + 1][1];
          var dx = (bLng - aLng) * cosLat;
          var dy = bLat - aLat;
          var px = (lng - aLng) * cosLat;
          var py = lat - aLat;
          var lenSq = dx * dx + dy * dy;
          var t = lenSq > 1e-12 ? Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq)) : 0;
          var projLat = aLat + t * (bLat - aLat);
          var projLng = aLng + t * (bLng - aLng);
          var ex = (lng - projLng) * cosLat;
          var ey = lat - projLat;
          var distSq = ex * ex + ey * ey;
          if (distSq < bestDistSq) {
            bestDistSq = distSq;
            bestLat = projLat;
            bestLng = projLng;
            bestIdx = i;
          }
        }

        var distMeters = Math.sqrt(bestDistSq) * 111320;
        return {
          lat: bestLat,
          lng: bestLng,
          segIdx: bestIdx,
          distMeters: distMeters
        };
      }

      function computeRemainingPolyline(curLatLng, rawRoute) {
        if (!Array.isArray(rawRoute) || rawRoute.length < 2) return null;
        var snap = snapPointToPolyline(curLatLng[0], curLatLng[1], rawRoute);
        if (!snap) return rawRoute;
        var head = snap.distMeters <= 40 ? [snap.lat, snap.lng] : curLatLng;
        var tail = rawRoute.slice(snap.segIdx + 1);
        return [head].concat(tail.length ? tail : [rawRoute[rawRoute.length - 1]]);
      }

      function animateMarkerTo(marker, toLatLng, fullRoutePts, lineObj) {
        var from = marker.getLatLng();
        if (!from || (Math.abs(from.lat - toLatLng[0]) < 0.000005 && Math.abs(from.lng - toLatLng[1]) < 0.000005)) {
          marker.setLatLng(toLatLng);
          if (lineObj && Array.isArray(fullRoutePts) && fullRoutePts.length >= 2) {
            var staticClip = computeRemainingPolyline(toLatLng, fullRoutePts);
            if (staticClip && staticClip.length >= 2) lineObj.setLatLngs(staticClip);
          }
          return;
        }
        if (slideRaf) cancelAnimationFrame(slideRaf);
        var startLat = from.lat;
        var startLng = from.lng;
        var dLat = toLatLng[0] - startLat;
        var dLng = toLatLng[1] - startLng;
        var startTime = performance.now();
        var duration = 1650;
        function step(now) {
          var t = Math.min(1, (now - startTime) / duration);
          var curPos = [startLat + dLat * t, startLng + dLng * t];
          marker.setLatLng(curPos);
          if (lineObj && Array.isArray(fullRoutePts) && fullRoutePts.length >= 2) {
            var dynClip = computeRemainingPolyline(curPos, fullRoutePts);
            if (dynClip && dynClip.length >= 2) lineObj.setLatLngs(dynClip);
          }
          if (t < 1) {
            slideRaf = requestAnimationFrame(step);
          } else {
            slideRaf = null;
          }
        }
        slideRaf = requestAnimationFrame(step);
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

        var hasRawRoute = Array.isArray(d.routeCoords) && d.routeCoords.length >= 2;
        var startCoord = (d.isRiderAssigned && d.captainCoords) ? d.captainCoords : (d.storeCoords || d.riderPinCoords);
        var targetVehiclePos = null;

        if (d.isRiderAssigned && d.riderPinCoords) {
          var rawRPos = [d.riderPinCoords.latitude, d.riderPinCoords.longitude];
          targetVehiclePos = rawRPos;
          if (hasRawRoute) {
            var rSnap = snapPointToPolyline(rawRPos[0], rawRPos[1], d.routeCoords);
            if (rSnap && rSnap.distMeters <= 40) {
              targetVehiclePos = [rSnap.lat, rSnap.lng];
            }
          }
        }

        // Prepare crisp clipped road polyline anchored right to the active vehicle position
        if (startCoord && d.customerCoords) {
          var basePts = hasRawRoute
            ? d.routeCoords
            : [
                [startCoord.latitude, startCoord.longitude],
                [d.customerCoords.latitude, d.customerCoords.longitude]
              ];
          var clippedPts = targetVehiclePos ? computeRemainingPolyline(targetVehiclePos, basePts) : basePts;
          if (!routeLine) {
            routeLine = L.polyline(clippedPts || basePts, {
              color: '#2563EB',
              weight: 5,
              opacity: 0.94,
              lineJoin: 'round',
              lineCap: 'round'
            }).addTo(map);
          } else if (!riderMarker) {
            routeLine.setLatLngs(clippedPts || basePts);
          }
        }

        if (d.isRiderAssigned && targetVehiclePos) {
          var isVan = Boolean(d.isVanService);
          var kindKey = isVan ? 'van' : 'rider';
          var rLabel = isVan
            ? ('🚐 ' + (d.riderName || 'Pet Van'))
            : (d.captainCoords ? (d.riderName || 'Live Rider') : (d.riderName || 'Rider Assigned'));
          var nextTargetDeg = d.captainCoords ? (Number(d.captainHeading) || 0) : 0;
          currentAngle = computeShortestAngle(currentAngle, nextTargetDeg);

          if (!riderMarker || currentVehicleKind !== kindKey) {
            if (riderMarker) map.removeLayer(riderMarker);
            currentVehicleKind = kindKey;
            var rIcon = makeVehicleIcon(rLabel, currentAngle, isVan);
            riderMarker = L.marker(targetVehiclePos, { icon: rIcon, zIndexOffset: 600 }).addTo(map);
            if (routeLine && hasRawRoute) {
              var initClip = computeRemainingPolyline(targetVehiclePos, d.routeCoords);
              if (initClip && initClip.length >= 2) routeLine.setLatLngs(initClip);
            }
          } else {
            animateMarkerTo(riderMarker, targetVehiclePos, hasRawRoute ? d.routeCoords : null, routeLine);
            var el = riderMarker.getElement();
            if (el) {
              var lblEl = el.querySelector('.paw-vehicle-label');
              if (lblEl && lblEl.textContent !== rLabel) lblEl.textContent = rLabel;
              var imgEl = el.querySelector('.paw-vehicle-img');
              if (imgEl) imgEl.style.transform = 'rotate(' + currentAngle + 'deg)';
            }
          }
        } else if (riderMarker) {
          if (slideRaf) { cancelAnimationFrame(slideRaf); slideRaf = null; }
          map.removeLayer(riderMarker);
          riderMarker = null;
          currentVehicleKind = '';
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

export default function OrderTrackingScreen({ route, navigation }) {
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
  const [roadDistanceMeters, setRoadDistanceMeters] = useState(null);
  const [roadDurationSec, setRoadDurationSec] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const webMapRef = useRef(null);
  const lastRoutedRef = useRef({ sLat: null, sLng: null, eLat: null, eLng: null, at: 0 });
  const routeReqSeqRef = useRef(0);
  const roadRoutePointsRef = useRef([]);
  const prevCaptainCoordsRef = useRef(toValidCoords(initialOrder?.captainLat, initialOrder?.captainLon));
  const lastBearingRef = useRef(Number(initialOrder?.captainHeading || 0) || 0);
  const latestGpsAtRef = useRef(initialOrder?.lastLocationUpdate ? new Date(initialOrder.lastLocationUpdate).getTime() : 0);
  const canRenderWebView = useMemo(() => isWebViewSupported(), []);

  useEffect(() => {
    roadRoutePointsRef.current = roadRoutePoints;
  }, [roadRoutePoints]);

  const orderCodeStr = String(order?.orderId || route?.params?.orderId || '').toUpperCase();
  const apptCat = String(order?.appointment?.serviceCategory || order?.appointment?.mode || '').toLowerCase();
  const firstItemTitle = String(order?.items?.[0]?.name || order?.items?.[0]?.title || order?.items?.[0]?.category || '').toLowerCase();
  const isVanService =
    orderCodeStr.startsWith('VAN-') ||
    apptCat.includes('van') ||
    firstItemTitle.includes('pet van') ||
    firstItemTitle.includes('mobile pet van');

  const applyCaptainUpdate = useCallback((nextCoords, rawHeading, speedVal, updatedAtVal, isRealtimeSocket = false) => {
    if (!nextCoords) return;
    const incomingMs = updatedAtVal ? new Date(updatedAtVal).getTime() : Date.now();
    if (!isRealtimeSocket && Number.isFinite(incomingMs) && latestGpsAtRef.current > incomingMs + 500) {
      return; // Ignore older HTTP poll snapshot when a fresher socket update already arrived
    }
    if (Number.isFinite(incomingMs) && incomingMs > latestGpsAtRef.current) {
      latestGpsAtRef.current = incomingMs;
    }

    let resolvedHeading = lastBearingRef.current;
    const rawNum = rawHeading != null && rawHeading !== '' ? Number(rawHeading) : NaN;
    const prev = prevCaptainCoordsRef.current;

    if (
      prev &&
      (Math.abs(nextCoords.latitude - prev.latitude) > 0.000022 ||
        Math.abs(nextCoords.longitude - prev.longitude) > 0.000022)
    ) {
      resolvedHeading =
        Number.isFinite(rawNum) && rawNum > 0
          ? rawNum
          : computeBearingDeg(prev, nextCoords);
      prevCaptainCoordsRef.current = nextCoords;
    } else {
      if (!prev) prevCaptainCoordsRef.current = nextCoords;
      if (Number.isFinite(rawNum) && rawNum > 0) {
        resolvedHeading = rawNum;
      }
    }

    lastBearingRef.current = resolvedHeading;
    setCaptainCoords(nextCoords);
    setCaptainHeading(resolvedHeading);
    if (speedVal != null && Number.isFinite(Number(speedVal))) {
      setCaptainSpeed(Number(speedVal));
    }
    if (updatedAtVal) {
      setLastUpdatedAt(updatedAtVal);
    }
  }, []);

  const dbOrderId = order?._id || order?.id;
  const codeOrderId = order?.orderId || order?.id || 'ORDER';
  const statusLower = String(order?.status || 'placed').toLowerCase().replace(/\s+/g, '_');
  const isDelivered = statusLower === 'delivered' || statusLower === 'completed';
  const isCancelled = statusLower === 'cancelled';
  const isClosedOrder = isDelivered || isCancelled;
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
            applyCaptainUpdate(nextCapt, norm.captainHeading, norm.captainSpeed, norm.lastLocationUpdate);
          }
        }
      }
    } catch (_) {}
  }, [dbOrderId, codeOrderId]);

  useEffect(() => {
    fetchLatestOrder();
    if (isClosedOrder) return;
    const poll = setInterval(fetchLatestOrder, 5000);
    return () => clearInterval(poll);
  }, [fetchLatestOrder, isClosedOrder]);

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
      applyCaptainUpdate(next, payload.heading, payload.speed, payload.lastLocationUpdate || new Date().toISOString(), true);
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
      Math.abs(routeStartCoord.latitude - prev.sLat) > 0.00011 ||
      Math.abs(routeStartCoord.longitude - prev.sLng) > 0.00011;
    const movedEnd =
      prev.eLat === null ||
      Math.abs(customerCoords.latitude - prev.eLat) > 0.00018 ||
      Math.abs(customerCoords.longitude - prev.eLng) > 0.00018;

    // Check if rider deviated > 25m off the current blue polyline (wrong turn / reversed direction)
    let isOffRoute = false;
    const existingPts = roadRoutePointsRef.current;
    if (Array.isArray(existingPts) && existingPts.length >= 2) {
      const cosLat = Math.cos((routeStartCoord.latitude * Math.PI) / 180) || 1;
      let minDistSq = Infinity;
      for (let i = 0; i < existingPts.length - 1; i++) {
        const aLat = existingPts[i][0];
        const aLng = existingPts[i][1];
        const bLat = existingPts[i + 1][0];
        const bLng = existingPts[i + 1][1];
        const dx = (bLng - aLng) * cosLat;
        const dy = bLat - aLat;
        const px = (routeStartCoord.longitude - aLng) * cosLat;
        const py = routeStartCoord.latitude - aLat;
        const lenSq = dx * dx + dy * dy;
        const t = lenSq > 1e-12 ? Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq)) : 0;
        const ex = (routeStartCoord.longitude - (aLng + t * (bLng - aLng))) * cosLat;
        const ey = routeStartCoord.latitude - (aLat + t * (bLat - aLat));
        const dSq = ex * ex + ey * ey;
        if (dSq < minDistSq) minDistSq = dSq;
      }
      if (Math.sqrt(minDistSq) * 111320 > 26) {
        isOffRoute = true;
      }
    }

    const elapsedMs = Date.now() - prev.at;
    const enoughTime = isOffRoute ? elapsedMs > 1200 : (elapsedMs > 2200 || prev.sLat === null);

    if (!movedStart && !movedEnd && !isOffRoute) return;
    if (prev.sLat !== null && !movedEnd && !enoughTime) return;

    const reqSeq = ++routeReqSeqRef.current;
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
        if (reqSeq !== routeReqSeqRef.current) return;
        const route = data?.routes?.[0];
        const coords = route?.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length >= 2) {
          setRoadRoutePoints(coords.map(([lon, lat]) => [lat, lon]));
          if (Number.isFinite(Number(route.distance))) {
            const distM = Number(route.distance);
            setRoadDistanceMeters(Math.round(distM));
            setRoadDistanceKm(Number((distM / 1000).toFixed(1)));
          }
          if (Number.isFinite(Number(route.duration))) {
            setRoadDurationSec(Number(route.duration));
          }
        }
      })
      .catch(() => {});
  }, [routeStartCoord?.latitude, routeStartCoord?.longitude, customerCoords?.latitude, customerCoords?.longitude]);

  const liveEtaInfo = useMemo(() => {
    if (isClosedOrder || !routeStartCoord || !customerCoords) return null;
    const directMeters = computeHaversineMeters(routeStartCoord, customerCoords);
    if (directMeters == null) return null;

    const effectiveMeters =
      roadDistanceMeters != null && Number.isFinite(roadDistanceMeters)
        ? Math.min(roadDistanceMeters, Math.round(directMeters * 1.6))
        : Math.round(directMeters * 1.25);

    const distText =
      effectiveMeters < 1000
        ? `${Math.max(10, Math.round(effectiveMeters))} m away`
        : `${(effectiveMeters / 1000).toFixed(1)} km away`;

    if (statusLower === 'arrived' || (isRiderAssigned && captainCoords && directMeters <= 80)) {
      return {
        isArrivingNow: true,
        headline: 'Arriving now',
        subline: `${distText} • At your doorstep`,
        badgeText: 'NOW',
      };
    }

    // Use live OSRM road duration when available; scale with real-time rider speed if moving briskly
    let etaSec =
      roadDurationSec != null && Number.isFinite(roadDurationSec) && roadDurationSec > 0
        ? roadDurationSec
        : (effectiveMeters / 1000 / 22) * 3600;

    if (isRiderAssigned && captainCoords && captainSpeed >= 10 && captainSpeed <= 55) {
      const speedBasedSec = (effectiveMeters / 1000 / captainSpeed) * 3600;
      etaSec = Math.round(etaSec * 0.65 + speedBasedSec * 0.35);
    }

    if (isRiderAssigned && captainCoords && etaSec <= 45) {
      return {
        isArrivingNow: true,
        headline: 'Arriving in < 1 min',
        subline: distText,
        badgeText: '< 1m',
      };
    }

    const etaMins = Math.max(1, Math.ceil(etaSec / 60));
    const prefix = isOutForDelivery || (isRiderAssigned && captainCoords)
      ? `Arriving in ${etaMins} min${etaMins > 1 ? 's' : ''}`
      : `Est. arrival in ${etaMins} min${etaMins > 1 ? 's' : ''}`;

    return {
      isArrivingNow: false,
      headline: prefix,
      subline: distText,
      badgeText: `${etaMins}m`,
    };
  }, [
    isClosedOrder,
    routeStartCoord?.latitude,
    routeStartCoord?.longitude,
    customerCoords?.latitude,
    customerCoords?.longitude,
    roadDistanceMeters,
    roadDurationSec,
    statusLower,
    isRiderAssigned,
    captainCoords,
    captainSpeed,
    isOutForDelivery,
  ]);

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
    isVanService,
    captainHeading,
    userZoomedOrPanned,
  }), [initialMapCenter, storeCoords, customerCoords, riderPinCoords, captainCoords, roadRoutePoints, order?.store?.name, riderName, isOutForDelivery, isRiderAssigned, isVanService, captainHeading, userZoomedOrPanned]);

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
                  {!isClosedOrder && (roadDistanceMeters != null || roadDistanceKm != null)
                    ? ` • ${roadDistanceMeters != null && roadDistanceMeters < 1000 ? `${Math.max(10, roadDistanceMeters)} m` : `${roadDistanceKm} km`} by road`
                    : ''}
                  {!isClosedOrder && isRiderAssigned && captainCoords ? ` • ${captainSpeed} km/h` : ''}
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
            <View style={[styles.liveBadge, !isRiderAssigned && { backgroundColor: '#FEF3C7' }, isCancelled && { backgroundColor: '#FEE2E2' }]}>
              <View style={[styles.liveDot, !isRiderAssigned && { backgroundColor: '#D97706' }, isCancelled && { backgroundColor: '#DC2626' }]} />
              <Text style={[styles.liveText, !isRiderAssigned && { color: '#92400E' }, isCancelled && { color: '#991B1B' }]}>
                {isDelivered ? 'DELIVERED' : isCancelled ? 'CANCELLED' : isRiderAssigned ? 'LIVE' : 'ACTIVE'}
              </Text>
            </View>
          </View>

          {!isClosedOrder && liveEtaInfo && (
            <View style={[styles.liveEtaBanner, liveEtaInfo.isArrivingNow && styles.liveEtaBannerNow]}>
              <View style={[styles.liveEtaTimeBox, liveEtaInfo.isArrivingNow && styles.liveEtaTimeBoxNow]}>
                <Ionicons
                  name={liveEtaInfo.isArrivingNow ? 'flash' : 'time-outline'}
                  size={15}
                  color={liveEtaInfo.isArrivingNow ? '#FFFFFF' : '#0F172A'}
                />
                <Text style={[styles.liveEtaBadgeText, liveEtaInfo.isArrivingNow && { color: '#FFFFFF' }]}>
                  {liveEtaInfo.badgeText}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.liveEtaHeadline}>{liveEtaInfo.headline}</Text>
                <Text style={styles.liveEtaSub}>{liveEtaInfo.subline}</Text>
              </View>
              {isRiderAssigned && captainCoords ? (
                <View style={styles.liveEtaPulseWrap}>
                  <View style={styles.liveEtaPulseDot} />
                  <Text style={styles.liveEtaPulseText}>GPS</Text>
                </View>
              ) : null}
            </View>
          )}

          {isClosedOrder ? (
            <View style={[styles.closedSummaryCard, isCancelled && { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
              <Ionicons
                name={isDelivered ? 'checkmark-done-circle' : 'close-circle'}
                size={46}
                color={isDelivered ? '#16A34A' : '#DC2626'}
              />
              <Text style={[styles.closedSummaryTitle, isCancelled && { color: '#991B1B' }]}>
                {isDelivered ? 'Order Delivered!' : 'Order Cancelled'}
              </Text>
              <Text style={styles.closedSummarySub}>
                {isDelivered
                  ? 'Your order has been safely delivered. Live tracking has ended.'
                  : 'This order was cancelled. Live tracking is no longer active.'}
              </Text>
              <TouchableOpacity
                style={styles.closedBackBtn}
                onPress={() => (navigation?.canGoBack?.() ? navigation.goBack() : navigation?.navigate?.('MainTabs', { screen: 'OrdersTab' }))}
                activeOpacity={0.85}
              >
                <Text style={styles.closedBackBtnText}>Back to My Orders</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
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
                <Text style={styles.etaSub}>Fetching store &amp; delivery coordinates...</Text>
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
                    <Text style={styles.legendText}>
                      {isVanService
                        ? (isRiderAssigned ? 'Pet Van (Live)' : 'Pet Van Pending')
                        : (isRiderAssigned ? 'Rider (Live)' : 'Rider Pending')}
                    </Text>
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

              {otpCode !== '----' && (
                <View style={styles.otpBanner}>
                  <Text style={styles.otpLabel}>Fixed Delivery Verification OTP</Text>
                  <Text style={styles.otpValue}>{otpCode}</Text>
                </View>
              )}
            </>
          )}
        </View>

        {isRiderAssigned && !isClosedOrder && (
          <View style={styles.riderCard}>
            <Image
              source={isVanService ? require('../../assets/van-map-pin.png') : require('../../assets/rider-avatar.jpg')}
              style={styles.riderAvatarImg}
              resizeMode={isVanService ? 'contain' : 'cover'}
            />
            <View style={styles.riderInfo}>
              <Text style={styles.riderName}>{riderName}</Text>
              <Text style={styles.riderSub}>
                {isVanService ? 'Mobile Pet Van Captain' : vehicleInfo}
              </Text>
              {riderPhone ? (
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#0F172A', marginTop: 2 }}>
                  📞 {riderPhone}
                </Text>
              ) : null}
            </View>
            {riderPhone ? (
              <TouchableOpacity
                style={[styles.callBtn, { width: 'auto', paddingHorizontal: 14, flexDirection: 'row', gap: 5 }]}
                onPress={() => {
                  const clean = String(riderPhone).replace(/[^+\d]/g, '');
                  if (clean) Linking.openURL(`tel:${clean}`).catch(() => {});
                }}
              >
                <Ionicons name="call" size={16} color="#FFF" />
                <Text style={{ color: '#FFF', fontSize: 12.5, fontWeight: '800' }}>Call</Text>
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
  liveEtaBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  liveEtaBannerNow: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  liveEtaTimeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFB703',
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  liveEtaTimeBoxNow: {
    backgroundColor: '#059669',
  },
  liveEtaBadgeText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#0F172A',
  },
  liveEtaHeadline: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
  },
  liveEtaSub: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    marginTop: 1,
  },
  liveEtaPulseWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  liveEtaPulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16A34A',
  },
  liveEtaPulseText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#15803D',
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
  closedSummaryCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    padding: 24,
    alignItems: 'center',
    marginTop: 4,
  },
  closedSummaryTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#166534',
    marginTop: 10,
  },
  closedSummarySub: {
    fontSize: 12.5,
    color: '#475569',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  closedBackBtn: {
    marginTop: 16,
    backgroundColor: '#0F172A',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  closedBackBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
