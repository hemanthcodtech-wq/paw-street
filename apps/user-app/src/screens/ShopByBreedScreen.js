import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';
import { normalizeMediaUrl } from '../utils/mediaPreloader';
import { colors } from '../theme/colors';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

const PASTEL_BGS = ['#FEF3C7', '#FCE7F3', '#DCFCE7', '#DBEAFE', '#F3E8FF', '#FFEDD5'];

export default function ShopByBreedScreen({ navigation, route }) {
  const [breeds, setBreeds] = useState(Array.isArray(route?.params?.breeds) ? route.params.breeds : []);
  const [subCategoriesMap, setSubCategoriesMap] = useState(route?.params?.subCategoriesMap || {});
  const [loading, setLoading] = useState(breeds.length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [petFilter, setPetFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const loadBreeds = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/platform/app-categories?t=${Date.now()}`, {
        headers: { 'Cache-Control': 'no-cache' },
      });
      const data = await res.json();
      if (data?.success) {
        setBreeds(Array.isArray(data.shopByBreeds) ? data.shopByBreeds.filter((b) => b && b.isActive !== false) : []);
        if (data.productSubCategories && typeof data.productSubCategories === 'object') {
          setSubCategoriesMap(data.productSubCategories);
        }
      }
    } catch (_) {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadBreeds();
  }, [loadBreeds]);

  const petTypes = ['All', ...new Set(breeds.map((b) => String(b.petType || 'Dog').trim()).filter(Boolean))];
  const filteredBreeds = breeds.filter((b) => {
    const matchType = petFilter === 'All' || String(b.petType || 'Dog').toLowerCase() === petFilter.toLowerCase();
    const q = searchQuery.trim().toLowerCase();
    const matchSearch = !q || String(b.name || '').toLowerCase().includes(q);
    return matchType && matchSearch;
  });

  return (
    <SafeScreen style={styles.container} backgroundColor={colors.background} rawTop edges={['bottom']}>
      <HeaderGradient style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#18242B" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Shop by Breed</Text>
          <Text style={styles.headerSub}>Tap any breed to view food, treats &amp; essentials</Text>
        </View>
      </HeaderGradient>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={17} color="#64748B" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search breed (e.g. Golden Retriever, Persian)..."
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

      {petTypes.length > 2 && (
        <View style={styles.filterRow}>
          {petTypes.map((pt) => {
            const active = petFilter === pt;
            return (
              <TouchableOpacity
                key={pt}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setPetFilter(pt)}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>{pt}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.gridWrap}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadBreeds();
            }}
            colors={['#F59E0B']}
          />
        }
      >
        {loading ? (
          <ActivityIndicator size="large" color="#F59E0B" style={{ width: '100%', marginTop: 40 }} />
        ) : filteredBreeds.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="paw-outline" size={38} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No Breeds Added Yet</Text>
            <Text style={styles.emptySub}>
              Breeds added by Admin will appear here automatically.
            </Text>
          </View>
        ) : (
          filteredBreeds.map((breed, idx) => {
            const imgUri = normalizeMediaUrl(breed.image);
            const bg = PASTEL_BGS[idx % PASTEL_BGS.length];
            return (
              <TouchableOpacity
                key={breed._id || `${breed.name}-${idx}`}
                style={[styles.card, { backgroundColor: bg }]}
                activeOpacity={0.86}
                onPress={() =>
                  navigation.navigate('BreedProducts', {
                    breed,
                    subCategoriesMap,
                  })
                }
              >
                <Text style={styles.breedName} numberOfLines={2}>
                  {breed.name}
                </Text>
                {imgUri ? (
                  <Image source={{ uri: imgUri }} style={styles.breedImg} />
                ) : (
                  <View style={styles.breedImgFallback}>
                    <Ionicons name="paw" size={30} color="#023047" />
                  </View>
                )}
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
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
  headerTitle: { fontSize: 18, fontWeight: '900', color: '#18242B' },
  headerSub: { fontSize: 11.5, fontWeight: '600', color: '#334155', marginTop: 1 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 14,
    marginTop: 12,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, fontWeight: '600', color: '#0F172A' },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 14,
    marginTop: 10,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  filterPillActive: { backgroundColor: '#023047', borderColor: '#023047' },
  filterText: { fontSize: 12, fontWeight: '800', color: '#475569' },
  filterTextActive: { color: '#FFFFFF' },
  gridWrap: {
    padding: 14,
    paddingBottom: 40,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  card: {
    width: '31.5%',
    borderRadius: 16,
    paddingTop: 10,
    paddingHorizontal: 6,
    paddingBottom: 0,
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 128,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(15,23,42,0.06)',
  },
  breedName: {
    fontSize: 12,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
    lineHeight: 15,
    marginBottom: 6,
  },
  breedImg: {
    width: '100%',
    height: 76,
    resizeMode: 'contain',
  },
  breedImgFallback: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyBox: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 48,
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
  emptySub: { fontSize: 12.5, color: '#64748B', textAlign: 'center' },
});
