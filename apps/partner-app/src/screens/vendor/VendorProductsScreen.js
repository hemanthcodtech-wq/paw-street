import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, Image, TouchableOpacity, Switch, Modal, TextInput, Alert, Platform, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVendor } from '../../context/VendorContext';
import { usePartnerAuth } from '../../context/PartnerAuthContext';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import { checkOtaUpdate } from '../../utils/otaCheck';
import PetSaleSubscriptionModal, {
  fetchPetSaleSubscriptionStatus,
  formatSubDate,
} from '../../components/PetSaleSubscriptionModal';

const DEFAULT_ONBOARDING_SERVICES = [
  { id: 'Pet Store', name: 'Pet Store', description: 'Food & Accessories' },
  { id: 'Veterinary Clinic', name: 'Veterinary Clinic', description: 'Doctor & Medical Check' },
  { id: 'Pet Grooming', name: 'Pet Grooming', description: 'Wash, Cut & Spa' },
  { id: 'Pet Boarding', name: 'Pet Boarding', description: 'Hostel & Sitting' },
  { id: 'Mobile Pet Van Services', name: 'Mobile Pet Van Services', description: 'Doorstep Grooming Van' },
];

const getCanonicalServiceGroup = (val) => {
  const s = String(val || '').toLowerCase();
  if (!s) return null;
  if (s.includes('store') || s.includes('retail') || s.includes('food')) return 'store';
  if (s.includes('vet') || s.includes('clinic')) return 'vet';
  if (s.includes('groom') || s.includes('spa')) return 'grooming';
  if (s.includes('board') || s.includes('hostel') || s.includes('daycare')) return 'boarding';
  if (s.includes('van')) return 'van';
  return null;
};

const matchesServiceItem = (value, srv) => {
  const v = String(value || '').trim().toLowerCase();
  if (!v) return false;
  const name = typeof srv === 'object' ? String(srv?.name || srv?.id || '').trim().toLowerCase() : String(srv || '').trim().toLowerCase();
  const id = typeof srv === 'object' ? String(srv?.id || srv?.name || '').trim().toLowerCase() : name;
  if (v === name || v === id) return true;
  const vGroup = getCanonicalServiceGroup(v);
  const sGroup = getCanonicalServiceGroup(name) || getCanonicalServiceGroup(id);
  return Boolean(vGroup && sGroup && vGroup === sGroup);
};

export default function VendorProductsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { partnerUser } = usePartnerAuth();
  const { products, toggleStock, addProduct, updateProduct, deleteProduct, refreshVendorData } = useVendor();
  const [refreshing, setRefreshing] = useState(false);

  const loadPetSub = useCallback(async () => {
    const s = await fetchPetSaleSubscriptionStatus().catch(() => null);
    if (s) setPetSubStatus(s);
    return s;
  }, []);

  useEffect(() => {
    loadPetSub();
    const unsub = navigation.addListener('focus', () => {
      loadPetSub();
    });
    return unsub;
  }, [navigation, loadPetSub]);

  const handlePullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshVendorData?.(), loadVendorRequests(), loadPetSub()]);
      checkOtaUpdate({ reloadImmediately: true });
    } finally {
      setRefreshing(false);
    }
  }, [refreshVendorData, loadPetSub]);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Dog Food');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('25');
  const [activeSection, setActiveSection] = useState('retail'); // 'retail' | 'pets' | 'grooming' | 'veterinary' | 'boarding' | 'services'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [stockFilter, setStockFilter] = useState('All Stock Status');
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [hasPetVan, setHasPetVan] = useState(false);
  const [businessTypes, setBusinessTypes] = useState(
    Array.isArray(partnerUser?.businessTypes) ? partnerUser.businessTypes : []
  );
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [platformServices, setPlatformServices] = useState([]);
  const [serviceRequests, setServiceRequests] = useState([]);
  const [selectedReqService, setSelectedReqService] = useState('');
  const [customReqService, setCustomReqService] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [petSubStatus, setPetSubStatus] = useState(null);
  const [subModalVisible, setSubModalVisible] = useState(false);
  const [pendingAfterSub, setPendingAfterSub] = useState(null);

  const loadVendorRequests = async () => {
    try {
      let token = null;
      for (const k of ['partnerToken', 'paw_partner_token', 'paw_vendor_token', 'token']) {
        token = await AsyncStorage.getItem(k);
        if (token) break;
      }
      if (!token) return;
      const res = await fetch('https://pawsnear.com/api/vendors/service-requests', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data?.success) {
        if (Array.isArray(data.availableServiceItems) && data.availableServiceItems.length > 0) {
          setPlatformServices(data.availableServiceItems);
        } else if (Array.isArray(data.availableServices) && data.availableServices.length > 0) {
          setPlatformServices(
            data.availableServices.map((s) =>
              typeof s === 'object' ? s : { id: s, name: s, description: '' }
            )
          );
        }
        if (Array.isArray(data.myBusinessTypes)) {
          setBusinessTypes(data.myBusinessTypes);
          if (data.myBusinessTypes.some((t) => String(t).toLowerCase().includes('van'))) {
            setHasPetVan(true);
          }
        }
        if (Array.isArray(data.requests)) setServiceRequests(data.requests);
      }
    } catch (_) {}
  };

  useEffect(() => {
    if (Array.isArray(partnerUser?.businessTypes) && partnerUser.businessTypes.length > 0 && businessTypes.length === 0) {
      setBusinessTypes(partnerUser.businessTypes);
    }
  }, [partnerUser?.businessTypes]);

  useEffect(() => {
    const unsub = navigation?.addListener?.('focus', () => {
      loadVendorRequests();
    });
    return unsub;
  }, [navigation]);
  const [filterCategories, setFilterCategories] = useState([
    'All Categories',
    'Food',
    'Treats',
    'Grooming',
    'Toys',
    'Beds',
    'Medicine',
    'Accessories',
  ]);

  useEffect(() => {
    fetch(`https://pawsnear.com/api/platform/app-categories?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((res) => {
        const list = res?.productCategories;
        if (Array.isArray(list) && list.length > 0) {
          const clean = list.filter((c) => {
            const lc = String(c || '').trim().toLowerCase();
            return c && lc !== 'all' && !lc.includes('pets for sale');
          });
          if (!clean.some((c) => String(c).toLowerCase().includes('accessor'))) {
            clean.push('Accessories');
          }
          setFilterCategories(['All Categories', ...clean]);
        }
      })
      .catch(() => {});

    (async () => {
      try {
        let token = null;
        for (const k of ['partnerToken', 'paw_partner_token', 'paw_vendor_token', 'token']) {
          token = await AsyncStorage.getItem(k);
          if (token) break;
        }
        if (!token) return;
        const [vanRes, profRes] = await Promise.all([
          fetch('https://pawsnear.com/api/van-services/vendor/my-services', {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch('https://pawsnear.com/api/vendors/profile', {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        const data = await vanRes.json().catch(() => null);
        if (data?.success && data.hasPetVan) setHasPetVan(true);
        const profData = await profRes.json().catch(() => null);
        if (profData?.success && Array.isArray(profData.vendor?.businessTypes)) {
          setBusinessTypes(profData.vendor.businessTypes);
          if (profData.vendor.businessTypes.some((t) => String(t).toLowerCase().includes('van'))) {
            setHasPetVan(true);
          }
        }
        await loadVendorRequests();
      } catch (_) {}
    })();
  }, []);

  const FILTER_CATEGORIES = filterCategories;
  const STOCK_FILTERS = ['All Stock Status', 'In Stock Only', 'Out of Stock Only'];

  const isPetSaleItem = (p) => {
    const c = (p?.category || '').toLowerCase();
    return c === 'pet-sale' || c.includes('pets for sale') || c.includes('pet-sale');
  };
  const isServiceItem = (p) => {
    const c = (p?.category || '').toLowerCase();
    return p?.type === 'service' || c.includes('service');
  };
  const isServiceCategoryMatch = (p, target) => {
    if (!isServiceItem(p)) return false;
    const text = `${p?.serviceCategory || ''} ${p?.category || ''}`.toLowerCase();
    if (target === 'grooming') return text.includes('groom') || text.includes('spa');
    if (target === 'veterinary') return text.includes('vet') || text.includes('clinic') || text.includes('vaccin');
    if (target === 'boarding') return text.includes('board') || text.includes('daycare') || text.includes('hostel');
    return text.includes(String(target || '').toLowerCase());
  };
  const isRetailItem = (p) => !isServiceItem(p) && !isPetSaleItem(p);

  const hasBType = (kws) => {
    if (!businessTypes || businessTypes.length === 0) return true;
    return businessTypes.some((t) => kws.some((k) => String(t || '').toLowerCase().includes(k)));
  };
  const showRetailTab = hasBType(['store', 'retail', 'food']) || products.some(isRetailItem);
  const showPetsTab = showRetailTab || hasBType(['pet', 'breed', 'kennel', 'sale']) || products.some(isPetSaleItem);
  const showGroomingTab = hasBType(['groom', 'spa']) || products.some((p) => isServiceCategoryMatch(p, 'grooming'));
  const showVetTab = hasBType(['vet', 'clinic']) || products.some((p) => isServiceCategoryMatch(p, 'veterinary'));
  const showBoardingTab = hasBType(['board', 'hostel', 'daycare']) || products.some((p) => isServiceCategoryMatch(p, 'boarding'));
  const isBuiltinBType = (t) => {
    const l = String(t || '').toLowerCase();
    return ['store', 'retail', 'food', 'vet', 'clinic', 'groom', 'spa', 'board', 'hostel', 'daycare', 'van'].some((k) => l.includes(k));
  };
  const customBusinessServices = (businessTypes || []).filter((t) => !isBuiltinBType(t));

  useEffect(() => {
    const visible = [
      showRetailTab && 'retail',
      showPetsTab && 'pets',
      showVetTab && 'veterinary',
      showGroomingTab && 'grooming',
      showBoardingTab && 'boarding',
      ...customBusinessServices.map((c) => `custom:${c}`),
    ].filter(Boolean);
    if (visible.length > 0 && !visible.includes(activeSection)) {
      setActiveSection(visible[0]);
    }
  }, [showRetailTab, showPetsTab, showVetTab, showGroomingTab, showBoardingTab, customBusinessServices.join(',')]);

  const matchesProductCategory = (p, filterVal) => {
    const f = String(filterVal || '').trim().toLowerCase();
    if (!f || f === 'all categories' || f === 'all') return true;
    if (f === 'pets for sale' || f === 'pet-sale') return isPetSaleItem(p);
    if (isPetSaleItem(p)) return false;

    const rawCat = String(p?.category || '').trim().toLowerCase();
    const rawSub = String(p?.subcategory || p?.subCategory || '').trim().toLowerCase();
    const combined = `${rawCat} ${rawSub}`.trim();

    if (combined.includes(f)) return true;
    if (rawCat && rawCat !== 'general' && f.includes(rawCat)) return true;
    if (rawSub && rawSub !== 'general' && f.includes(rawSub)) return true;

    const CATEGORY_ALIASES = {
      food: ['food', 'nutrition', 'kibble', 'meal', 'diet', 'dry food', 'wet food', 'pet food'],
      treats: ['treat', 'chew', 'biscuit', 'snack', 'jerky'],
      grooming: ['groom', 'shampoo', 'conditioner', 'brush', 'comb', 'wipe', 'spray', 'bath', 'soap'],
      toys: ['toy', 'ball', 'plush', 'scratcher', 'rope', 'teaser'],
      beds: ['bed', 'cushion', 'mattress', 'kennel', 'house', 'mat'],
      medicine: ['medicin', 'pharma', 'health', 'supplement', 'tablet', 'syrup', 'drop', 'vitamin', 'deworm'],
      accessories: ['accessor', 'collar', 'leash', 'harness', 'bowl', 'feeder', 'carrier', 'belt', 'tag'],
    };

    for (const [key, kws] of Object.entries(CATEGORY_ALIASES)) {
      if (f.includes(key) || kws.some((k) => f.includes(k))) {
        if (kws.some((k) => combined.includes(k))) return true;
        // Fallback for items saved under generic category like 'Pet Store' or empty
        if (!rawCat || rawCat === 'general' || rawCat === 'pet store' || rawCat === 'other') {
          const itemTitle = `${p?.name || ''} ${p?.title || ''}`.toLowerCase();
          if (kws.some((k) => itemTitle.includes(k))) return true;
        }
        return false;
      }
    }
    return false;
  };

  const filteredProducts = products.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      (p.name || '').toLowerCase().includes(q) ||
      (p.brand || '').toLowerCase().includes(q) ||
      (p.petType || '').toLowerCase().includes(q);
    const matchSection =
      activeSection === 'pets'
        ? isPetSaleItem(p)
        : activeSection === 'grooming'
          ? isServiceCategoryMatch(p, 'grooming')
          : activeSection === 'veterinary'
            ? isServiceCategoryMatch(p, 'veterinary')
            : activeSection === 'boarding'
              ? isServiceCategoryMatch(p, 'boarding')
              : activeSection.startsWith('custom:')
                ? isServiceCategoryMatch(p, activeSection.replace('custom:', ''))
                : activeSection === 'services'
                  ? isServiceItem(p)
                  : isRetailItem(p);
    const matchCat = matchesProductCategory(p, selectedCategory);
    const effStock =
      Array.isArray(p.variants) && p.variants.length > 0 && p.variants.some((v) => v && v.stock !== undefined)
        ? p.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
        : Number(p.stock ?? p.stockCount ?? 0) || 0;
    const itemInStock = effStock > 0 && p.inStock !== false;
    const matchStock =
      stockFilter === 'All Stock Status' ||
      (stockFilter === 'In Stock Only' ? itemInStock : !itemInStock);
    return matchSearch && matchSection && matchCat && matchStock;
  });

  const openAddModal = async () => {
    if (activeSection === 'pets') {
      const fresh = await loadPetSub();
      const isAct = fresh ? fresh.hasActiveSubscription : petSubStatus?.hasActiveSubscription;
      if (!isAct) {
        setPendingAfterSub({ type: 'add' });
        setSubModalVisible(true);
        return;
      }
      navigation.navigate('VendorAddProduct', { mode: 'pets' });
      return;
    }
    if (activeSection === 'grooming') {
      navigation.navigate('VendorAddProduct', { mode: 'services', defaultServiceCategory: 'Pet Grooming & Spa' });
      return;
    }
    if (activeSection === 'veterinary') {
      navigation.navigate('VendorAddProduct', { mode: 'services', defaultServiceCategory: 'Veterinary Consultation' });
      return;
    }
    if (activeSection === 'boarding') {
      navigation.navigate('VendorAddProduct', { mode: 'services', defaultServiceCategory: 'Pet Boarding & Daycare' });
      return;
    }
    if (activeSection.startsWith('custom:')) {
      navigation.navigate('VendorAddProduct', { mode: 'services', defaultServiceCategory: activeSection.replace('custom:', '') });
      return;
    }
    navigation.navigate('VendorAddProduct', { mode: activeSection });
  };

  const openEditModal = async (item) => {
    const isPet = isPetSaleItem(item);
    if (isPet) {
      const fresh = await loadPetSub();
      const isAct = fresh ? fresh.hasActiveSubscription : petSubStatus?.hasActiveSubscription;
      if (!isAct) {
        setPendingAfterSub({ type: 'edit', item });
        setSubModalVisible(true);
        return;
      }
    }
    const itemMode = isPet ? 'pets' : isServiceItem(item) ? 'services' : 'retail';
    navigation.navigate('VendorAddProduct', { product: item, mode: itemMode });
  };

  const addBtnLabel =
    activeSection === 'pets'
      ? 'Add Pet for Sale'
      : activeSection === 'grooming'
        ? 'Add Grooming'
        : activeSection === 'veterinary'
          ? 'Add Vet Service'
          : activeSection === 'boarding'
            ? 'Add Boarding'
            : activeSection.startsWith('custom:')
              ? `Add ${activeSection.replace('custom:', '').slice(0, 14)}`
              : activeSection === 'services'
                ? 'Add Service'
                : 'Add Product';

  const handleSubmitServiceRequest = async () => {
    const targetName = selectedReqService === '__custom__' ? customReqService.trim() : selectedReqService.trim();
    if (!targetName) {
      Alert.alert('Required', 'Please select or enter a service name to request.');
      return;
    }
    setSubmittingReq(true);
    try {
      let token = null;
      for (const k of ['partnerToken', 'paw_partner_token', 'paw_vendor_token', 'token']) {
        token = await AsyncStorage.getItem(k);
        if (token) break;
      }
      const res = await fetch('https://pawsnear.com/api/vendors/service-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ serviceName: targetName, note: reqNote.trim() }),
      });
      const data = await res.json();
      if (data?.success) {
        Alert.alert('Request Sent', data.message || `Approval request for "${targetName}" sent to Admin!`);
        setSelectedReqService('');
        setCustomReqService('');
        setReqNote('');
        await loadVendorRequests();
      } else {
        Alert.alert('Notice', data?.message || 'Could not send request.');
      }
    } catch (e) {
      Alert.alert('Error', e.message || 'Network error.');
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleSaveProduct = () => {
    if (!name || !price) {
      Alert.alert('Required', 'Please enter product name and selling price');
      return;
    }
    if (editingId && typeof updateProduct === 'function') {
      updateProduct(editingId, {
        name,
        category,
        price: Number(price),
        stock: Number(stock) || 20,
      });
      setModalVisible(false);
      Alert.alert('Success', 'Product updated!');
      return;
    }
    addProduct({
      name,
      category,
      price: Number(price),
      stock: Number(stock) || 20,
      image: 'https://images.unsplash.com/photo-1589924691995-400dc9ecc119?auto=format&fit=crop&w=600&q=80'
    });
    setName('');
    setPrice('');
    setModalVisible(false);
    Alert.alert('Success', 'Product added to your store catalog!');
  };

  return (
    <SafeScreen backgroundColor={colors.background}>
      <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1, marginRight: 8 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>Inventory & Catalog</Text>
          <Text style={styles.headerSubtitle}>{products.length} SKUs in your store</Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={openAddModal}
        >
          <Ionicons name="add" size={15} color={colors.white} />
          <Text style={styles.addBtnText}>{addBtnLabel}</Text>
        </TouchableOpacity>
      </View>

      {/* Section Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, flexShrink: 0, marginBottom: 10 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 4, alignItems: 'center', gap: 8 }}
      >
        {[
          ...(showRetailTab ? [{ id: 'retail', label: `📦 Pet Store (${products.filter(isRetailItem).length})` }] : []),
          ...(showPetsTab ? [{ id: 'pets', label: `🐾 Pets for Sale (${products.filter(isPetSaleItem).length})` }] : []),
          ...(showVetTab ? [{ id: 'veterinary', label: `🩺 Vet Clinic (${products.filter((p) => isServiceCategoryMatch(p, 'veterinary')).length})` }] : []),
          ...(showGroomingTab ? [{ id: 'grooming', label: `✂️ Pet Grooming (${products.filter((p) => isServiceCategoryMatch(p, 'grooming')).length})` }] : []),
          ...(showBoardingTab ? [{ id: 'boarding', label: `🏨 Pet Boarding (${products.filter((p) => isServiceCategoryMatch(p, 'boarding')).length})` }] : []),
          ...(hasPetVan ? [{ id: 'pet-van', label: '🚐 Mobile Pet Van' }] : []),
          ...customBusinessServices.map((c) => ({
            id: `custom:${c}`,
            label: `✨ ${c} (${products.filter((p) => isServiceCategoryMatch(p, c)).length})`,
          })),
          { id: 'request-new', label: '+ Request New Services' },
        ].map((tab) => (
          <TouchableOpacity
            key={tab.id}
            onPress={() => {
              if (tab.id === 'pet-van') {
                navigation.navigate('VendorPetVan');
                return;
              }
              if (tab.id === 'request-new') {
                setSelectedReqService('');
                loadVendorRequests();
                setReqModalOpen(true);
                return;
              }
              setActiveSection(tab.id);
            }}
            style={{
              minHeight: 36,
              justifyContent: 'center',
              alignItems: 'center',
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 12,
              backgroundColor:
                tab.id === 'request-new'
                  ? '#0F172A'
                  : activeSection === tab.id
                    ? colors.vendor
                    : colors.surface,
              borderWidth: 1,
              borderColor:
                tab.id === 'request-new'
                  ? '#0F172A'
                  : activeSection === tab.id
                    ? colors.vendor
                    : colors.surfaceBorder,
            }}
          >
            <Text style={{ fontSize: 12, lineHeight: 16, includeFontPadding: false, fontWeight: '800', color: tab.id === 'request-new' || activeSection === tab.id ? '#FFF' : colors.textSecondary }}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Search & Dropdown Filters */}
      <View style={{ paddingHorizontal: 16, marginBottom: 10, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.surfaceBorder, paddingHorizontal: 12 }}>
          <Ionicons name="search" size={16} color={colors.textMuted} />
          <TextInput
            style={{ flex: 1, paddingVertical: 9, paddingHorizontal: 8, fontSize: 13, color: '#111827' }}
            placeholder="Search products by title, pet type, or brand..."
            placeholderTextColor="#4B5563"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {activeSection !== 'pets' && (
            <TouchableOpacity
              style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.surfaceBorder, paddingHorizontal: 10, paddingVertical: 8 }}
              onPress={() => setCatModalOpen(true)}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary }} numberOfLines={1}>{selectedCategory}</Text>
              <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.surfaceBorder, paddingHorizontal: 10, paddingVertical: 8 }}
            onPress={() => setStockModalOpen(true)}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary }} numberOfLines={1}>{stockFilter}</Text>
            <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      {activeSection === 'pets' && (
        <View
          style={{
            marginHorizontal: 16,
            marginBottom: 10,
            padding: 12,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: petSubStatus?.hasActiveSubscription ? '#A7F3D0' : '#FECACA',
            backgroundColor: petSubStatus?.hasActiveSubscription ? '#ECFDF5' : '#FEF2F2',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12.5, fontWeight: '900', color: petSubStatus?.hasActiveSubscription ? '#065F46' : '#991B1B' }}>
              {petSubStatus?.hasActiveSubscription
                ? `Plan Active: ${petSubStatus.subscription?.planName}`
                : 'Subscription Required for Pets for Sale'}
            </Text>
            <Text style={{ fontSize: 11, fontWeight: '600', color: petSubStatus?.hasActiveSubscription ? '#047857' : '#B91C1C', marginTop: 2 }}>
              {petSubStatus?.hasActiveSubscription
                ? `Valid till ${formatSubDate(petSubStatus.subscription?.endDate)} (${petSubStatus.daysRemaining}d left)`
                : petSubStatus?.latestSubscription
                  ? `Expired on ${formatSubDate(petSubStatus.latestSubscription.endDate)}. Renew to post/show pets.`
                  : 'Subscribe & pay to list Pets for Sale on Paws Near Partner.'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              setPendingAfterSub(null);
              setSubModalVisible(true);
            }}
            style={{
              backgroundColor: petSubStatus?.hasActiveSubscription ? '#FFFFFF' : '#DC2626',
              paddingHorizontal: 11,
              paddingVertical: 7,
              borderRadius: 9,
              borderWidth: petSubStatus?.hasActiveSubscription ? 1 : 0,
              borderColor: '#6EE7B7',
            }}
          >
            <Text style={{ fontSize: 11.5, fontWeight: '900', color: petSubStatus?.hasActiveSubscription ? '#065F46' : '#FFFFFF' }}>
              {petSubStatus?.hasActiveSubscription ? 'Extend' : 'Subscribe'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Product List (2-column Grid) */}
      <FlatList
        data={filteredProducts}
        numColumns={2}
        columnWrapperStyle={filteredProducts.length > 0 ? { justifyContent: 'space-between' } : undefined}
        keyExtractor={item => item.id}
        contentContainerStyle={[styles.listContent, { paddingBottom: 110 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handlePullRefresh}
            colors={[colors.vendor]}
            tintColor={colors.vendor}
          />
        }
        ListEmptyComponent={
          <View style={{ alignItems: 'center', paddingVertical: 48 }}>
            <Ionicons name="cube-outline" size={44} color={colors.textMuted} />
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.textSecondary, marginTop: 10 }}>
              {activeSection === 'pets'
                ? 'No pets for sale listed yet'
                : activeSection === 'grooming'
                  ? 'No pet grooming services added yet'
                  : activeSection === 'veterinary'
                    ? 'No veterinary clinic services added yet'
                    : activeSection === 'boarding'
                      ? 'No pet boarding packages added yet'
                      : 'No products listed in your store catalog yet'}
            </Text>
            <TouchableOpacity style={[styles.addBtn, { marginTop: 14 }]} onPress={openAddModal}>
              <Ionicons name="add" size={18} color={colors.white} />
              <Text style={styles.addBtnText}>{addBtnLabel}</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => {
          const validVarPrices = Array.isArray(item.variants)
            ? item.variants.map((v) => Number(v.price) || 0).filter((n) => n > 0)
            : [];
          const displayPrice = validVarPrices.length > 0 ? Math.min(...validVarPrices) : item.price;
          return (
          <View style={styles.productCard}>
            <Image source={{ uri: item.image }} style={styles.productImg} />
            <Text style={styles.productCategory}>{item.category}</Text>
            <Text style={styles.productName} numberOfLines={2}>{item.name}</Text>
            <Text style={styles.productPrice}>
              {validVarPrices.length > 0 ? `From ₹${displayPrice}` : `₹${displayPrice}`}
            </Text>
            {!isServiceItem(item) ? (
              <Text style={styles.stockCount} numberOfLines={2}>
                {Array.isArray(item.variants) && item.variants.length > 0
                  ? item.variants.map((v) => `${v.label}: ${v.stock ?? item.stock ?? 0}`).join(' · ')
                  : `Stock: ${item.stock}`}
              </Text>
            ) : (
              <Text
                style={[
                  styles.stockCount,
                  { color: item.inStock ? '#15803D' : '#DC2626', fontWeight: '800' },
                ]}
                numberOfLines={1}
              >
                {item.inStock ? 'Accepting Bookings' : 'Bookings Paused'}
              </Text>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
              <TouchableOpacity
                onPress={() => openEditModal(item)}
                style={{ backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 }}
              >
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#B45309' }}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  Alert.alert('Delete Product', `Remove "${item.name}" from catalog?`, [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => deleteProduct?.(item.id) },
                  ]);
                }}
                style={{ backgroundColor: '#FEE2E2', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 }}
              >
                <Ionicons name="trash-outline" size={14} color="#DC2626" />
              </TouchableOpacity>
              <Switch
                value={item.inStock}
                onValueChange={() => toggleStock(item.id)}
                trackColor={{ false: '#EF4444', true: '#22C55E' }}
                thumbColor={colors.white}
              />
            </View>
          </View>
          );
        }}
      />

      {/* Add Product Modal */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
            <Text style={styles.modalTitle}>Add New Pet Product 📦</Text>

            <Text style={styles.inputLabel}>Product Title</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Grain Free Salmon Dog Kibble"
              placeholderTextColor={colors.textMuted}
              value={name}
              onChangeText={setName}
            />

            <Text style={styles.inputLabel}>Category</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Dog Food / Cat Food / Toys"
              placeholderTextColor={colors.textMuted}
              value={category}
              onChangeText={setCategory}
            />

            <View style={styles.formRow}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={styles.inputLabel}>Selling Price (₹)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 1299"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  value={price}
                  onChangeText={setPrice}
                />
              </View>
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text style={styles.inputLabel}>Initial Stock</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 25"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  value={stock}
                  onChangeText={setStock}
                />
              </View>
            </View>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveProduct}
              >
                <Text style={styles.saveText}>Save Product</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <PetSaleSubscriptionModal
        visible={subModalVisible}
        partnerUser={partnerUser}
        initialStatus={petSubStatus}
        onClose={() => {
          setSubModalVisible(false);
          setPendingAfterSub(null);
        }}
        onActivated={(nextStatus) => {
          setPetSubStatus(nextStatus);
          setSubModalVisible(false);
          const pending = pendingAfterSub;
          setPendingAfterSub(null);
          if (pending?.type === 'add') {
            navigation.navigate('VendorAddProduct', { mode: 'pets' });
          } else if (pending?.type === 'edit' && pending.item) {
            navigation.navigate('VendorAddProduct', { product: pending.item, mode: 'pets' });
          }
        }}
      />
    </View>
      {/* Category Filter Dropdown */}
      <Modal visible={catModalOpen} transparent animationType="fade" onRequestClose={() => setCatModalOpen(false)}>
        <TouchableOpacity style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', padding: 24 }} activeOpacity={1} onPress={() => setCatModalOpen(false)}>
          <View style={{ backgroundColor: colors.surface, borderRadius: 18, padding: 16, maxHeight: '70%' }}>
            <ScrollView showsVerticalScrollIndicator={false}>
              {FILTER_CATEGORIES.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={{ paddingVertical: 12, paddingHorizontal: 10, borderRadius: 10, backgroundColor: selectedCategory === c ? '#FFF7ED' : 'transparent' }}
                  onPress={() => { setSelectedCategory(c); setCatModalOpen(false); }}
                >
                  <Text style={{ fontSize: 14, fontWeight: selectedCategory === c ? '800' : '600', color: selectedCategory === c ? colors.vendor : colors.textPrimary }}>{c}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Stock Filter Dropdown */}
      <Modal visible={stockModalOpen} transparent animationType="fade" onRequestClose={() => setStockModalOpen(false)}>
        <TouchableOpacity style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', padding: 24 }} activeOpacity={1} onPress={() => setStockModalOpen(false)}>
          <View style={{ backgroundColor: colors.surface, borderRadius: 18, padding: 16 }}>
            {STOCK_FILTERS.map((s) => (
              <TouchableOpacity
                key={s}
                style={{ paddingVertical: 12, paddingHorizontal: 10, borderRadius: 10, backgroundColor: stockFilter === s ? '#FFF7ED' : 'transparent' }}
                onPress={() => { setStockFilter(s); setStockModalOpen(false); }}
              >
                <Text style={{ fontSize: 14, fontWeight: stockFilter === s ? '800' : '600', color: stockFilter === s ? colors.vendor : colors.textPrimary }}>{s}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
      {/* Request New Services Modal */}
      <Modal visible={reqModalOpen} transparent animationType="slide" onRequestClose={() => setReqModalOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.52)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: '#FFFFFF', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, maxHeight: '88%' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <Text style={{ fontSize: 18, fontWeight: '900', color: '#0F172A' }}>Request New Services</Text>
              <TouchableOpacity onPress={() => setReqModalOpen(false)}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 12, color: '#64748B', marginBottom: 14 }}>
              Send a request to Admin to unlock new platform services for your store.
            </Text>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A', marginBottom: 8 }}>
                Select Onboarding Platform Service
              </Text>
              {(platformServices.length > 0 ? platformServices : DEFAULT_ONBOARDING_SERVICES).map((rawSrv) => {
                const srv = typeof rawSrv === 'object' ? rawSrv : { id: rawSrv, name: rawSrv, description: '' };
                const srvLabel = srv.name || srv.id;
                const owned = (businessTypes || []).some((b) => matchesServiceItem(b, srv));
                const pending = serviceRequests.find((r) => r.status === 'pending' && matchesServiceItem(r.serviceName, srv));
                const selected = selectedReqService === srvLabel;
                return (
                  <TouchableOpacity
                    key={srv.id || srvLabel}
                    disabled={owned || !!pending}
                    onPress={() => setSelectedReqService(srvLabel)}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: 12,
                      borderRadius: 12,
                      marginBottom: 8,
                      borderWidth: 1,
                      borderColor: owned ? '#A7F3D0' : pending ? '#FDE68A' : selected ? '#F59E0B' : '#E2E8F0',
                      backgroundColor: owned ? '#ECFDF5' : pending ? '#FFFBEB' : selected ? '#FEF3C7' : '#F8FAFC',
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: '#0F172A' }}>{srvLabel}</Text>
                      {!!srv.description && (
                        <Text style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>{srv.description}</Text>
                      )}
                    </View>
                    {owned ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#D1FAE5', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                        <Ionicons name="checkmark-circle" size={14} color="#059669" />
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#059669' }}>Selected</Text>
                      </View>
                    ) : pending ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                        <Ionicons name="time-outline" size={13} color="#D97706" />
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#D97706' }}>Pending</Text>
                      </View>
                    ) : selected ? (
                      <Ionicons name="checkmark-circle" size={18} color="#D97706" />
                    ) : null}
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                onPress={() => setSelectedReqService('__custom__')}
                style={{
                  padding: 12,
                  borderRadius: 12,
                  marginBottom: 10,
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: selectedReqService === '__custom__' ? '#F59E0B' : '#CBD5E1',
                  backgroundColor: selectedReqService === '__custom__' ? '#FEF3C7' : '#FFFFFF',
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#0F172A' }}>+ Other Custom Service</Text>
              </TouchableOpacity>

              {selectedReqService === '__custom__' && (
                <TextInput
                  style={[styles.input, { backgroundColor: '#FFFFFF', marginBottom: 10 }]}
                  placeholder="Enter custom service name (e.g. Pet Training)"
                  placeholderTextColor="#94A3B8"
                  value={customReqService}
                  onChangeText={setCustomReqService}
                />
              )}

              <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A', marginBottom: 6, marginTop: 4 }}>
                Note for Admin (Optional)
              </Text>
              <TextInput
                style={[styles.input, { backgroundColor: '#FFFFFF', height: 68, textAlignVertical: 'top' }]}
                multiline
                placeholder="Tell Admin about your team, setup or experience..."
                placeholderTextColor="#94A3B8"
                value={reqNote}
                onChangeText={setReqNote}
              />

              {serviceRequests.length > 0 && (
                <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0' }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A', marginBottom: 8 }}>
                    Your Requests
                  </Text>
                  {serviceRequests.map((r) => (
                    <View key={r._id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155', flex: 1 }}>{r.serviceName}</Text>
                      <Text style={{
                        fontSize: 11,
                        fontWeight: '800',
                        textTransform: 'uppercase',
                        color: r.status === 'approved' ? '#059669' : r.status === 'rejected' ? '#DC2626' : '#D97706'
                      }}>
                        {r.status}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity
                style={[styles.cancelBtn, { backgroundColor: '#F1F5F9' }]}
                onPress={() => setReqModalOpen(false)}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#334155' }}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, { opacity: submittingReq || !selectedReqService ? 0.6 : 1 }]}
                disabled={submittingReq || !selectedReqService}
                onPress={handleSubmitServiceRequest}
              >
                {submittingReq ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>Send Approval Request</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <PetSaleSubscriptionModal
        visible={subModalVisible}
        partnerUser={partnerUser}
        initialStatus={petSubStatus}
        onClose={() => {
          setSubModalVisible(false);
          setPendingAfterSub(null);
        }}
        onActivated={(nextStatus) => {
          setPetSubStatus(nextStatus);
          setSubModalVisible(false);
          const pending = pendingAfterSub;
          setPendingAfterSub(null);
          if (pending?.type === 'add') {
            navigation.navigate('VendorAddProduct', { mode: 'pets' });
          } else if (pending?.type === 'edit' && pending.item) {
            navigation.navigate('VendorAddProduct', { product: pending.item, mode: 'pets' });
          }
        }}
      />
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
    fontSize: 19,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  addBtn: {
    backgroundColor: colors.vendor,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 3,
  },
  addBtnText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '800',
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  productCard: {
    width: '48.5%',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 10,
    flexDirection: 'column',
    alignItems: 'stretch',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  productImg: {
    width: '100%',
    height: 110,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: colors.background,
    resizeMode: 'cover',
  },
  productInfo: {
    flex: 1,
    marginLeft: 12,
  },
  productCategory: {
    fontSize: 10,
    color: colors.textMuted,
    textTransform: 'uppercase',
    fontWeight: '700',
  },
  productName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    marginVertical: 2,
  },
  productPrice: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.accent,
  },
  stockCount: {
    fontSize: 10,
    color: colors.textSecondary,
  },
  stockToggleGroup: {
    alignItems: 'center',
    gap: 4,
  },
  stockStatusLabel: {
    fontSize: 10,
    fontWeight: '800',
  },
  textGreen: {
    color: '#22C55E',
  },
  textRed: {
    color: '#EF4444',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.textPrimary,
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 4,
    marginTop: 8,
  },
  input: {
    backgroundColor: colors.surfaceLight,
    borderRadius: 10,
    padding: 10,
    fontSize: 13,
    color: colors.textPrimary,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  formRow: {
    flexDirection: 'row',
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: colors.surfaceLight,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  saveBtn: {
    flex: 2,
    backgroundColor: colors.vendor,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.white,
  },
});

