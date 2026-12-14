import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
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
    badgeText: 'Book Clinic →',
    actionType: 'category',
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
    badgeText: 'Packages →',
    actionType: 'category',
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
    badgeText: 'Check Hostels →',
    actionType: 'category',
  },
  {
    key: 'Mobile Pet Van Services',
    title: 'Mobile Pet Van Services',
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
    actionType: 'category',
  };
}

export default function ServicesScreen({ navigation }) {
  const [platformServices, setPlatformServices] = useState(BASE_PLATFORM_SERVICES);
  const [prefetchedServices, setPrefetchedServices] = useState([]);

  useEffect(() => {
    AsyncStorage.getItem('paw_services_cache')
      .then((cached) => {
        if (!cached) return;
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) setPrefetchedServices(parsed);
      })
      .catch(() => {});
  }, []);

  const loadServicesConfig = useCallback(() => {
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

    fetch(`${API_URL}/products?type=service&t=${bust}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        const list = Array.isArray(data?.products) ? data.products : [];
        setPrefetchedServices(list);
        AsyncStorage.setItem('paw_services_cache', JSON.stringify(list)).catch(() => {});
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadServicesConfig();
    const unsub = navigation?.addListener?.('focus', loadServicesConfig);
    return unsub;
  }, [navigation, loadServicesConfig]);

  const handleTilePress = (tile) => {
    if (tile.actionType === 'route' && tile.routeName) {
      navigation.navigate(tile.routeName);
      return;
    }
    navigation.navigate('ServiceCategory', {
      category: tile.title,
      filterKey: tile.filterKey || tile.title,
      preloadedServices: prefetchedServices,
    });
  };

  return (
    <SafeScreen backgroundColor={colors.background}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Our Services</Text>
          <Text style={styles.headerSubtitle}>
            Choose a service to browse verified vendors, packages & booking slots
          </Text>
        </View>

        <View style={styles.gridWrap}>
          {platformServices.map((tile) => (
            <TouchableOpacity
              key={tile.key}
              style={[
                styles.serviceTile,
                {
                  backgroundColor: tile.bg,
                  borderColor: tile.border,
                },
              ]}
              onPress={() => handleTilePress(tile)}
              activeOpacity={0.86}
            >
              <View style={styles.tileTopRow}>
                <View style={[styles.tileIconCircle, { backgroundColor: tile.iconBg }]}>
                  <Ionicons name={tile.icon} size={20} color="#FFF" />
                </View>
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
          ))}
        </View>
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingBottom: 110,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 3,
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
    borderRadius: 18,
    padding: 15,
    borderWidth: 1.5,
    minHeight: 164,
    justifyContent: 'space-between',
  },
  tileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  tileIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileTitle: {
    fontSize: 15,
    fontWeight: '900',
    marginBottom: 4,
  },
  tileDesc: {
    fontSize: 11,
    color: '#475569',
    lineHeight: 16,
    marginBottom: 12,
  },
  tileBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
  },
  tileBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFF',
  },
});

