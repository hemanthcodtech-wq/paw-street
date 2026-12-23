import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, TextInput, FlatList, Dimensions, AppState, Animated, Easing, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { PET_CATEGORIES } from '../data/mockData';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';
import AnimatedAddButton from '../components/AnimatedAddButton';
import LocationPinModal from '../components/LocationPinModal';
import PetVanModal from '../components/PetVanModal';
import LostPetSOSModal from '../components/LostPetSOSModal';
import PetRelocationModal from '../components/PetRelocationModal';
import { checkOtaUpdate } from '../utils/otaCheck';
import { useRoadDistances, formatDistanceLabel } from '../services/geocoding';
import { getStoreAvailability } from '../utils/storeHours';
import {
  getWarmSnapshot,
  hydrateWarmCachesFromStorage,
  saveWarmHome,
  saveWarmCatalog,
  prefetchImageUrls,
  transformProductsPayload,
  extractProductCategories,
  sortProductsNearestFirst,
  normalizeMediaUrl,
} from '../utils/mediaPreloader';

export default function HomeScreen({ navigation }) {
  const {
    user,
    selectedLocation,
    checkAndAutoUpdateLocation,
    pets,
    hasPinnedLocation,
    isLocationModalOpen,
    openLocationModal,
    closeLocationModal,
    loading: authLoading
  } = useAuth();
  const { addToCart } = useCart();
  const warmHome = getWarmSnapshot().home;
  const [selectedPetCategory, setSelectedPetCategory] = useState('all');
  const [selectedSalePetType, setSelectedSalePetType] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [petCategories, setPetCategories] = useState(() => warmHome?.petCategories || PET_CATEGORIES);
  const [productCategories, setProductCategories] = useState(
    () => warmHome?.productCategories || ['Food', 'Treats', 'Grooming', 'Toys', 'Beds', 'Medicine', 'Accessories']
  );
  const [homeProductCategories, setHomeProductCategories] = useState(
    () => (Array.isArray(warmHome?.homeProductCategories) ? warmHome.homeProductCategories : null)
  );
  const [shopByBreeds, setShopByBreeds] = useState(() => warmHome?.shopByBreeds || []);
  const [subCategoriesMap, setSubCategoriesMap] = useState(() => warmHome?.subCategoriesMap || {});
  const [banners, setBanners] = useState(() => warmHome?.banners || []);
  const [liveProducts, setLiveProducts] = useState(() => warmHome?.liveProducts || []);
  useRoadDistances(selectedLocation, liveProducts);
  const [liveServices, setLiveServices] = useState(() => warmHome?.liveServices || []);
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const borderSpinAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(borderSpinAnim, {
        toValue: 1,
        duration: 8500,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [borderSpinAnim]);

  const borderSpin = borderSpinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const bannerWidth = Dimensions.get('window').width - 32;

  const refreshHomeData = useCallback(() => {
    const catsReq = fetch('https://pawsnear.com/api/platform/app-categories', { headers: { 'Cache-Control': 'no-cache' } })
      .then((res) => res.json())
      .then((data) => {
        if (!data?.success) return;
        const partial = {};
        if (Array.isArray(data.petCategories) && data.petCategories.length > 0) {
          setPetCategories(data.petCategories);
          partial.petCategories = data.petCategories;
        }
        if (Array.isArray(data.productCategories) && data.productCategories.length > 0) {
          const cleanProdCats = extractProductCategories(data.productCategories);
          setProductCategories(cleanProdCats);
          partial.productCategories = cleanProdCats;
        }
        if (Array.isArray(data.homeProductCategories)) {
          setHomeProductCategories(data.homeProductCategories);
          partial.homeProductCategories = data.homeProductCategories;
        }
        if (Array.isArray(data.banners)) {
          setBanners(data.banners);
          partial.banners = data.banners;
          prefetchImageUrls(data.banners.map((b) => b?.imageUrl));
        }
        if (Array.isArray(data.shopByBreeds)) {
          const activeBreeds = data.shopByBreeds.filter((b) => b && b.isActive !== false);
          setShopByBreeds(activeBreeds);
          partial.shopByBreeds = activeBreeds;
          prefetchImageUrls(activeBreeds.map((b) => b?.image));
        }
        if (data.productSubCategories && typeof data.productSubCategories === 'object') {
          setSubCategoriesMap(data.productSubCategories);
          partial.subCategoriesMap = data.productSubCategories;
        }
        if (Object.keys(partial).length > 0) saveWarmHome(partial);
      })
      .catch(() => {});
    const prodsReq = fetch('https://pawsnear.com/api/products', { headers: { 'Cache-Control': 'no-cache' } })
      .then((res) => res.json())
      .then((data) => {
        const { retail, services } = transformProductsPayload(data);
        setLiveProducts(retail);
        setLiveServices(services);
        saveWarmHome({ liveProducts: retail, liveServices: services });
        saveWarmCatalog(retail);
        prefetchImageUrls([
          ...retail.slice(0, 40).map((p) => p.image),
          ...services.slice(0, 20).map((s) => s.image),
        ]);
      })
      .catch(() => {});
    return Promise.all([catsReq, prodsReq]);
  }, []);

  const handleHomePullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        refreshHomeData(),
        checkAndAutoUpdateLocation?.({
          promptPermissionIfMissing: false,
          bypassCooldown: true,
          bypassDistanceThreshold: false,
        }),
      ]);
      checkOtaUpdate({ reloadImmediately: true });
    } finally {
      setRefreshing(false);
    }
  }, [refreshHomeData, checkAndAutoUpdateLocation]);

  useEffect(() => {
    if (!getWarmSnapshot().home) {
      hydrateWarmCachesFromStorage().then((snap) => {
        const h = snap?.home;
        if (!h) return;
        if (Array.isArray(h.petCategories) && h.petCategories.length > 0) setPetCategories(h.petCategories);
        if (Array.isArray(h.productCategories) && h.productCategories.length > 0) setProductCategories(h.productCategories);
        if (Array.isArray(h.homeProductCategories)) setHomeProductCategories(h.homeProductCategories);
        if (Array.isArray(h.banners)) setBanners(h.banners);
        if (Array.isArray(h.shopByBreeds)) setShopByBreeds(h.shopByBreeds);
        if (h.subCategoriesMap && typeof h.subCategoriesMap === 'object') setSubCategoriesMap(h.subCategoriesMap);
        if (Array.isArray(h.liveProducts)) setLiveProducts(h.liveProducts);
        if (Array.isArray(h.liveServices)) setLiveServices(h.liveServices);
      });
    }
    refreshHomeData();
    const unsubFocus = navigation?.addListener?.('focus', refreshHomeData);
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshHomeData();
    });
    const pollTimer = setInterval(refreshHomeData, 45000);
    return () => {
      if (typeof unsubFocus === 'function') unsubFocus();
      if (appSub && typeof appSub.remove === 'function') appSub.remove();
      clearInterval(pollTimer);
    };
  }, [navigation, refreshHomeData]);

  useEffect(() => {
    if (banners.length <= 1) {
      setActiveBannerIndex(0);
      return;
    }
    setActiveBannerIndex((prev) => (prev >= banners.length ? 0 : prev));
    const streamTimer = setInterval(() => {
      setActiveBannerIndex((prev) => (prev + 1) % banners.length);
    }, 1000);
    return () => clearInterval(streamTimer);
  }, [banners.length]);
  
  // Modals for new flagship services
  const [isVanModalOpen, setIsVanModalOpen] = useState(false);
  const [isLostPetModalOpen, setIsLostPetModalOpen] = useState(false);
  const [isRelocationModalOpen, setIsRelocationModalOpen] = useState(false);
  const [nearbySections, setNearbySections] = useState({});
  const toggleSectionNearby = useCallback((key) => {
    setNearbySections((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const ESSENTIAL_CATEGORIES = productCategories;
  const filteredProducts = liveProducts.filter((p) => {
    const matchPet =
      selectedPetCategory === 'all' ||
      !p.petType ||
      p.petType.includes('all') ||
      p.petType.includes(selectedPetCategory.toLowerCase()) ||
      (p.petType.includes('dog') && selectedPetCategory.toLowerCase().includes('dog')) ||
      (p.petType.includes('cat') && selectedPetCategory.toLowerCase().includes('cat'));
    const matchSearch =
      !searchQuery.trim() ||
      (p.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.brand || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchPet && matchSearch;
  });

  const NEARBY_RADIUS_KM = 5;
  const hasUserCoords =
    Number.isFinite(Number(selectedLocation?.lat)) &&
    Number.isFinite(Number(selectedLocation?.lng)) &&
    !(Number(selectedLocation?.lat) === 0 && Number(selectedLocation?.lng) === 0);

  const filterForSection = (list, sectionKey) => {
    const sorted = sortProductsNearestFirst(list, selectedLocation);
    if (!nearbySections[sectionKey] || !hasUserCoords) return sorted;
    return sorted.filter((p) => Number.isFinite(p._distanceKm) && p._distanceKm <= NEARBY_RADIUS_KM);
  };

  const normalizeHomePetType = (raw) => {
    const clean = String(raw || '').toLowerCase().trim();
    if (!clean) return '';
    if (clean === 'all' || clean === 'all pets') return 'all';
    if (clean.endsWith('ies') && clean.length > 3) return `${clean.slice(0, -3)}y`;
    if (clean.endsWith('s') && !clean.endsWith('ss') && clean.length > 2) return clean.slice(0, -1);
    return clean;
  };

  const salePetCategories = (() => {
    const source = Array.isArray(petCategories) && petCategories.length > 0 ? petCategories : PET_CATEGORIES;
    const out = [{ id: 'all', label: 'All' }];
    const seen = new Set(['all']);
    source.forEach((cat) => {
      const label = String(cat?.name || cat?.label || (typeof cat === 'string' ? cat : '')).trim();
      const rawId = String(cat?.id || label).trim().toLowerCase();
      if (!label) return;
      const key = normalizeHomePetType(rawId === 'all' ? 'all' : label);
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push({ id: rawId || key, label });
    });
    return out;
  })();

  const allPetSaleRaw = liveProducts.filter((p) => {
    const c = String(p.category || '').toLowerCase();
    const isSale = c.includes('pets for sale') || c.includes('pet-sale');
    if (!isSale) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.brand || '').toLowerCase().includes(q) ||
      (p.breed || '').toLowerCase().includes(q)
    );
  });

  const activeSaleTypeNorm = normalizeHomePetType(selectedSalePetType);
  const petsForSaleByType =
    activeSaleTypeNorm === 'all' || !activeSaleTypeNorm
      ? allPetSaleRaw
      : allPetSaleRaw.filter((p) => {
          const petTypeRaw = String(p.petType || p.petCategory || '').toLowerCase();
          const petTypeNorm = normalizeHomePetType(petTypeRaw);
          return (
            petTypeNorm === activeSaleTypeNorm ||
            petTypeRaw.includes(activeSaleTypeNorm) ||
            (petTypeNorm && activeSaleTypeNorm.includes(petTypeNorm))
          );
        });

  const petsForSaleList = filterForSection(petsForSaleByType, 'pets').slice(0, 6);

  const nonPetSaleProducts = filteredProducts.filter((p) => {
    const c = String(p.category || '').toLowerCase();
    return !c.includes('pets for sale') && !c.includes('pet-sale');
  });

  const trendingNearYouList = filterForSection(
    nonPetSaleProducts,
    'trending'
  ).slice(0, 6);

  // Build ordered dynamic list ONLY from Admin-configured categories checked "Show on Home Page"
  // (Never auto-create sections from arbitrary vendor product category strings)
  const dynamicCategories = (() => {
    const out = [];
    const seen = new Set();
    const adminCatSet = new Set(
      (Array.isArray(productCategories) ? productCategories : [])
        .map((c) => String(c || '').trim().toLowerCase())
        .filter(Boolean)
    );
    const source = Array.isArray(homeProductCategories)
      ? homeProductCategories.filter((c) => {
          const lower = String(c || '').trim().toLowerCase();
          return lower && (adminCatSet.size === 0 || adminCatSet.has(lower));
        })
      : (Array.isArray(productCategories) ? productCategories : []);
    source.forEach((raw) => {
      const clean = String(raw || '').trim();
      const lower = clean.toLowerCase();
      if (!clean || lower === 'all' || lower.includes('pets for sale') || lower.includes('pet-sale')) return;
      if (seen.has(lower)) return;
      seen.add(lower);
      out.push(clean);
    });
    return out;
  })();

  const categorySections = dynamicCategories
    .map((catName) => {
      const selCat = catName.toLowerCase();
      const matched = nonPetSaleProducts.filter((p) => {
        const prodCat = String(p.category || '').toLowerCase();
        return (
          prodCat === selCat ||
          (selCat !== 'all' && prodCat.includes(selCat)) ||
          (selCat.includes('food') && prodCat.includes('food')) ||
          (selCat === 'accessories' && prodCat.includes('accessor'))
        );
      });
      const items = filterForSection(matched, catName).slice(0, 6);
      return { name: catName, items };
    });

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      {/* Fresh Launch / On-Demand Location Pin Popup (only pops up automatically once if never saved) */}
      <LocationPinModal
        visible={(!authLoading && !hasPinnedLocation) || isLocationModalOpen}
        onClose={closeLocationModal}
      />

      {/* Flagship Modals */}
      <PetVanModal
        visible={isVanModalOpen}
        onClose={() => setIsVanModalOpen(false)}
        selectedLocation={selectedLocation}
      />
      <LostPetSOSModal
        visible={isLostPetModalOpen}
        onClose={() => setIsLostPetModalOpen(false)}
        selectedLocation={selectedLocation}
      />
      <PetRelocationModal
        visible={isRelocationModalOpen}
        onClose={() => setIsRelocationModalOpen(false)}
      />

      {/* Brand Pastel-Yellow Gradient Header Band (Location + PawBot + Search Box) */}
      <HeaderGradient style={styles.yellowHeaderBand}>
        <View style={styles.topHeader}>
          <TouchableOpacity
            style={styles.locationWrapper}
            onPress={openLocationModal}
            activeOpacity={0.8}
          >
            <Ionicons name="location" size={22} color={colors.headerText} />
            <View style={styles.locationTextGroup}>
              <View style={styles.locationRow}>
                <Text style={styles.locationTitle} numberOfLines={1}>
                  {selectedLocation?.area || 'Select Location'}
                </Text>
                <Ionicons name="chevron-down" size={14} color={colors.headerText} />
              </View>
              <Text style={styles.locationSubtitle} numberOfLines={1}>
                {selectedLocation?.formattedAddress || selectedLocation?.city || 'Tap to pin delivery location'}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.aiChatButton}
            onPress={() => navigation.navigate('ChatBot')}
          >
            <Ionicons name="sparkles" size={18} color={colors.primary} />
            <Text style={styles.aiChatButtonText}>PawBot</Text>
          </TouchableOpacity>
        </View>

        {/* Search Bar */}
        <View style={styles.searchBarContainer}>
          <Ionicons name="search" size={18} color={colors.textSecondary} style={{ marginRight: 8 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search food, treats, toys, meds..."
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
            onSubmitEditing={() => {
              const q = searchQuery.trim();
              if (!q) return;
              navigation.navigate('CatalogTab', { searchQuery: q, navTs: Date.now() });
            }}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </HeaderGradient>

      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingTop: 10 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleHomePullRefresh}
            colors={[colors.primaryDark]}
            tintColor={colors.primaryDark}
          />
        }
      >

      {/* Live Search Results */}
      {searchQuery.trim().length > 0 && (() => {
        const q = searchQuery.trim().toLowerCase();
        const productMatches = liveProducts
          .filter((p) => {
            const hay = `${p.name || ''} ${p.category || ''} ${p.brand || ''} ${p.petType || ''} ${p.breed || ''}`.toLowerCase();
            return hay.includes(q);
          })
          .map((p) => ({ ...p, _kind: 'product' }));
        const serviceMatches = liveServices
          .filter((s) => {
            const hay = `${s.title || ''} ${s.category || ''} ${s.provider || ''} ${s.petType || ''}`.toLowerCase();
            return hay.includes(q);
          })
          .map((s) => ({ ...s, _kind: 'service', name: s.title }));
        const allMatches = [...productMatches, ...serviceMatches];

        return (
          <View style={styles.searchResultsBox}>
            <View style={styles.searchResultsHeader}>
              <Text style={styles.searchResultsTitle} numberOfLines={1}>
                Results for "{searchQuery.trim()}" ({allMatches.length})
              </Text>
              {productMatches.length > 0 && (
                <TouchableOpacity
                  onPress={() =>
                    navigation.navigate('CatalogTab', { searchQuery: searchQuery.trim(), navTs: Date.now() })
                  }
                >
                  <Text style={styles.searchSeeAll}>Open in Shop →</Text>
                </TouchableOpacity>
              )}
            </View>

            {allMatches.length === 0 ? (
              <Text style={styles.searchEmptyText}>No matching products or services found.</Text>
            ) : (
              allMatches.slice(0, 8).map((item, idx) => (
                <TouchableOpacity
                  key={`${item._kind}-${item.id}-${idx}`}
                  style={[
                    styles.searchResultRow,
                    idx === Math.min(allMatches.length, 8) - 1 && { borderBottomWidth: 0 },
                  ]}
                  activeOpacity={0.78}
                  onPress={() => {
                    if (item._kind === 'service') {
                      navigation.navigate('ServiceDetail', { service: item });
                    } else {
                      navigation.navigate('ProductDetail', { product: item });
                    }
                  }}
                >
                  {item.image ? (
                    <Image source={{ uri: item.image }} style={styles.searchResultThumb} fadeDuration={0} />
                  ) : (
                    <View style={[styles.searchResultThumb, styles.searchResultThumbFallback]}>
                      <Ionicons
                        name={item._kind === 'service' ? 'cut-outline' : 'cube-outline'}
                        size={18}
                        color="#94A3B8"
                      />
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.searchResultName} numberOfLines={1}>
                      {item.name || item.title}
                    </Text>
                    <Text style={styles.searchResultMeta} numberOfLines={1}>
                      {[item.category, item._kind === 'service' ? item.provider : item.brand]
                        .filter(Boolean)
                        .join(' • ')}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.searchResultPrice}>₹{item.price || 0}</Text>
                    <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
                  </View>
                </TouchableOpacity>
              ))
            )}
          </View>
        );
      })()}

      {/* Dynamic Single-Box Promo Banner (swaps slides in-place every 1s) */}
      {banners.length > 0 && (() => {
        const currentBanner = banners[activeBannerIndex % banners.length] || banners[0];
        return (
          <View style={{ marginBottom: 18, paddingHorizontal: 16 }}>
            <View
              style={{
                width: bannerWidth,
                height: 190,
                borderRadius: 18,
                overflow: 'hidden',
                position: 'relative',
                backgroundColor: currentBanner?.bgColor || '#0F172A',
              }}
            >
              <TouchableOpacity
                activeOpacity={0.92}
                onPress={() => navigation.navigate('CatalogTab')}
                style={{ width: bannerWidth, height: 190 }}
              >
                {banners.map((b, idx) =>
                  b?.imageUrl ? (
                    <Image
                      key={b.id || idx}
                      source={{ uri: b.imageUrl }}
                      resizeMode="cover"
                      fadeDuration={0}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: bannerWidth,
                        height: 190,
                        opacity: idx === (activeBannerIndex % banners.length) ? 1 : 0,
                      }}
                    />
                  ) : null
                )}
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.86}
                onPress={() => navigation.navigate('CatalogTab')}
                style={styles.bannerFloatingShopBtn}
              >
                <Ionicons name="bag-handle" size={14} color="#0F172A" />
                <Text style={styles.bannerFloatingShopBtnText}>Shop Now</Text>
                <Ionicons name="arrow-forward" size={13} color="#0F172A" />
              </TouchableOpacity>
            </View>

            {banners.length > 1 && (
              <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 8 }}>
                {banners.map((b, i) => (
                  <TouchableOpacity
                    key={b.id || i}
                    onPress={() => setActiveBannerIndex(i)}
                    style={{
                      width: (activeBannerIndex % banners.length) === i ? 18 : 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: (activeBannerIndex % banners.length) === i ? colors.primaryDark : '#CBD5E1',
                    }}
                  />
                ))}
              </View>
            )}
          </View>
        );
      })()}

      {/* Popular Pet Services (Zepto-style 3x2 grid below banner) */}
      <View style={styles.specialServicesSection}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Popular Pet Services</Text>
          <TouchableOpacity onPress={() => navigation.navigate('ServicesTab', { categoryFilter: 'All' })}>
            <Text style={styles.seeAllText}>Explore More →</Text>
          </TouchableOpacity>
        </View>

        <View
          style={{
            marginTop: 10,
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            rowGap: 10,
          }}
        >
          {[
            {
              key: 'pet-store',
              title: 'Pet Store',
              icon: 'storefront',
              iconBg: '#FEF3C7',
              iconColor: '#D97706',
              onPress: () => navigation.navigate('CatalogTab'),
            },
            {
              key: 'vet-clinic',
              title: 'Veterinary Clinic',
              icon: 'medkit',
              iconBg: '#D1FAE5',
              iconColor: '#059669',
              onPress: () => navigation.navigate('ServiceCategory', { category: 'Veterinary Clinic', filterKey: 'Veterinary', preloadedServices: liveServices }),
            },
            {
              key: 'pet-grooming',
              title: 'Pet Grooming',
              icon: 'cut',
              iconBg: '#EDE9FE',
              iconColor: '#7C3AED',
              onPress: () => navigation.navigate('ServiceCategory', { category: 'Pet Grooming', filterKey: 'Grooming', preloadedServices: liveServices }),
            },
            {
              key: 'pet-boarding',
              title: 'Pet Boarding',
              icon: 'home',
              iconBg: '#DBEAFE',
              iconColor: '#2563EB',
              onPress: () => navigation.navigate('ServiceCategory', { category: 'Pet Boarding', filterKey: 'Boarding', preloadedServices: liveServices }),
            },
            {
              key: 'mobile-van',
              title: 'Mobile Pet Van',
              icon: 'bus',
              iconBg: '#FFEDD5',
              iconColor: '#EA580C',
              onPress: () => navigation.navigate('MobilePetVanStores'),
            },
            {
              key: 'lost-pet',
              title: 'Lost Pet Alert',
              icon: 'megaphone',
              iconBg: '#FEE2E2',
              iconColor: '#DC2626',
              onPress: () => navigation.navigate('LostPet'),
            },
          ].map((tile) => (
            <View
              key={tile.key}
              style={{
                width: '31.6%',
                minHeight: 112,
                borderRadius: 16,
                padding: 2,
                overflow: 'hidden',
                position: 'relative',
                backgroundColor: '#FFF4D6',
                shadowColor: '#023047',
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.08,
                shadowRadius: 6,
                elevation: 3,
              }}
            >
              {/* Animated moving border beam in PAW NEAR logo colors */}
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  width: 220,
                  height: 220,
                  top: -54,
                  left: -54,
                  alignItems: 'center',
                  justifyContent: 'center',
                  transform: [{ rotate: borderSpin }],
                }}
              >
                <View style={{ position: 'absolute', top: 0, left: 0, width: 110, height: 110, backgroundColor: '#FFB703' }} />
                <View style={{ position: 'absolute', top: 0, right: 0, width: 110, height: 110, backgroundColor: '#FB8500' }} />
                <View style={{ position: 'absolute', bottom: 0, right: 0, width: 110, height: 110, backgroundColor: '#023047' }} />
                <View style={{ position: 'absolute', bottom: 0, left: 0, width: 110, height: 110, backgroundColor: '#FFF4D6' }} />
              </Animated.View>

              <TouchableOpacity
                activeOpacity={0.86}
                onPress={tile.onPress}
                style={{
                  flex: 1,
                  width: '100%',
                  backgroundColor: '#FFFFFF',
                  borderRadius: 14,
                  paddingVertical: 11,
                  paddingHorizontal: 6,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Text
                  numberOfLines={2}
                  style={{
                    fontSize: 11,
                    fontWeight: '800',
                    color: '#0F172A',
                    textAlign: 'center',
                    lineHeight: 14,
                  }}
                >
                  {tile.title}
                </Text>
                <View
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 16,
                    backgroundColor: tile.iconBg,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 6,
                  }}
                >
                  <Ionicons name={tile.icon} size={26} color={tile.iconColor} />
                </View>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      </View>

      {/* Shop by Breed (under Popular Pet Services, max 6 Admin-added breeds + View All) */}
      {shopByBreeds.length > 0 && (
        <View style={[styles.productsSection, { marginTop: 18 }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Shop by Breed</Text>
            <TouchableOpacity
              onPress={() =>
                navigation.navigate('ShopByBreed', {
                  breeds: shopByBreeds,
                  subCategoriesMap,
                })
              }
            >
              <Text style={styles.seeAllText}>View All →</Text>
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginTop: 10 }}>
            {shopByBreeds.slice(0, 6).map((breed, idx) => {
              const breedBgs = ['#FEF3C7', '#FCE7F3', '#DCFCE7', '#DBEAFE', '#F3E8FF', '#FFEDD5'];
              const bg = breedBgs[idx % breedBgs.length];
              const imgUri = normalizeMediaUrl(breed.image);
              return (
                <TouchableOpacity
                  key={breed._id || `${breed.name}-${idx}`}
                  activeOpacity={0.86}
                  onPress={() =>
                    navigation.navigate('BreedProducts', {
                      breed,
                      subCategoriesMap,
                    })
                  }
                  style={{
                    width: '31.6%',
                    backgroundColor: bg,
                    borderRadius: 16,
                    paddingTop: 10,
                    paddingHorizontal: 6,
                    minHeight: 122,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    overflow: 'hidden',
                    borderWidth: 1,
                    borderColor: 'rgba(15,23,42,0.06)',
                  }}
                >
                  <Text
                    numberOfLines={2}
                    style={{
                      fontSize: 11.5,
                      fontWeight: '900',
                      color: '#0F172A',
                      textAlign: 'center',
                      lineHeight: 14.5,
                      marginBottom: 4,
                    }}
                  >
                    {breed.name}
                  </Text>
                  {imgUri ? (
                    <Image
                      source={{ uri: imgUri }}
                      style={{ width: '100%', height: 72, resizeMode: 'contain' }}
                      fadeDuration={0}
                    />
                  ) : (
                    <View
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: 27,
                        backgroundColor: 'rgba(255,255,255,0.65)',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: 10,
                      }}
                    >
                      <Ionicons name="paw" size={26} color="#023047" />
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Trending Near You (3 items per row x 2 rows = 6 nearest store products) */}
      {(trendingNearYouList.length > 0 || nearbySections.trending) && (
        <View style={[styles.productsSection, { marginTop: 18 }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { flex: 1, marginRight: 8 }]} numberOfLines={1}>
              Trending Near You
            </Text>
            <View style={styles.sectionHeaderActions}>
              <TouchableOpacity
                style={[styles.sectionNearbyBtn, nearbySections.trending && styles.sectionNearbyBtnActive]}
                onPress={() => toggleSectionNearby('trending')}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={nearbySections.trending ? 'location' : 'location-outline'}
                  size={11}
                  color={nearbySections.trending ? '#0F172A' : '#475569'}
                />
                <Text style={[styles.sectionNearbyText, nearbySections.trending && { color: '#0F172A' }]}>
                  Nearby
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate('CatalogTab', {
                    categoryFilter: 'All',
                    nearbyOnly: Boolean(nearbySections.trending),
                    sortBy: 'popular',
                    navTs: Date.now(),
                  })
                }
              >
                <Text style={styles.seeAllText}>View All →</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.trendingGrid}>
            {trendingNearYouList.map((prod) => {
              const storeAvail = getStoreAvailability(prod);
              const isStoreClosed = !storeAvail.isOpen;
              return (
              <TouchableOpacity
                key={`trending-${prod.id}`}
                style={[styles.trendingCard, isStoreClosed && { opacity: 0.72, borderColor: '#FECACA' }]}
                activeOpacity={isStoreClosed ? 1 : 0.85}
                disabled={isStoreClosed}
                onPress={() => navigation.navigate('ProductDetail', { product: prod })}
              >
                {Number.isFinite(prod._distanceKm) && prod._distanceKm < 200 && (
                  <View style={styles.trendingDistPill}>
                    <Text style={styles.trendingDistText} numberOfLines={1}>
                      {formatDistanceLabel(prod._distanceKm)}
                    </Text>
                  </View>
                )}

                {isStoreClosed && (
                  <View
                    style={{
                      position: 'absolute',
                      top: 6,
                      left: 6,
                      backgroundColor: '#DC2626',
                      paddingHorizontal: 5,
                      paddingVertical: 2,
                      borderRadius: 5,
                      zIndex: 5,
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 7.5, fontWeight: '900' }} numberOfLines={1}>
                      CLOSED
                    </Text>
                  </View>
                )}

                {prod.image ? (
                  <Image source={{ uri: prod.image }} style={[styles.trendingImg, isStoreClosed && { opacity: 0.55 }]} fadeDuration={0} />
                ) : (
                  <View style={[styles.trendingImg, { backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' }]}>
                    <Ionicons name="cube-outline" size={24} color="#CBD5E1" />
                  </View>
                )}

                <Text style={styles.trendingStore} numberOfLines={1}>
                  {prod.storeName || prod.brand}
                </Text>
                <Text style={styles.trendingName} numberOfLines={2}>
                  {prod.name}
                </Text>

                {isStoreClosed ? (
                  <View
                    style={{
                      marginTop: 6,
                      backgroundColor: '#FEE2E2',
                      borderWidth: 1,
                      borderColor: '#FCA5A5',
                      borderRadius: 7,
                      paddingVertical: 4,
                      paddingHorizontal: 4,
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 8.5, fontWeight: '900', color: '#DC2626' }} numberOfLines={1}>
                      Available Tomorrow
                    </Text>
                  </View>
                ) : ((Array.isArray(prod.variants) && prod.variants.length > 0)
                    ? prod.variants.every((v) => v.stock !== undefined && Number(v.stock) <= 0)
                    : (prod.stock !== undefined && Number(prod.stock) <= 0)) ? (
                  <View style={{ marginTop: 6, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 6, paddingVertical: 4, paddingHorizontal: 4, alignItems: 'center' }}>
                    <Text style={{ fontSize: 8.5, fontWeight: '900', color: '#DC2626' }} numberOfLines={1}>
                      Out of Stock
                    </Text>
                  </View>
                ) : (
                <View style={styles.trendingFooter}>
                  <View style={{ flex: 1, minWidth: 0, marginRight: 4 }}>
                    <Text style={styles.trendingPrice} numberOfLines={1}>
                      ₹{prod.price}
                    </Text>
                    {Number(prod.originalPrice || prod.mrp || 0) > Number(prod.price) && (
                      <Text style={styles.oldPrice} numberOfLines={1}>
                        ₹{Number(prod.originalPrice || prod.mrp)}
                      </Text>
                    )}
                  </View>
                  <AnimatedAddButton
                    variant="compact"
                    label="ADD"
                    addedLabel="✓"
                    style={{ paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 }}
                    textStyle={{ fontSize: 10, fontWeight: '900' }}
                    onPress={() => {
                      if (Array.isArray(prod.variants) && prod.variants.length > 0) {
                        navigation.navigate('ProductDetail', { product: prod });
                        return;
                      }
                      addToCart(prod);
                    }}
                  />
                </View>
                )}
              </TouchableOpacity>
              );
            })}
            {trendingNearYouList.length % 3 === 2 && <View style={styles.trendingSpacer} />}
          </View>
        </View>
      )}

      {/* Dynamic Category Sections (3 items per row x 2 rows = up to 6 nearby store products each) */}
      {categorySections.map((sec) => (
        <View key={`home-cat-sec-${sec.name}`} style={[styles.productsSection, { marginTop: 18 }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { flex: 1, marginRight: 8 }]} numberOfLines={1}>
              {sec.name}
            </Text>
            <View style={styles.sectionHeaderActions}>
              <TouchableOpacity
                style={[styles.sectionNearbyBtn, nearbySections[sec.name] && styles.sectionNearbyBtnActive]}
                onPress={() => toggleSectionNearby(sec.name)}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={nearbySections[sec.name] ? 'location' : 'location-outline'}
                  size={11}
                  color={nearbySections[sec.name] ? '#0F172A' : '#475569'}
                />
                <Text style={[styles.sectionNearbyText, nearbySections[sec.name] && { color: '#0F172A' }]}>
                  Nearby
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate('CatalogTab', {
                    categoryFilter: sec.name,
                    nearbyOnly: Boolean(nearbySections[sec.name]),
                    sortBy: 'popular',
                    navTs: Date.now(),
                  })
                }
              >
                <Text style={styles.seeAllText}>View All →</Text>
              </TouchableOpacity>
            </View>
          </View>

          {sec.items.length > 0 ? (
            <View style={styles.trendingGrid}>
              {sec.items.map((prod) => {
                const storeAvail = getStoreAvailability(prod);
                const isStoreClosed = !storeAvail.isOpen;
                return (
                <TouchableOpacity
                  key={`cat-${sec.name}-${prod.id}`}
                  style={[styles.trendingCard, isStoreClosed && { opacity: 0.72, borderColor: '#FECACA' }]}
                  activeOpacity={isStoreClosed ? 1 : 0.85}
                  disabled={isStoreClosed}
                  onPress={() => navigation.navigate('ProductDetail', { product: prod })}
                >
                  {Number.isFinite(prod._distanceKm) && prod._distanceKm < 200 && (
                    <View style={styles.trendingDistPill}>
                      <Text style={styles.trendingDistText} numberOfLines={1}>
                        {formatDistanceLabel(prod._distanceKm)}
                      </Text>
                    </View>
                  )}

                  {isStoreClosed && (
                    <View
                      style={{
                        position: 'absolute',
                        top: 6,
                        left: 6,
                        backgroundColor: '#DC2626',
                        paddingHorizontal: 5,
                        paddingVertical: 2,
                        borderRadius: 5,
                        zIndex: 5,
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 7.5, fontWeight: '900' }} numberOfLines={1}>
                        CLOSED
                      </Text>
                    </View>
                  )}

                  {prod.image ? (
                    <Image source={{ uri: prod.image }} style={[styles.trendingImg, isStoreClosed && { opacity: 0.55 }]} fadeDuration={0} />
                  ) : (
                    <View style={[styles.trendingImg, { backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' }]}>
                      <Ionicons name="cube-outline" size={24} color="#CBD5E1" />
                    </View>
                  )}

                  <Text style={styles.trendingStore} numberOfLines={1}>
                    {prod.storeName || prod.brand}
                  </Text>
                  <Text style={styles.trendingName} numberOfLines={2}>
                    {prod.name}
                  </Text>

                  {isStoreClosed ? (
                    <View
                      style={{
                        marginTop: 6,
                        backgroundColor: '#FEE2E2',
                        borderWidth: 1,
                        borderColor: '#FCA5A5',
                        borderRadius: 7,
                        paddingVertical: 4,
                        paddingHorizontal: 4,
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 8.5, fontWeight: '900', color: '#DC2626' }} numberOfLines={1}>
                        Available Tomorrow
                      </Text>
                    </View>
                  ) : ((Array.isArray(prod.variants) && prod.variants.length > 0)
                      ? prod.variants.every((v) => v.stock !== undefined && Number(v.stock) <= 0)
                      : (prod.stock !== undefined && Number(prod.stock) <= 0)) ? (
                    <View style={{ marginTop: 6, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 6, paddingVertical: 4, paddingHorizontal: 4, alignItems: 'center' }}>
                      <Text style={{ fontSize: 8.5, fontWeight: '900', color: '#DC2626' }} numberOfLines={1}>
                        Out of Stock
                      </Text>
                    </View>
                  ) : (
                  <View style={styles.trendingFooter}>
                    <View style={{ flex: 1, minWidth: 0, marginRight: 4 }}>
                      <Text style={styles.trendingPrice} numberOfLines={1}>
                        ₹{prod.price}
                      </Text>
                      {Number(prod.originalPrice || prod.mrp || 0) > Number(prod.price) && (
                        <Text style={styles.oldPrice} numberOfLines={1}>
                          ₹{Number(prod.originalPrice || prod.mrp)}
                        </Text>
                      )}
                    </View>
                    <AnimatedAddButton
                      variant="compact"
                      label="ADD"
                      addedLabel="✓"
                      style={{ paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 }}
                      textStyle={{ fontSize: 10, fontWeight: '900' }}
                      onPress={() => {
                        if (Array.isArray(prod.variants) && prod.variants.length > 0) {
                          navigation.navigate('ProductDetail', { product: prod });
                          return;
                        }
                        addToCart(prod);
                      }}
                    />
                  </View>
                  )}
                </TouchableOpacity>
                );
              })}
              {sec.items.length % 3 === 2 && <View style={styles.trendingSpacer} />}
            </View>
          ) : (
            <TouchableOpacity
              style={styles.homeEmptyCard}
              activeOpacity={0.85}
              onPress={() =>
                navigation.navigate('CatalogTab', {
                  categoryFilter: sec.name,
                  nearbyOnly: true,
                  sortBy: 'popular',
                  navTs: Date.now(),
                })
              }
            >
              <Ionicons name="storefront-outline" size={20} color="#D97706" />
              <View style={{ flex: 1 }}>
                <Text style={styles.homeEmptyTitle}>No nearby {sec.name} products yet</Text>
                <Text style={styles.homeEmptySub}>Tap to browse in Shop →</Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
      ))}

      {/* Pets for Sale (Always visible with Admin pet-type horizontal tabs + up to 6 nearby pets + View All -> Shop) */}
      <View style={[styles.productsSection, { marginTop: 18 }]}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { flex: 1, marginRight: 8 }]} numberOfLines={1}>
            🐾 Pets for Sale
          </Text>
          <View style={styles.sectionHeaderActions}>
            <TouchableOpacity
              style={[styles.sectionNearbyBtn, nearbySections.pets && styles.sectionNearbyBtnActive]}
              onPress={() => toggleSectionNearby('pets')}
              activeOpacity={0.8}
            >
              <Ionicons
                name={nearbySections.pets ? 'location' : 'location-outline'}
                size={11}
                color={nearbySections.pets ? '#0F172A' : '#475569'}
              />
              <Text style={[styles.sectionNearbyText, nearbySections.pets && { color: '#0F172A' }]}>
                Nearby
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() =>
                navigation.navigate('CatalogTab', {
                  categoryFilter: 'Pets for Sale',
                  petTypeFilter: selectedSalePetType,
                  nearbyOnly: Boolean(nearbySections.pets),
                  navTs: Date.now(),
                })
              }
            >
              <Text style={styles.seeAllText}>View All →</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.saleCatChipRow}
        >
          {salePetCategories.map((cat) => {
            const isSelected =
              normalizeHomePetType(selectedSalePetType) ===
              normalizeHomePetType(cat.id === 'all' ? 'all' : cat.label);
            return (
              <TouchableOpacity
                key={`sale-chip-${cat.id}-${cat.label}`}
                style={[styles.saleCatChip, isSelected && styles.saleCatChipActive]}
                activeOpacity={0.8}
                onPress={() => setSelectedSalePetType(cat.id === 'all' ? 'all' : cat.label)}
              >
                <Text style={[styles.saleCatChipText, isSelected && styles.saleCatChipTextActive]}>
                  {cat.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {petsForSaleList.length > 0 ? (
          <View style={styles.trendingGrid}>
            {petsForSaleList.map((petItem) => (
              <TouchableOpacity
                key={`pet-sale-${petItem.id}`}
                style={styles.trendingCard}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('ProductDetail', { product: petItem })}
              >
                {Number.isFinite(petItem._distanceKm) && petItem._distanceKm < 200 && (
                  <View style={styles.trendingDistPill}>
                    <Text style={styles.trendingDistText} numberOfLines={1}>
                      {formatDistanceLabel(petItem._distanceKm)}
                    </Text>
                  </View>
                )}

                {petItem.image ? (
                  <Image source={{ uri: petItem.image }} style={styles.trendingImg} fadeDuration={0} />
                ) : (
                  <View style={[styles.trendingImg, { backgroundColor: '#FFFBEB', alignItems: 'center', justifyContent: 'center' }]}>
                    <Ionicons name="paw" size={24} color="#F59E0B" />
                  </View>
                )}

                <Text style={styles.trendingStore} numberOfLines={1}>
                  {petItem.breed || petItem.storeName || petItem.brand || 'Verified Pet'}
                </Text>
                <Text style={styles.trendingName} numberOfLines={2}>
                  {petItem.name}
                </Text>

                <View style={styles.trendingFooter}>
                  <View style={{ flex: 1, minWidth: 0, marginRight: 4 }}>
                    <Text style={styles.trendingPrice} numberOfLines={1}>
                      ₹{petItem.price}
                    </Text>
                    {Number(petItem.originalPrice || petItem.mrp || 0) > Number(petItem.price) && (
                      <Text style={styles.oldPrice} numberOfLines={1}>
                        ₹{Number(petItem.originalPrice || petItem.mrp)}
                      </Text>
                    )}
                  </View>
                  <TouchableOpacity
                    style={[styles.addCartBtn, { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 }]}
                    onPress={() => navigation.navigate('ProductDetail', { product: petItem })}
                  >
                    <Text style={[styles.addCartText, { fontSize: 10, fontWeight: '900' }]}>VIEW</Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            ))}
            {petsForSaleList.length % 3 === 2 && <View style={styles.trendingSpacer} />}
          </View>
        ) : (
          <TouchableOpacity
            style={styles.homeEmptyCard}
            activeOpacity={0.85}
            onPress={() =>
              navigation.navigate('CatalogTab', {
                categoryFilter: 'Pets for Sale',
                petTypeFilter: selectedSalePetType,
                nearbyOnly: true,
                navTs: Date.now(),
              })
            }
          >
            <Ionicons name="paw-outline" size={20} color="#D97706" />
            <View style={{ flex: 1 }}>
              <Text style={styles.homeEmptyTitle}>
                No nearby {activeSaleTypeNorm === 'all' ? 'pets' : selectedSalePetType} for sale yet
              </Text>
              <Text style={styles.homeEmptySub}>Tap to browse in Shop →</Text>
            </View>
          </TouchableOpacity>
        )}
      </View>

      {/* Quick Live Services */}
      {liveServices.length > 0 && (
        <View style={styles.servicesSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Book Pet Care Services</Text>
            <TouchableOpacity onPress={() => navigation.navigate('ServicesTab')}>
              <Text style={styles.seeAllText}>All Services →</Text>
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.servicesScroll}>
            {liveServices.slice(0, 6).map(srv => {
              const isSrvPaused =
                Boolean(srv.isPaused) ||
                srv.isAcceptingBookings === false ||
                (typeof srv.stock === 'number' && srv.stock <= 0);
              return (
              <TouchableOpacity
                key={srv.id}
                style={styles.serviceCard}
                onPress={() => navigation.navigate('ServiceDetail', { service: srv })}
              >
                {srv.image ? (
                  <Image source={{ uri: srv.image }} style={styles.serviceImg} fadeDuration={0} />
                ) : (
                  <View style={[styles.serviceImg, { backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' }]}>
                    <Ionicons name="paw-outline" size={26} color="#CBD5E1" />
                  </View>
                )}
                <View style={styles.serviceContent}>
                  <Text style={styles.serviceTitle} numberOfLines={1}>{srv.title}</Text>
                  <Text style={styles.serviceDuration} numberOfLines={1}>
                    {isSrvPaused ? 'Appointments currently not available' : srv.provider}
                  </Text>
                  <View style={styles.serviceBottom}>
                    <Text style={styles.servicePrice}>From ₹{srv.price}</Text>
                    <View style={[styles.bookBadge, isSrvPaused && { backgroundColor: '#FEE2E2' }]}>
                      <Text style={[styles.bookBadgeText, isSrvPaused && { color: '#B91C1C' }]}>
                        {isSrvPaused ? 'Unavailable' : 'Book'}
                      </Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      <View style={{ height: 100 }} />
    </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  yellowHeaderBand: {
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
  },
  locationWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  locationBadge: {
    backgroundColor: colors.primaryDark,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 4,
  },
  locationBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '900',
  },
  locationTextGroup: {
    flex: 1,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.headerText,
  },
  locationSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1F2937',
  },
  aiChatButton: {
    backgroundColor: '#18242B',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    gap: 5,
  },
  aiChatButtonText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 0,
    paddingHorizontal: 12,
    paddingVertical: 4,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 4,
    color: colors.textPrimary,
  },
  searchResultsBox: {
    marginHorizontal: 16,
    marginBottom: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  searchResultsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  searchResultsTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
    marginRight: 8,
  },
  searchSeeAll: {
    fontSize: 11.5,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  searchEmptyText: {
    fontSize: 12,
    color: '#64748B',
    paddingVertical: 8,
    textAlign: 'center',
  },
  searchResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  searchResultThumb: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
  },
  searchResultThumbFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchResultName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  searchResultMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  searchResultPrice: {
    fontSize: 13,
    fontWeight: '900',
    color: '#0F172A',
  },
  myPetsSection: {
    marginTop: 16,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  petScroll: {
    flexDirection: 'row',
  },
  petChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    marginRight: 10,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  petAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  petAvatarPlaceholder: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFF8E7',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  petName: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  petBreed: {
    fontSize: 10,
    color: colors.textSecondary,
  },
  categoriesSection: {
    marginTop: 14,
  },
  categoryScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 6,
  },
  categoryPillActive: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
  },
  catIconBox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  categoryTextActive: {
    color: '#FFF',
  },
  promoBanner: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: '#0F172A',
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  bannerText: {
    flex: 1,
  },
  saleBadge: {
    backgroundColor: colors.primary,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  saleBadgeText: {
    color: colors.textPrimary,
    fontSize: 9,
    fontWeight: '900',
  },
  bannerTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#FFF',
    marginBottom: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  bannerSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#F1F5F9',
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  bannerFloatingShopBtn: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFB703',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
    elevation: 6,
  },
  bannerFloatingShopBtnText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: 0.2,
  },
  specialServicesSection: {
    marginTop: 20,
    paddingHorizontal: 16,
  },
  specialServicesScroll: {
    paddingVertical: 10,
    gap: 12,
  },
  specialCard: {
    width: 155,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    justifyContent: 'space-between',
    minHeight: 135,
  },
  specialIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  specialCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  specialCardSub: {
    fontSize: 10,
    color: colors.textSecondary,
    lineHeight: 14,
    marginBottom: 8,
  },
  specialCardPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  specialCardPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFF',
  },
  productsSection: {
    marginTop: 20,
    paddingHorizontal: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  seeAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  sectionHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  sectionNearbyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  sectionNearbyBtnActive: {
    backgroundColor: '#FFB703',
    borderColor: '#F59E0B',
  },
  sectionNearbyText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#475569',
  },
  productGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  productCard: {
    width: '48%',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    position: 'relative',
  },
  productBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    zIndex: 2,
  },
  productBadgeText: {
    fontSize: 8,
    fontWeight: '800',
    color: '#B45309',
  },
  productImg: {
    width: '100%',
    height: 120,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: '#F8FAFC',
    resizeMode: 'contain',
  },
  productBrand: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  productName: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
    marginVertical: 4,
    minHeight: 32,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  weightText: {
    fontSize: 10,
    color: colors.textMuted,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  price: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  oldPrice: {
    fontSize: 10,
    color: colors.textMuted,
    textDecorationLine: 'line-through',
  },
  discountPctBadge: {
    fontSize: 9,
    fontWeight: '900',
    color: '#047857',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
  trendingGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  trendingCard: {
    width: '31.6%',
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.borderLight,
    justifyContent: 'space-between',
    position: 'relative',
  },
  trendingSpacer: {
    width: '31.6%',
  },
  trendingDistPill: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 6,
    zIndex: 2,
  },
  trendingDistText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#B45309',
  },
  trendingImg: {
    width: '100%',
    height: 78,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    resizeMode: 'contain',
    marginBottom: 6,
  },
  trendingStore: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  trendingName: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textPrimary,
    lineHeight: 14,
    minHeight: 28,
    marginTop: 2,
    marginBottom: 6,
  },
  trendingFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  trendingPrice: {
    fontSize: 12.5,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  addCartBtn: {
    backgroundColor: '#FFF8E7',
    borderWidth: 1,
    borderColor: colors.primaryDark,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  addCartText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  servicesSection: {
    marginTop: 10,
    paddingHorizontal: 16,
  },
  servicesScroll: {
    flexDirection: 'row',
  },
  serviceCard: {
    width: 220,
    backgroundColor: colors.surface,
    borderRadius: 16,
    marginRight: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  serviceImg: {
    width: '100%',
    height: 100,
  },
  serviceContent: {
    padding: 12,
  },
  serviceTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  serviceDuration: {
    fontSize: 11,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  serviceBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  servicePrice: {
    fontSize: 13,
    fontWeight: '900',
    color: colors.accent,
  },
  bookBadge: {
    backgroundColor: colors.secondary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  bookBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
  },
  nearbySection: {
    marginBottom: 20,
    paddingHorizontal: 16,
  },
  nearbyHeadingGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  nearbyIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#FB8500',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nearbySubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
  },
  nearbyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  nearbyActionBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#D97706',
  },
  nearbyScroll: {
    paddingVertical: 8,
    gap: 12,
  },
  nearbyStoreCard: {
    width: 200,
    backgroundColor: colors.surface,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderLight,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  nearbyStoreImg: {
    width: '100%',
    height: 95,
  },
  nearbyStoreBody: {
    padding: 10,
  },
  nearbyStoreTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  nearbyStoreName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  nearbyStoreAddress: {
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 2,
  },
  nearbyBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginVertical: 6,
  },
  distanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  distanceBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#92400E',
  },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  timeBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#065F46',
  },
  nearbyFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 6,
    marginTop: 2,
  },
  nearbyOpenStatus: {
    fontSize: 9,
    fontWeight: '700',
    color: '#059669',
  },
  visitStoreLink: {
    fontSize: 10,
    fontWeight: '800',
    color: '#D97706',
  },
  saleCatChipRow: {
    paddingBottom: 10,
    paddingTop: 2,
    gap: 8,
  },
  saleCatChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  saleCatChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  saleCatChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  saleCatChipTextActive: {
    color: '#FBBF24',
  },
  homeEmptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  homeEmptyTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  homeEmptySub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#D97706',
    marginTop: 1,
  },
});

