import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

const BASE_PLATFORM_SERVICES = [
  {
    key: 'Pet Store',
    title: 'Pet Store',
    description: 'Food, accessories, meds & pets',
    icon: 'storefront',
    iconBg: '#FEF3C7',
    iconColor: '#D97706',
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
    iconBg: '#D1FAE5',
    iconColor: '#059669',
    badgeText: 'Book Clinic →',
    actionType: 'category',
  },
  {
    key: 'Pet Grooming',
    filterKey: 'Grooming',
    title: 'Pet Grooming',
    description: 'Wash, haircut, bath & spa',
    icon: 'cut',
    iconBg: '#EDE9FE',
    iconColor: '#7C3AED',
    badgeText: 'Packages →',
    actionType: 'category',
  },
  {
    key: 'Pet Boarding',
    filterKey: 'Boarding',
    title: 'Pet Boarding',
    description: 'AC/Non-AC hostel & sitting',
    icon: 'home',
    iconBg: '#DBEAFE',
    iconColor: '#2563EB',
    badgeText: 'Check Hostels →',
    actionType: 'category',
  },
  {
    key: 'Mobile Pet Van Services',
    title: 'Mobile Pet Van Services',
    description: 'Doorstep AC spa & vet van',
    icon: 'bus',
    iconBg: '#FFEDD5',
    iconColor: '#EA580C',
    badgeText: 'Book Slot →',
    actionType: 'route',
    routeName: 'MobilePetVanStores',
  },
  {
    key: 'Lost Pet Alert',
    title: 'Lost Pet Alert',
    description: '10km radius community SOS',
    icon: 'megaphone',
    iconBg: '#FEE2E2',
    iconColor: '#DC2626',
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
    iconBg: '#F1F5F9',
    iconColor: '#023047',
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
      .catch(() => { });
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
      .catch(() => { });

    fetch(`${API_URL}/products?type=service&t=${bust}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        const list = Array.isArray(data?.products) ? data.products : [];
        setPrefetchedServices(list);
        AsyncStorage.setItem('paw_services_cache', JSON.stringify(list)).catch(() => { });
      })
      .catch(() => { });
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
    <SafeScreen backgroundColor={colors.background} rawTop>
      <HeaderGradient style={styles.header}>
        <Text style={styles.headerTitle}>Our Services</Text>
        <Text style={styles.headerSubtitle}>
          Choose a service to browse verified vendors, packages & booking slots
        </Text>
      </HeaderGradient>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >

        <View style={styles.gridWrap}>
          {platformServices.map((tile) => (
            <TouchableOpacity
              key={tile.key}
              style={styles.serviceTile}
              onPress={() => handleTilePress(tile)}
              activeOpacity={0.86}
            >
              <Text style={styles.tileTitle} numberOfLines={2}>
                {tile.title}
              </Text>

              <View style={[styles.tileIconBox, { backgroundColor: tile.iconBg }]}>
                <Ionicons name={tile.icon} size={28} color={tile.iconColor} />
              </View>

              <Text style={styles.tileDesc} numberOfLines={2}>
                {tile.description}
              </Text>

              <Text style={[styles.tileActionLink, { color: tile.iconColor }]}>
                {tile.badgeText}
              </Text>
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
    paddingTop: 14,
    paddingBottom: 110,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.headerText,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1F2937',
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
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    minHeight: 162,
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#023047',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  tileIconBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
  },
  tileTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    lineHeight: 17,
  },
  tileDesc: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 15,
    marginBottom: 4,
  },
  tileActionLink: {
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 2,
  },
});

