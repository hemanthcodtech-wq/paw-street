import React from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Zap,
  ShieldCheck,
  Star,
  MapPin,
  ChevronRight,
  Truck,
  Award,
  RotateCcw,
  Store,
  Stethoscope,
  Scissors,
  Home,
  Megaphone
} from 'lucide-react';
import { PRODUCTS } from '../../data/products';
import { STORES } from '../../data/stores';
import ProductCard from '../../components/product/ProductCard';
import BookingModal from '../../components/service/BookingModal';
import { useLocationContext } from '../../context/LocationContext';
import { api } from '../../services/api';

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const APP_BASE_SERVICES = [
  {
    key: 'Pet Store',
    name: 'Pet Store',
    subtitle: 'Food, accessories, meds & pets',
    to: '/products',
    Icon: Store,
    iconBg: 'bg-amber-100 text-amber-700',
    cardBg: 'hover:border-amber-300'
  },
  {
    key: 'Veterinary Clinic',
    name: 'Veterinary Clinic',
    subtitle: 'Doctor consult & medical care',
    to: '/services?tab=clinic',
    Icon: Stethoscope,
    iconBg: 'bg-emerald-100 text-emerald-700',
    cardBg: 'hover:border-emerald-300'
  },
  {
    key: 'Pet Grooming',
    name: 'Pet Grooming',
    subtitle: 'Wash, haircut, bath & spa',
    to: '/services?tab=grooming',
    Icon: Scissors,
    iconBg: 'bg-violet-100 text-violet-700',
    cardBg: 'hover:border-violet-300'
  },
  {
    key: 'Pet Boarding',
    name: 'Pet Boarding',
    subtitle: 'AC/Non-AC hostel & sitting',
    to: '/services?tab=boarding',
    Icon: Home,
    iconBg: 'bg-blue-100 text-blue-700',
    cardBg: 'hover:border-blue-300'
  },
  {
    key: 'Mobile Pet Van Services',
    name: 'Mobile Pet Van Services',
    subtitle: 'Doorstep AC spa & vet van',
    to: '/mobile-pet-van',
    Icon: Truck,
    iconBg: 'bg-orange-100 text-orange-700',
    cardBg: 'hover:border-orange-300'
  },
  {
    key: 'Lost Pet Alert',
    name: 'Lost Pet Alert',
    subtitle: '10km radius community SOS',
    to: '/services?sos=1',
    Icon: Megaphone,
    iconBg: 'bg-rose-100 text-rose-700',
    cardBg: 'hover:border-rose-300'
  }
];

function mapServiceToWebCard(svc) {
  const rawName = String(svc?.name || svc?.id || '').trim();
  const lower = rawName.toLowerCase();
  const preset = APP_BASE_SERVICES.find(
    (b) =>
      b.key.toLowerCase() === lower ||
      b.name.toLowerCase() === lower ||
      (b.key === 'Veterinary Clinic' && lower.includes('vet')) ||
      (b.key === 'Pet Grooming' && lower.includes('groom')) ||
      (b.key === 'Pet Boarding' && lower.includes('board')) ||
      (b.key === 'Mobile Pet Van Services' && lower.includes('van'))
  );
  if (preset) {
    return {
      ...preset,
      name: rawName || preset.name,
      subtitle: svc?.description ? String(svc.description) : preset.subtitle
    };
  }
  return {
    key: rawName || 'Service',
    name: rawName,
    subtitle: svc?.description ? String(svc.description) : 'Specialized pet care service',
    to: '/services',
    Icon: Sparkles,
    iconBg: 'bg-slate-100 text-slate-700',
    cardBg: 'hover:border-slate-300'
  };
}

function ProductShowcaseRow({ title, viewAllTo, products, emptyMessage }) {
  return (
    <section className="space-y-3 sm:space-y-4 mt-8">
      <div className="flex items-center justify-between">
        <h2 className="font-heading font-black text-slate-900 text-base sm:text-xl md:text-2xl tracking-tight">
          {title}
        </h2>
        <Link
          to={viewAllTo}
          className="text-xs sm:text-sm font-bold text-[#E5A015] hover:text-[#B45309] flex items-center gap-1 group transition-colors bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3 py-1.5 rounded-full"
        >
          <span>View All</span>
          <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>

      {products.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4">
          {products.slice(0, 5).map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 text-center text-xs sm:text-sm text-slate-500">
          {emptyMessage}
        </div>
      )}
    </section>
  );
}

export default function HomePage() {
  const { selectedLocation, setIsLocationModalOpen } = useLocationContext();
  const [selectedSalonForBooking, setSelectedSalonForBooking] = React.useState(null);
  const [cms, setCms] = React.useState(null);
  const [appServices, setAppServices] = React.useState(APP_BASE_SERVICES);
  const [catalogProducts, setCatalogProducts] = React.useState(PRODUCTS);
  const [homeStores, setHomeStores] = React.useState(STORES);
  const [showNearbyStores, setShowNearbyStores] = React.useState(false);

  React.useEffect(() => {
    let ignore = false;
    api.getPlatformCms().then(res => {
      if (!ignore && res?.success && res.cms) {
        setCms(res.cms);
      }
    }).catch(() => {});

    const apiBase = api.getBaseUrl();
    fetch(`${apiBase}/platform/onboarding-config?t=${Date.now()}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(d => {
        const remote = d?.config?.services;
        if (!ignore && Array.isArray(remote) && remote.length > 0) {
          const tiles = remote
            .filter(s => s && s.enabled !== false)
            .map(mapServiceToWebCard);
          const hasLostPet = tiles.some(t => t.key === 'Lost Pet Alert');
          if (!hasLostPet) {
            const lostTile = APP_BASE_SERVICES.find(b => b.key === 'Lost Pet Alert');
            if (lostTile) tiles.push(lostTile);
          }
          setAppServices(tiles);
        }
      })
      .catch(() => {});

    api.getVendors().then(res => {
      if (!ignore && res?.success && Array.isArray(res.vendors)) {
        setHomeStores(res.vendors.map(vendor => ({
          id: vendor._id || vendor.id,
          name: vendor.storeName || vendor.name || 'Local Pet Store',
          rating: vendor.rating || 4.8,
          reviewsCount: vendor.reviewsCount || vendor.totalOrders || 0,
          city: vendor.location?.city || 'Hyderabad',
          lat: vendor.location?.lat ?? null,
          lng: vendor.location?.lng ?? null,
          eta: vendor.isStoreOpen === false ? 'Closed' : '15 min',
          image: vendor.photos?.storeFront || vendor.photos?.logo || '/images/hero_pets.jpg'
        })));
      }
    }).catch(() => {});

    api.getProducts().then(res => {
      if (!ignore && res?.success && Array.isArray(res.products)) {
        setCatalogProducts(res.products.map(product => ({
          ...product,
          id: product._id || product.id,
          _id: product._id || product.id,
          name: product.title || product.name,
          image: product.primaryImage || product.image || product.images?.[0] || '/images/prod_drools.jpg',
          storeName: product.vendorName || product.storeName || 'PAW NEAR Direct',
          vendorId: product.vendor?._id || product.vendor || product.vendorId || '',
          inStock: typeof product.stock === 'number' ? product.stock > 0 : product.inStock !== false,
          tags: Array.isArray(product.tags) ? product.tags : []
        })));
      }
    }).catch(() => {});

    return () => {
      ignore = true;
    };
  }, []);

  const hasUserPin = selectedLocation?.lat != null && selectedLocation?.lng != null;
  const storesToDisplay = React.useMemo(() => {
    const withDist = homeStores.map(store => {
      if (hasUserPin && store.lat != null && store.lng != null) {
        const km = haversineKm(Number(selectedLocation.lat), Number(selectedLocation.lng), Number(store.lat), Number(store.lng));
        return { ...store, distanceKm: km };
      }
      return { ...store, distanceKm: null };
    });

    const filtered = hasUserPin
      ? withDist.filter(s => s.distanceKm == null || s.distanceKm <= 15)
      : withDist;

    return filtered.sort((a, b) => {
      if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
      if (a.distanceKm != null) return -1;
      if (b.distanceKm != null) return 1;
      return 0;
    });
  }, [homeStores, hasUserPin, selectedLocation?.lat, selectedLocation?.lng]);

  const handleNearbyClick = () => {
    if (!showNearbyStores && !hasUserPin) {
      setIsLocationModalOpen(true);
    }
    setShowNearbyStores(prev => !prev);
  };

  const nonServiceProducts = React.useMemo(
    () => catalogProducts.filter(p => p.type !== 'service' && !p.isService),
    [catalogProducts]
  );

  const petFoodProducts = React.useMemo(
    () => nonServiceProducts.filter(p => String(p.category || '').toLowerCase().includes('food')).slice(0, 5),
    [nonServiceProducts]
  );

  const petsForSaleProducts = React.useMemo(
    () => nonServiceProducts.filter(p => {
      const cat = String(p.category || '').toLowerCase();
      return cat.includes('pet-sale') || cat.includes('pets for sale') || cat.includes('pet for sale');
    }).slice(0, 5),
    [nonServiceProducts]
  );

  const accessoriesProducts = React.useMemo(
    () => nonServiceProducts.filter(p => String(p.category || '').toLowerCase().includes('accessor')).slice(0, 5),
    [nonServiceProducts]
  );

  const activeCoupons = (cms?.coupons || []).filter(c => c.isActive !== false);
  const activeAnnouncement =
    cms?.topAnnouncement?.isActive === true &&
    String(cms?.topAnnouncement?.text || '').trim() &&
    activeCoupons.length > 0
      ? cms.topAnnouncement
      : null;

  return (
    <div className="space-y-6 sm:space-y-8 md:space-y-12 pb-16 md:pb-12">
      {activeAnnouncement && (
        <Link
          to={activeAnnouncement.link || '/products'}
          className="block -mx-3.5 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-2 bg-gradient-to-r from-amber-500 via-amber-600 to-orange-500 text-white text-xs sm:text-sm font-bold text-center hover:brightness-105 transition-all"
        >
          {activeAnnouncement.text}
        </Link>
      )}

      {/* 1. Hero Section ("Everything Your Pet Needs, Near You!") */}
      <section className="relative overflow-hidden bg-[#FDF8EE] -mx-3.5 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-6 sm:py-10 md:py-12 mb-4">
        <div className="absolute top-2 right-4 sm:top-6 sm:right-6 pointer-events-none opacity-25 text-amber-500 z-0">
          <svg className="w-16 h-16 sm:w-24 sm:h-24 fill-amber-500" viewBox="0 0 24 24">
            <path d="M12 8.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zm-4.5.5a2 2 0 100-4 2 2 0 000 4zm9 0a2 2 0 100-4 2 2 0 000 4zM5.5 12a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6zm13 0a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6zM12 10.5c-3.2 0-6 2.2-6 5.5 0 2.8 2.5 5 6 5s6-2.2 6-5.5c0-3.3-2.8-5.5-6-5.5z" />
          </svg>
        </div>

        <div className="max-w-7xl mx-auto flex flex-row items-center justify-between relative z-10">
          <div className="w-[55%] sm:w-1/2 flex flex-col justify-center space-y-2 sm:space-y-4 py-2 sm:py-4">
            <h1 className="font-heading font-black text-slate-900 text-[22px] leading-[1.15] sm:text-4xl md:text-5xl lg:text-6xl tracking-tight">
              Everything Your <br />
              <span className="text-[#E5A015]">Pet Needs,</span> <br />
              Near You!
            </h1>
            <p className="text-slate-600 text-[11px] sm:text-sm md:text-base max-w-[180px] sm:max-w-md leading-snug font-normal">
              Shop food, accessories, medicines &amp; more. Care. Love. Paw Near.
            </p>
            <div className="pt-2 sm:pt-4">
              <Link
                to="/products"
                className="px-5 py-2 sm:px-7 sm:py-3 bg-[#E5A015] hover:bg-[#D49010] active:scale-95 text-slate-950 font-bold text-xs sm:text-base rounded-lg sm:rounded-xl shadow-xs hover:shadow-md transition-all inline-flex items-center"
              >
                Shop Now
              </Link>
            </div>
          </div>

          <div className="w-[45%] sm:w-1/2 relative flex justify-end items-end h-[160px] sm:h-[280px] md:h-[360px]">
            <img
              src="/images/hero_pets_transparent.png"
              alt="Golden Retriever Dog and Cat"
              className="absolute bottom-[-10%] sm:bottom-0 right-[-10%] sm:right-0 h-[115%] sm:h-full w-auto object-contain transform origin-bottom transition-transform duration-500 max-w-none"
            />
          </div>
        </div>
      </section>

      {/* 2. Platform Services matching App Services ("What does your pet need?") */}
      <section className="space-y-3 sm:space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-heading font-black text-slate-900 text-base sm:text-xl md:text-2xl tracking-tight">
            What does your pet need?
          </h2>
          <Link
            to="/services"
            className="text-xs sm:text-sm font-medium text-slate-700 hover:text-[#E5A015] flex items-center gap-1 group transition-colors"
          >
            <span>Explore Services</span>
            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 sm:gap-4">
          {appServices.map((srv) => {
            const IconComponent = srv.Icon || Sparkles;
            return (
              <Link
                key={srv.key}
                to={srv.to}
                className={`group bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-100 ${srv.cardBg || 'hover:border-amber-300'} shadow-sm hover:shadow-md transition-all duration-300 flex flex-col items-center text-center`}
              >
                <div className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl ${srv.iconBg || 'bg-amber-100 text-amber-700'} flex items-center justify-center mb-3 group-hover:scale-110 transition-transform duration-300`}>
                  <IconComponent className="w-6 h-6 sm:w-7 sm:h-7" />
                </div>
                <h3 className="font-heading font-extrabold text-xs sm:text-sm text-slate-900 group-hover:text-[#E5A015] transition-colors line-clamp-1">
                  {srv.name}
                </h3>
                {!!srv.subtitle && (
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-snug">
                    {srv.subtitle}
                  </p>
                )}
              </Link>
            );
          })}
        </div>
      </section>

      {/* 3. Top Vendors Nearby (only shows 4-5 stores when Nearby button is clicked) */}
      <section className="space-y-3 sm:space-y-4 mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h2 className="font-heading font-black text-slate-900 text-base sm:text-xl md:text-2xl tracking-tight">
              Top vendors nearby
            </h2>
            <button
              type="button"
              onClick={handleNearbyClick}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all border ${
                showNearbyStores
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 border-amber-400 shadow-xs'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Nearby</span>
            </button>
          </div>
          <Link
            to="/stores"
            className="text-xs sm:text-sm font-medium text-slate-700 hover:text-[#E5A015] flex items-center gap-1 group transition-colors"
          >
            <span>View all</span>
            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>

        {showNearbyStores ? (
          <div className="flex overflow-x-auto gap-3 sm:gap-4 pb-2 snap-x hide-scrollbar -mx-2 px-2">
            {storesToDisplay.slice(0, 5).map((store, i) => {
              const isFirst = i === 0;
              const logoBg = isFirst ? 'bg-amber-400' : 'bg-teal-500';
              const logoText = isFirst ? 'text-slate-900' : 'text-white';

              return (
                <Link
                  to={`/store/${store.id}`}
                  key={store.id}
                  className="w-[260px] sm:w-[290px] snap-start flex-shrink-0 bg-white rounded-[20px] border border-slate-200 p-3 flex gap-3 items-center shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center font-bold text-center text-[10px] leading-tight shrink-0 shadow-inner ${logoBg} ${logoText} overflow-hidden`}>
                    {isFirst ? (
                      <div className="flex flex-col items-center">
                        <div className="flex gap-0.5 mb-0.5">
                          <span className="text-xs">🐶</span>
                          <span className="text-xs">🐱</span>
                        </div>
                        <span className="font-black tracking-tight leading-none px-1 truncate max-w-[44px]">{store.name.split(' ')[0]}</span>
                      </div>
                    ) : (
                      <span className="px-1 text-xs truncate max-w-[44px]">{store.name.split(' ')[0]}</span>
                    )}
                  </div>

                  <div className="flex-1 flex flex-col justify-center min-w-0">
                    <div className="flex items-center gap-1">
                      <h4 className="font-bold text-slate-900 text-sm truncate">{store.name}</h4>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 fill-emerald-100 shrink-0" />
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">
                      <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                      <span className="font-bold text-slate-700">{store.rating}</span>
                      <span>({store.reviewsCount > 999 ? '1.2k' : store.reviewsCount})</span>
                      <span className="w-1 h-1 rounded-full bg-slate-300 mx-0.5"></span>
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{store.distanceKm != null ? `${store.distanceKm.toFixed(1)} km` : store.city}</span>
                    </div>
                    <div className="flex items-center gap-1 mt-1.5 text-emerald-600 font-bold text-[10px] bg-emerald-50 w-fit px-1.5 py-0.5 rounded-md">
                      <Zap className="w-3 h-3 fill-emerald-600" />
                      <span>{store.eta === 'Closed' ? 'Closed' : `${store.eta} delivery`}</span>
                    </div>
                  </div>

                  <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-slate-100 bg-slate-50 p-0.5 flex items-center justify-center">
                    <img src={store.image} alt={store.name} className="w-full h-full object-contain" />
                  </div>
                </Link>
              );
            })}
            {storesToDisplay.length === 0 && (
              <p className="w-full py-6 text-center text-sm text-slate-400">
                No approved vendors found within 15 km of your pinned location.
              </p>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-5 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-slate-500 font-medium text-center sm:text-left">
              Click <strong className="text-slate-800">Nearby</strong> above to load verified pet stores closest to your location.
            </p>
            <button
              type="button"
              onClick={handleNearbyClick}
              className="px-4 py-2 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs rounded-xl flex items-center gap-1.5 shrink-0"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Show Nearby Stores</span>
            </button>
          </div>
        )}
      </section>

      {/* 4. Pet Food Section (4-5 items + View All to Shop Page) */}
      <ProductShowcaseRow
        title="Pet Food"
        viewAllTo="/products?category=Food"
        products={petFoodProducts}
        emptyMessage="No pet food items added yet."
      />

      {/* 5. Pets For Sale Section (4-5 items + View All to Shop Page) */}
      <ProductShowcaseRow
        title="Pets For Sale"
        viewAllTo="/products?category=Pets%20for%20Sale"
        products={petsForSaleProducts}
        emptyMessage="No pets listed for sale yet."
      />

      {/* 6. Accessories Section (4-5 items + View All to Shop Page) */}
      <ProductShowcaseRow
        title="Accessories"
        viewAllTo="/products?category=Accessories"
        products={accessoriesProducts}
        emptyMessage="No accessories added yet."
      />

      {/* Trust Features Banner */}
      <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 py-4 sm:py-5 px-1 shadow-sm overflow-hidden mb-6 sm:mb-8">
        <div className="grid grid-cols-4 divide-x divide-slate-100">
          <div className="flex flex-col items-center justify-center text-center px-1">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-emerald-50 flex items-center justify-center mb-1.5 sm:mb-2">
              <Truck className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-500" />
            </div>
            <h4 className="font-bold text-slate-900 text-[10px] sm:text-sm leading-tight mb-0.5">Free Delivery</h4>
            <p className="text-slate-400 text-[9px] sm:text-xs font-medium">Above ₹199</p>
          </div>

          <div className="flex flex-col items-center justify-center text-center px-1">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-blue-50 flex items-center justify-center mb-1.5 sm:mb-2">
              <Award className="w-5 h-5 sm:w-6 sm:h-6 text-blue-500" />
            </div>
            <h4 className="font-bold text-slate-900 text-[10px] sm:text-sm leading-tight mb-0.5">Best Quality</h4>
            <p className="text-slate-400 text-[9px] sm:text-xs font-medium">100% Premium</p>
          </div>

          <div className="flex flex-col items-center justify-center text-center px-1">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-orange-50 flex items-center justify-center mb-1.5 sm:mb-2">
              <RotateCcw className="w-5 h-5 sm:w-6 sm:h-6 text-orange-500" />
            </div>
            <h4 className="font-bold text-slate-900 text-[10px] sm:text-sm leading-tight mb-0.5">Easy Returns</h4>
            <p className="text-slate-400 text-[9px] sm:text-xs font-medium">Within 7 Days</p>
          </div>

          <div className="flex flex-col items-center justify-center text-center px-1">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-indigo-50 flex items-center justify-center mb-1.5 sm:mb-2">
              <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6 text-indigo-500" />
            </div>
            <h4 className="font-bold text-slate-900 text-[10px] sm:text-sm leading-tight mb-0.5">Secure Pay</h4>
            <p className="text-slate-400 text-[9px] sm:text-xs font-medium">100% Safe</p>
          </div>
        </div>
      </section>

      {selectedSalonForBooking && (
        <BookingModal
          salon={selectedSalonForBooking}
          isOpen={!!selectedSalonForBooking}
          onClose={() => setSelectedSalonForBooking(null)}
        />
      )}
    </div>
  );
}
