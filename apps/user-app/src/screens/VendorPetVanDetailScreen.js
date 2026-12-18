import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';
import SafeScreen from '../components/SafeScreen';
import { collectRazorpayPayment } from '../utils/razorpayCheckout';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const BASE_HOST = API_URL.replace(/\/api\/?$/, '');

const resolveLogoUri = (store) => {
  const raw =
    store?.logo ||
    store?.image ||
    store?.storeImage ||
    store?.photos?.logo ||
    store?.photos?.storeFront ||
    store?.photos?.profilePic ||
    store?.photos?.interior ||
    '';
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('/images/')) return '';
  if (trimmed.startsWith('/')) return `${BASE_HOST}${trimmed}`;
  return trimmed;
};

const TIER_OPTIONS = [
  { k: 'small', l: 'Small', full: 'Small Breed' },
  { k: 'medium', l: 'Medium', full: 'Medium Breed' },
  { k: 'large', l: 'Large', full: 'Large Breed' },
  { k: 'extraLarge', l: 'Extra Large', full: 'Extra Large Breed' },
];

const getDefaultItemForService = (svc) => {
  if (!svc?.prices) return null;
  const isFlat = Number(svc.prices.flat) > 0 && !Number(svc.prices.small) && !Number(svc.prices.medium);
  if (isFlat) {
    return {
      key: `${svc.subServiceId || svc.name}::flat`,
      serviceName: svc.name,
      tierKey: 'flat',
      breedTier: 'Standard',
      price: Number(svc.prices.flat),
    };
  }
  const firstTier = TIER_OPTIONS.find((t) => Number(svc.prices?.[t.k]) > 0);
  if (!firstTier) return null;
  return {
    key: `${svc.subServiceId || svc.name}::${firstTier.k}`,
    serviceName: svc.name,
    tierKey: firstTier.k,
    breedTier: firstTier.full,
    price: Number(svc.prices[firstTier.k]),
  };
};

export default function VendorPetVanDetailScreen({ navigation, route }) {
  const store = route?.params?.store || {};
  const storeLogoUri = resolveLogoUri(store);
  const [logoFailed, setLogoFailed] = useState(false);
  const { selectedLocation, user } = useAuth();
  const services = Array.isArray(store.petVanServices) ? store.petVanServices : [];

  const [selectedItems, setSelectedItems] = useState(() => {
    const first = getDefaultItemForService(services[0]);
    return first ? [first] : [];
  });
  const [booking, setBooking] = useState(false);

  const getSvcPrefix = (svc) => `${svc?.subServiceId || svc?.name || ''}::`;

  const toggleServiceTier = (svc, tierObj) => {
    const itemKey = `${getSvcPrefix(svc)}${tierObj.k}`;
    const itemPrice = Number(svc?.prices?.[tierObj.k] || 0);
    if (itemPrice <= 0) return;
    setSelectedItems((prev) => {
      const exists = prev.some((it) => it.key === itemKey);
      if (exists) return prev.filter((it) => it.key !== itemKey);
      return [
        ...prev,
        {
          key: itemKey,
          serviceName: svc.name,
          tierKey: tierObj.k,
          breedTier: tierObj.full,
          price: itemPrice,
        },
      ];
    });
  };

  const toggleWholeService = (svc) => {
    const prefix = getSvcPrefix(svc);
    const hasAny = selectedItems.some((it) => it.key.startsWith(prefix));
    if (hasAny) {
      setSelectedItems((prev) => prev.filter((it) => !it.key.startsWith(prefix)));
      return;
    }
    const def = getDefaultItemForService(svc);
    if (def) {
      setSelectedItems((prev) => [...prev, def]);
    }
  };

  const activePrice = selectedItems.reduce((sum, it) => sum + (Number(it.price) || 0), 0);

  const handleBook = async () => {
    if (booking || selectedItems.length === 0) return;
    setBooking(true);
    try {
      const token =
        (await AsyncStorage.getItem('paw_user_token')) ||
        (await AsyncStorage.getItem('paw_token')) ||
        (await AsyncStorage.getItem('token'));
      if (!token) {
        Alert.alert('Login Required', 'Please log in to book Mobile Pet Van service.');
        setBooking(false);
        return;
      }

      const paymentProof = await collectRazorpayPayment({
        amount: activePrice,
        description: `Mobile Pet Van - ${store.storeName}`,
        customerName: user?.name || 'Pet Parent',
        customerEmail: user?.email || '',
        customerPhone: user?.phone || '',
      });

      const firstItem = selectedItems[0];

      const res = await fetch(`${API_URL}/van-services/book-vendor-van`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          vendorId: store.id || store._id,
          serviceName:
            selectedItems.length > 1
              ? selectedItems.map((it) => `${it.serviceName} (${it.breedTier})`).join(', ')
              : firstItem.serviceName,
          breedTier: selectedItems.length > 1 ? 'Multiple' : firstItem.breedTier,
          price: activePrice,
          selectedItems: selectedItems.map((it) => ({
            serviceName: it.serviceName,
            breedTier: it.breedTier,
            price: it.price,
          })),
          scheduledDate: 'Today',
          timeSlot: 'Instant Live Van',
          address: selectedLocation?.formattedAddress || selectedLocation?.area || selectedLocation?.city || 'Doorstep Location',
          lat: selectedLocation?.lat,
          lng: selectedLocation?.lng,
          paymentMethod: 'RAZORPAY_ONLINE',
          ...paymentProof,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        Alert.alert('Booking Failed', data?.message || 'Could not book service.');
        return;
      }

      Alert.alert(
        '🚐 Pet Van Booked!',
        `${store.storeName} received your booking. Once a captain is assigned, track them live on the map!`,
        [
          {
            text: 'Track Live on Map',
            onPress: () =>
              navigation.navigate('OrderTracking', {
                orderId: data.order?._id,
                order: data.order,
              }),
          },
        ]
      );
    } catch (err) {
      Alert.alert('Error', err.message || 'Network error');
    } finally {
      setBooking(false);
    }
  };

  const categories = [...new Set(services.map((s) => s.category || 'Services'))];

  return (
    <SafeScreen style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#0F172A" />
        </TouchableOpacity>
        {storeLogoUri && !logoFailed ? (
          <View style={styles.headerLogoBox}>
            <Image
              source={{ uri: storeLogoUri }}
              style={styles.headerLogoImg}
              resizeMode="contain"
              onError={() => setLogoFailed(true)}
            />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>{store.storeName}</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            🚐 Mobile Pet Van • {store.distanceText || store.city}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {services.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No Sub-Services Added Yet</Text>
            <Text style={styles.emptySub}>This store has not enabled any Mobile Pet Van sub-services yet.</Text>
          </View>
        ) : (
          <>
            <View style={styles.multiHintBanner}>
              <Ionicons name="layers-outline" size={15} color="#B45309" />
              <Text style={styles.multiHintText}>
                You can select one or multiple services & breed sizes
              </Text>
            </View>

            {categories.map((cat) => (
              <View key={cat} style={{ marginBottom: 16 }}>
                <Text style={styles.catTitle}>{cat}</Text>
                {services
                  .filter((s) => (s.category || 'Services') === cat)
                  .map((svc, idx) => {
                    const prefix = getSvcPrefix(svc);
                    const svcSelections = selectedItems.filter((it) => it.key.startsWith(prefix));
                    const isSelected = svcSelections.length > 0;
                    const isFlat = svc.prices?.flat > 0 && !svc.prices?.small && !svc.prices?.medium;
                    return (
                      <TouchableOpacity
                        key={`${svc.subServiceId || svc.name}-${idx}`}
                        style={[styles.svcCard, isSelected && styles.svcCardActive]}
                        onPress={() => toggleWholeService(svc)}
                        activeOpacity={0.85}
                      >
                        <View style={styles.svcTop}>
                          <Text style={styles.svcName}>{svc.name}</Text>
                          {isSelected ? (
                            <View style={styles.svcBadgeCheck}>
                              {svcSelections.length > 1 && (
                                <Text style={styles.svcBadgeCount}>{svcSelections.length}</Text>
                              )}
                              <Ionicons name="checkmark-circle" size={20} color="#D97706" />
                            </View>
                          ) : (
                            <Ionicons name="add-circle-outline" size={20} color="#94A3B8" />
                          )}
                        </View>
                        {!!svc.description && <Text style={styles.svcDesc}>{svc.description}</Text>}

                        {isFlat ? (
                          <View style={[styles.flatPill, isSelected && { backgroundColor: '#FDE68A' }]}>
                            <Text style={styles.flatPillText}>Price: ₹{svc.prices.flat}</Text>
                          </View>
                        ) : (
                          <View style={styles.tierGrid}>
                            {TIER_OPTIONS
                              .filter((t) => Number(svc.prices?.[t.k]) > 0)
                              .map((t) => {
                                const tierKey = `${prefix}${t.k}`;
                                const tierActive = selectedItems.some((it) => it.key === tierKey);
                                return (
                                  <TouchableOpacity
                                    key={t.k}
                                    style={[styles.tierChip, tierActive && styles.tierChipActive]}
                                    onPress={() => toggleServiceTier(svc, t)}
                                  >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                      <Text style={[styles.tierLabel, tierActive && { color: '#B45309' }]}>
                                        {t.l}
                                      </Text>
                                      {tierActive && <Ionicons name="checkmark" size={13} color="#B45309" />}
                                    </View>
                                    <Text style={[styles.tierPrice, tierActive && { color: '#0F172A' }]}>
                                      ₹{svc.prices[t.k]}
                                    </Text>
                                  </TouchableOpacity>
                                );
                              })}
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
              </View>
            ))}
          </>
        )}
      </ScrollView>

      {selectedItems.length > 0 && (
        <View style={styles.footer}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={styles.footerLabel} numberOfLines={1}>
              {selectedItems.length === 1
                ? `${selectedItems[0].serviceName} (${selectedItems[0].breedTier})`
                : `${selectedItems.length} Services Selected`}
            </Text>
            <Text style={styles.footerPrice}>₹{activePrice}</Text>
          </View>
          <TouchableOpacity style={styles.bookBtn} onPress={handleBook} disabled={booking}>
            {booking ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.bookBtnText}>Book & Track Live →</Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFDF7' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLogoBox: {
    width: 46,
    height: 46,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLogoImg: { width: '100%', height: '100%' },
  multiHintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  multiHintText: { fontSize: 12, fontWeight: '700', color: '#92400E', flex: 1 },
  svcBadgeCheck: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  svcBadgeCount: {
    fontSize: 11,
    fontWeight: '900',
    color: '#92400E',
    backgroundColor: '#FDE68A',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
  },
  headerTitle: { fontSize: 16.5, fontWeight: '900', color: '#0F172A' },
  headerSub: { fontSize: 12, color: '#64748B', fontWeight: '600', marginTop: 1 },
  body: { padding: 16, paddingBottom: 110 },
  emptyBox: { alignItems: 'center', paddingVertical: 48 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  emptySub: { fontSize: 13, color: '#64748B', marginTop: 4, textAlign: 'center' },
  catTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A', marginBottom: 10 },
  svcCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  svcCardActive: { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  svcTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  svcName: { fontSize: 14.5, fontWeight: '800', color: '#0F172A', flex: 1 },
  svcDesc: { fontSize: 12, color: '#64748B', marginTop: 3, lineHeight: 17 },
  flatPill: { alignSelf: 'flex-start', marginTop: 8, backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  flatPillText: { fontSize: 12.5, fontWeight: '800', color: '#B45309' },
  tierGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  tierChip: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    minWidth: '46%',
  },
  tierChipActive: { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' },
  tierLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  tierPrice: { fontSize: 13.5, fontWeight: '900', color: '#0F172A', marginTop: 1 },
  slotChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  slotChipActive: { backgroundColor: '#F59E0B', borderColor: '#F59E0B' },
  slotText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  pickerFieldCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  pickerIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerFieldLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  pickerFieldValue: { fontSize: 13.5, fontWeight: '800', color: '#0F172A', marginTop: 1 },
  selectedWindowBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  selectedWindowText: { fontSize: 12.5, fontWeight: '800', color: '#92400E', flex: 1 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  pickerModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calNavBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calMonthTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
  calWeekRow: { flexDirection: 'row', marginBottom: 6 },
  calWeekLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
  },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calDayCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    marginVertical: 2,
  },
  calDayToday: { borderWidth: 1.5, borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  calDaySelected: { backgroundColor: '#F59E0B' },
  calDayText: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  calDayDisabledText: { color: '#CBD5E1' },
  calDaySelectedText: { color: '#FFFFFF', fontWeight: '900' },
  modalCloseBtn: {
    marginTop: 12,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  modalCloseBtnText: { fontSize: 13.5, fontWeight: '800', color: '#334155' },
  clockTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A', textAlign: 'center', marginBottom: 12 },
  clockReadoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 14,
  },
  clockDigitBox: {
    width: 66,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockDigitBoxActive: { backgroundColor: '#FEF3C7', borderWidth: 1.5, borderColor: '#F59E0B' },
  clockDigitText: { fontSize: 26, fontWeight: '900', color: '#334155' },
  clockDigitTextActive: { color: '#B45309' },
  clockColon: { fontSize: 26, fontWeight: '900', color: '#64748B' },
  ampmCol: { gap: 4, marginLeft: 4 },
  ampmBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  ampmBtnActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  ampmText: { fontSize: 11, fontWeight: '800', color: '#475569' },
  ampmTextActive: { color: '#FFFFFF' },
  clockFace: {
    alignSelf: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    position: 'relative',
  },
  clockCenterDot: {
    position: 'absolute',
    left: 114,
    top: 114,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#D97706',
  },
  clockNumBtn: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockNumBtnActive: { backgroundColor: '#F59E0B' },
  clockNumText: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  clockNumTextActive: { color: '#FFFFFF', fontWeight: '900' },
  clockHint: { fontSize: 11.5, fontWeight: '700', color: '#64748B', textAlign: 'center', marginTop: 10 },
  clockFooterRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  clockCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  clockCancelText: { fontSize: 13.5, fontWeight: '800', color: '#334155' },
  clockConfirmBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
  },
  clockConfirmText: { fontSize: 13.5, fontWeight: '900', color: '#FFFFFF' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  footerLabel: { fontSize: 12, color: '#64748B', fontWeight: '700' },
  footerPrice: { fontSize: 20, fontWeight: '900', color: '#0F172A' },
  bookBtn: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 14,
  },
  bookBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
});
