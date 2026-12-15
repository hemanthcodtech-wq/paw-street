import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, TextInput, FlatList, Dimensions, AppState, Animated, Easing, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { PET_CATEGORIES } from '../data/mockData';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import LocationPinModal from '../components/LocationPinModal';
import PetVanModal from '../components/PetVanModal';
import LostPetSOSModal from '../components/LostPetSOSModal';
import PetRelocationModal from '../components/PetRelocationModal';
import { checkOtaUpdate } from '../utils/otaCheck';

export default function HomeScreen({ navigation }) {
  const {
    user,
    selectedLocation,
    pets,
    hasPinnedLocation,
    isLocationModalOpen,
    openLocationModal,
    closeLocationModal,
    loading: authLoading
  } = useAuth();
  const { addToCart } = useCart();
  const [selectedPetCategory, setSelectedPetCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [petCategories, setPetCategories] = useState(PET_CATEGORIES);
  const [productCategories, setProductCategories] = useState(['Food', 'Treats', 'Grooming', 'Toys', 'Beds', 'Medicine', 'Accessories']);
  const [banners, setBanners] = useState([]);
  const [liveProducts, setLiveProducts] = useState([]);
  const [liveServices, setLiveServices] = useState([]);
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
    const bust = Date.now();
    const catsReq = fetch(`https://pawsnear.com/api/platform/app-categories?t=${bust}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!data?.success) return;
        if (Array.isArray(data.petCategories) && data.petCategories.length > 0) {
          setPetCategories(data.petCategories);
        }
        if (Array.isArray(data.productCategories) && data.productCategories.length > 0) {
          const cleanProdCats = data.productCategories.filter((c) => {
            const lc = String(c || '').trim().toLowerCase();
            return c && lc !== 'all' && !lc.includes('pets for sale');
          });
          if (!cleanProdCats.some((c) => String(c).toLowerCase().includes('accessor'))) {
            cleanProdCats.push('Accessories');
          }
          setProductCategories(cleanProdCats);
        }
        if (Array.isArray(data.banners)) {
          setBanners(data.banners);
          data.banners.forEach((b) => {
            if (b?.imageUrl) Image.prefetch(b.imageUrl).catch(() => {});
          });
        }
      })
      .catch(() => {});
    const prodsReq = fetch(`https://pawsnear.com/api/products?t=${bust}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data?.products) ? data.products : Array.isArray(data) ? data : [];
        const retail = [];
        const services = [];
        list.forEach((p) => {
          const isSvc = p.type === 'service' || (p.category || '').toLowerCase().includes('service');
          if (isSvc) {
            services.push({
              ...p,
              id: p._id || p.id,
              title: p.title || p.name || 'Pet Service',
              category: p.serviceCategory || (p.category || '').replace(/^Service\s*-\s*/i, '') || 'Care Service',
              provider: p.vendorName || p.vendor?.storeName || 'Verified Pet Center',
              vendorId: p.vendor?._id || p.vendor || p.vendorId || '',
              price: p.price || 0,
              image: p.image || p.primaryImage || (Array.isArray(p.images) && p.images[0]) || '',
              consultationContact: p.consultationContact || null,
              availableSlots: Array.isArray(p.availableSlots) ? p.availableSlots : [],
              boardingConfig: p.boardingConfig || null,
              serviceLocation: p.serviceLocation || null,
              vendorLocation: p.vendor?.location || null,
            });
          } else {
            const hasVars = Array.isArray(p.variants) && p.variants.length > 0;
            const minVar = hasVars
              ? p.variants.reduce(
                  (min, v) => (Number(v.price) > 0 && (!(Number(min.price) > 0) || Number(v.price) < Number(min.price)) ? v : min),
                  p.variants[0]
                )
              : null;
            const resolvedPrice = minVar ? (Number(minVar.price) || 0) : (p.price || 0);
            const resolvedMrp = minVar ? (Number(minVar.mrp) || resolvedPrice) : (p.mrp || resolvedPrice);
            retail.push({
              ...p,
              id: p._id || p.id,
              name: p.name || p.title || 'Pet Product',
              image: p.image || p.primaryImage || (Array.isArray(p.images) && p.images[0]) || '',
              brand: p.brand || p.vendorName || 'PAW NEAR',
              petType: (p.petType || 'all').toLowerCase(),
              category: p.category || 'Food',
              weight: p.weight || p.packSize || '',
              price: resolvedPrice,
              mrp: resolvedMrp,
              originalPrice: resolvedMrp > resolvedPrice ? resolvedMrp : null,
            });
          }
        });
        setLiveProducts(retail);
        setLiveServices(services);
      })
      .catch(() => {});
    return Promise.all([catsReq, prodsReq]);
  }, []);

  const handleHomePullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshHomeData();
      checkOtaUpdate();
    } finally {
      setRefreshing(false);
    }
  }, [refreshHomeData]);

  useEffect(() => {
    refreshHomeData();
    const unsubFocus = navigation?.addListener?.('focus', refreshHomeData);
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshHomeData();
    });
    const pollTimer = setInterval(refreshHomeData, 10000);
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

  const petsForSaleList = filteredProducts.filter((p) => {
    const c = String(p.category || '').toLowerCase();
    return c.includes('pets for sale') || c.includes('pet-sale');
  });
  const petSaleRows = [
    petsForSaleList.slice(0, 5),
    petsForSaleList.slice(5, 10),
  ].filter((row) => row.length > 0);

  const essentialCategoryRows = ESSENTIAL_CATEGORIES.map((catName) => {
    const items = filteredProducts.filter((p) => {
      const c = String(p.category || '').toLowerCase();
      if (c.includes('pets for sale') || c.includes('pet-sale')) return false;
      return c.includes(catName.toLowerCase()) || (catName === 'Accessories' && c.includes('accessor'));
    });
    return { catName, items };
  }).filter((row) => row.items.length > 0);

  return (
    <SafeScreen backgroundColor={colors.background}>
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

      <ScrollView
        style={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleHomePullRefresh}
            colors={[colors.primaryDark]}
            tintColor={colors.primaryDark}
          />
        }
      >
      {/* Top Address & Location Header */}
      <View style={styles.topHeader}>
        <TouchableOpacity
          style={styles.locationWrapper}
          onPress={openLocationModal}
          activeOpacity={0.8}
        >
          <Ionicons name="location" size={22} color={colors.primaryDark} />
          <View style={styles.locationTextGroup}>
            <View style={styles.locationRow}>
              <Text style={styles.locationTitle} numberOfLines={1}>
                {selectedLocation?.area || 'Select Location'}
              </Text>
              <Ionicons name="chevron-down" size={14} color={colors.textPrimary} />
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
          <Ionicons name="sparkles" size={18} color="#FFF" />
          <Text style={styles.aiChatButtonText}>PawBot</Text>
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchBarContainer}>
        <Ionicons name="search" size={20} color={colors.textSecondary} style={{ marginRight: 8 }} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search food, treats, toys, meds..."
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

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

      {/* Popular Pet Essentials (Category horizontal rows: up to 10 items + View More -> Shop) */}
      {essentialCategoryRows.length > 0 && (
        <View style={[styles.productsSection, { marginTop: 18 }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Popular Pet Essentials</Text>
            <TouchableOpacity onPress={() => navigation.navigate('CatalogTab', { categoryFilter: 'All' })}>
              <Text style={styles.seeAllText}>See All →</Text>
            </TouchableOpacity>
          </View>

          {essentialCategoryRows.map(({ catName, items }) => (
            <View key={catName} style={{ marginTop: 14 }}>
              <View style={[styles.sectionHeaderRow, { marginBottom: 8 }]}>
                <TouchableOpacity onPress={() => navigation.navigate('CatalogTab', { categoryFilter: catName, navTs: Date.now() })}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: '#0F172A' }}>{catName}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => navigation.navigate('CatalogTab', { categoryFilter: catName, navTs: Date.now() })}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: colors.primaryDark }}>View More →</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 10, paddingRight: 16 }}
              >
                {items.slice(0, 10).map((prod) => (
                  <TouchableOpacity
                    key={prod.id}
                    style={[styles.productCard, { width: 152, marginBottom: 0 }]}
                    activeOpacity={0.85}
                    onPress={() => navigation.navigate('ProductDetail', { product: prod })}
                  >
                    {prod.image ? (
                      <Image source={{ uri: prod.image }} style={styles.productImg} />
                    ) : (
                      <View style={[styles.productImg, { backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' }]}>
                        <Ionicons name="cube-outline" size={28} color="#CBD5E1" />
                      </View>
                    )}
                    <Text style={styles.productBrand} numberOfLines={1}>{prod.brand}</Text>
                    <Text style={styles.productName} numberOfLines={2}>{prod.name}</Text>
                    {!!prod.weight && (
                      <Text style={[styles.weightText, { marginTop: 2 }]} numberOfLines={1}>{prod.weight}</Text>
                    )}
                    <View style={[styles.priceRow, { marginTop: 6 }]}>
                      <View>
                        <Text style={styles.price}>₹{prod.price}</Text>
                        {!!prod.originalPrice && (
                          <Text style={styles.oldPrice}>₹{prod.originalPrice}</Text>
                        )}
                      </View>
                      <TouchableOpacity
                        style={styles.addCartBtn}
                        onPress={() => {
                          if (Array.isArray(prod.variants) && prod.variants.length > 0) {
                            navigation.navigate('ProductDetail', { product: prod });
                            return;
                          }
                          addToCart(prod);
                        }}
                      >
                        <Text style={styles.addCartText}>+ ADD</Text>
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                ))}

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('CatalogTab', { categoryFilter: catName, navTs: Date.now() })}
                  style={{
                    width: 118,
                    backgroundColor: '#FFFBEB',
                    borderRadius: 16,
                    borderWidth: 1.5,
                    borderColor: '#FDE68A',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 12,
                    gap: 8,
                  }}
                >
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 21,
                      backgroundColor: '#FFB703',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="arrow-forward" size={20} color="#0F172A" />
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A', textAlign: 'center' }}>
                    View More
                  </Text>
                  <Text style={{ fontSize: 10, fontWeight: '700', color: '#B45309', textAlign: 'center' }}>
                    All {catName}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          ))}
        </View>
      )}

      {/* Pets for Sale (2 horizontal scrollable rows of up to 5 pets each + View More -> Shop) */}
      {petSaleRows.length > 0 && (
        <View style={[styles.productsSection, { marginTop: 18 }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>🐾 Pets for Sale</Text>
            <TouchableOpacity onPress={() => navigation.navigate('CatalogTab', { categoryFilter: 'Pets for Sale' })}>
              <Text style={styles.seeAllText}>View More →</Text>
            </TouchableOpacity>
          </View>

          {petSaleRows.map((rowItems, rowIdx) => (
            <ScrollView
              key={`pet-sale-row-${rowIdx}`}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 10, paddingRight: 16, marginTop: rowIdx === 0 ? 10 : 12 }}
            >
              {rowItems.map((petItem) => (
                <TouchableOpacity
                  key={petItem.id}
                  style={[styles.productCard, { width: 158, marginBottom: 0 }]}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('ProductDetail', { product: petItem })}
                >
                  {petItem.image ? (
                    <Image source={{ uri: petItem.image }} style={styles.productImg} />
                  ) : (
                    <View style={[styles.productImg, { backgroundColor: '#FFFBEB', alignItems: 'center', justifyContent: 'center' }]}>
                      <Ionicons name="paw" size={28} color="#F59E0B" />
                    </View>
                  )}
                  <Text style={styles.productBrand} numberOfLines={1}>
                    {petItem.breed || petItem.brand || 'Verified Pet'}
                  </Text>
                  <Text style={styles.productName} numberOfLines={2}>{petItem.name}</Text>
                  {!!(petItem.age || petItem.petType) && (
                    <Text style={[styles.weightText, { marginTop: 2 }]} numberOfLines={1}>
                      {[petItem.petType && petItem.petType !== 'all' ? petItem.petType.toUpperCase() : '', petItem.age ? `Age: ${petItem.age}` : '']
                        .filter(Boolean)
                        .join(' • ')}
                    </Text>
                  )}
                  <View style={[styles.priceRow, { marginTop: 6 }]}>
                    <View>
                      <Text style={styles.price}>₹{petItem.price}</Text>
                      {!!petItem.originalPrice && (
                        <Text style={styles.oldPrice}>₹{petItem.originalPrice}</Text>
                      )}
                    </View>
                    <TouchableOpacity
                      style={styles.addCartBtn}
                      onPress={() => navigation.navigate('ProductDetail', { product: petItem })}
                    >
                      <Text style={styles.addCartText}>VIEW</Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              ))}

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => navigation.navigate('CatalogTab', { categoryFilter: 'Pets for Sale' })}
                style={{
                  width: 118,
                  backgroundColor: '#FFFBEB',
                  borderRadius: 16,
                  borderWidth: 1.5,
                  borderColor: '#FDE68A',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 12,
                  gap: 8,
                }}
              >
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 21,
                    backgroundColor: '#FFB703',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="arrow-forward" size={20} color="#0F172A" />
                </View>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A', textAlign: 'center' }}>
                  View More
                </Text>
                <Text style={{ fontSize: 10, fontWeight: '700', color: '#B45309', textAlign: 'center' }}>
                  All Pets
                </Text>
              </TouchableOpacity>
            </ScrollView>
          ))}
        </View>
      )}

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
            {liveServices.slice(0, 6).map(srv => (
              <TouchableOpacity
                key={srv.id}
                style={styles.serviceCard}
                onPress={() => navigation.navigate('ServiceDetail', { service: srv })}
              >
                {srv.image ? (
                  <Image source={{ uri: srv.image }} style={styles.serviceImg} />
                ) : (
                  <View style={[styles.serviceImg, { backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' }]}>
                    <Ionicons name="paw-outline" size={26} color="#CBD5E1" />
                  </View>
                )}
                <View style={styles.serviceContent}>
                  <Text style={styles.serviceTitle} numberOfLines={1}>{srv.title}</Text>
                  <Text style={styles.serviceDuration} numberOfLines={1}>{srv.provider}</Text>
                  <View style={styles.serviceBottom}>
                    <Text style={styles.servicePrice}>From ₹{srv.price}</Text>
                    <View style={styles.bookBadge}>
                      <Text style={styles.bookBadgeText}>Book</Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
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
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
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
    fontWeight: '800',
    color: colors.textPrimary,
  },
  locationSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  aiChatButton: {
    backgroundColor: colors.secondary,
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
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: colors.textPrimary,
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
});

