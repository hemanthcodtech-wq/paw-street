import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation, Radio } from 'lucide-react';

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function snapPointToPolyline(lat, lng, pts) {
  let bestDist = Infinity;
  let bestIdx = 0;
  let bestLat = lat;
  let bestLng = lng;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b[1] - a[1];
    const dy = b[0] - a[0];
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((lng - a[1]) * dx + (lat - a[0]) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const projLat = a[0] + t * dy;
    const projLng = a[1] + t * dx;
    const d = haversineMeters(lat, lng, projLat, projLng);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
      bestLat = projLat;
      bestLng = projLng;
    }
  }
  return { dist: bestDist, index: bestIdx, point: [bestLat, bestLng] };
}

function computeRemainingPolyline(curLatLng, rawRoute) {
  if (!Array.isArray(rawRoute) || rawRoute.length < 2) return rawRoute;
  const snap = snapPointToPolyline(curLatLng[0], curLatLng[1], rawRoute);
  return [snap.point, ...rawRoute.slice(snap.index + 1)];
}

export default function LiveTrackerMap({ order }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef({});
  const routeCoordsRef = useRef([]);
  const lastRouteOriginRef = useRef(null);
  const [routeMeta, setRouteMeta] = useState({ distanceKm: null, etaMin: null });

  const captainLat = order?.captainLat != null ? Number(order.captainLat) : null;
  const captainLon = order?.captainLon != null ? Number(order.captainLon) : null;
  const hasCaptainGps = Number.isFinite(captainLat) && Number.isFinite(captainLon);

  const custLat = order?.shippingAddress?.lat != null ? Number(order.shippingAddress.lat) : null;
  const custLng = order?.shippingAddress?.lng != null ? Number(order.shippingAddress.lng) : null;
  const hasCustCoords = Number.isFinite(custLat) && Number.isFinite(custLng);

  const storeLat = order?.store?.lat != null ? Number(order.store.lat) : null;
  const storeLng = order?.store?.lng != null ? Number(order.store.lng) : null;
  const hasStoreCoords = Number.isFinite(storeLat) && Number.isFinite(storeLng);

  const isVan =
    Boolean(order?.isVanOrder) ||
    /^VAN-/i.test(String(order?.orderId || order?.id || '')) ||
    String(order?.orderType || '').toLowerCase() === 'pet_van' ||
    /pet van/i.test(String(order?.appointment?.serviceCategory || '')) ||
    (order?.items || []).some((it) => /mobile pet van|pet van/i.test(String(it?.title || it?.name || '')));

  const captainSpeed = Number(order?.captainSpeed || 0);
  const lastUpdated = order?.lastLocationUpdate
    ? new Date(order.lastLocationUpdate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '';
  const statusLower = String(order?.status || 'placed').toLowerCase();

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const initialCenter = hasCaptainGps
      ? [captainLat, captainLon]
      : hasCustCoords
      ? [custLat, custLng]
      : hasStoreCoords
      ? [storeLat, storeLng]
      : [17.4156, 78.435];

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: 14,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersRef.current = {};
      routeCoordsRef.current = [];
      lastRouteOriginRef.current = null;
    };
  }, []);

  // Fetch & auto-reroute real OSRM road route (blue polyline) matching User App
  useEffect(() => {
    if (!hasCustCoords) return;
    const originLat = hasCaptainGps ? captainLat : hasStoreCoords ? storeLat : null;
    const originLng = hasCaptainGps ? captainLon : hasStoreCoords ? storeLng : null;
    if (originLat === null || originLng === null) return;

    const hasExistingRoute = routeCoordsRef.current.length >= 2;
    let shouldFetch = !hasExistingRoute;

    if (hasExistingRoute && hasCaptainGps) {
      const snap = snapPointToPolyline(captainLat, captainLon, routeCoordsRef.current);
      if (snap.dist > 25) {
        shouldFetch = true; // Auto-reroute when rider deviates > 25m
      }
    } else if (!hasExistingRoute && lastRouteOriginRef.current) {
      const moved = haversineMeters(
        lastRouteOriginRef.current.lat,
        lastRouteOriginRef.current.lng,
        originLat,
        originLng
      );
      if (moved > 15) shouldFetch = true;
    }

    if (!shouldFetch) {
      // Clip blue polyline behind active moving vehicle
      const map = mapInstanceRef.current;
      if (map && hasCaptainGps && markersRef.current.line) {
        const clipped = computeRemainingPolyline([captainLat, captainLon], routeCoordsRef.current);
        markersRef.current.line.setLatLngs(clipped);
      }
      return;
    }

    let cancelled = false;
    lastRouteOriginRef.current = { lat: originLat, lng: originLng };

    const url = `https://router.project-osrm.org/route/v1/driving/${originLng},${originLat};${custLng},${custLat}?overview=full&geometries=geojson`;
    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const route = data?.routes?.[0];
        if (route?.geometry?.coordinates?.length >= 2) {
          const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
          routeCoordsRef.current = coords;
          const distKm = (Number(route.distance || 0) / 1000).toFixed(1);
          const etaMin = Math.max(1, Math.round(Number(route.duration || 0) / 60));
          setRouteMeta({ distanceKm: distKm, etaMin });

          const map = mapInstanceRef.current;
          if (map) {
            const clipped = hasCaptainGps ? computeRemainingPolyline([captainLat, captainLon], coords) : coords;
            if (!markersRef.current.line) {
              markersRef.current.line = L.polyline(clipped, {
                color: '#2563EB',
                weight: 5,
                opacity: 0.9,
                lineJoin: 'round',
                lineCap: 'round',
              }).addTo(map);
            } else {
              markersRef.current.line.setLatLngs(clipped);
              markersRef.current.line.setStyle({ color: '#2563EB', weight: 5, dashArray: null, opacity: 0.9 });
            }
          }
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [hasCaptainGps, captainLat, captainLon, hasCustCoords, custLat, custLng, hasStoreCoords, storeLat, storeLng]);

  // Update markers with exact User App avatars
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const makeIcon = (bg, emoji, label) =>
      L.divIcon({
        className: 'paw-custom-map-pin',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
          <div style="background:#0f172a;color:#fff;font-size:10px;font-weight:800;padding:2px 7px;border-radius:999px;white-space:nowrap;margin-bottom:3px;box-shadow:0 2px 6px rgba(0,0,0,0.35);">${label}</div>
          <div style="width:34px;height:34px;border-radius:50%;background:${bg};border:2.5px solid #fff;display:flex;align-items:center;justify-content:center;font-size:16px;box-shadow:0 4px 12px rgba(0,0,0,0.35);">${emoji}</div>
        </div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

    const makeVehicleIcon = (imgSrc, label, borderColor, sizePx) =>
      L.divIcon({
        className: 'paw-custom-vehicle-pin',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-85%);">
          <div style="background:#0f172a;color:#fff;font-size:10px;font-weight:800;padding:2px 7px;border-radius:999px;white-space:nowrap;margin-bottom:3px;box-shadow:0 2px 6px rgba(0,0,0,0.35);">${label}</div>
          <div style="width:${sizePx}px;height:${sizePx}px;border-radius:50%;background:#fff;border:3px solid ${borderColor};overflow:hidden;box-shadow:0 6px 16px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">
            <img src="${imgSrc}" alt="${label}" style="width:100%;height:100%;object-fit:cover;" />
          </div>
        </div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

    const points = [];

    if (hasStoreCoords) {
      points.push([storeLat, storeLng]);
      if (!markersRef.current.store) {
        markersRef.current.store = L.marker([storeLat, storeLng], {
          icon: makeIcon('#10B981', '🏪', order?.store?.name || 'Pet Store'),
        }).addTo(map);
      } else {
        markersRef.current.store.setLatLng([storeLat, storeLng]);
      }
    }

    if (hasCustCoords) {
      points.push([custLat, custLng]);
      if (!markersRef.current.customer) {
        markersRef.current.customer = L.marker([custLat, custLng], {
          icon: makeIcon('#EF4444', '🏡', 'Your Pin'),
        }).addTo(map);
      } else {
        markersRef.current.customer.setLatLng([custLat, custLng]);
      }
    }

    if (hasCaptainGps) {
      points.push([captainLat, captainLon]);
      const imgSrc = isVan ? '/images/van-map-pin.png' : '/images/rider-avatar.jpg';
      const label = isVan
        ? (order?.riderName || order?.captainName || 'Mobile Pet Van')
        : (order?.riderName || order?.captainName || 'Delivery Captain');
      const borderColor = isVan ? '#2563EB' : '#F59E0B';
      const icon = makeVehicleIcon(imgSrc, label, borderColor, isVan ? 48 : 42);

      if (!markersRef.current.captain) {
        markersRef.current.captain = L.marker([captainLat, captainLon], { icon }).addTo(map);
      } else {
        markersRef.current.captain.setLatLng([captainLat, captainLon]);
        markersRef.current.captain.setIcon(icon);
      }
    }

    if (points.length >= 2) {
      const bounds = L.latLngBounds(points);
      map.fitBounds(bounds, { padding: [55, 55], maxZoom: 16 });
    } else if (points.length === 1) {
      map.setView(points[0], 15);
    }
  }, [hasStoreCoords, storeLat, storeLng, hasCustCoords, custLat, custLng, hasCaptainGps, captainLat, captainLon, isVan, order?.store?.name, order?.riderName, order?.captainName]);

  const statusText = hasCaptainGps
    ? (isVan ? 'Live Pet Van GPS connected' : 'Live Captain GPS connected')
    : statusLower === 'delivered'
    ? (isVan ? 'Service Completed' : 'Order Delivered')
    : statusLower === 'assigned_rider'
    ? (isVan ? 'Pet Van assigned — waiting for live GPS...' : 'Rider assigned — waiting for live GPS...')
    : 'Waiting for delivery partner to start live GPS...';

  return (
    <div className="bg-white rounded-3xl overflow-hidden shadow-lg border border-slate-200 relative flex flex-col h-[400px] sm:h-[460px]">
      <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2 z-10 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${hasCaptainGps ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
          <span className="text-xs font-extrabold tracking-wide truncate">{statusText}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {routeMeta.distanceKm && (
            <span className="text-[10px] font-black bg-blue-500/25 text-blue-200 border border-blue-400/30 px-2.5 py-1 rounded-full">
              {routeMeta.distanceKm} km · ~{routeMeta.etaMin} min
            </span>
          )}
          {hasCaptainGps && (
            <span className="text-[10px] font-bold bg-white/10 px-2.5 py-1 rounded-full flex items-center gap-1">
              <Radio className="w-3 h-3 text-emerald-400" />
              <span>{captainSpeed > 0 ? `${Math.round(captainSpeed)} km/h` : 'Live'}</span>
            </span>
          )}
        </div>
      </div>

      <div ref={mapContainerRef} className="flex-1 w-full z-0" />

      <div className="bg-slate-50 border-t border-slate-200 px-4 py-2.5 flex items-center justify-between text-[11px] font-semibold text-slate-600">
        <div className="flex items-center gap-1.5 min-w-0">
          <Navigation className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span className="truncate">
            {hasCaptainGps
              ? `${isVan ? 'Pet Van' : 'Captain'}: ${captainLat.toFixed(5)}, ${captainLon.toFixed(5)}`
              : 'Real-time road route appears once GPS starts'}
          </span>
        </div>
        {lastUpdated && <span className="text-slate-400 shrink-0">Updated {lastUpdated}</span>}
      </div>
    </div>
  );
}
