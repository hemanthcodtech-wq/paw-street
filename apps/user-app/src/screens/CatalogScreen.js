import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Image, TextInput, Modal, ScrollView, RefreshControl } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { PET_CATEGORIES } from '../data/mockData';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { getStoreAvailability } from '../utils/storeHours';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';
import AnimatedAddButton from '../components/AnimatedAddButton';
import AnimatedStickyCartBar from '../components/AnimatedStickyCartBar';
import { checkOtaUpdate } from '../utils/otaCheck';
import { useRoadDistances, formatDistanceLabel } from '../services/geocoding';
import {
  getWarmSnapshot,
  saveWarmCatalog,
  prefetchImageUrls,
  transformProductsPayload,
  getProductDistanceKm,
} from '../utils/mediaPreloader';

const API_URL = 'https://pawsnear.com/api';
const NEARBY_RADIUS_KM = 5;

function getEssentialIcon(catName) {
  const c = String(catName || '').toLowerCase();
  if (c === 'all') return 'apps';
  if (c.includes('food')) return 'restaurant';
  if (c.includes('treat')) return 'nutrition';
  if (c.includes('groom')) return 'cut';
  if (c.includes('toy')) return 'football';
  if (c.includes('bed')) return 'bed';
  if (c.includes('med')) return 'medkit';
  if (c.includes('accessor')) return 'bag-handle';
  return 'pricetag';
}

function getPetTypeIcon(idOrName) {
  const s = String(idOrName || '').toLowerCase();
  if (s.includes('all')) return 'paw';
  if (s.includes('dog')) return 'paw';
  if (s.includes('cat')) return 'heart';
  if (s.includes('bird')) return 'paper-plane';
  if (s.includes('fish')) return 'water';
  return 'happy';
}

export default function CatalogScreen({ navigation, route }) {
  const { selectedLocation } = useAuth();
  const { cartItems, addToCart, updateQuantity, totalItemCount, subtotal, lastAddedAt } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const [shopTab, setShopTab] = useState(() => {
    const cf = String(route?.params?.categoryFilter || '').toLowerCase();
    return cf.includes('pets for sale') || cf.includes('pet-sale') ? 'pets' : 'essentials';
  });
  const [selectedPet, setSelectedPet] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState(() => {
    const cf = String(route?.params?.categoryFilter || '');
    if (!cf || cf.toLowerCase().includes('pets for sale') || cf.toLowerCase().includes('pet-sale')) return 'All';
    return cf;
  });
  const [sortBy, setSortBy] = useState(() => {
    const sb = route?.params?.sortBy;
    return sb === 'price_asc' || sb === 'price_desc' ? sb : 'popular';
  }); // 'popular' | 'price_asc' | 'price_desc'
  const [sortModalVisible, setSortModalVisible] = useState(false);
  const [nearbyOnly, setNearbyOnly] = useState(() =>
    route?.params?.nearbyOnly === undefined ? false : Boolean(route?.params?.nearbyOnly)
  );
  const [searchQuery, setSearchQuery] = useState(() => String(route?.params?.searchQuery || ''));
  const [petCategories, setPetCategories] = useState(PET_CATEGORIES);
  const [categories, setCategories] = useState(['All', 'Food', 'Medicine', 'Treats', 'Toys', 'Beds', 'Accessories']);
  const [liveProducts, setLiveProducts] = useState(() => getWarmSnapshot().catalog || []);
  useRoadDistances(selectedLocation, liveProducts);
  const [refreshing, setRefreshing] = useState(false);
  const mountedRef = useRef(true);
  const [variantProduct, setVariantProduct] = useState(null);
  const [selectedStore, setSelectedStore] = useState(() =>
    route?.params?.storeId
      ? { id: String(route.params.storeId), name: route?.params?.storeName || 'Store' }
      : null
  );

  useEffect(() => {
    const sid = route?.params?.storeId;
    const sname = route?.params?.storeName;
    const cf = route?.params?.categoryFilter;
    const sq = route?.params?.searchQuery;
    const sb = route?.params?.sortBy;
    const nb = route?.params?.nearbyOnly;

    if (sb === 'price_asc' || sb === 'price_desc' || sb === 'popular') {
      setSortBy(sb);
    }
    if (nb !== undefined) {
      setNearbyOnly(Boolean(nb));
    }

    if (sq !== undefined) {
      setSearchQuery(String(sq || ''));
      if (!sid && !cf) {
        setSelectedStore(null);
        setShopTab('essentials');
        setSelectedCategory('All');
      }
    }

    if (sid) {
      setSelectedStore({ id: String(sid), name: sname || 'Store' });
      setShopTab('essentials');
      setSelectedCategory(cf || 'All');
      return;
    }

    if (cf) {
      setSelectedStore(null);
      const lower = String(cf).toLowerCase();
      if (lower.includes('pets for sale') || lower.includes('pet-sale')) {
        setShopTab('pets');
        setSelectedPet(route?.params?.petTypeFilter || 'all');
      } else {
        setShopTab('essentials');
        setSelectedCategory(cf);
      }
    }
  }, [route?.params?.categoryFilter, route?.params?.petTypeFilter, route?.params?.storeId, route?.params?.storeName, route?.params?.searchQuery, route?.params?.sortBy, route?.params?.nearbyOnly, route?.params?.navTs]);

  useEffect(() => {
    AsyncStorage.getItem('paw_catalog_cache')
      .then((c) => {
        if (c) {
          const parsed = JSON.parse(c);
          if (Array.isArray(parsed) && parsed.length > 0) setLiveProducts(parsed);
        }
      })
      .catch(() => { });
  }, []);

  const handleQuickAdd = (item) => {
    if (Array.isArray(item?.variants) && item.variants.length > 0) {
      setVariantProduct(item);
      return;
    }
    addToCart(item);
  };

  const handleSelectVariant = (v) => {
    if (!variantProduct) return;
    addToCart({
      ...variantProduct,
      id: `${variantProduct.id}__${v.label}`,
      name: `${variantProduct.name} (${v.label})`,
      price: Number(v.price),
      mrp: Number(v.mrp) || Number(v.price),
      weight: v.label,
    });
    setVariantProduct(null);
  };

  const loadCatalogData = useCallback(() => {
    const bust = Date.now();
    const catsReq = fetch(`${API_URL}/platform/app-categories`, { headers: { 'Cache-Control': 'no-cache' } })
      .then((res) => res.json())
      .then((data) => {
        if (!mountedRef.current || !data?.success) return;
        if (Array.isArray(data.petCategories) && data.petCategories.length > 0) {
          const hasAll = data.petCategories.some((p) => String(p.id).toLowerCase() === 'all');
          setPetCategories(
            hasAll ? data.petCategories : [{ id: 'all', name: 'All Pets', icon: 'paw' }, ...data.petCategories]
          );
        }
        if (Array.isArray(data.productCategories) && data.productCategories.length > 0) {
          const clean = data.productCategories.filter((c) => {
            const lc = String(c || '').trim().toLowerCase();
            return c && lc !== 'all' && lc !== 'grooming' && !lc.includes('pets for sale');
          });
          if (!clean.some((c) => String(c).toLowerCase().includes('accessor'))) {
            clean.push('Accessories');
          }
          const nextCats = ['All', ...clean];
          setCategories(nextCats);
          setSelectedCategory((prev) => {
            const match = nextCats.find((c) => c.toLowerCase() === String(prev || '').toLowerCase());
            return match || (String(prev || '').toLowerCase().includes('accessor') ? 'Accessories' : 'All');
          });
        }
      })
      .catch(() => { });

    const prodsReq = fetch(`${API_URL}/products`, { headers: { 'Cache-Control': 'no-cache' } })
      .then((res) => res.json())
      .then((data) => {
        if (!mountedRef.current) return;
        const { retail } = transformProductsPayload(data);
        setLiveProducts(retail);
        saveWarmCatalog(retail);
        prefetchImageUrls(retail.slice(0, 40).map((p) => p.image));
      })
      .catch(() => { });

    return Promise.all([catsReq, prodsReq]);
  }, []);

  const handleCatalogPullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadCatalogData();
      checkOtaUpdate({ reloadImmediately: true });
    } finally {
      setRefreshing(false);
    }
  }, [loadCatalogData]);

  useEffect(() => {
    mountedRef.current = true;
    loadCatalogData();
    const unsubFocus = navigation?.addListener?.('focus', loadCatalogData);
    return () => {
      mountedRef.current = false;
      if (typeof unsubFocus === 'function') unsubFocus();
    };
  }, [navigation, loadCatalogData]);

  const normalizePet = (val) => {
    const s = String(val || 'all').toLowerCase().trim();
    if (s === 'all' || s === 'all pets') return 'all';
    if (s.startsWith('dog') || s.startsWith('pupp')) return 'dog';
    if (s.startsWith('cat') || s.startsWith('kitt')) return 'cat';
    if (s.startsWith('bird')) return 'bird';
    if (s.startsWith('fish')) return 'fish';
    if (s.startsWith('rabbit') || s.startsWith('small')) return 'small';
    return s;
  };

  const isPetSaleItem = (p) => {
    const c = String(p?.category || '').toLowerCase();
    return c.includes('pets for sale') || c.includes('pet-sale');
  };

  const filtered = liveProducts
    .map((p) => ({
      ...p,
      _distanceKm: getProductDistanceKm(p, selectedLocation),
    }))
    .filter((p) => {
      if (selectedStore?.id) {
        const pVendorId = String(p.vendorId || p.vendor?._id || p.vendor || '');
        const matchId = pVendorId && pVendorId === String(selectedStore.id);
        const matchName =
          selectedStore.name &&
          String(p.storeName || '').trim().toLowerCase() === String(selectedStore.name).trim().toLowerCase();
        if (!matchId && !matchName) return false;
      }

      const petItem = isPetSaleItem(p);
      if (shopTab === 'pets' && !petItem) return false;
      if (shopTab === 'essentials' && petItem) return false;

      if (shopTab === 'pets') {
        const selPet = normalizePet(selectedPet);
        const prodPet = normalizePet(p.petType);
        const matchPet = selPet === 'all' || prodPet === selPet || prodPet === 'all';
        if (!matchPet) return false;
      } else {
        const prodCat = String(p.category || '').toLowerCase();
        const selCat = String(selectedCategory || 'All').toLowerCase();
        const matchCat =
          selCat === 'all' ||
          prodCat === selCat ||
          (selCat !== 'all' && prodCat.includes(selCat)) ||
          (selCat.includes('food') && prodCat.includes('food')) ||
          (selCat === 'accessories' && prodCat.includes('accessor'));
        if (!matchCat) return false;
      }

      if (nearbyOnly) {
        if (!Number.isFinite(p._distanceKm) || p._distanceKm > NEARBY_RADIUS_KM) return false;
      }

      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.brand || '').toLowerCase().includes(q) ||
        String(p.breed || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (sortBy === 'price_asc') return Number(a.price || 0) - Number(b.price || 0);
      if (sortBy === 'price_desc') return Number(b.price || 0) - Number(a.price || 0);
      const aDist = Number.isFinite(a._distanceKm) ? a._distanceKm : Number.POSITIVE_INFINITY;
      const bDist = Number.isFinite(b._distanceKm) ? b._distanceKm : Number.POSITIVE_INFINITY;
      if (aDist !== bDist) return aDist - bDist;
      return 0;
    });

  const sortLabel =
    sortBy === 'price_asc'
      ? 'Low-High'
      : sortBy === 'price_desc'
      ? 'High-Low'
      : 'Sort';
  const activePetObj = petCategories.find((p) => p.id === selectedPet);
  const rightHeading =
    shopTab === 'pets'
      ? activePetObj?.name || 'All Pets'
      : selectedCategory === 'All'
        ? 'All Essentials'
        : `${selectedCategory} Products`;

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      <View style={styles.container}>
        {/* Brand Yellow Gradient Header Band (stops cleanly above Pet Essentials / Pets for Sale tabs) */}
        <HeaderGradient style={styles.yellowHeaderBand}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Pet Store & Supplies</Text>
            <TouchableOpacity
              style={styles.cartIconWrapper}
              onPress={() => navigation.navigate('MainTabs', { screen: 'CartTab' })}
            >
              <Ionicons name="bag-handle-outline" size={20} color={colors.headerText} />
              {totalItemCount > 0 && (
                <View style={{
                  position: 'absolute',
                  top: -4,
                  right: -4,
                  minWidth: 17,
                  height: 17,
                  borderRadius: 9,
                  paddingHorizontal: 4,
                  backgroundColor: '#EF4444',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '900' }}>
                    {totalItemCount > 99 ? '99+' : totalItemCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* Search Input */}
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={18} color={colors.textSecondary} />
            <TextInput
              style={styles.searchInput}
              placeholder={shopTab === 'pets' ? 'Search pets, breeds...' : 'Search food, treats, meds, toys...'}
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
        </HeaderGradient>

        {/* Active Store Filter Banner (when navigated from Stores page) */}
        {!!selectedStore && (
          <View
            style={{
              marginHorizontal: 16,
              marginBottom: 8,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 12,
              backgroundColor: '#FFFBEB',
              borderWidth: 1,
              borderColor: '#FDE68A',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons name="storefront" size={14} color="#D97706" />
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#92400E', flex: 1 }} numberOfLines={1}>
                {selectedStore.name} Products
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setSelectedStore(null)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: '#FEF3C7',
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 8,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#92400E' }}>Show All</Text>
              <Ionicons name="close" size={12} color="#92400E" />
            </TouchableOpacity>
          </View>
        )}

        {/* Top 2 Main Mode Tabs: Pet Essentials | Pets for Sale */}
        <View style={styles.mainTabsRow}>
          <TouchableOpacity
            style={[styles.mainTabBtn, shopTab === 'essentials' && styles.mainTabBtnActive]}
            activeOpacity={0.85}
            onPress={() => setShopTab('essentials')}
          >
            <Ionicons
              name="bag-handle"
              size={16}
              color={shopTab === 'essentials' ? '#0F172A' : '#64748B'}
            />
            <Text style={[styles.mainTabText, shopTab === 'essentials' && styles.mainTabTextActive]}>
              Pet Essentials
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.mainTabBtn, shopTab === 'pets' && styles.mainTabBtnActive]}
            activeOpacity={0.85}
            onPress={() => setShopTab('pets')}
          >
            <Ionicons
              name="paw"
              size={16}
              color={shopTab === 'pets' ? '#0F172A' : '#64748B'}
            />
            <Text style={[styles.mainTabText, shopTab === 'pets' && styles.mainTabTextActive]}>
              Pets for Sale
            </Text>
          </TouchableOpacity>
        </View>

        {/* Split Layout: Left Vertical Categories Sidebar + Right 2-Column Product Grid (Option 2) */}
        <View style={styles.splitBody}>
          {/* Left Vertical Categories Sidebar */}
          <View style={styles.leftSidebar}>
            <View style={styles.sidebarHeaderBox}>
              <Ionicons name="grid" size={16} color="#FFFFFF" />
              <Text style={styles.sidebarHeaderText}>Categories</Text>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 110 }}>
              {shopTab === 'essentials'
                ? categories.map((cat) => {
                  const active = selectedCategory.toLowerCase() === cat.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={cat}
                      activeOpacity={0.8}
                      onPress={() => setSelectedCategory(cat)}
                      style={[styles.sidebarItem, active && styles.sidebarItemActive]}
                    >
                      {active && <View style={styles.sidebarActiveBar} />}
                      <View style={[styles.sidebarIconCircle, active && styles.sidebarIconCircleActive]}>
                        <Ionicons
                          name={getEssentialIcon(cat)}
                          size={16}
                          color={active ? colors.primaryDark : '#64748B'}
                        />
                      </View>
                      <Text
                        numberOfLines={2}
                        style={[styles.sidebarLabel, active && styles.sidebarLabelActive]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })
                : petCategories.map((petCat) => {
                  const active = selectedPet === petCat.id;
                  return (
                    <TouchableOpacity
                      key={petCat.id}
                      activeOpacity={0.8}
                      onPress={() => setSelectedPet(petCat.id)}
                      style={[styles.sidebarItem, active && styles.sidebarItemActive]}
                    >
                      {active && <View style={styles.sidebarActiveBar} />}
                      <View style={[styles.sidebarIconCircle, active && styles.sidebarIconCircleActive]}>
                        <Ionicons
                          name={getPetTypeIcon(petCat.id || petCat.name)}
                          size={16}
                          color={active ? colors.primaryDark : '#64748B'}
                        />
                      </View>
                      <Text
                        numberOfLines={2}
                        style={[styles.sidebarLabel, active && styles.sidebarLabelActive]}
                      >
                        {petCat.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
            </ScrollView>
          </View>

          {/* Right Product Grid Area (2 Products per Row) */}
          <View style={styles.rightContent}>
            <View style={styles.rightHeaderRow}>
              <View style={{ flex: 1, minWidth: 0, paddingRight: 6 }}>
                <Text style={styles.rightTitle} numberOfLines={1}>{rightHeading}</Text>
                <Text style={styles.rightSub} numberOfLines={1}>
                  {filtered.length} {filtered.length === 1 ? 'listing' : 'listings'}{nearbyOnly ? ` • within ${NEARBY_RADIUS_KM} km` : ''}
                </Text>
              </View>
              <View style={styles.rightControlsRow}>
                <TouchableOpacity
                  style={[styles.nearbyPill, nearbyOnly && styles.nearbyPillActive]}
                  onPress={() => setNearbyOnly((prev) => !prev)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={nearbyOnly ? 'location' : 'location-outline'}
                    size={12}
                    color={nearbyOnly ? '#0F172A' : '#475569'}
                  />
                  <Text
                    numberOfLines={1}
                    style={[styles.nearbyPillText, nearbyOnly && { color: '#0F172A' }]}
                  >
                    Nearby
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.sortPill, sortBy !== 'popular' && styles.sortPillActive]}
                  onPress={() => setSortModalVisible(true)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="swap-vertical" size={12} color="#0F172A" />
                  <Text numberOfLines={1} style={styles.sortPillText}>{sortLabel}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {filtered.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name={shopTab === 'pets' ? 'paw-outline' : 'cube-outline'} size={38} color="#CBD5E1" />
                <Text style={styles.emptyTitle}>
                  {nearbyOnly
                    ? `No nearby ${shopTab === 'pets' ? 'pets' : 'products'} within ${NEARBY_RADIUS_KM} km`
                    : shopTab === 'pets'
                    ? 'No pets listed here yet'
                    : 'No products available yet'}
                </Text>
                <Text style={styles.emptySub}>
                  {nearbyOnly
                    ? 'Tap Nearby to switch to All listings sorted by distance.'
                    : shopTab === 'pets'
                    ? 'Switch pet type on the left or check back soon.'
                    : 'Try selecting another category on the left sidebar.'}
                </Text>
              </View>
            ) : (
              <FlatList
                data={filtered}
                keyExtractor={(item) => item.id}
                numColumns={2}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.listContent}
                columnWrapperStyle={styles.columnWrapper}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={handleCatalogPullRefresh}
                    colors={[colors.primaryDark]}
                    tintColor={colors.primaryDark}
                  />
                }
                renderItem={({ item }) => {
                  const discountPct =
                    item.mrp && Number(item.mrp) > Number(item.price)
                      ? Math.round(((Number(item.mrp) - Number(item.price)) / Number(item.mrp)) * 100)
                      : 0;
                  const storeAvail = getStoreAvailability(item);
                  const isStoreClosed = !storeAvail.isOpen;
                  return (
                  <TouchableOpacity
                    style={[styles.card, isStoreClosed && { opacity: 0.72, borderColor: '#FECACA' }]}
                    activeOpacity={isStoreClosed ? 1 : 0.85}
                    disabled={isStoreClosed}
                    onPress={() => navigation.navigate('ProductDetail', { product: item })}
                  >
                    <View style={[styles.cardImgBox, isStoreClosed && { backgroundColor: '#FEF2F2' }]}>
                      {discountPct > 0 && !isStoreClosed && (
                        <View style={styles.cardOfferBadge}>
                          <Text style={styles.cardOfferBadgeText}>{discountPct}% OFF</Text>
                        </View>
                      )}
                      {isStoreClosed && (
                        <View
                          style={{
                            position: 'absolute',
                            top: 6,
                            left: 6,
                            backgroundColor: '#DC2626',
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 6,
                            zIndex: 5,
                          }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 8.5, fontWeight: '900' }} numberOfLines={1}>
                            CLOSED
                          </Text>
                        </View>
                      )}
                      {Number.isFinite(item._distanceKm) && item._distanceKm < 200 && (
                        <View style={styles.cardDistPill}>
                          <Text style={styles.cardDistText} numberOfLines={1}>
                            {formatDistanceLabel(item._distanceKm)}
                          </Text>
                        </View>
                      )}
                      <TouchableOpacity
                        style={{
                          position: 'absolute',
                          bottom: 6,
                          right: 6,
                          width: 28,
                          height: 28,
                          borderRadius: 14,
                          backgroundColor: 'rgba(255,255,255,0.95)',
                          alignItems: 'center',
                          justifyContent: 'center',
                          zIndex: 4,
                          shadowColor: '#000',
                          shadowOffset: { width: 0, height: 1 },
                          shadowOpacity: 0.14,
                          shadowRadius: 2,
                          elevation: 2,
                        }}
                        onPress={(e) => {
                          e?.stopPropagation?.();
                          toggleWishlist(item);
                        }}
                        hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                        activeOpacity={0.75}
                      >
                        <Ionicons
                          name={isWishlisted(item.id) ? 'heart' : 'heart-outline'}
                          size={16}
                          color={isWishlisted(item.id) ? '#F43F5E' : '#475569'}
                        />
                      </TouchableOpacity>
                      {item.image ? (
                        <Image source={{ uri: item.image }} style={styles.cardImg} fadeDuration={0} />
                      ) : (
                        <Ionicons name="paw-outline" size={28} color="#CBD5E1" />
                      )}
                    </View>
                    <Text style={styles.cardBrand} numberOfLines={1}>
                      {shopTab === 'pets' ? (item.breed || item.petType || item.brand) : item.brand}
                    </Text>
                    <Text style={styles.cardName} numberOfLines={2}>{item.name}</Text>
                    <View style={styles.ratingBox}>
                      <Ionicons name="star" size={11} color={colors.star} />
                      <Text style={styles.ratingVal}>{item.rating || '4.8'}</Text>
                      {!!(shopTab === 'pets' ? item.age : item.weight) && (
                        <Text style={styles.weightVal} numberOfLines={1}>
                          • {shopTab === 'pets' ? `Age: ${item.age}` : item.weight}
                        </Text>
                      )}
                    </View>
                    <View style={styles.priceLine}>
                      <Text style={styles.cardPrice}>₹{item.price}</Text>
                      {discountPct > 0 ? (
                        <Text style={styles.cardMrp}>₹{item.mrp}</Text>
                      ) : null}
                    </View>
                    {isStoreClosed ? (
                      <View
                        style={[
                          styles.fullAddBtn,
                          {
                            backgroundColor: '#FEE2E2',
                            borderWidth: 1,
                            borderColor: '#FCA5A5',
                            paddingHorizontal: 4,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.fullAddText, { color: '#DC2626', fontSize: 10 }]}
                          numberOfLines={1}
                        >
                          {storeAvail.openText ? `Tomorrow ${storeAvail.openText}` : 'Available Tomorrow'}
                        </Text>
                      </View>
                    ) : (() => {
                      const hasVars = Array.isArray(item.variants) && item.variants.length > 0;
                      const isCardOos = hasVars
                        ? item.variants.every((v) => v.stock !== undefined && Number(v.stock) <= 0)
                        : (item.stock !== undefined && Number(item.stock) <= 0);
                      return isCardOos;
                    })() ? (
                      <View style={[styles.fullAddBtn, { backgroundColor: '#FEE2E2' }]}>
                        <Text style={[styles.fullAddText, { color: '#DC2626' }]}>OUT OF STOCK</Text>
                      </View>
                    ) : shopTab === 'pets' ? (
                      <TouchableOpacity
                        style={styles.fullAddBtn}
                        onPress={() => navigation.navigate('ProductDetail', { product: item })}
                      >
                        <Ionicons name="paw" size={12} color="#FFF" />
                        <Text style={styles.fullAddText}>View Details</Text>
                      </TouchableOpacity>
                    ) : (
                      (() => {
                        const hasVars = Array.isArray(item.variants) && item.variants.length > 0;
                        const matchingCartItems = cartItems.filter(
                          (ci) => ci.id === item.id || String(ci.id).startsWith(`${item.id}__`)
                        );
                        const qtyInCart = matchingCartItems.reduce((s, ci) => s + Number(ci.quantity || 0), 0);
                        const targetCartId = matchingCartItems[0]?.id || item.id;
                        if (qtyInCart > 0 && !hasVars) {
                          return (
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFBEB', borderRadius: 10, borderWidth: 1, borderColor: '#FDE68A', paddingHorizontal: 6, paddingVertical: 4, marginTop: 6 }}>
                              <TouchableOpacity onPress={() => updateQuantity(targetCartId, -1)} style={{ paddingHorizontal: 8, paddingVertical: 2 }}>
                                <Ionicons name="remove" size={14} color="#0F172A" />
                              </TouchableOpacity>
                              <Text style={{ fontSize: 12, fontWeight: '900', color: '#0F172A' }}>{qtyInCart}</Text>
                              <TouchableOpacity onPress={() => handleQuickAdd(item)} style={{ paddingHorizontal: 8, paddingVertical: 2 }}>
                                <Ionicons name="add" size={14} color="#0F172A" />
                              </TouchableOpacity>
                            </View>
                          );
                        }
                        return (
                          <AnimatedAddButton
                            variant="full"
                            label={qtyInCart > 0 ? `Added (${qtyInCart}) +` : 'Add to Cart'}
                            addedLabel="Added ✓"
                            onPress={() => handleQuickAdd(item)}
                          />
                        );
                      })()
                    )}
                  </TouchableOpacity>
                  );
                }}
              />
            )}
          </View>
        </View>

        {/* Variant / Pack Size Picker Modal */}
        <Modal
          visible={!!variantProduct}
          transparent
          animationType="slide"
          onRequestClose={() => setVariantProduct(null)}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setVariantProduct(null)}
          >
            <View style={styles.variantSheet} onStartShouldSetResponder={() => true}>
              <View style={styles.sheetHeader}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.sheetTitle} numberOfLines={1}>
                    {variantProduct?.name}
                  </Text>
                  <Text style={styles.sheetSub}>Select pack size / quantity</Text>
                </View>
                <TouchableOpacity onPress={() => setVariantProduct(null)}>
                  <Ionicons name="close" size={22} color="#64748B" />
                </TouchableOpacity>
              </View>

              {(variantProduct?.variants || []).map((v, idx) => {
                const varOos = v.stock !== undefined && Number(v.stock) <= 0;
                return (
                  <TouchableOpacity
                    key={`${v.label}-${idx}`}
                    style={[styles.variantOptionRow, varOos && { opacity: 0.65 }]}
                    disabled={varOos}
                    onPress={() => handleSelectVariant(v)}
                    activeOpacity={0.8}
                  >
                    <View>
                      <Text style={styles.variantLabel}>{v.label}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                        <Text style={styles.variantPrice}>₹{v.price}</Text>
                        {v.mrp && Number(v.mrp) > Number(v.price) ? (
                          <>
                            <Text style={styles.variantMrp}>₹{v.mrp}</Text>
                            <Text style={styles.cardDiscountPct}>
                              {Math.round(((Number(v.mrp) - Number(v.price)) / Number(v.mrp)) * 100)}% OFF
                            </Text>
                          </>
                        ) : null}
                      </View>
                    </View>
                    <View style={[styles.variantAddPill, varOos && { backgroundColor: '#FEE2E2' }]}>
                      <Text style={[styles.variantAddText, varOos && { color: '#DC2626' }]}>
                        {varOos ? 'OUT OF STOCK' : 'ADD'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </TouchableOpacity>
        </Modal>
        {/* Sort Options Modal (High to Low / Low to High only) */}
        <Modal
          visible={sortModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setSortModalVisible(false)}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setSortModalVisible(false)}
          >
            <View style={styles.variantSheet} onStartShouldSetResponder={() => true}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Sort by Price</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  {sortBy !== 'popular' && (
                    <TouchableOpacity
                      onPress={() => {
                        setSortBy('popular');
                        setSortModalVisible(false);
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '800', color: '#D97706' }}>Clear</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity onPress={() => setSortModalVisible(false)}>
                    <Ionicons name="close" size={22} color="#64748B" />
                  </TouchableOpacity>
                </View>
              </View>

              {[
                { key: 'price_desc', label: 'High to Low', icon: 'arrow-down' },
                { key: 'price_asc', label: 'Low to High', icon: 'arrow-up' },
              ].map((opt) => {
                const active = sortBy === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[
                      styles.sortOptionRow,
                      active && styles.sortOptionRowActive,
                    ]}
                    onPress={() => {
                      setSortBy(opt.key);
                      setSortModalVisible(false);
                    }}
                    activeOpacity={0.8}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Ionicons name={opt.icon} size={16} color={active ? '#0F172A' : '#64748B'} />
                      <Text style={[styles.sortOptionText, active && { color: '#0F172A', fontWeight: '900' }]}>
                        {opt.label}
                      </Text>
                    </View>
                    {active && <Ionicons name="checkmark-circle" size={18} color="#D97706" />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </TouchableOpacity>
        </Modal>

        {/* Animated Pop-Up Checkout Bar when cart has items */}
        <AnimatedStickyCartBar
          totalItemCount={totalItemCount}
          subtotal={subtotal}
          lastAddedAt={lastAddedAt}
          onPressCheckout={() => navigation.navigate('Checkout')}
        />
      </View>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  yellowHeaderBand: {
    paddingBottom: 12,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 8,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: colors.headerText,
  },
  stickyCheckoutBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0F172A',
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginHorizontal: 12,
    marginBottom: 8,
    borderRadius: 14,
    gap: 10,
  },
  stickyCheckoutCount: {
    color: '#FBBF24',
    fontSize: 11,
    fontWeight: '800',
  },
  stickyCheckoutAmt: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
  stickyCheckoutBtn: {
    backgroundColor: '#16A34A',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  stickyCheckoutBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  cartIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    marginHorizontal: 14,
    marginBottom: 0,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  mainTabsRow: {
    flexDirection: 'row',
    marginHorizontal: 14,
    marginBottom: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    padding: 3,
    gap: 4,
  },
  mainTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
  },
  mainTabBtnActive: {
    backgroundColor: '#FFB703',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  mainTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  mainTabTextActive: {
    fontWeight: '900',
    color: '#0F172A',
  },
  splitBody: {
    flex: 1,
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  leftSidebar: {
    width: 86,
    backgroundColor: '#F8FAFC',
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
  },
  sidebarHeaderBox: {
    margin: 6,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: '#023047',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  sidebarHeaderText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  sidebarItem: {
    position: 'relative',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 4,
  },
  sidebarItemActive: {
    backgroundColor: '#FFFBEB',
  },
  sidebarActiveBar: {
    position: 'absolute',
    left: 0,
    top: 8,
    bottom: 8,
    width: 3.5,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: colors.primaryDark,
  },
  sidebarIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sidebarIconCircleActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  sidebarLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
    lineHeight: 13,
  },
  sidebarLabelActive: {
    fontWeight: '900',
    color: '#0F172A',
  },
  rightContent: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  rightHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 8,
  },
  rightTitle: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#0F172A',
  },
  rightSub: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
  },
  rightControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  nearbyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  nearbyPillActive: {
    backgroundColor: '#FFB703',
    borderColor: '#F59E0B',
  },
  nearbyPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#475569',
  },
  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  sortPillActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  sortPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  sortOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    marginTop: 10,
  },
  sortOptionRowActive: {
    backgroundColor: '#FFFBEB',
    borderColor: '#F59E0B',
  },
  sortOptionText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },
  listContent: {
    paddingHorizontal: 8,
    paddingBottom: 110,
  },
  columnWrapper: {
    justifyContent: 'space-between',
  },
  card: {
    width: '48.6%',
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 8,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardImgBox: {
    width: '100%',
    height: 114,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    paddingTop: 24,
    paddingBottom: 6,
    paddingHorizontal: 8,
    marginBottom: 6,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  cardOfferBadge: {
    position: 'absolute',
    top: 5,
    left: 5,
    zIndex: 3,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  cardOfferBadgeText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#047857',
  },
  cardDistPill: {
    position: 'absolute',
    top: 5,
    right: 5,
    zIndex: 3,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  cardDistText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#B45309',
  },
  cardImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  cardBrand: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  cardName: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 2,
    marginBottom: 4,
    minHeight: 28,
    lineHeight: 14,
  },
  ratingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginBottom: 4,
  },
  ratingVal: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  weightVal: {
    fontSize: 9,
    color: colors.textMuted,
    flex: 1,
  },
  priceLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 7,
  },
  cardPrice: {
    fontSize: 13,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  cardMrp: {
    fontSize: 10,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
  },
  fullAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#023047',
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 6,
  },
  fullAddText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#334155',
    marginTop: 10,
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 4,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'flex-end',
  },
  variantSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    paddingBottom: 28,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  sheetSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  variantOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
  },
  variantLabel: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  variantPrice: { fontSize: 14, fontWeight: '900', color: '#D97706' },
  variantMrp: { fontSize: 12, color: '#94A3B8', textDecorationLine: 'line-through' },
  variantAddPill: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  variantAddText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
});

