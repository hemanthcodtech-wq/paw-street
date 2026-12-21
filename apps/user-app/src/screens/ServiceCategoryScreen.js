import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  TextInput,
  RefreshControl,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { useAuth } from '../context/AuthContext';
import { getAccurateDistanceKm, useRoadDistances, formatDistanceLabel } from '../services/geocoding';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const SERVICES_CACHE_KEY = 'paw_services_cache';

function getCategoryTheme(categoryName) {
  const lower = String(categoryName || '').toLowerCase();
  if (lower.includes('vet') || lower.includes('clinic')) {
    return {
      title: 'Veterinary Clinic',
      subtitle: 'Book clinic appointments, vaccinations & doctor consultations',
      icon: 'medkit',
      accent: '#023047',
      iconColor: '#D97706',
      accentBg: '#FEF3C7',
      ctaText: 'Book Appointment →',
      emptyHint: 'Veterinary clinics have not added any packages yet. Check back soon.',
    };
  }
  if (lower.includes('groom')) {
    return {
      title: 'Pet Grooming',
      subtitle: 'Compare grooming packages, baths, haircuts & doorstep spa',
      icon: 'cut',
      accent: '#023047',
      iconColor: '#D97706',
      accentBg: '#FEF3C7',
      ctaText: 'View & Book →',
      emptyHint: 'Pet groomers have not added any grooming packages yet. Check back soon.',
    };
  }
  if (lower.includes('board') || lower.includes('hostel')) {
    return {
      title: 'Pet Boarding',
      subtitle: 'Compare pet hostels, AC/Non-AC rooms & daily rates',
      icon: 'home',
      accent: '#023047',
      iconColor: '#D97706',
      accentBg: '#FEF3C7',
      ctaText: 'Check Slots & Book →',
      emptyHint: 'Pet boarding hostels have not added any packages yet. Check back soon.',
    };
  }
  return {
    title: categoryName || 'Pet Services',
    subtitle: 'Compare verified partner packages & book directly',
    icon: 'paw',
    accent: '#023047',
    iconColor: '#D97706',
    accentBg: '#FEF3C7',
    ctaText: 'View & Book →',
    emptyHint: `No ${categoryName || 'service'} packages listed yet. Check back soon.`,
  };
}

function matchesServiceCategory(product, filterKey, categoryName) {
  const hay = `${product?.serviceCategory || ''} ${product?.category || ''} ${product?.title || ''}`.toLowerCase();
  const target = `${filterKey || ''} ${categoryName || ''}`.toLowerCase();
  if (target.includes('vet') || target.includes('clinic')) {
    return /vet|clinic|doctor|vaccin|consult/i.test(hay);
  }
  if (target.includes('groom')) {
    return /groom|bath|spa|haircut|nail|trim/i.test(hay);
  }
  if (target.includes('board') || target.includes('hostel')) {
    return /board|hostel|daycare|sitting/i.test(hay);
  }
  const cleanKey = String(filterKey || categoryName || '').trim().toLowerCase();
  return cleanKey ? hay.includes(cleanKey) : true;
}

function normalizeServiceList(rawList, userLat, userLng, fallbackCategory, filterKey) {
  const arr = Array.isArray(rawList) ? rawList : [];
  return arr
    .filter((p) => p && (p.type === 'service' || (p.category || '').toLowerCase().includes('service') || p.availableSlots || p.boardingConfig))
    .map((p) => {
      const vendorObj = typeof p.vendor === 'object' && p.vendor ? p.vendor : null;
      const loc = p.serviceLocation?.lat
        ? p.serviceLocation
        : p.effectiveLocation?.lat
          ? p.effectiveLocation
          : p.vendorLocation?.lat
            ? p.vendorLocation
            : vendorObj?.location || null;

      const distKm =
        loc?.lat && loc?.lng
          ? getAccurateDistanceKm({ lat: userLat, lng: userLng }, Number(loc.lat), Number(loc.lng))
          : null;

      const rawImg = p.image || p.primaryImage || (Array.isArray(p.images) ? p.images[0] : '') || vendorObj?.photos?.storeFront || '';
      const resolvedImage = !rawImg
        ? ''
        : rawImg.startsWith('http://') || rawImg.startsWith('https://') || rawImg.startsWith('data:')
          ? rawImg
          : rawImg.startsWith('/')
            ? `https://pawsnear.com${rawImg}`
            : `https://pawsnear.com/${rawImg}`;

      return {
        id: String(p._id || p.id),
        title: p.title || p.name || fallbackCategory,
        category: p.serviceCategory || (p.category || '').replace(/^Service\s*-\s*/i, '') || fallbackCategory,
        provider: p.provider || p.vendorName || vendorObj?.storeName || 'Verified Pet Center',
        vendorId: String(vendorObj?._id || p.vendorId || p.vendor || ''),
        price: Number(p.price || 0),
        mrp: Number(p.mrp || 0),
        visitingFee: Number(p.visitingFee || 0),
        deliveryChannel: p.deliveryChannel || 'clinic',
        petType: p.petType || 'Dogs & Cats',
        features: Array.isArray(p.features) ? p.features : [],
        rating: Number(p.rating || vendorObj?.rating || 4.8),
        image: resolvedImage,
        description: p.description || '',
        consultationContact: p.consultationContact || null,
        availableSlots: Array.isArray(p.availableSlots) ? p.availableSlots : [],
        variants: Array.isArray(p.variants) ? p.variants : [],
        boardingConfig: p.boardingConfig || null,
        isPaused: Boolean(p.isPaused) || (typeof p.stock === 'number' && p.stock <= 0),
        isAcceptingBookings: p.isAcceptingBookings !== undefined
          ? Boolean(p.isAcceptingBookings)
          : !(Boolean(p.isPaused) || (typeof p.stock === 'number' && p.stock <= 0)),
        serviceLocation: p.serviceLocation || null,
        vendorLocation: p.vendorLocation || vendorObj?.location || null,
        distanceKm: distKm,
      };
    })
    .filter((s) => matchesServiceCategory(s, filterKey, fallbackCategory))
    .sort((a, b) => {
      if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
      return 0;
    });
}

export default function ServiceCategoryScreen({ navigation, route }) {
  const { selectedLocation } = useAuth();
  const categoryName = route?.params?.category || 'Veterinary Clinic';
  const filterKey = route?.params?.filterKey || categoryName;
  const theme = useMemo(() => getCategoryTheme(categoryName), [categoryName]);
  const userLat = selectedLocation?.lat || 17.4156;
  const userLng = selectedLocation?.lng || 78.435;

  const [services, setServices] = useState(() => {
    const pre = route?.params?.preloadedServices;
    if (Array.isArray(pre)) {
      return normalizeServiceList(pre, userLat, userLng, categoryName, filterKey);
    }
    return [];
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const roadRev = useRoadDistances(selectedLocation, services);

  // Instant hydration from AsyncStorage cache if preloadedServices wasn't passed
  useEffect(() => {
    if (Array.isArray(route?.params?.preloadedServices)) return;
    AsyncStorage.getItem(SERVICES_CACHE_KEY)
      .then((cached) => {
        if (!cached) return;
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          setServices(normalizeServiceList(parsed, userLat, userLng, categoryName, filterKey));
        }
      })
      .catch(() => {});
  }, [categoryName, filterKey, route?.params?.preloadedServices, userLat, userLng]);

  const loadData = useCallback(async () => {
    try {
      const bust = Date.now();
      const res = await fetch(`${API_URL}/products?type=service&t=${bust}`, { cache: 'no-store' });
      const data = await res.json();
      const list = Array.isArray(data?.products) ? data.products : [];
      AsyncStorage.setItem(SERVICES_CACHE_KEY, JSON.stringify(list)).catch(() => {});
      setServices(normalizeServiceList(list, userLat, userLng, categoryName, filterKey));
    } catch (_) {
      // Keep cached/preloaded state on transient network errors
    } finally {
      setRefreshing(false);
    }
  }, [categoryName, filterKey, userLat, userLng]);

  useEffect(() => {
    loadData();
    const unsub = navigation?.addListener?.('focus', loadData);
    return unsub;
  }, [navigation, loadData]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = services
      .map((s) => {
        const loc = s.serviceLocation?.lat ? s.serviceLocation : s.vendorLocation;
        const distKm =
          loc?.lat && loc?.lng
            ? getAccurateDistanceKm({ lat: userLat, lng: userLng }, Number(loc.lat), Number(loc.lng))
            : s.distanceKm;
        return { ...s, distanceKm: distKm };
      })
      .sort((a, b) => {
        if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
        return 0;
      });
    if (!q) return list;
    return list.filter((s) =>
      `${s.title} ${s.provider} ${s.category} ${s.vendorLocation?.address || ''} ${s.vendorLocation?.city || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [services, searchQuery, userLat, userLng, roadRev]);

  const renderBoardingRates = (item) => {
    const pricing = item.boardingConfig?.pricing;
    if (!pricing) return null;
    const acDay = Number(pricing?.ac?.day || 0);
    const nonAcDay = Number(pricing?.nonAc?.day || 0);
    const acHour = Number(pricing?.ac?.hour || 0);
    const nonAcHour = Number(pricing?.nonAc?.hour || 0);
    const bCap = item.boardingConfig?.capacity;
    const bOcc = item.boardingConfig?.occupied;
    const hasCap = bCap && (Number(bCap.nonAc) > 0 || Number(bCap.ac) > 0);
    const totalSlots = hasCap
      ? Math.max(0, Math.floor(Number(bCap.nonAc) || 0)) + Math.max(0, Math.floor(Number(bCap.ac) || 0))
      : (Array.isArray(item.boardingConfig?.slots) ? item.boardingConfig.slots.length : 0);
    const occupiedSlots = hasCap
      ? Math.max(0, Math.floor(Number(bOcc?.nonAc) || 0)) + Math.max(0, Math.floor(Number(bOcc?.ac) || 0))
      : (Array.isArray(item.boardingConfig?.slots) ? item.boardingConfig.slots.filter((s) => s.isOccupied).length : 0);
    const freeSlots = Math.max(0, totalSlots - occupiedSlots);

    return (
      <View style={styles.extraMetaRow}>
        {nonAcDay > 0 && (
          <View style={styles.metaChip}>
            <Text style={styles.metaChipText}>Non-AC ₹{nonAcDay}/day</Text>
          </View>
        )}
        {acDay > 0 && (
          <View style={[styles.metaChip, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
            <Text style={[styles.metaChipText, { color: '#B45309' }]}>AC ₹{acDay}/day</Text>
          </View>
        )}
        {nonAcDay === 0 && acDay === 0 && (nonAcHour > 0 || acHour > 0) && (
          <View style={styles.metaChip}>
            <Text style={styles.metaChipText}>From ₹{nonAcHour || acHour}/hr</Text>
          </View>
        )}
        {totalSlots > 0 && (
          <View style={[styles.metaChip, { backgroundColor: freeSlots > 0 ? '#FFFBEB' : '#FEF2F2', borderColor: freeSlots > 0 ? '#FDE68A' : '#FECACA' }]}>
            <Text style={[styles.metaChipText, { color: freeSlots > 0 ? '#B45309' : '#DC2626' }]}>
              {freeSlots > 0 ? `${freeSlots} slots free` : 'Booking Filled'}
            </Text>
          </View>
        )}
      </View>
    );
  };

  const renderVetMeta = (item) => {
    const slotsCount = Array.isArray(item.availableSlots) ? item.availableSlots.length : 0;
    return (
      <View style={styles.extraMetaRow}>
        <View style={[styles.metaChip, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
          <Text style={[styles.metaChipText, { color: '#B45309' }]}>
            {slotsCount > 0 ? `${slotsCount} Appointment Slots` : 'Appointment Booking'}
          </Text>
        </View>
        <View style={styles.metaChip}>
          <Text style={styles.metaChipText}>
            {item.deliveryChannel === 'clinic'
              ? 'In-Clinic'
              : item.deliveryChannel === 'both'
                ? 'Clinic & Home'
                : 'At-Home'}
          </Text>
        </View>
      </View>
    );
  };

  const renderGroomingMeta = (item) => {
    const vars = Array.isArray(item.variants) ? item.variants.filter((v) => v && v.label && Number(v.price) > 0) : [];
    return (
      <View style={styles.extraMetaRow}>
        <View style={[styles.metaChip, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
          <Text style={[styles.metaChipText, { color: '#B45309' }]}>
            {item.deliveryChannel === 'clinic'
              ? 'Salon / In-Clinic'
              : item.deliveryChannel === 'both'
                ? 'At-Home & Salon'
                : 'At-Home Doorstep'}
          </Text>
        </View>
        <View style={styles.metaChip}>
          <Text style={styles.metaChipText}>{item.petType || 'Dogs & Cats'}</Text>
        </View>
        {vars.map((v, i) => (
          <View key={i} style={[styles.metaChip, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
            <Text style={[styles.metaChipText, { color: '#92400E' }]}>
              {v.label}: ₹{v.price}
            </Text>
          </View>
        ))}
      </View>
    );
  };

  const lowerCat = String(categoryName || '').toLowerCase();
  const isVet = lowerCat.includes('vet') || lowerCat.includes('clinic');
  const isBoarding = lowerCat.includes('board') || lowerCat.includes('hostel');

  return (
    <SafeScreen style={styles.container} backgroundColor={colors.background} rawTop edges={['bottom']}>
      {/* Top Header */}
      <HeaderGradient style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#18242B" />
        </TouchableOpacity>
        <View style={styles.headerIcon}>
          <Ionicons name={theme.icon} size={18} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {theme.title}
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {theme.subtitle}
          </Text>
        </View>
      </HeaderGradient>

      {/* Search Bar */}
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={17} color="#64748B" />
        <TextInput
          style={styles.searchInput}
          placeholder={`Search ${theme.title.toLowerCase()}, vendor or area...`}
          placeholderTextColor="#94A3B8"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={filteredServices}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <View style={[styles.emptyIconCircle, { backgroundColor: theme.accentBg }]}>
              <Ionicons name={theme.icon} size={28} color={theme.iconColor} />
            </View>
            <Text style={styles.emptyTitle}>No {theme.title} Packages Listed Yet</Text>
            <Text style={styles.emptySub}>{theme.emptyHint}</Text>
          </View>
        }
        renderItem={({ item }) => {
          const locText =
            item.serviceLocation?.address ||
            item.vendorLocation?.address ||
            item.vendorLocation?.city ||
            'Hyderabad';
          const groomingVars = Array.isArray(item.variants)
            ? item.variants.filter((v) => v && v.label && Number(v.price) > 0)
            : [];
          const displayPrice =
            isBoarding && item.boardingConfig?.pricing
              ? Number(
                  item.boardingConfig.pricing?.nonAc?.day ||
                    item.boardingConfig.pricing?.ac?.day ||
                    item.price ||
                    0
                )
              : groomingVars.length > 0
                ? Math.min(...groomingVars.map((v) => Number(v.price)))
                : Number(item.price || 0);
          const isUnavailable =
            Boolean(item.isPaused) ||
            item.isAcceptingBookings === false ||
            (typeof item.stock === 'number' && item.stock <= 0);

          return (
            <TouchableOpacity
              style={styles.card}
              activeOpacity={0.86}
              onPress={() => navigation.navigate('ServiceDetail', { service: item })}
            >
              <View style={styles.cardTop}>
                {item.image ? (
                  <Image source={{ uri: item.image }} style={styles.thumb} />
                ) : (
                  <View style={[styles.thumb, styles.thumbFallback, { backgroundColor: theme.accentBg }]}>
                    <Ionicons name={theme.icon} size={24} color={theme.iconColor} />
                  </View>
                )}

                <View style={{ flex: 1 }}>
                  <View style={styles.providerLine}>
                    <Text style={styles.providerBadgeText} numberOfLines={1}>
                      {item.provider}
                    </Text>
                    <Ionicons name="checkmark-circle" size={13} color="#0284C7" />
                  </View>

                  <Text style={styles.pkgTitle} numberOfLines={2}>
                    {item.title}
                  </Text>

                  <View style={styles.locRow}>
                    <Ionicons name="location-outline" size={12} color="#64748B" />
                    <Text style={styles.locText} numberOfLines={1}>
                      {locText}
                    </Text>
                    {item.distanceKm != null && <Text style={styles.distText}>• {formatDistanceLabel(item.distanceKm)}</Text>}
                  </View>
                </View>

                <View style={styles.ratingBadge}>
                  <Ionicons name="star" size={11} color="#D97706" />
                  <Text style={styles.ratingText}>{item.rating}</Text>
                </View>
              </View>

              {isBoarding ? renderBoardingRates(item) : isVet ? renderVetMeta(item) : renderGroomingMeta(item)}

              {!!item.description && (
                <Text style={styles.descText} numberOfLines={2}>
                  {item.description}
                </Text>
              )}

              {isUnavailable && (
                <View style={{ marginTop: 10, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="pause-circle-outline" size={15} color="#B91C1C" />
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#B91C1C', flex: 1 }}>
                    Appointments are currently not available
                  </Text>
                </View>
              )}

              <View style={styles.cardFooter}>
                <View>
                  <Text style={styles.priceLabel}>
                    {isBoarding
                      ? 'Starting per day'
                      : isVet
                        ? 'Slot / Consultation Fee'
                        : Array.isArray(item.variants) && item.variants.length > 0
                          ? 'Starting from'
                          : 'Package Price'}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                    <Text style={[styles.priceValue, { color: isUnavailable ? '#94A3B8' : theme.accent }]}>₹{displayPrice}</Text>
                    {item.mrp > displayPrice && (
                      <>
                        <Text style={styles.mrpText}>₹{item.mrp}</Text>
                        <Text style={{ fontSize: 10, fontWeight: '900', color: '#047857', backgroundColor: '#ECFDF5', paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 5 }}>
                          {Math.round(((item.mrp - displayPrice) / item.mrp) * 100)}% OFF
                        </Text>
                      </>
                    )}
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.ctaBtn, { backgroundColor: isUnavailable ? '#CBD5E1' : theme.accent }]}
                  disabled={isUnavailable}
                  onPress={() => navigation.navigate('ServiceDetail', { service: item })}
                >
                  <Text style={[styles.ctaBtnText, isUnavailable && { color: '#475569' }]}>
                    {isUnavailable ? 'Unavailable' : theme.ctaText}
                  </Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          );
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
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    gap: 10,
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
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#18242B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.headerText,
  },
  headerSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 1,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 14,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  list: {
    padding: 14,
    paddingBottom: 40,
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  thumb: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    resizeMode: 'contain',
  },
  thumbFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  providerBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#023047',
    flexShrink: 1,
  },
  pkgTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
    marginBottom: 4,
  },
  locRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  locText: {
    fontSize: 11,
    color: '#64748B',
    flexShrink: 1,
  },
  distText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#D97706',
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400E',
  },
  extraMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  metaChip: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
  },
  metaChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  descText: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
    marginTop: 8,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginTop: 12,
    paddingTop: 10,
  },
  priceLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
  },
  priceValue: {
    fontSize: 18,
    fontWeight: '900',
  },
  mrpText: {
    fontSize: 12,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
    fontWeight: '600',
  },
  ctaBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  ctaBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 28,
    alignItems: 'center',
    marginTop: 12,
  },
  emptyIconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
});
