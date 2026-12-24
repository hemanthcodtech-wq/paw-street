import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useSearchParams, useParams, useNavigate } from 'react-router-dom';
import {
  Stethoscope,
  Scissors,
  Building,
  Search,
  RefreshCw,
  Home,
  Store,
  Truck,
  Megaphone,
  ArrowLeft
} from 'lucide-react';
import SalonCard from '../../components/service/SalonCard';
import BookingModal from '../../components/service/BookingModal';
import { api } from '../../services/api';
import { useLocationContext } from '../../context/LocationContext';

function haversineKm(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return null;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function matchesServiceTab(product, tab) {
  const hay = `${product?.serviceCategory || ''} ${product?.category || ''} ${product?.title || ''}`.toLowerCase();
  if (tab === 'clinic') return /vet|clinic|doctor|vaccin|consult/i.test(hay);
  if (tab === 'boarding') return /board|hostel|daycare|sitting/i.test(hay);
  return /groom|bath|spa|haircut|nail|trim/i.test(hay);
}

function serviceToSalonItem(product, userLat, userLng) {
  const vendorObj = typeof product.vendor === 'object' && product.vendor ? product.vendor : null;
  const vendorId = vendorObj?._id || product.vendor || product.vendorId || '';
  const vendorStoreName = vendorObj?.storeName || product.vendorName || product.provider || 'PAWS NEAR Service Partner';
  const loc = product.serviceLocation?.lat
    ? product.serviceLocation
    : product.effectiveLocation?.lat
      ? product.effectiveLocation
      : vendorObj?.location || {};

  const distKm =
    userLat && userLng && loc?.lat && loc?.lng
      ? haversineKm(Number(userLat), Number(userLng), Number(loc.lat), Number(loc.lng))
      : null;

  const category = String(product.serviceCategory || product.category || '').toLowerCase();
  const serviceType = /vet|clinic|doctor|vaccin|consult/i.test(category)
    ? 'clinic'
    : /board|hostel|daycare/i.test(category)
      ? 'boarding'
      : 'grooming';

  const rawMode = product.deliveryMode || product.deliveryChannel;
  const mode =
    serviceType === 'clinic'
      ? ['Clinic Visit']
      : rawMode === 'both'
        ? ['At-Home Service', 'Grooming Store']
        : rawMode === 'home_service' || rawMode === 'home'
          ? ['At-Home Service']
          : rawMode === 'clinic_visit' || rawMode === 'clinic'
            ? ['Grooming Store']
            : product.serviceModes?.length
              ? product.serviceModes
              : ['Grooming Store'];

  const homeServiceEnabled = serviceType !== 'clinic' && mode.includes('At-Home Service');
  const clinicVisitEnabled = serviceType === 'clinic' || mode.includes('Grooming Store') || mode.includes('Clinic / Spa Visit');
  const isServicePaused =
    Boolean(product.isPaused) ||
    product.isAcceptingBookings === false ||
    (typeof product.stock === 'number' && product.stock <= 0);

  const img =
    product.primaryImage ||
    product.image ||
    (Array.isArray(product.images) ? product.images[0] : '') ||
    vendorObj?.photos?.storeFront ||
    '/images/cat_grooming.jpg';

  return {
    id: `${product._id || product.id}`,
    vendorId: vendorId ? vendorId.toString() : '',
    name: vendorStoreName,
    type: serviceType,
    tagline: product.description || 'Verified pet care service near you',
    address:
      [loc.address, loc.city].filter(Boolean).join(', ') || 'Hyderabad',
    serviceLocation: loc?.lat ? loc : null,
    rating: vendorObj?.rating || product.rating || 4.8,
    reviewsCount: product.reviewsCount || 0,
    distanceKm: distKm,
    distance: distKm != null ? `${distKm} km away` : loc.city || 'Nearby',
    image: img,
    homeServiceEnabled,
    clinicVisitEnabled,
    homeVisitingFee: product.visitingFee ?? vendorObj?.serviceDeliveryModes?.homeServiceFee ?? 0,
    isPaused: isServicePaused,
    isAcceptingBookings: !isServicePaused,
    services: [
      {
        id: product._id || product.id,
        _id: product._id || product.id,
        vendorId: vendorId ? vendorId.toString() : '',
        vendorName: vendorStoreName,
        name: product.title || product.name,
        desc: product.description || '',
        price: Number(product.price || 0),
        originalPrice: Number(product.mrp || product.price || 0),
        image: img,
        petType: product.petType || 'Dogs & Cats',
        serviceModes: mode,
        deliveryMode: product.deliveryMode,
        visitingFee: product.visitingFee ?? vendorObj?.serviceDeliveryModes?.homeServiceFee ?? 0,
        serviceType,
        consultationContact: product.consultationContact || null,
        availableSlots: Array.isArray(product.availableSlots) ? product.availableSlots : [],
        variants: Array.isArray(product.variants) ? product.variants : [],
        boardingConfig: product.boardingConfig || null,
        isPaused: isServicePaused,
        isAcceptingBookings: !isServicePaused,
        serviceLocation: loc?.lat ? loc : null
      }
    ]
  };
}

const TAB_THEME = {
  clinic: {
    title: 'Veterinary Clinic',
    subtitle: 'Book clinic appointments, vaccinations & doctor consultations from verified clinics near you.',
    badge: 'Live Veterinary Clinics',
    gradient: 'from-[#0F172A] via-[#18242B] to-[#023047]',
    Icon: Stethoscope,
    emptyText: 'Veterinary clinics have not added any consultation packages yet.'
  },
  grooming: {
    title: 'Pet Grooming',
    subtitle: 'Compare grooming packages, breed-wise baths, haircuts & doorstep spa near you.',
    badge: 'Verified Grooming Centers',
    gradient: 'from-[#0F172A] via-[#18242B] to-[#023047]',
    Icon: Scissors,
    emptyText: 'Pet groomers have not added any grooming packages yet.'
  },
  boarding: {
    title: 'Pet Boarding',
    subtitle: 'Compare pet hostels, AC/Non-AC kennels & hourly/daily/monthly boarding slots.',
    badge: 'Live Pet Boarding Slots',
    gradient: 'from-[#0F172A] via-[#18242B] to-[#023047]',
    Icon: Building,
    emptyText: 'Pet boarding hostels have not added any boarding packages yet.'
  }
};

const BASE_HUB_TILES = [
  {
    key: 'Pet Store',
    title: 'Pet Store',
    description: 'Food, accessories, meds & pets',
    Icon: Store,
    bg: 'bg-amber-100/80 border-amber-200',
    iconBg: 'bg-amber-600',
    titleColor: 'text-amber-950',
    badgeText: 'Visit Shop →',
    to: '/products',
  },
  {
    key: 'Veterinary Clinic',
    title: 'Veterinary Clinic',
    description: 'Doctor consult & medical care',
    Icon: Stethoscope,
    bg: 'bg-emerald-100/80 border-emerald-200',
    iconBg: 'bg-emerald-600',
    titleColor: 'text-emerald-950',
    badgeText: 'Book Clinic →',
    to: '/services/clinic',
  },
  {
    key: 'Pet Grooming',
    title: 'Pet Grooming',
    description: 'Wash, haircut, bath & spa',
    Icon: Scissors,
    bg: 'bg-violet-100/80 border-violet-200',
    iconBg: 'bg-violet-600',
    titleColor: 'text-violet-950',
    badgeText: 'Packages →',
    to: '/services/grooming',
  },
  {
    key: 'Pet Boarding',
    title: 'Pet Boarding',
    description: 'AC/Non-AC hostel & sitting',
    Icon: Home,
    bg: 'bg-blue-100/80 border-blue-200',
    iconBg: 'bg-blue-600',
    titleColor: 'text-blue-950',
    badgeText: 'Check Hostels →',
    to: '/services/boarding',
  },
  {
    key: 'Mobile Pet Van Services',
    title: 'Mobile Pet Van Services',
    description: 'Doorstep AC spa & vet van',
    Icon: Truck,
    bg: 'bg-orange-100/80 border-orange-200',
    iconBg: 'bg-orange-600',
    titleColor: 'text-orange-950',
    badgeText: 'Book Slot →',
    to: '/mobile-pet-van',
  },
  {
    key: 'Lost Pet Alert',
    title: 'Lost Pet Alert',
    description: '10km radius community SOS',
    Icon: Megaphone,
    bg: 'bg-rose-100/80 border-rose-200',
    iconBg: 'bg-rose-600',
    titleColor: 'text-rose-950',
    badgeText: 'SOS Alert →',
    to: '/lost-pet',
  },
];

export default function ServicesPage() {
  const [searchParams] = useSearchParams();
  const { tab: routeTab } = useParams();
  const navigate = useNavigate();
  const { selectedLocation } = useLocationContext();

  const rawTabParam = routeTab || searchParams.get('tab');
  const showMobileHub = !rawTabParam;
  const rawTab = rawTabParam || 'grooming';
  const activeCategoryTab = rawTab === 'clinic' ? 'clinic' : rawTab === 'boarding' ? 'boarding' : 'grooming';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSalon, setSelectedSalon] = useState(null);
  const [rawProducts, setRawProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadServices = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await api.getProducts('type=service');
      if (res?.success && Array.isArray(res.products)) {
        setRawProducts(res.products);
      } else {
        setRawProducts([]);
      }
    } catch {
      setRawProducts([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const salons = useMemo(() => {
    const uLat = selectedLocation?.lat;
    const uLng = selectedLocation?.lng;
    return rawProducts
      .filter((p) => p && (p.type === 'service' || (p.category || '').toLowerCase().includes('service') || p.availableSlots || p.boardingConfig))
      .filter((p) => matchesServiceTab(p, activeCategoryTab))
      .map((p) => serviceToSalonItem(p, uLat, uLng))
      .sort((a, b) => {
        if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
        return 0;
      });
  }, [rawProducts, activeCategoryTab, selectedLocation?.lat, selectedLocation?.lng]);

  const filteredSalons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return salons.filter((salon) => {
      if (!q) return true;
      const pkgName = (salon.services?.[0]?.name || '').toLowerCase();
      return (
        salon.name.toLowerCase().includes(q) ||
        pkgName.includes(q) ||
        (salon.tagline || '').toLowerCase().includes(q) ||
        (salon.address || '').toLowerCase().includes(q)
      );
    });
  }, [salons, searchQuery]);

  const theme = TAB_THEME[activeCategoryTab];
  const ThemeIcon = theme.Icon;

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-24 md:pb-12">
      {/* "Our Services" Hub (when visiting /services without a specific category tab) */}
      {showMobileHub ? (
        <div className="space-y-4">
          <div className="pt-1">
            <h1 className="font-heading font-black text-slate-900 text-2xl sm:text-3xl">Our Services</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Choose a service to browse verified vendors, packages & booking slots
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
            {BASE_HUB_TILES.map((tile) => {
              const TileIcon = tile.Icon;
              return (
                <Link
                  key={tile.key}
                  to={tile.to}
                  className={`rounded-2xl p-3.5 sm:p-5 border ${tile.bg} min-h-[158px] flex flex-col justify-between shadow-2xs active:scale-[0.98] transition-transform`}
                >
                  <div className={`w-9 h-9 rounded-full ${tile.iconBg} text-white flex items-center justify-center mb-2`}>
                    <TileIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`font-heading font-black text-sm sm:text-base leading-snug ${tile.titleColor}`}>{tile.title}</h3>
                    <p className="text-[11px] sm:text-xs text-slate-600 leading-snug mt-0.5 line-clamp-2">{tile.description}</p>
                  </div>
                  <span className={`inline-block self-start mt-2.5 px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-white ${tile.iconBg}`}>
                    {tile.badgeText}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* App-style Dark Gradient Category Header */}
          <div className={`rounded-3xl bg-gradient-to-r ${theme.gradient} text-white p-4 sm:p-6 flex items-center justify-between gap-3 shadow-md`}>
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => navigate('/services')}
                className="w-9 h-9 rounded-xl bg-white text-slate-900 flex items-center justify-center shrink-0 hover:bg-amber-50 transition-colors"
                aria-label="Back to All Services"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <ThemeIcon className="w-5 h-5 text-amber-400" />
              </div>
              <div className="min-w-0">
                <h1 className="font-heading font-black text-lg sm:text-2xl truncate">{theme.title}</h1>
                <p className="text-[11px] sm:text-xs text-white/80 line-clamp-1">{theme.subtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={loadServices}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              title="Refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>

          {/* Search Bar matching User App */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={`Search ${theme.title.toLowerCase()}, vendor or area...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-800 outline-none focus:border-[#E5A015] shadow-2xs"
            />
          </div>

          {/* Live Packages Grid */}
          <div className="space-y-3">
            {isLoading ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="bg-white rounded-3xl border border-slate-200 p-5 animate-pulse flex gap-4">
                    <div className="w-20 h-20 rounded-2xl bg-slate-100 shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 bg-slate-100 rounded w-1/2" />
                      <div className="h-3 bg-slate-100 rounded w-2/3" />
                      <div className="h-3 bg-slate-100 rounded w-1/3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredSalons.length === 0 ? (
              <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 text-slate-500 space-y-2">
                <p className="font-heading font-black text-slate-800 text-base">{theme.emptyText}</p>
                <p className="text-xs">Try clearing your search or checking another location.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredSalons.map((salon) => (
                  <SalonCard key={salon.id} salon={salon} onBook={(s) => setSelectedSalon(s)} />
                ))}
              </div>
            )}
          </div>

          {/* Booking Appointment Modal */}
          {selectedSalon && (
            <BookingModal
              salon={selectedSalon}
              isOpen={!!selectedSalon}
              onClose={() => setSelectedSalon(null)}
            />
          )}
        </div>
      )}
    </div>
  );
}
