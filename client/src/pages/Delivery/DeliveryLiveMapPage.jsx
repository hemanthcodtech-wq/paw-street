import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Bike,
  Flag,
  Package,
  Phone,
  Navigation,
  Lock,
  MapPin,
  Clock,
  ArrowRight
} from 'lucide-react';
import { useDelivery } from '../../context/DeliveryContext';

export default function DeliveryLiveMapPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    activeOrder,
    assignments,
    updateDeliveryStatus
  } = useDelivery();

  const requestedId = location.state?.orderId ? String(location.state.orderId) : '';
  const requestedOrder = requestedId
    ? assignments.find((a) => String(a.id || a._id) === requestedId)
    : null;
  const currentOrder = requestedOrder || activeOrder || assignments[0];

  if (!currentOrder) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-3xl p-8 text-center border border-slate-200 shadow-xs space-y-3 mt-4">
        <Bike className="w-12 h-12 text-slate-400 mx-auto" />
        <h2 className="font-heading font-black text-lg text-slate-900">No Active Delivery Trip</h2>
        <p className="text-xs text-slate-500">
          Accept an assigned order from your dashboard to start a delivery trip.
        </p>
        <Link
          to="/delivery/dashboard"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#FFB703] text-slate-950 font-black text-xs rounded-xl"
        >
          <span>Go to Assigned Deliveries</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  const orderIdKey = currentOrder.id || currentOrder._id;
  const orderLabel = currentOrder.orderId || orderIdKey;
  const statusLow = String(currentOrder.status || currentOrder.dbStatus || 'assigned').toLowerCase();

  const isVanService = Boolean(
    currentOrder.isVanService ||
      /^VAN-/i.test(String(orderLabel)) ||
      /pet van/i.test(String(currentOrder.appointment?.serviceCategory || ''))
  );
  const slotText = currentOrder.scheduledSlot || currentOrder.appointment?.scheduledSlot || '';

  const isDelivered = statusLow === 'delivered' || statusLow === 'completed';
  const isArrived = statusLow === 'arrived_at_doorstep' || isDelivered;
  const isPickedUp =
    ['picked_up', 'on_the_way_to_customer', 'arrived_at_doorstep', 'delivered', 'completed'].includes(
      statusLow
    );

  const pickupStore = currentOrder.store?.name || currentOrder.pickupStore || 'Store';
  const pickupAddress =
    currentOrder.store?.address || currentOrder.pickupAddress || pickupStore;
  const customerName = currentOrder.customer?.name || currentOrder.customerName || 'Customer';
  const dropAddress =
    currentOrder.customer?.address ||
    currentOrder.shippingAddress?.street ||
    currentOrder.dropAddress ||
    'Customer Address';
  const customerPhone = currentOrder.customer?.phone || currentOrder.customerPhone || '';
  const totalAmount = Number(
    currentOrder.totalAmount ?? currentOrder.pricing?.total ?? currentOrder.total ?? 0
  );
  const feeAmount = currentOrder.estimatedPayout || currentOrder.estimatedFee || totalAmount;

  const customerLat = currentOrder.customer?.lat ?? currentOrder.shippingAddress?.lat ?? null;
  const customerLng = currentOrder.customer?.lng ?? currentOrder.shippingAddress?.lng ?? null;

  const googleMapsUrl =
    customerLat && customerLng && Number(customerLat) !== 0 && Number(customerLng) !== 0
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
          `${customerLat},${customerLng}`
        )}&travelmode=driving`
      : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
          dropAddress
        )}&travelmode=driving`;

  const handlePickup = () => {
    updateDeliveryStatus(orderIdKey, 'picked_up');
  };

  const handleArrived = () => {
    updateDeliveryStatus(orderIdKey, 'arrived_at_doorstep');
  };

  const handleCompleteDelivery = () => {
    updateDeliveryStatus(orderIdKey, 'delivered');
  };

  return (
    <div className="max-w-xl mx-auto space-y-3.5 pb-24 lg:pb-10">
      {/* Header matching Partner App ActiveDeliveryScreen */}
      <div className="bg-gradient-to-b from-amber-50/90 to-white rounded-3xl border border-amber-100 px-4 py-3.5 flex items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/delivery/dashboard')}
            className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-900 shrink-0 hover:bg-slate-50 active:scale-95"
            aria-label="Back to Assigned Deliveries"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-heading font-black text-base sm:text-lg text-slate-900 leading-tight truncate">
              Active Delivery Trip
            </h1>
            <p className="text-xs font-bold text-slate-500 truncate">Order {orderLabel}</p>
          </div>
        </div>

        <span className="px-3 py-1.5 rounded-xl bg-slate-900 text-amber-400 font-black text-xs shrink-0">
          ₹{feeAmount}
        </span>
      </div>

      {/* Optional Mobile Pet Van / Scheduled Slot Banner */}
      {(isVanService || slotText) && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex items-center gap-2.5 text-amber-900">
          <Clock className="w-4 h-4 text-amber-700 shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] font-black uppercase tracking-wide">
              {isVanService ? '🚐 Mobile Pet Van Trip • Scheduled Slot' : '📅 Scheduled Arrival Time'}
            </p>
            <p className="text-xs font-bold text-amber-800 truncate">
              {slotText || 'Reach Customer in Mobile Pet Van'}
            </p>
          </div>
        </div>
      )}

      {/* 3-Step Stage Tracker matching Partner App */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div className="flex items-center">
          {/* Step 1 Dot */}
          <div className="w-7 h-7 rounded-full bg-orange-500 text-white flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5 stroke-[3]" />
          </div>
          {/* Line 1 -> 2 */}
          <div
            className={`flex-1 h-1 mx-1 rounded-full ${
              isPickedUp ? 'bg-orange-500' : 'bg-slate-200'
            }`}
          />
          {/* Step 2 Dot */}
          <div
            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
              isPickedUp ? 'bg-orange-500 text-white' : 'bg-slate-200 text-slate-400'
            }`}
          >
            {isPickedUp ? (
              <Check className="w-3.5 h-3.5 stroke-[3]" />
            ) : (
              <Bike className="w-3.5 h-3.5" />
            )}
          </div>
          {/* Line 2 -> 3 */}
          <div
            className={`flex-1 h-1 mx-1 rounded-full ${
              isArrived ? 'bg-orange-500' : 'bg-slate-200'
            }`}
          />
          {/* Step 3 Dot */}
          <div
            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
              isArrived ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-400'
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mt-2">
          <span>Store Pickup</span>
          <span>In Transit</span>
          <span>Arrived</span>
        </div>
      </div>

      {/* Step 1 Card: Pick Up Package from Store */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-orange-500 text-white font-black text-xs flex items-center justify-center shrink-0">
            1
          </span>
          <h2 className="font-heading font-black text-sm sm:text-base text-slate-900">
            {isVanService ? 'Prepare Mobile Pet Van' : 'Pick Up Package from Store'}
          </h2>
        </div>

        <div className="space-y-1">
          <p className="font-black text-sm text-slate-900">{pickupStore}</p>
          <p className="text-xs text-slate-500 leading-relaxed">{pickupAddress}</p>
        </div>

        {!isPickedUp ? (
          <button
            type="button"
            onClick={handlePickup}
            className="w-full py-3.5 px-4 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all"
          >
            <Package className="w-4 h-4" />
            <span>
              {isVanService
                ? 'Van Ready • Start to Customer Location'
                : 'Picked Up & Start to Deliver Location'}
            </span>
          </button>
        ) : (
          <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-emerald-700 text-xs font-black">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              {isVanService ? 'Van Ready • Live GPS Active' : 'Picked Up • Live GPS Active'}
            </span>
          </div>
        )}
      </div>

      {/* Step 2 Card: Deliver to Pet Parent */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-orange-500 text-white font-black text-xs flex items-center justify-center shrink-0">
            2
          </span>
          <h2 className="font-heading font-black text-sm sm:text-base text-slate-900">
            {isVanService ? 'Reach Pet Parent & Complete Service' : 'Deliver to Pet Parent'}
          </h2>
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="font-black text-sm text-slate-900">{customerName}</p>
            <p className="text-xs text-slate-500 leading-relaxed">{dropAddress}</p>
            {customerPhone && (
              <p className="text-xs font-bold text-slate-800 pt-0.5">📞 {customerPhone}</p>
            )}
          </div>

          {customerPhone && (
            <a
              href={`tel:${String(customerPhone).replace(/[^+\d]/g, '')}`}
              className="px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-black text-xs flex items-center gap-1.5 shrink-0 shadow-xs"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Call</span>
            </a>
          )}
        </div>

        {/* Google Maps Navigation (Locked until Step 1 clicked) */}
        {isPickedUp ? (
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full py-3.5 px-4 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all"
          >
            <Navigation className="w-4 h-4" />
            <span>Navigate in Google Maps (Live GPS)</span>
          </a>
        ) : (
          <div className="flex items-start gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-600 text-xs font-bold">
            <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <span>
              {isVanService
                ? 'Tap "Van Ready • Start to Customer Location" in Step 1 first to unlock Google Maps navigation & notify customer.'
                : 'Tap "Picked Up & Start to Deliver Location" in Step 1 first to unlock Google Maps navigation & notify customer.'}
            </span>
          </div>
        )}

        {/* Payment Status Banner (Online Paid — No COD) */}
        <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-300 rounded-xl px-3.5 py-2.5 text-emerald-800 text-xs font-black">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            Payment Status: Online Paid{totalAmount ? ` (₹${totalAmount})` : ''} • Do Not Collect Cash
          </span>
        </div>

        {/* Arrived / Complete Actions */}
        {isPickedUp && !isArrived && (
          <button
            type="button"
            onClick={handleArrived}
            className="w-full py-3.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all"
          >
            <MapPin className="w-4 h-4 text-amber-400" />
            <span>Arrived at Location</span>
          </button>
        )}

        {isArrived && !isDelivered && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-emerald-700 text-xs font-black">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Marked Arrived at Customer Location</span>
            </div>
            <button
              type="button"
              onClick={handleCompleteDelivery}
              className="w-full py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isVanService ? 'Mark Service Completed' : 'Mark Order Delivered'}</span>
            </button>
          </div>
        )}

        {isDelivered && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="font-heading font-black text-sm text-emerald-900">
              {isVanService ? 'Service Completed!' : 'Delivery Completed!'}
            </p>
            <Link
              to="/delivery/dashboard"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white font-black text-xs"
            >
              <span>Back to Assigned Deliveries</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
