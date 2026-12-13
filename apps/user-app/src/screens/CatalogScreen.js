import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Image, TextInput, Modal } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { PET_CATEGORIES } from '../data/mockData';
import { useCart } from '../context/CartContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';

const API_URL = 'https://pawsnear.com/api';

export default function CatalogScreen({ navigation, route }) {
  const { addToCart } = useCart();
  const [selectedPet, setSelectedPet] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState(route?.params?.categoryFilter || 'All');
  const [searchQuery, setSearchQuery] = useState('');
  const [petCategories, setPetCategories] = useState(PET_CATEGORIES);
  const [categories, setCategories] = useState(['All', 'Food', 'Medicine', 'Treats', 'Grooming', 'Toys', 'Beds', 'Accessories', 'Pets for Sale']);
  const [liveProducts, setLiveProducts] = useState([]);
  const [variantProduct, setVariantProduct] = useState(null);

  useEffect(() => {
    if (route?.params?.categoryFilter) {
      setSelectedCategory(route.params.categoryFilter);
    }
  }, [route?.params?.categoryFilter]);

  useEffect(() => {
    AsyncStorage.getItem('paw_catalog_cache')
      .then((c) => {
        if (c) {
          const parsed = JSON.parse(c);
          if (Array.isArray(parsed) && parsed.length > 0) setLiveProducts(parsed);
        }
      })
      .catch(() => {});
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

  useEffect(() => {
    let mounted = true;
    const loadCatalogData = () => {
      const bust = Date.now();
      fetch(`${API_URL}/platform/app-categories?t=${bust}`, { cache: 'no-store' })
        .then((res) => res.json())
        .then((data) => {
          if (!mounted || !data?.success) return;
          if (Array.isArray(data.petCategories) && data.petCategories.length > 0) {
            setPetCategories(data.petCategories);
          }
          if (Array.isArray(data.productCategories) && data.productCategories.length > 0) {
            const clean = data.productCategories.filter((c) => {
              const lc = String(c || '').trim().toLowerCase();
              return c && lc !== 'all' && !lc.includes('pets for sale');
            });
            const nextCats = ['All', ...clean, 'Pets for Sale'];
            setCategories(nextCats);
            setSelectedCategory((prev) =>
              nextCats.some((c) => c.toLowerCase() === String(prev || '').toLowerCase()) ? prev : 'All'
            );
          }
        })
        .catch(() => {});

      fetch(`${API_URL}/products?t=${bust}`, { cache: 'no-store' })
        .then((res) => res.json())
        .then((data) => {
          if (!mounted) return;
          const list = Array.isArray(data?.products) ? data.products : Array.isArray(data) ? data : [];
          const onlyRetailProducts = list.filter(
            (p) => p.type !== 'service' && !(p.category || '').toLowerCase().includes('service')
          );
          const mapped = onlyRetailProducts.map((p) => ({
            ...p,
            id: p._id || p.id,
            name: p.name || p.title || 'Pet Product',
            image: p.image || p.primaryImage || (Array.isArray(p.images) && p.images[0]) || '',
            brand: p.brand || p.vendorName || 'PAW NEAR',
            petType: (p.petType || 'all').toLowerCase(),
            category: p.category || 'Food',
          }));
          setLiveProducts(mapped);
          AsyncStorage.setItem('paw_catalog_cache', JSON.stringify(mapped)).catch(() => {});
        })
        .catch(() => {});
    };

    loadCatalogData();
    const unsubFocus = navigation?.addListener?.('focus', loadCatalogData);
    return () => {
      mounted = false;
      if (typeof unsubFocus === 'function') unsubFocus();
    };
  }, [navigation]);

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

  const filtered = liveProducts.filter(p => {
    const selPet = normalizePet(selectedPet);
    const prodPet = normalizePet(p.petType);
    const matchPet = selPet === 'all' || prodPet === selPet || prodPet === 'all';
    const prodCat = String(p.category || '').toLowerCase();
    const selCat = String(selectedCategory || 'All').toLowerCase();
    const matchCat =
      selCat === 'all' ||
      prodCat === selCat ||
      (selCat === 'pets for sale' && (prodCat.includes('pets for sale') || prodCat.includes('pet-sale'))) ||
      (selCat !== 'all' && prodCat.includes(selCat));
    const matchQuery = p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                       p.brand.toLowerCase().includes(searchQuery.toLowerCase());
    return matchPet && matchCat && matchQuery;
  });

  return (
    <SafeScreen backgroundColor={colors.background}>
      <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Pet Store & Supplies</Text>
        <TouchableOpacity
          style={styles.cartIconWrapper}
          onPress={() => navigation.navigate('CartTab')}
        >
          <Ionicons name="bag-handle-outline" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      {/* Search Input */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color={colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by brand, item, health benefit..."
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

      {/* Pet filter row */}
      <View style={styles.filterRow}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={petCategories}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.petFilterBtn,
                selectedPet === item.id && styles.petFilterBtnActive
              ]}
              onPress={() => setSelectedPet(item.id)}
            >
              <Text style={[
                styles.petFilterText,
                selectedPet === item.id && styles.petFilterTextActive
              ]}>
                {item.name}
              </Text>
            </TouchableOpacity>
          )}
        />
      </View>

      {/* Product category tags */}
      <View style={styles.catTagsRow}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={categories}
          keyExtractor={item => item}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.catTag,
                selectedCategory === item && styles.catTagActive
              ]}
              onPress={() => setSelectedCategory(item)}
            >
              <Text style={[
                styles.catTagText,
                selectedCategory === item && styles.catTagTextActive
              ]}>
                {item}
              </Text>
            </TouchableOpacity>
          )}
        />
      </View>

      {/* Products list */}
      <FlatList
        data={filtered}
        keyExtractor={item => item.id}
        numColumns={2}
        contentContainerStyle={styles.listContent}
        columnWrapperStyle={styles.columnWrapper}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('ProductDetail', { product: item })}
          >
            {item.image ? (
              <Image source={{ uri: item.image }} style={styles.cardImg} />
            ) : (
              <View style={[styles.cardImg, { backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' }]}>
                <Ionicons name="paw-outline" size={30} color="#CBD5E1" />
              </View>
            )}
            <Text style={styles.cardBrand}>{item.brand}</Text>
            <Text style={styles.cardName} numberOfLines={2}>{item.name}</Text>
            <View style={styles.ratingBox}>
              <Ionicons name="star" size={12} color={colors.star} />
              <Text style={styles.ratingVal}>{item.rating}</Text>
              <Text style={styles.weightVal}>• {item.weight}</Text>
            </View>
            <View style={styles.bottomRow}>
              <Text style={styles.cardPrice}>₹{item.price}</Text>
              {(item.stock !== undefined && Number(item.stock) <= 0) ? (
                <View style={[styles.quickAddBtn, { backgroundColor: '#FEE2E2' }]}>
                  <Text style={[styles.quickAddText, { color: '#DC2626' }]}>OUT OF STOCK</Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.quickAddBtn}
                  onPress={() => handleQuickAdd(item)}
                >
                  <Text style={styles.quickAddText}>ADD</Text>
                </TouchableOpacity>
              )}
            </View>
          </TouchableOpacity>
        )}
      />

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

            {(variantProduct?.variants || []).map((v, idx) => (
              <TouchableOpacity
                key={`${v.label}-${idx}`}
                style={styles.variantOptionRow}
                onPress={() => handleSelectVariant(v)}
                activeOpacity={0.8}
              >
                <View>
                  <Text style={styles.variantLabel}>{v.label}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                    <Text style={styles.variantPrice}>₹{v.price}</Text>
                    {v.mrp && Number(v.mrp) > Number(v.price) ? (
                      <Text style={styles.variantMrp}>₹{v.mrp}</Text>
                    ) : null}
                  </View>
                </View>
                <View style={styles.variantAddPill}>
                  <Text style={styles.variantAddText}>ADD</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  cartIconWrapper: {
    width: 38,
    height: 38,
    borderRadius: 19,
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
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: colors.textPrimary,
  },
  filterRow: {
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  petFilterBtn: {
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    marginRight: 8,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  petFilterBtnActive: {
    backgroundColor: colors.textPrimary,
    borderColor: colors.textPrimary,
  },
  petFilterText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  petFilterTextActive: {
    color: '#FFF',
  },
  catTagsRow: {
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  catTag: {
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    marginRight: 6,
  },
  catTagActive: {
    backgroundColor: '#FED7AA',
  },
  catTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  catTagTextActive: {
    color: colors.primaryDark,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 110,
  },
  columnWrapper: {
    justifyContent: 'space-between',
  },
  card: {
    width: '48%',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardImg: {
    width: '100%',
    height: 110,
    borderRadius: 10,
    marginBottom: 8,
    resizeMode: 'cover',
  },
  cardBrand: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  cardName: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
    marginVertical: 4,
    minHeight: 32,
  },
  ratingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  ratingVal: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  weightVal: {
    fontSize: 10,
    color: colors.textMuted,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardPrice: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  quickAddBtn: {
    backgroundColor: colors.primaryDark,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  quickAddText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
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

