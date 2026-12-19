import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';
import AnimatedAddButton from '../components/AnimatedAddButton';
import AnimatedStickyCartBar from '../components/AnimatedStickyCartBar';
import { useCart } from '../context/CartContext';
import { colors } from '../theme/colors';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const SCREEN_WIDTH = Dimensions.get('window').width;
const GALLERY_CARD_WIDTH = Math.min(280, SCREEN_WIDTH - 64);
const PRODUCT_CARD_WIDTH = Math.floor((SCREEN_WIDTH - 32 - 10) / 2);

const normalizeUrl = (u) => {
  const s = String(u || '').trim();
  if (!s || s.includes('/images/')) return '';
  if (s.startsWith('/')) return `https://pawsnear.com${s}`;
  return s;
};

const extractStoreImages = (storeObj) => {
  const seen = new Set();
  const out = [];
  const pushImg = (label, raw) => {
    const url = normalizeUrl(raw);
    if (!url || seen.has(url)) return;
    seen.add(url);
    out.push({ label, url });
  };

  if (Array.isArray(storeObj?.storeImages)) {
    storeObj.storeImages.forEach((it, idx) => {
      if (typeof it === 'string') pushImg(`Store Photo ${idx + 1}`, it);
      else if (it?.url) pushImg(it.label || `Store Photo ${idx + 1}`, it.url);
    });
  }
  pushImg('Storefront', storeObj?.photos?.storeFront);
  pushImg('Store Interior', storeObj?.photos?.interior);
  pushImg('Store Logo', storeObj?.photos?.logo);
  pushImg('Owner / Profile', storeObj?.photos?.profilePic);
  pushImg('Store Photo', storeObj?.image);
  return out;
};

const formatCategoryLabel = (cat) => {
  const raw = String(cat || 'Essentials').trim();
  const lower = raw.toLowerCase();
  if (lower === 'pet-sale' || lower.includes('pets for sale')) return 'Pets for Sale';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
};

export default function StoreDetailScreen({ navigation, route }) {
  const initialStore = route?.params?.store || {};
  const storeId = String(route?.params?.storeId || initialStore?.id || initialStore?._id || '');
  const storeName = route?.params?.storeName || initialStore?.name || initialStore?.storeName || 'Pet Store';

  const { addToCart, totalItemCount, subtotal, lastAddedAt } = useCart();

  const [storeInfo, setStoreInfo] = useState(initialStore);
  const [storeProducts, setStoreProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [variantProduct, setVariantProduct] = useState(null);
  const [previewPhoto, setPreviewPhoto] = useState(null);

  const loadStoreAndProducts = useCallback(async () => {
    const bust = Date.now();
    try {
      const [storesRes, prodsRes] = await Promise.all([
        fetch(`${API_URL}/stores?t=${bust}`, { cache: 'no-store' })
          .then((r) => r.json())
          .catch(() => null),
        fetch(`${API_URL}/products?vendorId=${encodeURIComponent(storeId)}&t=${bust}`, { cache: 'no-store' })
          .then((r) => r.json())
          .catch(() => null),
      ]);

      if (storesRes?.success && Array.isArray(storesRes.stores)) {
        const matched = storesRes.stores.find(
          (s) =>
            String(s.id || s._id) === storeId ||
            (storeName && String(s.name || '').trim().toLowerCase() === storeName.trim().toLowerCase())
        );
        if (matched) {
          setStoreInfo((prev) => ({ ...prev, ...matched }));
        }
      }

      const rawList = Array.isArray(prodsRes?.products) ? prodsRes.products : [];
      const retail = rawList
        .filter((p) => {
          if (p.type === 'service' || String(p.category || '').toLowerCase().includes('service')) {
            return false;
          }
          const pVendorId = String(p.vendor?._id || p.vendor || p.vendorId || '');
          if (storeId && pVendorId && pVendorId !== storeId) return false;
          return true;
        })
        .map((p) => {
          const hasVars = Array.isArray(p.variants) && p.variants.length > 0;
          const minVar = hasVars
            ? p.variants.reduce(
                (min, v) =>
                  Number(v.price) > 0 && (!(Number(min.price) > 0) || Number(v.price) < Number(min.price))
                    ? v
                    : min,
                p.variants[0]
              )
            : null;
          const priceVal = minVar ? Number(minVar.price) || 0 : Number(p.price) || 0;
          const mrpVal = minVar ? Number(minVar.mrp) || priceVal : Number(p.mrp) || priceVal;
          return {
            ...p,
            id: p._id || p.id,
            name: p.title || p.name || 'Product',
            image: normalizeUrl(p.primaryImage || p.image || (Array.isArray(p.images) ? p.images[0] : '')),
            brand: p.brand || p.vendorName || storeName,
            categoryLabel: formatCategoryLabel(p.category),
            price: priceVal,
            mrp: mrpVal,
            originalPrice: mrpVal > priceVal ? mrpVal : null,
            weight: p.weight || p.packSize || '',
          };
        });

      setStoreProducts(retail);
    } catch (_) {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [storeId, storeName]);

  useEffect(() => {
    loadStoreAndProducts();
  }, [loadStoreAndProducts]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadStoreAndProducts();
  }, [loadStoreAndProducts]);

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

  const storeImages = extractStoreImages(storeInfo);
  const categoryNames = ['All', ...Array.from(new Set(storeProducts.map((p) => p.categoryLabel)))];

  const filteredProducts = storeProducts.filter((p) => {
    if (selectedCategory !== 'All' && p.categoryLabel !== selectedCategory) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      String(p.name || '').toLowerCase().includes(q) ||
      String(p.brand || '').toLowerCase().includes(q) ||
      String(p.categoryLabel || '').toLowerCase().includes(q)
    );
  });

  const groupedByCategory = Object.entries(
    filteredProducts.reduce((acc, item) => {
      const cat = item.categoryLabel || 'Essentials';
      if (!acc[cat]) acc[cat] = [];
      acc[cat].push(item);
      return acc;
    }, {})
  );

  const isOpen = storeInfo?.isOnline !== false;

  return (
    <SafeScreen backgroundColor={colors.background} rawTop edges={['bottom']}>
      {/* Sticky Top Header */}
      <HeaderGradient style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#18242B" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>{storeInfo?.name || storeName}</Text>
            {storeInfo?.verified !== false && (
              <Ionicons name="checkmark-circle" size={16} color="#18242B" />
            )}
          </View>
          <Text style={styles.headerSub} numberOfLines={1}>
            {storeInfo?.address || 'Hyderabad'}
          </Text>
        </View>
        <TouchableOpacity style={styles.cartBtn} onPress={() => navigation.navigate('MainTabs', { screen: 'CartTab' })}>
          <Ionicons name="bag-handle-outline" size={20} color="#18242B" />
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
      </HeaderGradient>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 36 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[colors.primaryDark]}
            tintColor={colors.primaryDark}
          />
        }
      >
        {/* Store Status + Rating Strip */}
        <View style={styles.storeMetaStrip}>
          <View style={[styles.statusBadge, { backgroundColor: isOpen ? '#DCFCE7' : '#F1F5F9' }]}>
            <View style={[styles.statusDot, { backgroundColor: isOpen ? '#15803D' : '#64748B' }]} />
            <Text style={[styles.statusText, { color: isOpen ? '#15803D' : '#475569' }]}>
              {isOpen ? 'Open Now' : 'Closed'}
            </Text>
          </View>
          <View style={styles.metaChip}>
            <Ionicons name="star" size={12} color="#D97706" />
            <Text style={styles.metaChipText}>{storeInfo?.rating || 4.8}</Text>
          </View>
          {!!storeInfo?.dynamicDistance && (
            <View style={styles.metaChip}>
              <Ionicons name="navigate" size={12} color="#D97706" />
              <Text style={styles.metaChipText}>{storeInfo.dynamicDistance}</Text>
            </View>
          )}
          {!!storeInfo?.dynamicEta && (
            <View style={[styles.metaChip, { backgroundColor: '#ECFDF5' }]}>
              <Ionicons name="flash" size={12} color="#059669" />
              <Text style={[styles.metaChipText, { color: '#059669' }]}>{storeInfo.dynamicEta}</Text>
            </View>
          )}
        </View>

        {/* Horizontally Scrollable Onboarding Store Images Gallery */}
        <View style={styles.gallerySection}>
          <View style={styles.galleryHeaderRow}>
            <Text style={styles.galleryTitle}>Store Photos</Text>
            <Text style={styles.galleryCount}>
              {storeImages.length} {storeImages.length === 1 ? 'Photo' : 'Photos'} • Swipe →
            </Text>
          </View>

          {storeImages.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.galleryScrollContent}
            >
              {storeImages.map((imgObj, idx) => (
                <TouchableOpacity
                  key={`${imgObj.label}-${idx}`}
                  activeOpacity={0.9}
                  style={styles.galleryCard}
                  onPress={() => setPreviewPhoto(imgObj)}
                >
                  <Image
                    source={{ uri: imgObj.url }}
                    style={styles.galleryImg}
                    resizeMode="contain"
                  />
                  <View style={styles.galleryLabelBadge}>
                    <Text style={styles.galleryLabelText}>{imgObj.label}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.noPhotosBox}>
              <Ionicons name="storefront-outline" size={32} color="#94A3B8" />
              <Text style={styles.noPhotosText}>No store photos uploaded yet</Text>
            </View>
          )}
        </View>

        {/* Search + Category Filter Pills */}
        <View style={styles.filterBlock}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={17} color="#64748B" />
            <TextInput
              style={styles.searchInput}
              placeholder={`Search products in ${storeInfo?.name || storeName}...`}
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={17} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>

          {categoryNames.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.catChipRow}
            >
              {categoryNames.map((cat) => {
                const active = selectedCategory === cat;
                const count =
                  cat === 'All'
                    ? storeProducts.length
                    : storeProducts.filter((p) => p.categoryLabel === cat).length;
                return (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.catChip, active && styles.catChipActive]}
                    onPress={() => setSelectedCategory(cat)}
                  >
                    <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                      {cat} ({count})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* Category-Wise Products List */}
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.primaryDark} />
            <Text style={styles.loadingText}>Loading store products...</Text>
          </View>
        ) : groupedByCategory.length === 0 ? (
          <View style={styles.centerBox}>
            <Ionicons name="cube-outline" size={40} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No products found</Text>
            <Text style={styles.emptySub}>
              {searchQuery
                ? 'Try clearing your search filter.'
                : 'This store has not added any retail products yet.'}
            </Text>
          </View>
        ) : (
          groupedByCategory.map(([catName, items]) => (
            <View key={catName} style={styles.categorySection}>
              <View style={styles.categoryHeaderRow}>
                <Text style={styles.categorySectionTitle}>{catName}</Text>
                <Text style={styles.categoryCountPill}>{items.length} items</Text>
              </View>

              <View style={styles.productsGrid}>
                {items.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.productCard, { width: PRODUCT_CARD_WIDTH }]}
                    activeOpacity={0.85}
                    onPress={() => navigation.navigate('ProductDetail', { product: item })}
                  >
                    {item.image ? (
                      <Image source={{ uri: item.image }} style={styles.productImg} resizeMode="contain" />
                    ) : (
                      <View style={[styles.productImg, styles.productImgPlaceholder]}>
                        <Ionicons name="cube-outline" size={28} color="#CBD5E1" />
                      </View>
                    )}
                    <Text style={styles.productBrand} numberOfLines={1}>{item.brand}</Text>
                    <Text style={styles.productName} numberOfLines={2}>{item.name}</Text>
                    {!!item.weight && (
                      <Text style={styles.productWeight} numberOfLines={1}>{item.weight}</Text>
                    )}
                    <View style={styles.priceRow}>
                      <View>
                        <Text style={styles.price}>₹{item.price}</Text>
                        {Number(item.originalPrice || item.mrp || 0) > Number(item.price) && (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 }}>
                            <Text style={styles.oldPrice}>₹{Number(item.originalPrice || item.mrp)}</Text>
                            <Text style={{ fontSize: 9, fontWeight: '900', color: '#047857', backgroundColor: '#ECFDF5', paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4 }}>
                              {Math.round(((Number(item.originalPrice || item.mrp) - Number(item.price)) / Number(item.originalPrice || item.mrp)) * 100)}% OFF
                            </Text>
                          </View>
                        )}
                      </View>
                      <AnimatedAddButton
                        variant="compact"
                        label="+ ADD"
                        addedLabel="✓ Added"
                        onPress={() => handleQuickAdd(item)}
                      />
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <AnimatedStickyCartBar
        totalItemCount={totalItemCount}
        subtotal={subtotal}
        lastAddedAt={lastAddedAt}
        onPressCheckout={() => navigation.navigate('Checkout')}
      />

      {/* Pack Size Variant Picker Modal */}
      <Modal
        visible={Boolean(variantProduct)}
        transparent
        animationType="fade"
        onRequestClose={() => setVariantProduct(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setVariantProduct(null)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.variantModalCard}>
            <Text style={styles.variantTitle} numberOfLines={2}>
              {variantProduct?.name}
            </Text>
            <Text style={styles.variantSub}>Select a pack size to add to cart:</Text>
            {(variantProduct?.variants || []).map((v, idx) => (
              <TouchableOpacity
                key={`${v.label}-${idx}`}
                style={styles.variantRow}
                onPress={() => handleSelectVariant(v)}
              >
                <Text style={styles.variantLabel}>{v.label}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={styles.variantPrice}>₹{v.price}</Text>
                  <View style={styles.variantAddPill}>
                    <Text style={styles.variantAddText}>ADD</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Fullscreen Store Image Preview Modal */}
      <Modal
        visible={Boolean(previewPhoto)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewPhoto(null)}
      >
        <View style={styles.photoModalBackdrop}>
          <TouchableOpacity style={styles.photoModalClose} onPress={() => setPreviewPhoto(null)}>
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          {previewPhoto?.url ? (
            <Image
              source={{ uri: previewPhoto.url }}
              style={styles.photoModalImg}
              resizeMode="contain"
            />
          ) : null}
          {!!previewPhoto?.label && (
            <Text style={styles.photoModalCaption}>{previewPhoto.label}</Text>
          )}
        </View>
      </Modal>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontWeight: '900', color: colors.headerText, flexShrink: 1 },
  headerSub: { fontSize: 12, fontWeight: '600', color: '#1F2937', marginTop: 1 },
  cartBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeMetaStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 11.5, fontWeight: '800' },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
  },
  metaChipText: { fontSize: 11.5, fontWeight: '800', color: '#B45309' },
  gallerySection: { marginTop: 14 },
  galleryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  galleryTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
  galleryCount: { fontSize: 11.5, fontWeight: '700', color: '#D97706' },
  galleryScrollContent: { paddingHorizontal: 16, gap: 12 },
  galleryCard: {
    width: GALLERY_CARD_WIDTH,
    height: 175,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    position: 'relative',
    padding: 6,
  },
  galleryImg: { width: '100%', height: '100%', borderRadius: 12 },
  galleryLabelBadge: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  galleryLabelText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  noPhotosBox: {
    marginHorizontal: 16,
    height: 110,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  noPhotosText: { fontSize: 12, fontWeight: '700', color: '#94A3B8' },
  filterBlock: { marginTop: 16, paddingHorizontal: 16 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#0F172A', paddingVertical: 0 },
  catChipRow: { gap: 8, paddingTop: 10, paddingBottom: 2 },
  catChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  catChipActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  catChipText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  catChipTextActive: { color: '#FFFFFF', fontWeight: '800' },
  centerBox: { alignItems: 'center', paddingVertical: 44, paddingHorizontal: 24 },
  loadingText: { fontSize: 13, fontWeight: '700', color: '#64748B', marginTop: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginTop: 10 },
  emptySub: { fontSize: 12.5, color: '#64748B', textAlign: 'center', marginTop: 4 },
  categorySection: { marginTop: 18, paddingHorizontal: 16 },
  categoryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  categorySectionTitle: { fontSize: 16, fontWeight: '900', color: '#0F172A' },
  categoryCountPill: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
  },
  productsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  productCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  productImg: {
    width: '100%',
    height: 112,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    marginBottom: 8,
  },
  productImgPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  productBrand: { fontSize: 10.5, fontWeight: '800', color: '#94A3B8', textTransform: 'uppercase' },
  productName: { fontSize: 12.5, fontWeight: '800', color: '#0F172A', marginTop: 2, minHeight: 33 },
  productWeight: { fontSize: 10.5, fontWeight: '600', color: '#64748B', marginTop: 2 },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  price: { fontSize: 14.5, fontWeight: '900', color: '#0F172A' },
  oldPrice: { fontSize: 10.5, color: '#94A3B8', textDecorationLine: 'line-through' },
  addBtn: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  addBtnText: { fontSize: 11, fontWeight: '900', color: '#B45309' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  variantModalCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 18 },
  variantTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
  variantSub: { fontSize: 12, color: '#64748B', marginTop: 4, marginBottom: 12 },
  variantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  variantLabel: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  variantPrice: { fontSize: 14, fontWeight: '900', color: '#0F172A' },
  variantAddPill: {
    backgroundColor: '#FFB703',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
  },
  variantAddText: { fontSize: 11, fontWeight: '900', color: '#0F172A' },
  photoModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  photoModalClose: {
    position: 'absolute',
    top: 48,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoModalImg: { width: '100%', height: '72%' },
  photoModalCaption: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', marginTop: 14 },
});
