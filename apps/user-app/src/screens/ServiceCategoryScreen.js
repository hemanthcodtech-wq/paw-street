import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  TextInput,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { useAuth } from '../context/AuthContext';
import { haversineDistanceKm } from '../services/geocoding';
import SafeScreen from '../components/SafeScreen';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

function getCategoryTheme(categoryName) {
  const lower = String(categoryName || '').toLowerCase();
  if (lower.includes('vet') || lower.includes('clinic')) {
    return {
      title: 'Veterinary Clinic',
      subtitle: 'Book clinic appointments, vaccinations & doctor consultations',
      icon: 'medkit',
      accent: '#059669',
      accentBg: '#D1FAE5',
      ctaText: 'Book Appointment →',
      emptyHint: 'Verified veterinary clinics will list their consultation slots & appointment fees here.',
    };
  }
  if (lower.includes('groom')) {
    return {
      title: 'Pet Grooming',
      subtitle: 'Compare grooming packages, baths, haircuts & doorstep spa',
      icon: 'cut',
      accent: '#7C3AED',
      accentBg: '#EDE9FE',
      ctaText: 'View & Book →',
      emptyHint: 'Verified pet groomers will list their bath, haircut & spa packages here.',
    };
  }
  if (lower.includes('board') || lower.includes('hostel')) {
    return {
      title: 'Pet Boarding',
      subtitle: 'Compare verified pet hostels, AC/Non-AC rooms & daily rates',
      icon: 'home',
      accent: '#2563EB',
      accentBg: '#DBEAFE',
      ctaText: 'Check Slots & Book →',
      emptyHint: 'Verified pet boarding hostels will list their AC/Non-AC slots & rates here.',
    };
  }
  return {
    title: categoryName || 'Pet Services',
    subtitle: 'Compare verified partner packages & book directly',
    icon: 'paw',
    accent: '#023047',
    accentBg: '#E2E8F0',
    ctaText: 'View & Book →',
    emptyHint: `Verified partners offering ${categoryName || 'this service'} will list their packages here.`,
  };
}

function matchesServiceCategory(product, filterKey, categoryName) {
  const hay = `${product.category || ''} ${product.title || ''}`.toLowerCase();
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

function matchesVendorBusinessType(vendor, filterKey, categoryName) {
  const types = Array.isArray(vendor?.businessTypes) ? vendor.businessTypes.join(' ').toLowerCase() : '';
  const target = `${filterKey || ''} ${categoryName || ''}`.toLowerCase();
  if (target.includes('vet') || target.includes('clinic')) return types.includes('veterinary') || types.includes('clinic');
  if (target.includes('groom')) return types.includes('groom');
  if (target.includes('board') || target.includes('hostel')) return types.includes('board');
  const cleanKey = String(filterKey || categoryName || '').trim().toLowerCase();
  return cleanKey ? types.includes(cleanKey) : false;
}

export default function ServiceCategoryScreen({ navigation, route }) {
  const { selectedLocation } = useAuth();
  const categoryName = route?.params?.category || 'Veterinary Clinic';
  const filterKey = route?.params?.filterKey || categoryName;
  const theme = useMemo(() => getCategoryTheme(categoryName), [categoryName]);

  const [services, setServices] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const bust = Date.now();
      const userLat = selectedLocation?.lat || 17.4156;
      const userLng = selectedLocation?.lng || 78.435;

      const [prodRes, vendorRes] = await Promise.all([
        fetch(`${API_URL}/products?t=${bust}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => ({})),
        fetch(`${API_URL}/vendors?lat=${userLat}&lng=${userLng}&t=${bust}`, { cache: 'no-store' })
          .then((r) => r.json())
          .catch(() => ({})),
      ]);

      const rawVendors = Array.isArray(vendorRes?.vendors) ? vendorRes.vendors : [];
      setVendors(rawVendors);

      const vendorMap = {};
      rawVendors.forEach((v) => {
        if (v?._id) vendorMap[String(v._id)] = v;
        if (v?.user) vendorMap[String(v.user)] = v;
      });

      const list = Array.isArray(prodRes?.products) ? prodRes.products : [];
      const mappedServices = list
        .filter((p) => p.type === 'service' || (p.category || '').toLowerCase().includes('service'))
        .map((p) => {
          const vId = String(p.vendor?._id || p.vendor || p.vendorId || '');
          const vendorObj = vendorMap[vId] || (typeof p.vendor === 'object' ? p.vendor : null);
          const loc = p.serviceLocation?.lat
            ? p.serviceLocation
            : vendorObj?.location || p.vendor?.location || null;

          const distKm =
            loc?.lat && loc?.lng
              ? haversineDistanceKm(userLat, userLng, Number(loc.lat), Number(loc.lng))
              : vendorObj?.distanceKm ?? null;

          const resolvedImage = (() => {
            const raw = p.image || p.primaryImage || vendorObj?.photos?.storeFront || '';
            if (!raw) return '';
            if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('data:')) return raw;
            return raw.startsWith('/') ? `https://pawsnear.com${raw}` : `https://pawsnear.com/${raw}`;
          })();

          return {
            id: String(p._id || p.id),
            title: p.title || p.name || categoryName,
            category: p.serviceCategory || (p.category || '').replace(/^Service\s*-\s*/i, '') || categoryName,
            provider: p.vendorName || vendorObj?.storeName || p.vendor?.storeName || 'Verified Pet Center',
            vendorId: vId,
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
            boardingConfig: p.boardingConfig || null,
            serviceLocation: p.serviceLocation || null,
            vendorLocation: vendorObj?.location || p.vendor?.location || null,
            distanceKm: distKm,
          };
        })
        .filter((s) => matchesServiceCategory(s, filterKey, categoryName))
        .sort((a, b) => {
          if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
          return 0;
        });

      setServices(mappedServices);
    } catch (_) {
      // Keep previous list on transient error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [categoryName, filterKey, selectedLocation?.lat, selectedLocation?.lng]);

  useEffect(() => {
    setLoading(true);
    loadData();
    const unsub = navigation?.addListener?.('focus', loadData);
    return unsub;
  }, [navigation, loadData]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return services;
    return services.filter((s) =>
      `${s.title} ${s.provider} ${s.category} ${s.vendorLocation?.address || ''} ${s.vendorLocation?.city || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [services, searchQuery]);

  // Approved vendors offering this service who haven't listed packages yet (for context when list is empty)
  const matchingRegisteredVendors = useMemo(() => {
    const withPackages = new Set(services.map((s) => s.vendorId).filter(Boolean));
    return vendors.filter(
      (v) =>
        v.status === 'approved' &&
        !withPackages.has(String(v._id)) &&
        matchesVendorBusinessType(v, filterKey, categoryName)
    );
  }, [vendors, services, filterKey, categoryName]);

  const renderBoardingRates = (item) => {
    const pricing = item.boardingConfig?.pricing;
    if (!pricing) return null;
    const acDay = Number(pricing?.ac?.day || 0);
    const nonAcDay = Number(pricing?.nonAc?.day || 0);
    const acHour = Number(pricing?.ac?.hour || 0);
    const nonAcHour = Number(pricing?.nonAc?.hour || 0);
    const freeSlots = Array.isArray(item.boardingConfig?.slots)
      ? item.boardingConfig.slots.filter((s) => !s.isOccupied).length
      : 0;

    return (
      <View style={styles.extraMetaRow}>
        {nonAcDay > 0 && (
          <View style={styles.metaChip}>
            <Text style={styles.metaChipText}>Non-AC ₹{nonAcDay}/day</Text>
          </View>
        )}
        {acDay > 0 && (
          <View style={[styles.metaChip, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
            <Text style={[styles.metaChipText, { color: '#1D4ED8' }]}>AC ₹{acDay}/day</Text>
          </View>
        )}
        {nonAcDay === 0 && acDay === 0 && (nonAcHour > 0 || acHour > 0) && (
          <View style={styles.metaChip}>
            <Text style={styles.metaChipText}>From ₹{nonAcHour || acHour}/hr</Text>
          </View>
        )}
        {freeSlots > 0 && (
          <View style={[styles.metaChip, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
            <Text style={[styles.metaChipText, { color: '#047857' }]}>{freeSlots} free slots</Text>
          </View>
        )}
      </View>
    );
  };

  const renderVetMeta = (item) => {
    const slotsCount = Array.isArray(item.availableSlots) ? item.availableSlots.length : 0;
    return (
      <View style={styles.extraMetaRow}>
        <View style={[styles.metaChip, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
          <Text style={[styles.metaChipText, { color: '#047857' }]}>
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

  const renderGroomingMeta = (item) => (
    <View style={styles.extraMetaRow}>
      <View style={[styles.metaChip, { backgroundColor: '#F5F3FF', borderColor: '#DDD6FE' }]}>
        <Text style={[styles.metaChipText, { color: '#6D28D9' }]}>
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
    </View>
  );

  const lowerCat = String(categoryName || '').toLowerCase();
  const isVet = lowerCat.includes('vet') || lowerCat.includes('clinic');
  const isBoarding = lowerCat.includes('board') || lowerCat.includes('hostel');

  return (
    <SafeScreen style={styles.container} edges={['top', 'bottom']}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#0F172A" />
        </TouchableOpacity>
        <View style={[styles.headerIcon, { backgroundColor: theme.accentBg }]}>
          <Ionicons name={theme.icon} size={18} color={theme.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {theme.title}
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {theme.subtitle}
          </Text>
        </View>
      </View>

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

      {loading ? (
        <ActivityIndicator size="large" color={theme.accent} style={{ marginTop: 48 }} />
      ) : (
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
            <View style={styles.emptyWrap}>
              <View style={styles.emptyBox}>
                <View style={[styles.emptyIconCircle, { backgroundColor: theme.accentBg }]}>
                  <Ionicons name={theme.icon} size={28} color={theme.accent} />
                </View>
                <Text style={styles.emptyTitle}>No {theme.title} Packages Listed Yet</Text>
                <Text style={styles.emptySub}>{theme.emptyHint}</Text>
              </View>

              {matchingRegisteredVendors.length > 0 && (
                <View style={styles.providersSection}>
                  <Text style={styles.providersHeading}>
                    Registered {theme.title} Partners ({matchingRegisteredVendors.length})
                  </Text>
                  <Text style={styles.providersSub}>
                    These verified partners offer {theme.title} and will publish slots/packages soon:
                  </Text>
                  {matchingRegisteredVendors.map((v) => (
                    <View key={v._id} style={styles.providerMiniCard}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                          <Text style={styles.providerMiniName}>{v.storeName || v.fullName}</Text>
                          <Ionicons name="checkmark-circle" size={14} color="#0284C7" />
                        </View>
                        <Text style={styles.providerMiniAddr} numberOfLines={1}>
                          {[v.location?.address, v.location?.city].filter(Boolean).join(', ') || 'Hyderabad'}
                        </Text>
                      </View>
                      {v.distanceText && (
                        <View style={styles.distBadge}>
                          <Text style={styles.distBadgeText}>{v.distanceText}</Text>
                        </View>
                      )}
                    </View>
                  ))}
                </View>
              )}
            </View>
          }
          renderItem={({ item }) => {
            const locText =
              item.serviceLocation?.address ||
              item.vendorLocation?.address ||
              item.vendorLocation?.city ||
              'Hyderabad';
            const displayPrice =
              isBoarding && item.boardingConfig?.pricing
                ? Number(
                    item.boardingConfig.pricing?.nonAc?.day ||
                      item.boardingConfig.pricing?.ac?.day ||
                      item.price ||
                      0
                  )
                : Number(item.price || 0);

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
                      <Ionicons name={theme.icon} size={24} color={theme.accent} />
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
                      {item.distanceKm != null && (
                        <Text style={styles.distText}>• {item.distanceKm} km</Text>
                      )}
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

                <View style={styles.cardFooter}>
                  <View>
                    <Text style={styles.priceLabel}>
                      {isBoarding ? 'Starting per day' : isVet ? 'Slot / Consultation Fee' : 'Package Price'}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                      <Text style={[styles.priceValue, { color: theme.accent }]}>₹{displayPrice}</Text>
                      {item.mrp > displayPrice && (
                        <Text style={styles.mrpText}>₹{item.mrp}</Text>
                      )}
                    </View>
                  </View>

                  <TouchableOpacity
                    style={[styles.ctaBtn, { backgroundColor: theme.accent }]}
                    onPress={() => navigation.navigate('ServiceDetail', { service: item })}
                  >
                    <Text style={styles.ctaBtnText}>{theme.ctaText}</Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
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
    paddingTop: 10,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  headerSub: {
    fontSize: 11,
    color: '#64748B',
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
    resizeMode: 'cover',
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
  emptyWrap: {
    gap: 14,
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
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
  providersSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 10,
  },
  providersHeading: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
  },
  providersSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: -6,
  },
  providerMiniCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 8,
  },
  providerMiniName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  providerMiniAddr: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  distBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  distBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
  },
});
