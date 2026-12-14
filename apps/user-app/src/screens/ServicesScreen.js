import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Image, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

const BASE_PLATFORM_SERVICES = [
  {
    key: 'Pet Store',
    title: 'Pet Store',
    description: 'Food, accessories, meds & pets',
    icon: 'storefront',
    bg: '#FEF3C7',
    border: '#FDE68A',
    iconBg: '#D97706',
    titleColor: '#78350F',
    badgeText: 'Visit Shop →',
    actionType: 'route',
    routeName: 'CatalogTab',
  },
  {
    key: 'Veterinary Clinic',
    filterKey: 'Veterinary',
    title: 'Veterinary Clinic',
    description: 'Doctor consult & medical care',
    icon: 'medkit',
    bg: '#D1FAE5',
    border: '#A7F3D0',
    iconBg: '#059669',
    titleColor: '#064E3B',
    badgeText: 'Clinics →',
    actionType: 'filter',
  },
  {
    key: 'Pet Grooming',
    filterKey: 'Grooming',
    title: 'Pet Grooming',
    description: 'Wash, haircut, bath & spa',
    icon: 'cut',
    bg: '#EDE9FE',
    border: '#DDD6FE',
    iconBg: '#7C3AED',
    titleColor: '#4C1D95',
    badgeText: 'Grooming →',
    actionType: 'filter',
  },
  {
    key: 'Pet Boarding',
    filterKey: 'Boarding',
    title: 'Pet Boarding',
    description: 'AC/Non-AC hostel & sitting',
    icon: 'home',
    bg: '#DBEAFE',
    border: '#BFDBFE',
    iconBg: '#2563EB',
    titleColor: '#1E3A8A',
    badgeText: 'Boarding →',
    actionType: 'filter',
  },
  {
    key: 'Mobile Pet Van Services',
    title: 'Mobile Pet Van',
    description: 'Doorstep AC spa & vet van',
    icon: 'bus',
    bg: '#FFEDD5',
    border: '#FED7AA',
    iconBg: '#EA580C',
    titleColor: '#7C2D12',
    badgeText: 'Book Slot →',
    actionType: 'route',
    routeName: 'MobilePetVanStores',
  },
  {
    key: 'Lost Pet Alert',
    title: 'Lost Pet Alert',
    description: '10km radius community SOS',
    icon: 'megaphone',
    bg: '#FEE2E2',
    border: '#FECACA',
    iconBg: '#DC2626',
    titleColor: '#991B1B',
    badgeText: 'SOS Alert →',
    actionType: 'route',
    routeName: 'LostPet',
  },
];

function mapAdminServiceToTile(svc) {
  const rawName = String(svc?.name || svc?.id || '').trim();
  const lower = rawName.toLowerCase();
  const preset = BASE_PLATFORM_SERVICES.find(
    (b) =>
      b.key.toLowerCase() === lower ||
      b.title.toLowerCase() === lower ||
      (b.filterKey && lower.includes(b.filterKey.toLowerCase())) ||
      (b.key === 'Mobile Pet Van Services' && lower.includes('van'))
  );
  if (preset) {
    return {
      ...preset,
      title: rawName || preset.title,
      description: svc?.description ? String(svc.description) : preset.description,
    };
  }
  return {
    key: rawName || 'Service',
    filterKey: rawName,
    title: rawName,
    description: svc?.description ? String(svc.description) : 'Specialized pet care service',
    icon: 'paw',
    bg: '#F1F5F9',
    border: '#CBD5E1',
    iconBg: '#023047',
    titleColor: '#0F172A',
    badgeText: 'Explore →',
    actionType: 'filter',
  };
}

export default function ServicesScreen({ navigation, route }) {
  const [liveServices, setLiveServices] = useState([]);
  const [platformServices, setPlatformServices] = useState(BASE_PLATFORM_SERVICES);
  const [categoryFilter, setCategoryFilter] = useState(route?.params?.categoryFilter || 'All');

  useEffect(() => {
    if (route?.params?.categoryFilter) {
      setCategoryFilter(route.params.categoryFilter);
    }
  }, [route?.params?.categoryFilter]);

  const loadServicesData = useCallback(() => {
    const bust = Date.now();

    fetch(`${API_URL}/platform/onboarding-config?t=${bust}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        const remote = data?.config?.services;
        if (Array.isArray(remote) && remote.length > 0) {
          const enabledTiles = remote
            .filter((s) => s && s.enabled !== false)
            .map(mapAdminServiceToTile);
          const hasLostPet = enabledTiles.some((t) => t.routeName === 'LostPet');
          if (!hasLostPet) {
            const lostPetTile = BASE_PLATFORM_SERVICES.find((b) => b.routeName === 'LostPet');
            if (lostPetTile) enabledTiles.push(lostPetTile);
          }
          setPlatformServices(enabledTiles);
        }
      })
      .catch(() => {});

    fetch(`${API_URL}/products?t=${bust}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        const list = Array.isArray(data?.products) ? data.products : [];
        const onlyServices = list
          .filter((p) => p.type === 'service' || (p.category || '').toLowerCase().includes('service'))
          .map((p) => ({
            id: p._id || p.id,
            title: p.title || p.name || 'Pet Service',
            category: p.serviceCategory || (p.category || '').replace(/^Service\s*-\s*/i, '') || 'Care Service',
            provider: p.vendorName || p.vendor?.storeName || 'Verified Pet Center',
            vendorId: p.vendor?._id || p.vendor || p.vendorId || '',
            price: p.price || 0,
            mrp: p.mrp || 0,
            visitingFee: p.visitingFee || 0,
            deliveryChannel: p.deliveryChannel || 'home',
            petType: p.petType || 'Dogs & Cats',
            features: Array.isArray(p.features) ? p.features : [],
            rating: p.rating || 4.8,
            image: p.image || p.primaryImage || '',
            description: p.description || '',
            consultationContact: p.consultationContact || null,
            availableSlots: Array.isArray(p.availableSlots) ? p.availableSlots : [],
            boardingConfig: p.boardingConfig || null,
            serviceLocation: p.serviceLocation || null,
            vendorLocation: p.vendor?.location || null,
          }));
        setLiveServices(onlyServices);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadServicesData();
    const unsub = navigation?.addListener?.('focus', loadServicesData);
    return unsub;
  }, [navigation, loadServicesData]);

  const filterChips = ['All', ...platformServices.filter((s) => s.actionType === 'filter').map((s) => s.filterKey || s.title)];
  const uniqueFilterChips = Array.from(new Set(filterChips));

  const filteredServices =
    categoryFilter === 'All'
      ? liveServices
      : liveServices.filter((s) =>
          `${s.category || ''} ${s.title || ''}`.toLowerCase().includes(String(categoryFilter).toLowerCase())
        );

  const handleTilePress = (tile) => {
    if (tile.actionType === 'route' && tile.routeName) {
      navigation.navigate(tile.routeName);
      return;
    }
    const nextFilter = tile.filterKey || tile.title;
    setCategoryFilter((prev) => (prev === nextFilter ? 'All' : nextFilter));
  };

  const renderHeader = () => (
    <View>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Our Services</Text>
        <Text style={styles.headerSubtitle}>All pet care, clinics, grooming vans & boarding services</Text>
      </View>

      {/* All Platform Services — 2 per row */}
      <View style={styles.gridWrap}>
        {platformServices.map((tile) => {
          const isSelected =
            tile.actionType === 'filter' &&
            categoryFilter !== 'All' &&
            String(categoryFilter).toLowerCase() === String(tile.filterKey || tile.title).toLowerCase();

          return (
            <TouchableOpacity
              key={tile.key}
              style={[
                styles.serviceTile,
                {
                  backgroundColor: tile.bg,
                  borderColor: isSelected ? tile.iconBg : tile.border,
                  borderWidth: isSelected ? 2.2 : 1.5,
                },
              ]}
              onPress={() => handleTilePress(tile)}
              activeOpacity={0.86}
            >
              <View style={styles.tileTopRow}>
                <View style={[styles.tileIconCircle, { backgroundColor: tile.iconBg }]}>
                  <Ionicons name={tile.icon} size={18} color="#FFF" />
                </View>
                {isSelected && (
                  <View style={[styles.selectedTag, { backgroundColor: tile.iconBg }]}>
                    <Text style={styles.selectedTagText}>Selected</Text>
                  </View>
                )}
              </View>

              <View>
                <Text style={[styles.tileTitle, { color: tile.titleColor }]} numberOfLines={2}>
                  {tile.title}
                </Text>
                <Text style={styles.tileDesc} numberOfLines={2}>
                  {tile.description}
                </Text>
              </View>

              <View style={[styles.tileBadge, { backgroundColor: tile.iconBg }]}>
                <Text style={styles.tileBadgeText}>{tile.badgeText}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.regularHeaderRow}>
        <Text style={styles.sectionHeaderTitle}>In-Home & Clinic Packages</Text>
        <Text style={styles.countText}>{filteredServices.length} available</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chipsContent}
      >
        {uniqueFilterChips.map((cat) => {
          const active = String(categoryFilter).toLowerCase() === String(cat).toLowerCase();
          return (
            <TouchableOpacity
              key={cat}
              onPress={() => setCategoryFilter(cat)}
              style={[styles.filterPill, active && styles.filterPillActive]}
            >
              <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                {cat === 'All' ? 'All Services' : cat}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <SafeScreen backgroundColor={colors.background}>
      <View style={styles.container}>
        <FlatList
          data={filteredServices}
          keyExtractor={(item) => String(item.id)}
          numColumns={2}
          ListHeaderComponent={renderHeader}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.listContainer}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="medkit-outline" size={30} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No vendor packages listed yet</Text>
              <Text style={styles.emptySub}>
                {categoryFilter === 'All'
                  ? 'Tap any service card above like Pet Store, Mobile Pet Van or Lost Pet Alert, or check back as partners add packages.'
                  : `No packages currently listed under ${categoryFilter}.`}
              </Text>
              {categoryFilter !== 'All' && (
                <TouchableOpacity style={styles.resetFilterBtn} onPress={() => setCategoryFilter('All')}>
                  <Text style={styles.resetFilterText}>Show All Packages</Text>
                </TouchableOpacity>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.serviceCard}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('ServiceDetail', { service: item })}
            >
              <View style={styles.cardImageWrap}>
                {item.image ? (
                  <Image source={{ uri: item.image }} style={styles.serviceImage} />
                ) : (
                  <View style={[styles.serviceImage, styles.serviceImageFallback]}>
                    <Ionicons name="paw-outline" size={28} color="#CBD5E1" />
                  </View>
                )}
                <View style={styles.ratingBadge}>
                  <Ionicons name="star" size={10} color="#F59E0B" />
                  <Text style={styles.ratingText}>{item.rating}</Text>
                </View>
              </View>

              <View style={styles.cardContent}>
                <Text style={styles.categoryTag} numberOfLines={1}>
                  {item.category}
                </Text>
                <Text style={styles.title} numberOfLines={2}>
                  {item.title}
                </Text>
                <Text style={styles.providerText} numberOfLines={1}>
                  {item.provider}
                </Text>

                <View style={styles.bottomRow}>
                  <Text style={styles.price}>₹{item.price}</Text>
                  <TouchableOpacity
                    style={styles.bookButton}
                    onPress={() => navigation.navigate('ServiceDetail', { service: item })}
                  >
                    <Text style={styles.bookButtonText}>Book</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableOpacity>
          )}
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
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  gridWrap: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  serviceTile: {
    width: '48.3%',
    borderRadius: 16,
    padding: 13,
    minHeight: 148,
    justifyContent: 'space-between',
  },
  tileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  tileIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  selectedTagText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  tileTitle: {
    fontSize: 14,
    fontWeight: '900',
    marginBottom: 3,
  },
  tileDesc: {
    fontSize: 11,
    color: '#475569',
    lineHeight: 15,
    marginBottom: 10,
  },
  tileBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  tileBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFF',
  },
  regularHeaderRow: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeaderTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  countText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  chipsScroll: {
    flexGrow: 0,
    marginBottom: 12,
  },
  chipsContent: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterPillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  listContainer: {
    paddingBottom: 110,
  },
  gridRow: {
    paddingHorizontal: 16,
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  serviceCard: {
    width: '48.3%',
    backgroundColor: colors.surface,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardImageWrap: {
    position: 'relative',
  },
  serviceImage: {
    width: '100%',
    height: 102,
    resizeMode: 'cover',
  },
  serviceImageFallback: {
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    gap: 3,
  },
  ratingText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0F172A',
  },
  cardContent: {
    padding: 10,
  },
  categoryTag: {
    fontSize: 10,
    fontWeight: '800',
    color: '#D97706',
    marginBottom: 2,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
    minHeight: 34,
    marginBottom: 2,
  },
  providerText: {
    fontSize: 10,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: 8,
  },
  price: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.accent,
  },
  bookButton: {
    backgroundColor: colors.secondary,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  bookButtonText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
  },
  emptyBox: {
    marginHorizontal: 16,
    marginTop: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 20,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 8,
  },
  emptySub: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  resetFilterBtn: {
    marginTop: 12,
    backgroundColor: '#023047',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  resetFilterText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
});

