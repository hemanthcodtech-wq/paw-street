import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useAuth } from '../context/AuthContext';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const BASE_HOST = API_URL.replace(/\/api\/?$/, '');

const resolveStoreLogoUri = (item) => {
  const raw =
    item?.logo ||
    item?.image ||
    item?.storeImage ||
    item?.photos?.logo ||
    item?.photos?.storeFront ||
    item?.photos?.profilePic ||
    item?.photos?.interior ||
    '';
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('/images/')) return '';
  if (trimmed.startsWith('/')) return `${BASE_HOST}${trimmed}`;
  return trimmed;
};

function StoreLogoAvatar({ item }) {
  const [failed, setFailed] = useState(false);
  const uri = resolveStoreLogoUri(item);
  return (
    <View style={styles.iconCircle}>
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={styles.storeLogoImg}
          resizeMode="contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <Ionicons name="bus" size={22} color="#D97706" />
      )}
    </View>
  );
}

export default function MobilePetVanStoresScreen({ navigation }) {
  const { selectedLocation } = useAuth();
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchStores = useCallback(async () => {
    try {
      let lat = selectedLocation?.lat;
      let lng = selectedLocation?.lng;
      if (!lat || !lng) {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.granted) {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
          if (pos?.coords) {
            lat = pos.coords.latitude;
            lng = pos.coords.longitude;
          }
        }
      }
      const qs = lat && lng ? `?lat=${lat}&lng=${lng}` : '';
      const res = await fetch(`${API_URL}/van-services/nearby-stores${qs}`);
      const data = await res.json();
      if (data?.success && Array.isArray(data.stores)) {
        setStores(data.stores);
      } else {
        setStores([]);
      }
    } catch (_) {
      setStores([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedLocation?.lat, selectedLocation?.lng]);

  useEffect(() => {
    fetchStores();
  }, [fetchStores]);

  return (
    <SafeScreen style={styles.container} backgroundColor="#FFFFFF" rawTop edges={['bottom']}>
      <HeaderGradient style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#18242B" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>🚐 Mobile Pet Van Stores</Text>
          <Text style={styles.headerSub}>Nearby verified stores offering doorstep AC Pet Van</Text>
        </View>
      </HeaderGradient>

      {loading ? (
        <ActivityIndicator size="large" color="#F59E0B" style={{ marginTop: 48 }} />
      ) : (
        <FlatList
          data={stores}
          keyExtractor={(item) => item.id || item._id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchStores();
              }}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="bus-outline" size={44} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No Mobile Pet Van Stores Nearby</Text>
              <Text style={styles.emptySub}>
                Approved stores with Mobile Pet Van services near your location will appear here automatically.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('VendorPetVanDetail', { store: item })}
            >
              <View style={styles.cardTop}>
                <StoreLogoAvatar item={item} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.storeName} numberOfLines={1}>{item.storeName}</Text>
                  <Text style={styles.storeCity} numberOfLines={1}>
                    {item.address || item.city}
                  </Text>
                </View>
                <View style={styles.ratingBadge}>
                  <Ionicons name="star" size={12} color="#D97706" />
                  <Text style={styles.ratingText}>{item.rating || 4.8}</Text>
                </View>
              </View>

              <View style={styles.metaRow}>
                <View style={styles.pill}>
                  <Ionicons name="navigate" size={12} color="#B45309" />
                  <Text style={styles.pillText}>{item.distanceText || 'Nearby'}</Text>
                </View>
                <View style={[styles.pill, { backgroundColor: '#ECFDF5' }]}>
                  <Text style={[styles.pillText, { color: '#047857' }]}>
                    {(item.petVanServices || []).length} Sub-Services
                  </Text>
                </View>
                <View style={{ flex: 1 }} />
                <Text style={styles.ctaText}>View Menu →</Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
  headerTitle: { fontSize: 17, fontWeight: '900', color: '#18242B' },
  headerSub: { fontSize: 12, color: '#1F2937', fontWeight: '600', marginTop: 1 },
  list: { padding: 16, paddingBottom: 36 },
  emptyBox: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginTop: 12 },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', marginTop: 6, lineHeight: 19 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconCircle: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  storeLogoImg: {
    width: '100%',
    height: '100%',
  },
  storeName: { fontSize: 15.5, fontWeight: '900', color: '#0F172A' },
  storeCity: { fontSize: 12, color: '#64748B', marginTop: 2 },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  ratingText: { fontSize: 12, fontWeight: '800', color: '#B45309' },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  pillText: { fontSize: 11.5, fontWeight: '800', color: '#B45309' },
  ctaText: { fontSize: 12.5, fontWeight: '900', color: '#D97706' },
});
