import React from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  ChevronRight,
  Truck,
  Store,
  Stethoscope,
  Scissors,
  Home,
  Megaphone,
  ShoppingBag
} from 'lucide-react';
import ProductCard from '../../components/product/ProductCard';
import BookingModal from '../../components/service/BookingModal';
import { api } from '../../services/api';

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
    key: 'Mobile Pet Van',
    name: 'Mobile Pet Van',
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
    to: '/lost-pet',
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
      (b.key === 'Mobile Pet Van' && lower.includes('van'))
  );
  if (preset) {
    return {
      ...preset,
      name: preset.name,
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

function buildBookingSalonFromService(srv) {
  const vendorObj = typeof srv.vendor === 'object' && srv.vendor ? srv.vendor : null;
  const vendorId = vendorObj?._id || srv.vendor || srv.vendorId || '';
  const vendorStoreName = vendorObj?.storeName || srv.vendorName || srv.provider || 'PAWS NEAR Service Partner';
  const loc = srv.serviceLocation?.lat ? srv.serviceLocation : vendorObj?.location || {};
  const rawMode = srv.deliveryMode || srv.deliveryChannel;
  const mode =
    rawMode === 'both'
      ? ['At-Home Service', 'Clinic / Spa Visit']
      : rawMode === 'home_service' || rawMode === 'home'
        ? ['At-Home Service']
        : rawMode === 'clinic_visit' || rawMode === 'clinic'
          ? ['Clinic / Spa Visit']
          : ['Clinic / Spa Visit'];
  const cat = String(srv.serviceCategory || srv.category || '').toLowerCase();
  const serviceType = /vet|clinic|doctor|vaccin|consult/i.test(cat)
    ? 'clinic'
    : /board|hostel|daycare/i.test(cat)
      ? 'boarding'
      : 'grooming';

  return {
    id: `${srv._id || srv.id}`,
    vendorId: vendorId ? vendorId.toString() : '',
    name: vendorStoreName,
    type: serviceType,
    tagline: srv.description || 'Verified pet care service near you',
    address: [loc.address, loc.city].filter(Boolean).join(', ') || 'Hyderabad',
    serviceLocation: loc?.lat ? loc : null,
    rating: vendorObj?.rating || srv.rating || 4.8,
    reviewsCount: srv.reviewsCount || 0,
    distance: loc.city || 'Nearby',
    image: srv.primaryImage || srv.image || srv.images?.[0] || '/images/cat_grooming.jpg',
    homeServiceEnabled: mode.includes('At-Home Service'),
    clinicVisitEnabled: mode.includes('Clinic / Spa Visit'),
    homeVisitingFee: srv.visitingFee ?? vendorObj?.serviceDeliveryModes?.homeServiceFee ?? 0,
    isPaused: Boolean(srv.isPaused) || srv.isAcceptingBookings === false,
    isAcceptingBookings: !(Boolean(srv.isPaused) || srv.isAcceptingBookings === false),
    services: [
      {
        id: srv._id || srv.id,
        _id: srv._id || srv.id,
        vendorId: vendorId ? vendorId.toString() : '',
        vendorName: vendorStoreName,
        name: srv.title || srv.name,
        desc: srv.description || '',
        price: Number(srv.price || 0),
        originalPrice: Number(srv.mrp || srv.price || 0),
        image: srv.primaryImage || srv.image || srv.images?.[0] || '/images/cat_grooming.jpg',
        petType: srv.petType || 'Dogs & Cats',
        serviceModes: mode,
        deliveryMode: srv.deliveryMode,
        visitingFee: srv.visitingFee ?? vendorObj?.serviceDeliveryModes?.homeServiceFee ?? 0,
        serviceType,
        consultationContact: srv.consultationContact || null,
        availableSlots: Array.isArray(srv.availableSlots) ? srv.availableSlots : [],
        variants: Array.isArray(srv.variants) ? srv.variants : [],
        boardingConfig: srv.boardingConfig || null,
        isPaused: Boolean(srv.isPaused) || srv.isAcceptingBookings === false,
        isAcceptingBookings: !(Boolean(srv.isPaused) || srv.isAcceptingBookings === false),
        serviceLocation: loc?.lat ? loc : null
      }
    ]
  };
}

export default function HomePage() {
  const [selectedSalonForBooking, setSelectedSalonForBooking] = React.useState(null);
  const [cms, setCms] = React.useState(null);
  const [banners, setBanners] = React.useState([]);
  const [activeBannerIndex, setActiveBannerIndex] = React.useState(0);
  const [appServices, setAppServices] = React.useState(APP_BASE_SERVICES);
  const [catalogProducts, setCatalogProducts] = React.useState([]);

  React.useEffect(() => {
    let ignore = false;

    api.getPlatformCms().then((res) => {
      if (!ignore && res?.success && res.cms) {
        setCms(res.cms);
      }
    }).catch(() => {});

    const apiBase = api.getBaseUrl();
    fetch(`${apiBase}/platform/app-categories?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (!ignore && d?.success && Array.isArray(d.banners)) {
          setBanners(d.banners.filter((b) => b && b.imageUrl));
        }
      })
      .catch(() => {});

    fetch(`${apiBase}/platform/onboarding-config?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        const remote = d?.config?.services;
        if (!ignore && Array.isArray(remote) && remote.length > 0) {
          const tiles = remote.filter((s) => s && s.enabled !== false).map(mapServiceToWebCard);
          const hasLostPet = tiles.some((t) => t.key === 'Lost Pet Alert');
          if (!hasLostPet) {
            const lostTile = APP_BASE_SERVICES.find((b) => b.key === 'Lost Pet Alert');
            if (lostTile) tiles.push(lostTile);
          }
          setAppServices(tiles);
        }
      })
      .catch(() => {});

    api.getProducts().then((res) => {
      if (!ignore && res?.success && Array.isArray(res.products)) {
        setCatalogProducts(
          res.products.map((product) => ({
            ...product,
            id: product._id || product.id,
            _id: product._id || product.id,
            name: product.title || product.name,
            brand: product.vendor?.storeName || product.vendorName || product.brand || 'PAWS NEAR',
            provider: product.vendor?.storeName || product.vendorName || product.provider || 'Verified Pet Center',
            image: product.primaryImage || product.image || product.images?.[0] || '/images/prod_drools.jpg',
            storeName: product.vendor?.storeName || product.vendorName || product.storeName || 'PAWS NEAR Direct',
            vendorId: product.vendor?._id || product.vendor || product.vendorId || '',
            inStock: typeof product.stock === 'number' ? product.stock > 0 : product.inStock !== false,
            tags: Array.isArray(product.tags) ? product.tags : []
          }))
        );
      }
    }).catch(() => {});

    return () => {
      ignore = true;
    };
  }, []);

  // Rotate banners cleanly like App Home
  React.useEffect(() => {
    if (banners.length <= 1) {
      setActiveBannerIndex(0);
      return;
    }
    const timer = setInterval(() => {
      setActiveBannerIndex((prev) => (prev + 1) % banners.length);
    }, 2500);
    return () => clearInterval(timer);
  }, [banners.length]);

  const retailProducts = React.useMemo(
    () => catalogProducts.filter((p) => p.type !== 'service' && !p.isService && !String(p.category || '').toLowerCase().startsWith('service')),
    [catalogProducts]
  );

  // Popular Pet Essentials (vendor-marked products, newest first — exact parity with App)
  const popularEssentialsList = React.useMemo(() => {
    return retailProducts
      .filter((p) => {
        const c = String(p.category || '').toLowerCase();
        if (c.includes('pets for sale') || c.includes('pet-sale')) return false;
        return Boolean(p.isPopularEssential);
      })
      .sort((a, b) => {
        const tA = new Date(a.popularEssentialAddedAt || a.updatedAt || a.createdAt || 0).getTime() || 0;
        const tB = new Date(b.popularEssentialAddedAt || b.updatedAt || b.createdAt || 0).getTime() || 0;
        return tB - tA;
      });
  }, [retailProducts]);

  // Split into up to 5 horizontal rows for Mobile view matching User App
  const popularEssentialRows = React.useMemo(() => {
    if (popularEssentialsList.length === 0) return [];
    const maxRows = 5;
    const perRow = Math.max(2, Math.ceil(popularEssentialsList.length / maxRows));
    const rows = [];
    for (let i = 0; i < popularEssentialsList.length && rows.length < maxRows; i += perRow) {
      rows.push(popularEssentialsList.slice(i, i + perRow));
    }
    return rows;
  }, [popularEssentialsList]);

  // Pets for Sale (up to 10 items, 2 horizontal rows of 5 on Mobile matching User App)
  const petsForSaleList = React.useMemo(() => {
    return retailProducts
      .filter((p) => {
        const c = String(p.category || '').toLowerCase();
        return c.includes('pets for sale') || c.includes('pet-sale') || c.includes('pet for sale');
      })
      .slice(0, 10);
  }, [retailProducts]);

  const petSaleRows = React.useMemo(
    () => [petsForSaleList.slice(0, 5), petsForSaleList.slice(5, 10)].filter((r) => r.length > 0),
    [petsForSaleList]
  );

  // Live Pet Care Services (exact parity with App "Book Pet Care Services")
  const liveServices = React.useMemo(
    () => catalogProducts.filter((p) => p.type === 'service' || p.isService).slice(0, 8),
    [catalogProducts]
  );

  const activeCoupons = (cms?.coupons || []).filter((c) => c.isActive !== false);
  const activeAnnouncement =
    cms?.topAnnouncement?.isActive === true &&
    String(cms?.topAnnouncement?.text || '').trim() &&
    activeCoupons.length > 0
      ? cms.topAnnouncement
      : null;

  const currentBanner = banners.length > 0 ? banners[activeBannerIndex % banners.length] : null;

  return (
    <div className="space-y-6 sm:space-y-8 md:space-y-10 pb-16 md:pb-12">
      {activeAnnouncement && (
        <Link
          to={activeAnnouncement.link || '/products'}
          className="block -mx-3.5 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-2 bg-gradient-to-r from-amber-500 via-amber-600 to-orange-500 text-white text-xs sm:text-sm font-bold text-center hover:brightness-105 transition-all"
        >
          {activeAnnouncement.text}
        </Link>
      )}

      {/* 1A. Mobile View Top Banner — Exact User App Mobile Banner */}
      <section className="md:hidden">
        <div className="relative w-full h-[190px] rounded-2xl overflow-hidden bg-slate-900 shadow-sm">
          <Link to="/products" className="block w-full h-full">
            {currentBanner?.imageUrl ? (
              <img
                src={currentBanner.imageUrl}
                alt="PAWS NEAR"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-[#FDF8EE] flex items-center justify-center p-4">
                <img
                  src="/images/hero_pets_transparent.png"
                  alt="PAWS NEAR"
                  className="h-full w-auto object-contain"
                />
              </div>
            )}
          </Link>

          <Link
            to="/products"
            className="absolute bottom-3 right-3 bg-[#FFB703] text-slate-950 font-black text-xs px-3.5 py-2 rounded-xl shadow-md inline-flex items-center gap-1.5"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Shop Now →</span>
          </Link>
        </div>

        {banners.length > 1 && (
          <div className="flex justify-center items-center gap-1.5 mt-2">
            {banners.map((b, i) => (
              <button
                key={b.id || i}
                type="button"
                aria-label={`Banner ${i + 1}`}
                onClick={() => setActiveBannerIndex(i)}
                className={`h-1.5 rounded-full transition-all ${
                  activeBannerIndex % banners.length === i ? 'w-5 bg-slate-900' : 'w-1.5 bg-slate-300'
                }`}
              />
            ))}
          </div>
        )}
      </section>

      {/* 1B. Desktop View Hero ("Everything Your Pet Needs, Near You!" + Compact App Banners on Right) */}
      <section className="hidden md:block relative overflow-hidden bg-[#FDF8EE] -mx-3.5 sm:-mx-6 lg:-mx-8 px-6 lg:px-8 py-8 lg:py-10 rounded-b-3xl">
        <div className="max-w-7xl mx-auto flex flex-row items-center justify-between gap-8 relative z-10">
          <div className="w-1/2 flex flex-col justify-center space-y-4">
            <h1 className="font-heading font-black text-slate-900 text-4xl lg:text-5xl xl:text-6xl leading-[1.12] tracking-tight">
              Everything Your <br />
              <span className="text-[#E5A015]">Pet Needs,</span> <br />
              Near You!
            </h1>
            <p className="text-slate-600 text-sm lg:text-base max-w-md leading-snug font-normal">
              Shop food, accessories, medicines &amp; more. Care. Love. Paws Near.
            </p>
            <div className="pt-2">
              <Link
                to="/products"
                className="px-7 py-3 bg-[#E5A015] hover:bg-[#D49010] active:scale-95 text-slate-950 font-bold text-base rounded-xl shadow-xs hover:shadow-md transition-all inline-flex items-center"
              >
                Shop Now
              </Link>
            </div>
          </div>

          {/* Compact App Banners Box replacing static dog/cat image */}
          <div className="w-1/2 flex flex-col items-end">
            <div className="relative w-full max-w-[440px] aspect-[2/1] rounded-2xl overflow-hidden bg-white shadow-md border border-amber-200/80">
              <Link to="/products" className="block w-full h-full">
                {currentBanner?.imageUrl ? (
                  <img
                    src={currentBanner.imageUrl}
                    alt="PAWS NEAR Banner"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-2 bg-[#FDF8EE]">
                    <img
                      src="/images/hero_pets_transparent.png"
                      alt="PAWS NEAR"
                      className="h-full w-auto object-contain"
                    />
                  </div>
                )}
              </Link>

              <Link
                to="/products"
                className="absolute bottom-2.5 right-2.5 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-[11px] px-3 py-1.5 rounded-lg shadow-md inline-flex items-center gap-1 transition-colors"
              >
                <ShoppingBag className="w-3 h-3" />
                <span>Shop Now →</span>
              </Link>
            </div>

            {banners.length > 1 && (
              <div className="w-full max-w-[440px] flex justify-center items-center gap-1.5 mt-2.5">
                {banners.map((b, i) => (
                  <button
                    key={b.id || i}
                    type="button"
                    aria-label={`Banner ${i + 1}`}
                    onClick={() => setActiveBannerIndex(i)}
                    className={`h-1.5 rounded-full transition-all ${
                      activeBannerIndex % banners.length === i ? 'w-5 bg-slate-900' : 'w-1.5 bg-slate-300'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Popular Pet Services (3x2 on Mobile matching User App, 6-col on Desktop) */}
      <section className="space-y-3 sm:space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-heading font-black text-slate-900 text-base sm:text-xl md:text-2xl tracking-tight">
            Popular Pet Services
          </h2>
          <Link
            to="/services"
            className="text-xs sm:text-sm font-bold text-[#E5A015] hover:text-[#B45309] flex items-center gap-1 group transition-colors"
          >
            <span>Explore More →</span>
          </Link>
        </div>

        <div className="grid grid-cols-3 md:grid-cols-6 gap-2.5 sm:gap-4">
          {appServices.map((srv) => {
            const IconComponent = srv.Icon || Sparkles;
            return (
              <Link
                key={srv.key}
                to={srv.to}
                className={`group bg-white rounded-2xl p-2.5 sm:p-4 border border-amber-200/80 ${srv.cardBg || 'hover:border-amber-300'} shadow-xs hover:shadow-md transition-all duration-200 flex flex-col items-center justify-between text-center min-h-[104px] sm:min-h-[128px]`}
              >
                <h3 className="font-heading font-extrabold text-[11px] sm:text-sm text-slate-900 group-hover:text-[#E5A015] transition-colors leading-tight line-clamp-2">
                  {srv.name}
                </h3>
                <div className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl ${srv.iconBg || 'bg-amber-100 text-amber-700'} flex items-center justify-center mt-2 group-hover:scale-105 transition-transform`}>
                  <IconComponent className="w-6 h-6 sm:w-7 sm:h-7" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 3. Popular Pet Essentials (Vendor-marked products, newest first — matches User App Home) */}
      {popularEssentialsList.length > 0 && (
        <section className="space-y-3 sm:space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading font-black text-slate-900 text-base sm:text-xl md:text-2xl tracking-tight">
              Popular Pet Essentials
            </h2>
            <Link
              to="/products"
              className="text-xs sm:text-sm font-bold text-[#E5A015] hover:text-[#B45309] flex items-center gap-1 group transition-colors"
            >
              <span>See All →</span>
            </Link>
          </div>

          {/* Mobile View: Horizontal Rows matching App */}
          <div className="md:hidden space-y-3">
            {popularEssentialRows.map((rowItems, rIdx) => (
              <div key={`ess-row-${rIdx}`} className="flex overflow-x-auto gap-2.5 pb-1 hide-scrollbar">
                {rowItems.map((product) => (
                  <div key={product.id} className="w-[46%] min-w-[162px] shrink-0">
                    <ProductCard product={product} />
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Desktop View: Crisp 5-Column Grid */}
          <div className="hidden md:grid md:grid-cols-4 lg:grid-cols-5 gap-4">
            {popularEssentialsList.slice(0, 15).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* 4. Pets for Sale (Matches User App Home) */}
      {petsForSaleList.length > 0 && (
        <section className="space-y-3 sm:space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading font-black text-slate-900 text-base sm:text-xl md:text-2xl tracking-tight">
              🐾 Pets for Sale
            </h2>
            <Link
              to="/category/pet-sale"
              className="text-xs sm:text-sm font-bold text-[#E5A015] hover:text-[#B45309] flex items-center gap-1 group transition-colors"
            >
              <span>View More →</span>
            </Link>
          </div>

          {/* Mobile View: 2 Horizontal Scrollable Rows */}
          <div className="md:hidden space-y-3">
            {petSaleRows.map((rowItems, rIdx) => (
              <div key={`pet-row-${rIdx}`} className="flex overflow-x-auto gap-2.5 pb-1 hide-scrollbar">
                {rowItems.map((product) => (
                  <div key={product.id} className="w-[46%] min-w-[162px] shrink-0">
                    <ProductCard product={product} />
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Desktop View: Crisp 5-Column Grid */}
          <div className="hidden md:grid md:grid-cols-4 lg:grid-cols-5 gap-4">
            {petsForSaleList.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* 5. Book Pet Care Services (Matches User App Home) */}
      {liveServices.length > 0 && (
        <section className="space-y-3 sm:space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading font-black text-slate-900 text-base sm:text-xl md:text-2xl tracking-tight">
              Book Pet Care Services
            </h2>
            <Link
              to="/services"
              className="text-xs sm:text-sm font-bold text-[#E5A015] hover:text-[#B45309] flex items-center gap-1 group transition-colors"
            >
              <span>All Services →</span>
            </Link>
          </div>

          <div className="flex md:grid md:grid-cols-3 lg:grid-cols-4 overflow-x-auto md:overflow-visible gap-3 sm:gap-4 pb-1 hide-scrollbar">
            {liveServices.map((srv) => {
              const isPaused =
                Boolean(srv.isPaused) ||
                srv.isAcceptingBookings === false ||
                (typeof srv.stock === 'number' && srv.stock <= 0);
              return (
                <div
                  key={srv.id}
                  onClick={() => {
                    if (!isPaused) setSelectedSalonForBooking(buildBookingSalonFromService(srv));
                  }}
                  className={`w-[220px] md:w-auto shrink-0 bg-white rounded-2xl border p-3.5 flex flex-col justify-between gap-3 transition-all ${
                    isPaused
                      ? 'border-rose-200 bg-rose-50/20 cursor-not-allowed'
                      : 'border-slate-200 hover:border-[#E5A015] hover:shadow-md cursor-pointer'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="w-full h-36 rounded-xl bg-slate-50 border border-slate-100 overflow-hidden flex items-center justify-center p-1">
                      <img
                        src={srv.image}
                        alt={srv.name}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div>
                      <h3 className="font-heading font-black text-slate-900 text-sm line-clamp-1">{srv.name}</h3>
                      <p className={`text-xs mt-0.5 line-clamp-1 ${isPaused ? 'text-rose-600 font-bold' : 'text-slate-500'}`}>
                        {isPaused ? 'Appointments currently not available' : srv.provider}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="font-heading font-black text-slate-900 text-sm">From ₹{srv.price || 0}</span>
                    <span
                      className={`px-3 py-1 rounded-lg text-xs font-black ${
                        isPaused ? 'bg-rose-100 text-rose-700' : 'bg-[#FFB703] text-slate-950'
                      }`}
                    >
                      {isPaused ? 'Unavailable' : 'Book'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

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
