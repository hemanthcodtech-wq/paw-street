import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Truck, MapPin, Star, ArrowLeft, CheckCircle2, Calendar, Clock } from 'lucide-react';
import api from '../../services/api';

const formatTime24To12 = (hhmm) => {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${period}`;
};

export default function MobilePetVanPage() {
  const navigate = useNavigate();
  const todayIso = new Date().toISOString().split('T')[0];
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedStore, setSelectedStore] = useState(null);
  const [selectedService, setSelectedService] = useState(null);
  const [selectedTier, setSelectedTier] = useState('small');
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [fromTime, setFromTime] = useState('10:00');
  const [toTime, setToTime] = useState('11:30');
  const [booking, setBooking] = useState(false);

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

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => fetchNearby(pos.coords.latitude, pos.coords.longitude),
        () => fetchNearby(null, null),
        { timeout: 4000 }
      );
    } else {
      fetchNearby(null, null);
    }
  }, []);

  const getPrice = (svc, tier) => {
    if (!svc?.prices) return 0;
    if (svc.prices.flat > 0 && !svc.prices.small && !svc.prices.medium) return Number(svc.prices.flat);
    return Number(svc.prices[tier] || svc.prices.small || svc.prices.flat || 0);
  };

  const handleBook = async () => {
    if (!selectedStore || !selectedService || booking) return;
    if (!selectedDate || !fromTime || !toTime || toTime <= fromTime) {
      alert('Please select a valid Arrival Date, From Time, and To Time (later than From Time).');
      return;
    }
    setBooking(true);
    try {
      const price = getPrice(selectedService, selectedTier);
      const isFlat =
        selectedService.prices?.flat > 0 &&
        !selectedService.prices?.small &&
        !selectedService.prices?.medium;
      const res = await api.request('/van-services/book-vendor-van', {
        method: 'POST',
        body: JSON.stringify({
          vendorId: selectedStore.id || selectedStore._id,
          serviceName: selectedService.name,
          breedTier: isFlat ? 'Standard' : selectedTier,
          price,
          scheduledDate: selectedDate,
          timeSlot: `${formatTime24To12(fromTime)} - ${formatTime24To12(toTime)}`,
        }),
      });
      if (res?.success && res?.order) {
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
    const activePrice = getPrice(selectedService, selectedTier);

    return (
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <button
          onClick={() => {
            setSelectedStore(null);
            setSelectedService(null);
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
                className="w-14 h-14 rounded-2xl object-cover border border-white/20 shrink-0 bg-white"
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
                      const active = selectedService?.name === svc.name;
                      const isFlat = svc.prices?.flat > 0 && !svc.prices?.small && !svc.prices?.medium;
                      return (
                        <div
                          key={idx}
                          onClick={() => {
                            setSelectedService(svc);
                            setSelectedTier(isFlat ? 'flat' : 'small');
                          }}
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
                              {[
                                { k: 'small', l: 'Small' },
                                { k: 'medium', l: 'Medium' },
                                { k: 'large', l: 'Large' },
                                { k: 'extraLarge', l: 'Extra Large' },
                              ]
                                .filter((t) => Number(svc.prices?.[t.k]) > 0)
                                .map((t) => (
                                  <button
                                    type="button"
                                    key={t.k}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedService(svc);
                                      setSelectedTier(t.k);
                                    }}
                                    className={`text-left px-3 py-2 rounded-xl border text-xs font-bold ${
                                      active && selectedTier === t.k
                                        ? 'border-amber-500 bg-amber-100 text-amber-900'
                                        : 'border-slate-200 bg-slate-50 text-slate-700'
                                    }`}
                                  >
                                    {t.l}: ₹{svc.prices[t.k]}
                                  </button>
                                ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            ))}

            {selectedService && (
              <div className="bg-white rounded-3xl border border-amber-300 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-500">Selected Service</div>
                  <div className="text-lg font-extrabold text-slate-900">
                    {selectedService.name} — ₹{activePrice}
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
                </div>
                <button
                  disabled={booking}
                  onClick={handleBook}
                  className="px-6 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-sm shrink-0"
                >
                  {booking ? 'Booking...' : 'Book & Track Live →'}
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
                setSelectedService(store.petVanServices?.[0] || null);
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
                        className="w-12 h-12 rounded-xl object-cover border border-amber-200 shrink-0 bg-amber-50"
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
