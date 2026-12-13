import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, TextInput, FlatList, Dimensions, AppState, Animated, Easing } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { PET_CATEGORIES, PRODUCTS, SERVICES, STORES } from '../data/mockData';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import LocationPinModal from '../components/LocationPinModal';
import PetVanModal from '../components/PetVanModal';
import LostPetSOSModal from '../components/LostPetSOSModal';
import PetRelocationModal from '../components/PetRelocationModal';
import { haversineDistanceKm } from '../services/geocoding';

export default function HomeScreen({ navigation }) {
  const {
    user,
    selectedLocation,
    pets,
    hasPinnedLocation,
    isLocationModalOpen,
    openLocationModal,
    closeLocationModal
  } = useAuth();
  const { addToCart } = useCart();
  const [selectedPetCategory, setSelectedPetCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [petCategories, setPetCategories] = useState(PET_CATEGORIES);
  const [banners, setBanners] = useState([]);
  const [liveStores, setLiveStores] = useState([]);
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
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
    fetch(`https://pawsnear.com/api/platform/app-categories?t=${bust}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!data?.success) return;
        if (Array.isArray(data.petCategories) && data.petCategories.length > 0) {
          setPetCategories(data.petCategories);
        }
        if (Array.isArray(data.banners)) {
          setBanners(data.banners);
          data.banners.forEach((b) => {
            if (b?.imageUrl) Image.prefetch(b.imageUrl).catch(() => {});
          });
        }
      })
      .catch(() => {});
    fetch(`https://pawsnear.com/api/stores?t=${bust}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!data?.success) return;
        if (Array.isArray(data.stores) && data.stores.length > 0) {
          setLiveStores(data.stores);
        }
      })
      .catch(() => {});
  }, []);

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

  // Dynamically compute nearby stores sorted by proximity to user's pinned location
  const nearbyStores = liveStores.map(s => {
    const dist = haversineDistanceKm(
      selectedLocation?.lat || 17.4156,
      selectedLocation?.lng || 78.4350,
      s.lat || 17.4156,
      s.lng || 78.4350
    );
    const eta = Math.max(15, Math.round(15 + dist * 3));
    return {
      ...s,
      calculatedDistance: dist,
      dynamicDistance: `${dist} km away`,
      dynamicEta: `${eta}-${eta + 5} min`
    };
  }).sort((a, b) => a.calculatedDistance - b.calculatedDistance);

  const filteredProducts = PRODUCTS.filter(p => {
    const matchCategory = selectedPetCategory === 'all' || p.petType === selectedPetCategory;
    const matchSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCategory && matchSearch;
  });

  return (
    <SafeScreen backgroundColor={colors.background}>
      {/* Fresh Launch / On-Demand Location Pin Popup */}
      <LocationPinModal
        visible={!hasPinnedLocation || isLocationModalOpen}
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

      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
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
            <TouchableOpacity
              activeOpacity={0.92}
              onPress={() => navigation.navigate('CatalogTab')}
              style={{
                width: bannerWidth,
                height: 190,
                borderRadius: 18,
                overflow: 'hidden',
                position: 'relative',
                backgroundColor: currentBanner?.bgColor || '#0F172A',
              }}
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

              <View
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  padding: 16,
                  justifyContent: 'space-between',
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {!!currentBanner?.badge && (
                    <View style={[styles.saleBadge, { marginBottom: 0, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }]}>
                      <Text style={[styles.saleBadgeText, { fontSize: 10, letterSpacing: 0.4 }]}>
                        {currentBanner.badge}
                      </Text>
                    </View>
                  )}
                </View>

                <View>
                  {!!currentBanner?.title && (
                    <Text style={[styles.bannerTitle, { fontSize: 22, lineHeight: 26 }]} numberOfLines={2}>
                      {currentBanner.title}
                    </Text>
                  )}
                  {!!currentBanner?.subtitle && (
                    <Text
                      style={[styles.bannerSubtitle, { color: currentBanner?.imageUrl ? '#F1F5F9' : '#CBD5E1', marginTop: 2 }]}
                      numberOfLines={2}
                    >
                      {currentBanner.subtitle}
                    </Text>
                  )}
                </View>
              </View>
            </TouchableOpacity>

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
              onPress: () => navigation.navigate('ServicesTab', { categoryFilter: 'Veterinary' }),
            },
            {
              key: 'pet-grooming',
              title: 'Pet Grooming',
              icon: 'cut',
              iconBg: '#EDE9FE',
              iconColor: '#7C3AED',
              onPress: () => navigation.navigate('ServicesTab', { categoryFilter: 'Grooming' }),
            },
            {
              key: 'pet-boarding',
              title: 'Pet Boarding',
              icon: 'home',
              iconBg: '#DBEAFE',
              iconColor: '#2563EB',
              onPress: () => navigation.navigate('ServicesTab', { categoryFilter: 'Boarding' }),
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

      {/* Nearby Stores Discovery Section */}
      <View style={styles.nearbySection}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.nearbyHeadingGroup}>
            <View style={styles.nearbyIconBadge}>
              <Ionicons name="location" size={14} color="#FFFFFF" />
            </View>
            <View>
              <Text style={styles.sectionTitle}>Nearby Pet Stores</Text>
              <Text style={styles.nearbySubtitle}>Fast 15-min delivery from local pet shops</Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.nearbyActionBtn}
            onPress={() => navigation.navigate('StoresTab')}
            activeOpacity={0.7}
          >
            <Ionicons name="compass" size={13} color="#D97706" />
            <Text style={styles.nearbyActionBtnText}>All Stores →</Text>
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.nearbyScroll}>
          {nearbyStores.map(store => (
            <TouchableOpacity
              key={store.id}
              style={styles.nearbyStoreCard}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('CatalogTab')}
            >
              <Image source={{ uri: store.image }} style={styles.nearbyStoreImg} />
              <View style={styles.nearbyStoreBody}>
                <View style={styles.nearbyStoreTopRow}>
                  <Text style={styles.nearbyStoreName} numberOfLines={1}>{store.name}</Text>
                  {store.verified && (
                    <Ionicons name="checkmark-circle" size={14} color="#0284C7" />
                  )}
                </View>
                <Text style={styles.nearbyStoreAddress} numberOfLines={1}>{store.address}</Text>

                <View style={styles.nearbyBadgesRow}>
                  <View style={styles.distanceBadge}>
                    <Ionicons name="navigate" size={10} color="#D97706" />
                    <Text style={styles.distanceBadgeText}>{store.dynamicDistance}</Text>
                  </View>
                  <View style={styles.timeBadge}>
                    <Ionicons name="flash" size={10} color="#059669" />
                    <Text style={styles.timeBadgeText}>{store.dynamicEta}</Text>
                  </View>
                </View>

                <View style={styles.nearbyFooterRow}>
                  <Text style={styles.nearbyOpenStatus}>{store.openStatus?.split('•')?.[0] || 'Open Now'}</Text>
                  <Text style={styles.visitStoreLink}>Shop →</Text>
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Featured Products */}
      <View style={styles.productsSection}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Popular Pet Essentials</Text>
          <TouchableOpacity onPress={() => navigation.navigate('CatalogTab')}>
            <Text style={styles.seeAllText}>See All →</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.productGrid}>
          {filteredProducts.map(prod => (
            <TouchableOpacity
              key={prod.id}
              style={styles.productCard}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('ProductDetail', { product: prod })}
            >
              {prod.badge && (
                <View style={styles.productBadge}>
                  <Text style={styles.productBadgeText}>{prod.badge}</Text>
                </View>
              )}
              <Image source={{ uri: prod.image }} style={styles.productImg} />
              <Text style={styles.productBrand}>{prod.brand}</Text>
              <Text style={styles.productName} numberOfLines={2}>{prod.name}</Text>
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={13} color={colors.star} />
                <Text style={styles.ratingText}>{prod.rating}</Text>
                <Text style={styles.weightText}>({prod.weight})</Text>
              </View>
              <View style={styles.priceRow}>
                <View>
                  <Text style={styles.price}>₹{prod.price}</Text>
                  {prod.originalPrice && (
                    <Text style={styles.oldPrice}>₹{prod.originalPrice}</Text>
                  )}
                </View>
                <TouchableOpacity
                  style={styles.addCartBtn}
                  onPress={() => addToCart(prod)}
                >
                  <Text style={styles.addCartText}>+ ADD</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Quick Services */}
      <View style={styles.servicesSection}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Book Pet Care Services</Text>
          <TouchableOpacity onPress={() => navigation.navigate('ServicesTab')}>
            <Text style={styles.seeAllText}>All Services →</Text>
          </TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.servicesScroll}>
          {SERVICES.map(srv => (
            <TouchableOpacity
              key={srv.id}
              style={styles.serviceCard}
              onPress={() => navigation.navigate('ServicesTab')}
            >
              <Image source={{ uri: srv.image }} style={styles.serviceImg} />
              <View style={styles.serviceContent}>
                <Text style={styles.serviceTitle}>{srv.title}</Text>
                <Text style={styles.serviceDuration}>⏱ {srv.duration}</Text>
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
    resizeMode: 'cover',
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

