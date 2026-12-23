import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation, Radio } from 'lucide-react';

export default function LiveTrackerMap({ order }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef({});

  const captainLat = order?.captainLat != null ? Number(order.captainLat) : null;
  const captainLon = order?.captainLon != null ? Number(order.captainLon) : null;
  const hasCaptainGps = Number.isFinite(captainLat) && Number.isFinite(captainLon);

  const custLat = order?.shippingAddress?.lat != null ? Number(order.shippingAddress.lat) : null;
  const custLng = order?.shippingAddress?.lng != null ? Number(order.shippingAddress.lng) : null;
  const hasCustCoords = Number.isFinite(custLat) && Number.isFinite(custLng);

  const storeLat = order?.store?.lat != null ? Number(order.store.lat) : null;
  const storeLng = order?.store?.lng != null ? Number(order.store.lng) : null;
  const hasStoreCoords = Number.isFinite(storeLat) && Number.isFinite(storeLng);

  const captainSpeed = Number(order?.captainSpeed || 0);
  const lastUpdated = order?.lastLocationUpdate
    ? new Date(order.lastLocationUpdate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '';
  const statusLower = String(order?.status || 'placed').toLowerCase();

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
    };
  }, []);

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

    const isVan =
      Boolean(order?.isVanOrder) ||
      /^VAN-/i.test(String(order?.orderId || order?.id || '')) ||
      String(order?.orderType || '').toLowerCase() === 'pet_van' ||
      /pet van/i.test(String(order?.appointment?.serviceCategory || '')) ||
      (order?.items || []).some((it) => /mobile pet van|pet van/i.test(String(it?.title || it?.name || '')));

    if (hasCaptainGps) {
      points.push([captainLat, captainLon]);
      const pinEmoji = isVan ? '🚐' : '🛵';
      const pinLabel = isVan
        ? (order?.riderName || order?.captainName || 'Mobile Pet Van')
        : (order?.riderName || order?.captainName || 'Delivery Captain');
      const pinBg = isVan ? '#0F172A' : '#F59E0B';
      if (!markersRef.current.captain) {
        markersRef.current.captain = L.marker([captainLat, captainLon], {
          icon: makeIcon(pinBg, pinEmoji, pinLabel),
        }).addTo(map);
      } else {
        markersRef.current.captain.setLatLng([captainLat, captainLon]);
        markersRef.current.captain.setIcon(makeIcon(pinBg, pinEmoji, pinLabel));
      }

      if (hasCustCoords) {
        if (!markersRef.current.line) {
          markersRef.current.line = L.polyline([[captainLat, captainLon], [custLat, custLng]], {
            color: '#F59E0B',
            weight: 4,
            dashArray: '8, 6',
          }).addTo(map);
        } else {
          markersRef.current.line.setLatLngs([[captainLat, captainLon], [custLat, custLng]]);
        }
      }
    }

    if (points.length === 1) {
      map.setView(points[0], 15, { animate: true });
    } else if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points), { padding: [55, 55], maxZoom: 16 });
    }
  }, [hasCaptainGps, captainLat, captainLon, hasCustCoords, custLat, custLng, hasStoreCoords, storeLat, storeLng, order?.store?.name, order?.riderName, order?.captainName]);

  return (
    <div className="relative w-full h-80 sm:h-96 rounded-3xl bg-slate-900 overflow-hidden shadow-xl border border-slate-800 select-none">
      <div ref={mapContainerRef} className="absolute inset-0 w-full h-full z-0" />

      {/* Top Floating Status Overlay */}
      <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-[400] bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-2xl p-2.5 sm:p-3 shadow-xl flex items-center gap-2.5 max-w-[240px] sm:max-w-xs">
        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black text-xs shadow-md shrink-0">
          🛵
        </div>
        <div className="truncate min-w-0">
          <div className="text-[10px] uppercase font-extrabold tracking-wider text-amber-400 truncate">
            {statusLower === 'delivered' ? 'Order Delivered' : hasCaptainGps ? 'Live Captain GPS' : 'Awaiting GPS Dispatch'}
          </div>
          <div className="text-xs sm:text-sm font-extrabold text-white truncate">
            {hasCaptainGps ? `${captainSpeed} km/h • ${lastUpdated || 'Live'}` : 'Waiting for rider GPS signal...'}
          </div>
        </div>
      </div>

      {/* Top Right Live Pill */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-[400] flex items-center gap-1.5 bg-slate-900/90 backdrop-blur-md px-2.5 py-1 rounded-full border border-slate-700 text-[10px] sm:text-[11px] text-emerald-400 font-semibold">
        <Radio className="w-3.5 h-3.5 animate-pulse" />
        <span>{hasCaptainGps ? 'LIVE GPS' : 'SYNCING'}</span>
      </div>

      {/* Bottom Floating Speed / OTP Bar */}
      <div className="absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 z-[400] bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-2xl p-2.5 sm:p-4 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-amber-400 shrink-0">
            <Navigation className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="truncate min-w-0">
            <div className="text-[11px] sm:text-xs font-bold text-white truncate">
              {hasCaptainGps
                ? `GPS: ${captainLat.toFixed(5)}, ${captainLon.toFixed(5)}`
                : 'Captain location will stream once trip starts'}
            </div>
            <div className="text-[9px] sm:text-[11px] text-slate-400 truncate">
              Status: {String(order?.status || 'placed').replace(/_/g, ' ').toUpperCase()}
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[9px] sm:text-[10px] text-slate-400 uppercase font-semibold">OTP</div>
          <div className="font-mono text-xs sm:text-base font-black text-amber-400 tracking-wider">
            {order?.deliveryOtp || order?.otp || '----'}
          </div>
        </div>
      </div>
    </div>
  );
}
