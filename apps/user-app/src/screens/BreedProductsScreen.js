import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';
import AnimatedAddButton from '../components/AnimatedAddButton';
import AnimatedStickyCartBar from '../components/AnimatedStickyCartBar';
import { useRoadDistances, formatDistanceLabel } from '../services/geocoding';
import {
  normalizeMediaUrl,
  transformProductsPayload,
  sortProductsNearestFirst,
  getWarmSnapshot,
} from '../utils/mediaPreloader';
import { colors } from '../theme/colors';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const NEARBY_RADIUS_KM = 5;

export default function BreedProductsScreen({ navigation, route }) {
  const breed = route?.params?.breed || { name: 'Breed', petType: 'Dog' };
  const breedName = String(breed.name || '').trim();
  const breedLower = breedName.toLowerCase();
  const breedImgUri = normalizeMediaUrl(breed.image);

  const { selectedLocation } = useAuth();
  const { addToCart, totalItemCount, subtotal, lastAddedAt } = useCart();

  const [allProducts, setAllProducts] = useState(() => getWarmSnapshot().catalog || []);
  const [subCategoriesMap, setSubCategoriesMap] = useState(route?.params?.subCategoriesMap || {});
  const [loading, setLoading] = useState(allProducts.length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [nearbyOnly, setNearbyOnly] = useState(false); // All vs Nearby toggle
  const [activeTab, setActiveTab] = useState('All');

  useRoadDistances(selectedLocation, allProducts);

  const loadData = useCallback(async () => {
    try {
      const [prodRes, catRes] = await Promise.all([
        fetch(`${API_URL}/products`, { headers: { 'Cache-Control': 'no-cache' } }).then((r) => r.json()).catch(() => null),
        fetch(`${API_URL}/platform/app-categories?t=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' } }).then((r) => r.json()).catch(() => null),
      ]);
      if (prodRes) {
        const { retail } = transformProductsPayload(prodRes);
        setAllProducts(retail);
      }
      if (catRes?.success && catRes.productSubCategories && typeof catRes.productSubCategories === 'object') {
        setSubCategoriesMap(catRes.productSubCategories);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Match products tagged with this breed in suitableBreeds OR mentioning this breed name in title/brand/breed
  const breedMatchedProducts = useMemo(() => {
    const matched = allProducts.filter((p) => {
      const catLower = String(p.category || '').toLowerCase();
      if (catLower.includes('pets for sale') || catLower.includes('pet-sale')) return false;
      const tagged = Array.isArray(p.suitableBreeds)
        ? p.suitableBreeds.some((b) => String(b || '').trim().toLowerCase() === breedLower)
        : false;
      const textHay = `${p.name || ''} ${p.title || ''} ${p.brand || ''} ${p.breed || ''} ${p.description || ''}`.toLowerCase();
      const textMatch = breedLower.length > 0 && textHay.includes(breedLower);
      return tagged || textMatch;
    });
    return sortProductsNearestFirst(matched, selectedLocation);
  }, [allProducts, breedLower, selectedLocation]);

  // Build sub-category / category filter tabs cleanly (All | Dry Food | Wet Food | ... )
  const filterTabs = useMemo(() => {
    const out = ['All'];
    const seen = new Set(['all']);
    const push = (val) => {
      const clean = String(val || '').trim();
      const key = clean.toLowerCase();
      if (!clean || seen.has(key)) return;
      seen.add(key);
      out.push(clean);
    };
    // Admin sub-categories first (e.g. Dry Food, Wet Food, Puppy Food)
    Object.values(subCategoriesMap || {}).forEach((arr) => {
      if (Array.isArray(arr)) arr.forEach(push);
    });
    // Also any subCategory or category present on matched products
    breedMatchedProducts.forEach((p) => {
      if (p.subCategory) push(p.subCategory);
      else if (p.category) push(p.category);
    });
    return out;
  }, [subCategoriesMap, breedMatchedProducts]);

  const hasUserCoords =
    Number.isFinite(Number(selectedLocation?.lat)) &&
    Number.isFinite(Number(selectedLocation?.lng)) &&
    !(Number(selectedLocation?.lat) === 0 && Number(selectedLocation?.lng) === 0);

  const displayedProducts = useMemo(() => {
    return breedMatchedProducts.filter((p) => {
      if (nearbyOnly && hasUserCoords) {
        if (!Number.isFinite(p._distanceKm) || p._distanceKm > NEARBY_RADIUS_KM) return false;
      }
      if (activeTab === 'All') return true;
      const tabLower = activeTab.toLowerCase();
      const prodSub = String(p.subCategory || '').trim().toLowerCase();
      const prodCat = String(p.category || '').trim().toLowerCase();
      const textHay = `${p.name || ''} ${p.title || ''}`.toLowerCase();
      return (
        prodSub === tabLower ||
        prodCat === tabLower ||
        (prodSub && prodSub.includes(tabLower)) ||
        (tabLower === 'dry food' && /dry|kibble/.test(textHay)) ||
        (tabLower === 'wet food' && /wet|gravy|pouch|can\b/.test(textHay))
      );
    });
  }, [breedMatchedProducts, nearbyOnly, hasUserCoords, activeTab]);

  return (
    <SafeScreen style={styles.container} backgroundColor={colors.background} rawTop edges={['bottom']}>
      <HeaderGradient style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#18242B" />
        </TouchableOpacity>
        {breedImgUri ? (
          <Image source={{ uri: breedImgUri }} style={styles.headerAvatar} />
        ) : (
          <View style={styles.headerAvatarFallback}>
            <Ionicons name="paw" size={20} color="#D97706" />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>{breedName}</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Food, treats &amp; essentials for {breedName}
          </Text>
        </View>
      </HeaderGradient>

      {/* All vs Nearby toggle bar */}
      <View style={styles.topControls}>
        <Text style={styles.countText}>
          {displayedProducts.length} {displayedProducts.length === 1 ? 'Product' : 'Products'}
        </Text>
        <View style={styles.toggleGroup}>
          <TouchableOpacity
            style={[styles.toggleBtn, !nearbyOnly && styles.toggleBtnActive]}
            onPress={() => setNearbyOnly(false)}
          >
            <Text style={[styles.toggleText, !nearbyOnly && styles.toggleTextActive]}>All</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleBtn, nearbyOnly && styles.toggleBtnNearbyActive]}
            onPress={() => setNearbyOnly(true)}
          >
            <Ionicons name="location" size={12} color={nearbyOnly ? '#18242B' : '#64748B'} />
            <Text style={[styles.toggleText, nearbyOnly && { color: '#18242B', fontWeight: '900' }]}>Nearby</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Category / Sub-Category Chips (All | Dry Food | Wet Food | ...) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabsRow}
      >
        {filterTabs.map((tab) => {
          const active = activeTab === tab;
          return (
            <TouchableOpacity
              key={tab}
              style={[styles.tabChip, active && styles.tabChipActive]}
              onPress={() => setActiveTab(tab)}
            >
              <Text style={[styles.tabChipText, active && styles.tabChipTextActive]}>{tab}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.gridWrap}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            colors={['#F59E0B']}
          />
        }
      >
        {loading ? (
          <ActivityIndicator size="large" color="#F59E0B" style={{ width: '100%', marginTop: 40 }} />
        ) : displayedProducts.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="cube-outline" size={38} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>
              {nearbyOnly ? `No nearby ${breedName} items found` : `No ${breedName} items in "${activeTab}"`}
            </Text>
            <Text style={styles.emptySub}>
              {nearbyOnly
                ? 'Switch to "All" to see products from all stores.'
                : 'Try selecting "All" tab above or check back as vendors add items.'}
            </Text>
          </View>
        ) : (
          displayedProducts.map((prod) => (
            <TouchableOpacity
              key={prod.id}
              style={styles.card}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('ProductDetail', { product: prod })}
            >
              {Number.isFinite(prod._distanceKm) && prod._distanceKm < 200 && (
                <View style={styles.distPill}>
                  <Text style={styles.distText} numberOfLines={1}>
                    {formatDistanceLabel(prod._distanceKm)}
                  </Text>
                </View>
              )}

              {prod.image ? (
                <Image source={{ uri: prod.image }} style={styles.cardImg} fadeDuration={0} />
              ) : (
                <View style={[styles.cardImg, { backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' }]}>
                  <Ionicons name="cube-outline" size={26} color="#CBD5E1" />
                </View>
              )}

              <Text style={styles.storeText} numberOfLines={1}>
                {prod.storeName || prod.brand}
              </Text>
              <Text style={styles.nameText} numberOfLines={2}>
                {prod.name}
              </Text>
              {!!prod.subCategory && (
                <Text style={styles.subCatPill} numberOfLines={1}>
                  {prod.subCategory}
                </Text>
              )}

              <View style={styles.cardFooter}>
                <View style={{ flex: 1, minWidth: 0, marginRight: 6 }}>
                  <Text style={styles.priceText} numberOfLines={1}>₹{prod.price}</Text>
                  {Number(prod.originalPrice || prod.mrp || 0) > Number(prod.price) && (
                    <Text style={styles.mrpText} numberOfLines={1}>
                      ₹{Number(prod.originalPrice || prod.mrp)}
                    </Text>
                  )}
                </View>
                <AnimatedAddButton
                  variant="compact"
                  label="ADD"
                  addedLabel="✓"
                  style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
                  textStyle={{ fontSize: 10.5, fontWeight: '900' }}
                  onPress={() => {
                    if (Array.isArray(prod.variants) && prod.variants.length > 0) {
                      navigation.navigate('ProductDetail', { product: prod });
                      return;
                    }
                    addToCart(prod);
                  }}
                />
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      <AnimatedStickyCartBar
        itemCount={totalItemCount}
        subtotal={subtotal}
        lastAddedAt={lastAddedAt}
        onPress={() => navigation.navigate('MainTabs', { screen: 'CartTab' })}
      />
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDE68A',
    resizeMode: 'cover',
  },
  headerAvatarFallback: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17.5, fontWeight: '900', color: '#18242B' },
  headerSub: { fontSize: 11.5, fontWeight: '600', color: '#334155', marginTop: 1 },
  topControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 6,
  },
  countText: { fontSize: 12.5, fontWeight: '800', color: '#475569' },
  toggleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 3,
    gap: 3,
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
  },
  toggleBtnActive: { backgroundColor: '#023047' },
  toggleBtnNearbyActive: { backgroundColor: '#FFB703' },
  toggleText: { fontSize: 11.5, fontWeight: '800', color: '#475569' },
  toggleTextActive: { color: '#FFFFFF' },
  tabsScroll: { maxHeight: 46, marginBottom: 4 },
  tabsRow: { paddingHorizontal: 14, gap: 8, alignItems: 'center', paddingVertical: 6 },
  tabChip: {
    paddingHorizontal: 13,
    paddingVertical: 6.5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabChipActive: { backgroundColor: '#FFFBEB', borderColor: '#F59E0B' },
  tabChipText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  tabChipTextActive: { color: '#B45309', fontWeight: '900' },
  gridWrap: {
    padding: 12,
    paddingBottom: 110,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  card: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    position: 'relative',
  },
  distPill: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 2,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  distText: { fontSize: 9, fontWeight: '800', color: '#B45309' },
  cardImg: {
    width: '100%',
    height: 115,
    borderRadius: 10,
    resizeMode: 'contain',
    backgroundColor: '#F8FAFC',
    marginBottom: 8,
  },
  storeText: { fontSize: 9.5, fontWeight: '800', color: '#64748B', textTransform: 'uppercase' },
  nameText: { fontSize: 12, fontWeight: '800', color: '#0F172A', marginTop: 2, minHeight: 32, lineHeight: 16 },
  subCatPill: {
    alignSelf: 'flex-start',
    marginTop: 4,
    fontSize: 9.5,
    fontWeight: '800',
    color: '#B45309',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  priceText: { fontSize: 14, fontWeight: '900', color: '#0F172A' },
  mrpText: { fontSize: 10, color: '#94A3B8', textDecorationLine: 'line-through' },
  emptyBox: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 20,
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A', textAlign: 'center' },
  emptySub: { fontSize: 12.5, color: '#64748B', textAlign: 'center' },
});
