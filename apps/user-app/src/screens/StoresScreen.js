import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, Image, TouchableOpacity, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORES } from '../data/mockData';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';
import { useAuth } from '../context/AuthContext';
import { getAccurateDistanceKm, useRoadDistances, formatDistanceLabel } from '../services/geocoding';
import { checkOtaUpdate } from '../utils/otaCheck';
import {
  getWarmSnapshot,
  saveWarmStores,
  prefetchImageUrls,
  STORES_CACHE_KEY,
} from '../utils/mediaPreloader';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const NEARBY_RADIUS_KM = 10;

export default function StoresScreen({ navigation }) {
  const { selectedLocation, openLocationModal } = useAuth();
  const [filterNearbyOnly, setFilterNearbyOnly] = useState(false);
  const [liveStores, setLiveStores] = useState(() => getWarmSnapshot().stores || STORES);
  const [refreshing, setRefreshing] = useState(false);
  useRoadDistances(selectedLocation, liveStores);

  const loadStores = useCallback(() => {
    return fetch(`${API_URL}/stores`, { headers: { 'Cache-Control': 'no-cache' } })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.stores)) {
          setLiveStores(data.stores);
          saveWarmStores(data.stores);
          prefetchImageUrls(data.stores.map((s) => s.image));
        }
      })
      .catch(() => { });
  }, []);

  const handleStoresPullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadStores();
      checkOtaUpdate({ reloadImmediately: true });
    } finally {
      setRefreshing(false);
    }
  }, [loadStores]);

  useEffect(() => {
    if (!getWarmSnapshot().stores) {
      AsyncStorage.getItem(STORES_CACHE_KEY)
        .then((raw) => {
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) setLiveStores(parsed);
          }
        })
        .catch(() => { });
    }
    loadStores();
    const unsub = navigation?.addListener?.('focus', loadStores);
    return unsub;
  }, [navigation, loadStores]);

  // Compute dynamic distance from user's current pinned location (no dummy Banjara Hills coords)
  const storesWithDistance = liveStores
    .map((item) => {
      const hasCoords =
        selectedLocation?.lat != null &&
        selectedLocation?.lng != null &&
        item.lat != null &&
        item.lng != null;
      const dist = hasCoords
        ? getAccurateDistanceKm(selectedLocation, item.lat, item.lng)
        : 999;
      const eta = hasCoords ? Math.max(15, Math.round(15 + dist * 3)) : 25;
      return {
        ...item,
        calculatedDistance: dist,
        dynamicDistance: hasCoords ? formatDistanceLabel(dist) : 'Distance N/A',
        dynamicEta: hasCoords ? `${eta}-${eta + 5} min` : '15-25 min',
      };
    })
    .sort((a, b) => a.calculatedDistance - b.calculatedDistance);

  const nearbyStores = storesWithDistance.filter((s) => s.calculatedDistance <= NEARBY_RADIUS_KM);
  const displayStores = filterNearbyOnly ? nearbyStores : storesWithDistance;

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      <View style={styles.container}>
        <HeaderGradient style={styles.header}>
          <View style={styles.headerTop}>
            <Text style={styles.headerTitle}>Pet Stores</Text>
            <TouchableOpacity style={styles.changeLocBtn} onPress={openLocationModal} activeOpacity={0.8}>
              <Ionicons name="location" size={13} color="#18242B" style={{ flexShrink: 0 }} />
              <Text style={styles.changeLocBtnText} numberOfLines={1} ellipsizeMode="tail">
                {selectedLocation?.area || 'Change Pin'}
              </Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.headerSubtitle} numberOfLines={2}>
            {filterNearbyOnly
              ? `Showing stores within ${NEARBY_RADIUS_KM} km of ${selectedLocation?.area || 'your location'}`
              : `All partner stores • ${storesWithDistance.length} listed`}
          </Text>

          {/* All Stores vs Nearby Filter Bar */}
          <View style={styles.filterTabsRow}>
            <TouchableOpacity
              style={[styles.modeTab, !filterNearbyOnly && styles.modeTabActive]}
              onPress={() => setFilterNearbyOnly(false)}
              activeOpacity={0.85}
            >
              <Ionicons name="storefront-outline" size={14} color={!filterNearbyOnly ? colors.primary : '#18242B'} />
              <Text style={[styles.modeTabText, !filterNearbyOnly && styles.modeTabTextActive]}>
                All Stores ({storesWithDistance.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeTab, filterNearbyOnly && styles.modeTabActiveNearby]}
              onPress={() => setFilterNearbyOnly(true)}
              activeOpacity={0.85}
            >
              <Ionicons name="navigate" size={13} color={filterNearbyOnly ? colors.primary : '#18242B'} />
              <Text style={[styles.modeTabText, filterNearbyOnly && styles.modeTabTextActive]}>
                Nearby ({nearbyStores.length})
              </Text>
            </TouchableOpacity>
          </View>
        </HeaderGradient>

        <FlatList
          data={displayStores}
          keyExtractor={(item) => String(item.id)}
          numColumns={2}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={[styles.listContainer, { paddingBottom: 110 }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleStoresPullRefresh}
              colors={[colors.primaryDark]}
              tintColor={colors.primaryDark}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="storefront-outline" size={32} color="#94A3B8" />
              <Text style={styles.emptyTitle}>
                {filterNearbyOnly ? `No nearby stores within ${NEARBY_RADIUS_KM} km` : 'No pet stores found'}
              </Text>
              <Text style={styles.emptySub}>
                {filterNearbyOnly
                  ? `No stores matched within ${NEARBY_RADIUS_KM} km of ${selectedLocation?.area || 'your pinned area'}. View All Stores to browse all partner shops.`
                  : 'Partner stores will appear here once approved.'}
              </Text>
              {filterNearbyOnly && (
                <TouchableOpacity style={styles.showAllBtn} onPress={() => setFilterNearbyOnly(false)}>
                  <Text style={styles.showAllBtnText}>Show All Stores</Text>
                </TouchableOpacity>
              )}
            </View>
          }
          renderItem={({ item }) => {
            const isOpen = item.isOnline !== false;
            return (
              <TouchableOpacity
                style={styles.storeCard}
                activeOpacity={0.85}
                onPress={() =>
                  navigation.navigate('StoreDetail', {
                    store: item,
                    storeId: String(item.id || item._id || ''),
                    storeName: item.name || item.storeName || 'Store',
                  })
                }
              >
                <View style={styles.imgWrap}>
                  {item.image ? (
                    <Image
                      source={{
                        uri: String(item.image).startsWith('/')
                          ? `https://pawsnear.com${item.image}`
                          : item.image,
                      }}
                      style={styles.storeImg}
                      fadeDuration={0}
                    />
                  ) : (
                    <View style={[styles.storeImg, { backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' }]}>
                      <Ionicons name="storefront-outline" size={28} color="#94A3B8" />
                    </View>
                  )}
                  <View style={[styles.statusBadge, { backgroundColor: isOpen ? '#15803D' : '#64748B' }]}>
                    <Text style={styles.statusBadgeText}>{item.openStatus || (isOpen ? 'Open' : 'Closed')}</Text>
                  </View>
                  <View style={styles.ratingOverlay}>
                    <Ionicons name="star" size={10} color="#F59E0B" />
                    <Text style={styles.ratingText}>{item.rating || 4.8}</Text>
                  </View>
                </View>

                <View style={styles.storeInfo}>
                  <View style={styles.titleRow}>
                    <Text style={styles.storeName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    {item.verified !== false && <Ionicons name="checkmark-circle" size={14} color="#0284C7" />}
                  </View>

                  <Text style={styles.address} numberOfLines={1}>
                    {item.address}
                  </Text>

                  <View style={styles.metaRow}>
                    <View style={styles.distPill}>
                      <Ionicons name="navigate" size={10} color="#D97706" />
                      <Text style={styles.distPillText}>{item.dynamicDistance}</Text>
                    </View>
                    <View style={styles.etaPill}>
                      <Ionicons name="flash" size={10} color="#059669" />
                      <Text style={styles.etaPillText}>{item.dynamicEta}</Text>
                    </View>
                  </View>

                  <View style={styles.bottomRow}>
                    <Text style={styles.tagText} numberOfLines={1}>
                      {(item.categories || ['Food & Care']).slice(0, 2).join(' • ')}
                    </Text>
                    <Text style={styles.viewShopText}>Visit →</Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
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
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    marginBottom: 8,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.headerText,
    flexShrink: 0,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 4,
    lineHeight: 16,
  },
  changeLocBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    maxWidth: '58%',
    flexShrink: 1,
    overflow: 'hidden',
  },
  changeLocBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#18242B',
    flexShrink: 1,
  },
  filterTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    paddingVertical: 9,
    borderRadius: 12,
  },
  modeTabActive: {
    backgroundColor: '#18242B',
    borderColor: '#18242B',
  },
  modeTabActiveNearby: {
    backgroundColor: '#18242B',
    borderColor: '#18242B',
  },
  modeTabText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#18242B',
  },
  modeTabTextActive: {
    color: '#FFFFFF',
  },
  listContainer: {
    paddingTop: 4,
  },
  gridRow: {
    paddingHorizontal: 14,
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  storeCard: {
    width: '48.3%',
    backgroundColor: colors.surface,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  imgWrap: {
    position: 'relative',
    width: '100%',
    height: 112,
    backgroundColor: '#F8FAFC',
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  storeImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  statusBadge: {
    position: 'absolute',
    top: 7,
    left: 7,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  ratingOverlay: {
    position: 'absolute',
    top: 7,
    right: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ratingText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0F172A',
  },
  storeInfo: {
    padding: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  storeName: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  address: {
    fontSize: 11,
    color: colors.textSecondary,
    marginBottom: 7,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    marginBottom: 8,
  },
  distPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
  },
  distPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
  },
  etaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
  },
  etaPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#065F46',
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: 7,
    gap: 4,
  },
  tagText: {
    flex: 1,
    fontSize: 10,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  viewShopText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  emptyBox: {
    marginHorizontal: 14,
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 22,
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
  showAllBtn: {
    marginTop: 12,
    backgroundColor: '#023047',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  showAllBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
});

