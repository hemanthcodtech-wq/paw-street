import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Truck, MapPin, Star, ArrowLeft, CheckCircle2, Calendar, Clock } from 'lucide-react';
import api from '../../services/api';
import { useLocationContext } from '../../context/LocationContext';
import { useOrders } from '../../context/OrderContext';
import { loadRazorpayScript } from '../../utils/razorpay';

const formatTime24To12 = (hhmm) => {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${period}`;
};

const TIER_OPTIONS = [
  { k: 'small', l: 'Small', full: 'Small Breed' },
  { k: 'medium', l: 'Medium', full: 'Medium Breed' },
  { k: 'large', l: 'Large', full: 'Large Breed' },
  { k: 'extraLarge', l: 'Extra Large', full: 'Extra Large Breed' },
];

const isFlatPricing = (svc) =>
  svc?.pricingType === 'flat' ||
  (Number(svc?.prices?.flat) > 0 && !Number(svc?.prices?.small) && !Number(svc?.prices?.medium));

const getDefaultItemForSvc = (svc) => {
  if (!svc?.prices) return null;
  if (isFlatPricing(svc) && Number(svc.prices.flat) > 0) {
    return {
      key: `${svc.subServiceId || svc.name}::flat`,
      serviceName: svc.name,
      breedTier: 'Standard',
      price: Number(svc.prices.flat),
    };
  }
  const firstTier = TIER_OPTIONS.find((t) => Number(svc.prices?.[t.k]) > 0);
  if (!firstTier) return null;
  return {
    key: `${svc.subServiceId || svc.name}::${firstTier.k}`,
    serviceName: svc.name,
    breedTier: firstTier.full,
    price: Number(svc.prices[firstTier.k]),
  };
};

export default function MobilePetVanPage() {
  const navigate = useNavigate();
  const { selectedLocation } = useLocationContext();
  const todayIso = new Date().toISOString().split('T')[0];
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedStore, setSelectedStore] = useState(null);
  const [selectedItems, setSelectedItems] = useState([]);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [fromTime, setFromTime] = useState('10:00');
  const [toTime, setToTime] = useState('11:30');
  const [booking, setBooking] = useState(false);
  const { walletBalance = 0, refreshWallet } = useOrders() || {};
  const [useWallet, setUseWallet] = useState(false);

  useEffect(() => {
    const fetchNearby = (lat, lng) => {
      const qs = lat && lng ? `?lat=${lat}&lng=${lng}` : '';
      api
        .request(`/van-services/nearby-stores${qs}`)
        .then((res) => {
          if (res?.success) setStores(res.stores || []);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    };

    if (selectedLocation?.lat && selectedLocation?.lng) {
      fetchNearby(selectedLocation.lat, selectedLocation.lng);
    } else if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => fetchNearby(pos.coords.latitude, pos.coords.longitude),
        () => fetchNearby(null, null),
        { timeout: 4000 }
      );
    } else {
      fetchNearby(null, null);
    }
  }, [selectedLocation?.lat, selectedLocation?.lng]);

  const toggleSvcTier = (svc, tierObj) => {
    const key = `${svc.subServiceId || svc.name}::${tierObj.k}`;
    const price = Number(svc.prices?.[tierObj.k] || 0);
    if (price <= 0) return;
    setSelectedItems((prev) =>
      prev.some((it) => it.key === key)
        ? prev.filter((it) => it.key !== key)
        : [...prev, { key, serviceName: svc.name, breedTier: tierObj.full, price }]
    );
  };

  const toggleWholeSvc = (svc) => {
    const prefix = `${svc.subServiceId || svc.name}::`;
    setSelectedItems((prev) => {
      if (prev.some((it) => it.key.startsWith(prefix))) {
        return prev.filter((it) => !it.key.startsWith(prefix));
      }
      const def = getDefaultItemForSvc(svc);
      return def ? [...prev, def] : prev;
    });
  };

  const handleBook = async () => {
    if (!selectedStore || selectedItems.length === 0 || booking) return;
    if (!selectedDate || !fromTime || !toTime || toTime <= fromTime) {
      alert('Please select a valid Arrival Date, From Time, and To Time (later than From Time).');
      return;
    }
    setBooking(true);
    try {
      const totalPrice = selectedItems.reduce((s, it) => s + (Number(it.price) || 0), 0);
      const walletUsedAmount = useWallet ? Math.min(Number(walletBalance || 0), totalPrice) : 0;
      const remainingPayable = Math.max(0, totalPrice - walletUsedAmount);
      let paymentProof = {};

      if (remainingPayable > 0) {
        const isLoaded = await loadRazorpayScript();
        if (!isLoaded || !window.Razorpay) {
          alert('Razorpay Checkout failed to load. Please retry.');
          setBooking(false);
          return;
        }
        const rzpOrderRes = await api.createRazorpayOrder(remainingPayable, `van_${Date.now()}`);
        const key = rzpOrderRes?.keyId || rzpOrderRes?.key || import.meta.env.VITE_RAZORPAY_KEY_ID;
        if (!rzpOrderRes?.success || !rzpOrderRes?.order || !key) {
          alert(rzpOrderRes?.message || 'Unable to initiate Razorpay payment. Please log in and retry.');
          setBooking(false);
          return;
        }

        const rzpResp = await new Promise((resolve, reject) => {
          const rzp = new window.Razorpay({
            key,
            amount: rzpOrderRes.order.amount,
            currency: 'INR',
            name: 'PAWS NEAR Pet Care',
            description: `Mobile Pet Van - ${selectedStore.storeName}`,
            order_id: rzpOrderRes.order.id,
            handler: resolve,
            theme: { color: '#FFB703' },
            modal: { ondismiss: () => reject(new Error('Payment cancelled.')) }
          });
          rzp.on('payment.failed', (resp) => {
            reject(new Error(resp?.error?.description || 'Payment failed.'));
          });
          rzp.open();
        });

        const verifyRes = await api.verifyRazorpayPayment({
          razorpayOrderId: rzpResp.razorpay_order_id,
          razorpayPaymentId: rzpResp.razorpay_payment_id,
          razorpaySignature: rzpResp.razorpay_signature
        });
        if (!verifyRes?.success) {
          throw new Error(verifyRes?.message || 'Payment verification failed.');
        }
        paymentProof = {
          paymentMethod: 'RAZORPAY_ONLINE',
          razorpayOrderId: rzpResp.razorpay_order_id,
          razorpayPaymentId: rzpResp.razorpay_payment_id,
          razorpaySignature: rzpResp.razorpay_signature
        };
      }

      const firstItem = selectedItems[0];
      const res = await api.request('/van-services/book-vendor-van', {
        method: 'POST',
        body: JSON.stringify({
          vendorId: selectedStore.id || selectedStore._id,
          serviceName:
            selectedItems.length > 1
              ? selectedItems.map((it) => `${it.serviceName} (${it.breedTier})`).join(', ')
              : firstItem.serviceName,
          breedTier: selectedItems.length > 1 ? 'Multiple' : firstItem.breedTier,
          price: totalPrice,
          walletUsed: walletUsedAmount,
          paymentMethod: remainingPayable <= 0 ? 'WALLET' : 'RAZORPAY_ONLINE',
          selectedItems: selectedItems.map((it) => ({
            serviceName: it.serviceName,
            breedTier: it.breedTier,
            price: it.price,
          })),
          scheduledDate: selectedDate,
          timeSlot: `${formatTime24To12(fromTime)} - ${formatTime24To12(toTime)}`,
          ...paymentProof,
        }),
      });
      if (res?.success && res?.order) {
        refreshWallet?.();
        alert('Mobile Pet Van booked! Track your assigned captain live on the map.');
        navigate(`/track-order/${res.order._id}`);
      } else {
        alert(res?.message || 'Please log in to book Mobile Pet Van.');
      }
    } catch (err) {
      alert(err.message || 'Could not complete booking.');
    } finally {
      setBooking(false);
    }
  };

  if (selectedStore) {
    const services = selectedStore.petVanServices || [];
    const categories = [...new Set(services.map((s) => s.category || 'Services'))];
    const activePrice = selectedItems.reduce((s, it) => s + (Number(it.price) || 0), 0);

    return (
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <button
          onClick={() => {
            setSelectedStore(null);
            setSelectedItems([]);
          }}
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Nearby Mobile Pet Van Stores
        </button>

        <div className="bg-[#0F172A] text-white rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {(selectedStore.logo || selectedStore.image) && (
              <img
                src={selectedStore.logo || selectedStore.image}
                alt={selectedStore.storeName}
                className="w-14 h-14 rounded-2xl object-contain p-1 border border-white/20 shrink-0 bg-white"
              />
            )}
            <div>
              <h1 className="text-2xl font-extrabold">{selectedStore.storeName}</h1>
              <p className="text-sm text-slate-300 mt-1">
                🚐 Mobile Pet Van Services · {selectedStore.distanceText || selectedStore.city}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 text-amber-300 text-xs font-bold">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            {selectedStore.rating || 4.8} Verified Store
          </span>
        </div>

        {services.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-slate-500">
            This store has not added any Mobile Pet Van sub-services yet.
          </div>
        ) : (
          <div className="space-y-6">
            {categories.map((cat) => (
              <div key={cat} className="space-y-3">
                <h2 className="text-base font-extrabold text-slate-900">{cat}</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {services
                    .filter((s) => (s.category || 'Services') === cat)
                    .map((svc, idx) => {
                      const prefix = `${svc.subServiceId || svc.name}::`;
                      const active = selectedItems.some((it) => it.key.startsWith(prefix));
                      const isFlat = isFlatPricing(svc);
                      return (
                        <div
                          key={idx}
                          onClick={() => toggleWholeSvc(svc)}
                          className={`rounded-2xl border p-4 cursor-pointer transition ${
                            active
                              ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-200'
                              : 'border-slate-200 bg-white hover:border-amber-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-extrabold text-slate-900 text-sm">{svc.name}</h3>
                            {active && <CheckCircle2 className="w-5 h-5 text-amber-600 shrink-0" />}
                          </div>
                          {svc.description && (
                            <p className="text-xs text-slate-600 mt-1">{svc.description}</p>
                          )}
                          {isFlat ? (
                            <div className="mt-3 inline-block px-3 py-1 rounded-lg bg-amber-100 text-amber-800 font-extrabold text-xs">
                              ₹{svc.prices.flat}
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-2 mt-3">
                              {TIER_OPTIONS
                                .filter((t) => Number(svc.prices?.[t.k]) > 0)
                                .map((t) => {
                                  const tierActive = selectedItems.some((it) => it.key === `${prefix}${t.k}`);
                                  return (
                                    <button
                                      type="button"
                                      key={t.k}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleSvcTier(svc, t);
                                      }}
                                      className={`text-left px-3 py-2 rounded-xl border text-xs font-bold ${
                                        tierActive
                                          ? 'border-amber-500 bg-amber-100 text-amber-900'
                                          : 'border-slate-200 bg-slate-50 text-slate-700'
                                      }`}
                                    >
                                      {t.l}: ₹{svc.prices[t.k]}
                                    </button>
                                  );
                                })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            ))}

            {selectedItems.length > 0 && (
              <div className="bg-white rounded-3xl border border-amber-300 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-500">
                    {selectedItems.length === 1 ? 'Selected Service' : `${selectedItems.length} Services Selected`}
                  </div>
                  <div className="text-lg font-extrabold text-slate-900">
                    {selectedItems.map((it) => `${it.serviceName} (${it.breedTier})`).join(', ')} — ₹{activePrice}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <label className="block text-[11px] font-bold text-slate-600">
                      <span className="inline-flex items-center gap-1 mb-1">
                        <Calendar className="w-3.5 h-3.5 text-amber-600" /> Date
                      </span>
                      <input
                        type="date"
                        min={todayIso}
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 bg-slate-50 text-slate-900"
                      />
                    </label>
                    <label className="block text-[11px] font-bold text-slate-600">
                      <span className="inline-flex items-center gap-1 mb-1">
                        <Clock className="w-3.5 h-3.5 text-amber-600" /> From Time
                      </span>
                      <input
                        type="time"
                        value={fromTime}
                        onChange={(e) => setFromTime(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 bg-slate-50 text-slate-900"
                      />
                    </label>
                    <label className="block text-[11px] font-bold text-slate-600">
                      <span className="inline-flex items-center gap-1 mb-1">
                        <Clock className="w-3.5 h-3.5 text-amber-600" /> To Time
                      </span>
                      <input
                        type="time"
                        value={toTime}
                        onChange={(e) => setToTime(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 bg-slate-50 text-slate-900"
                      />
                    </label>
                  </div>
                  {Number(walletBalance) > 0 && activePrice > 0 && (
                    <label className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 cursor-pointer">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={useWallet}
                          onChange={(e) => setUseWallet(e.target.checked)}
                          className="h-4 w-4 accent-amber-400 rounded"
                        />
                        <span className="text-xs font-bold text-amber-200">
                          Use Wallet Balance (₹{Number(walletBalance).toFixed(0)})
                        </span>
                      </div>
                      {useWallet && (
                        <span className="text-xs font-black text-emerald-400">
                          -₹{Math.min(Number(walletBalance), activePrice)}
                        </span>
                      )}
                    </label>
                  )}
                </div>
                <button
                  disabled={booking}
                  onClick={handleBook}
                  className="px-6 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-sm shrink-0"
                >
                  {booking
                    ? 'Booking...'
                    : useWallet && Math.max(0, activePrice - Math.min(Number(walletBalance || 0), activePrice)) <= 0
                      ? `Pay ₹${Math.min(Number(walletBalance || 0), activePrice)} via Wallet →`
                      : `Book & Track Live (₹${Math.max(0, activePrice - (useWallet ? Math.min(Number(walletBalance || 0), activePrice) : 0))}) →`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="bg-[#0F172A] text-white rounded-3xl p-6 flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
          <Truck className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold">Mobile Pet Van Stores Near You</h1>
          <p className="text-sm text-slate-300">
            Select a nearby store to view their Mobile Pet Van sub-services, prices & book live-tracked doorstep care.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-500">
          Finding nearby Mobile Pet Van stores...
        </div>
      ) : stores.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-500">
          No approved Mobile Pet Van stores available nearby yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {stores.map((store) => (
            <div
              key={store.id || store._id}
              onClick={() => {
                setSelectedStore(store);
                const first = getDefaultItemForSvc(store.petVanServices?.[0]);
                setSelectedItems(first ? [first] : []);
              }}
              className="bg-white rounded-2xl border border-slate-200 hover:border-amber-400 p-5 cursor-pointer transition shadow-xs flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {(store.logo || store.image) ? (
                      <img
                        src={store.logo || store.image}
                        alt={store.storeName}
                        className="w-12 h-12 rounded-xl object-contain p-0.5 border border-amber-200 shrink-0 bg-white"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
                        <Truck className="w-5 h-5" />
                      </div>
                    )}
                    <h2 className="text-lg font-extrabold text-slate-900 truncate">{store.storeName}</h2>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 text-xs font-bold shrink-0">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {store.rating || 4.8}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {store.address || store.city}
                </p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg">
                  {store.distanceText || 'Nearby'} · {(store.petVanServices || []).length} Services
                </span>
                <span className="text-xs font-extrabold text-slate-900">View Services →</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
