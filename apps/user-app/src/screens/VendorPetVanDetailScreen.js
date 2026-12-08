import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';
import SafeScreen from '../components/SafeScreen';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const SLOTS = ['09:00 AM - 10:30 AM', '11:00 AM - 12:30 PM', '02:00 PM - 03:30 PM', '04:30 PM - 06:00 PM'];
const DATES = ['Today', 'Tomorrow'];

export default function VendorPetVanDetailScreen({ navigation, route }) {
  const store = route?.params?.store || {};
  const { selectedLocation } = useAuth();
  const services = Array.isArray(store.petVanServices) ? store.petVanServices : [];

  const [selectedService, setSelectedService] = useState(services[0] || null);
  const [selectedTier, setSelectedTier] = useState('small'); // 'small' | 'medium' | 'large' | 'extraLarge' | 'flat'
  const [selectedDate, setSelectedDate] = useState(DATES[0]);
  const [selectedSlot, setSelectedSlot] = useState(SLOTS[0]);
  const [booking, setBooking] = useState(false);

  const getActivePrice = (svc, tier) => {
    if (!svc?.prices) return 0;
    if (svc.prices.flat > 0 && !svc.prices.small && !svc.prices.medium) {
      return Number(svc.prices.flat);
    }
    return Number(svc.prices[tier] || svc.prices.small || svc.prices.flat || 0);
  };

  const activePrice = getActivePrice(selectedService, selectedTier);

  const handleBook = async () => {
    if (booking || !selectedService) return;
    setBooking(true);
    try {
      const token =
        (await AsyncStorage.getItem('paw_token')) ||
        (await AsyncStorage.getItem('token'));
      if (!token) {
        Alert.alert('Login Required', 'Please log in to book Mobile Pet Van service.');
        setBooking(false);
        return;
      }

      const isFlat =
        selectedService.prices?.flat > 0 &&
        !selectedService.prices?.small &&
        !selectedService.prices?.medium;
      const tierLabel = isFlat
        ? 'Standard'
        : selectedTier === 'extraLarge'
          ? 'Extra Large Breed'
          : `${selectedTier.charAt(0).toUpperCase() + selectedTier.slice(1)} Breed`;

      const res = await fetch(`${API_URL}/van-services/book-vendor-van`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          vendorId: store.id || store._id,
          serviceName: selectedService.name,
          breedTier: tierLabel,
          price: activePrice,
          scheduledDate: selectedDate,
          timeSlot: selectedSlot,
          address: selectedLocation?.area || selectedLocation?.city || 'Doorstep Location',
          lat: selectedLocation?.lat,
          lng: selectedLocation?.lng,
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
            {categories.map((cat) => (
              <View key={cat} style={{ marginBottom: 16 }}>
                <Text style={styles.catTitle}>{cat}</Text>
                {services
                  .filter((s) => (s.category || 'Services') === cat)
                  .map((svc, idx) => {
                    const isSelected = selectedService?.name === svc.name;
                    const isFlat = svc.prices?.flat > 0 && !svc.prices?.small && !svc.prices?.medium;
                    return (
                      <TouchableOpacity
                        key={`${svc.subServiceId || svc.name}-${idx}`}
                        style={[styles.svcCard, isSelected && styles.svcCardActive]}
                        onPress={() => {
                          setSelectedService(svc);
                          setSelectedTier(isFlat ? 'flat' : 'small');
                        }}
                        activeOpacity={0.85}
                      >
                        <View style={styles.svcTop}>
                          <Text style={styles.svcName}>{svc.name}</Text>
                          {isSelected && <Ionicons name="checkmark-circle" size={20} color="#D97706" />}
                        </View>
                        {!!svc.description && <Text style={styles.svcDesc}>{svc.description}</Text>}

                        {isFlat ? (
                          <View style={styles.flatPill}>
                            <Text style={styles.flatPillText}>Price: ₹{svc.prices.flat}</Text>
                          </View>
                        ) : (
                          <View style={styles.tierGrid}>
                            {[
                              { k: 'small', l: 'Small' },
                              { k: 'medium', l: 'Medium' },
                              { k: 'large', l: 'Large' },
                              { k: 'extraLarge', l: 'Extra Large' },
                            ]
                              .filter((t) => Number(svc.prices?.[t.k]) > 0)
                              .map((t) => {
                                const tierActive = isSelected && selectedTier === t.k;
                                return (
                                  <TouchableOpacity
                                    key={t.k}
                                    style={[styles.tierChip, tierActive && styles.tierChipActive]}
                                    onPress={() => {
                                      setSelectedService(svc);
                                      setSelectedTier(t.k);
                                    }}
                                  >
                                    <Text style={[styles.tierLabel, tierActive && { color: '#B45309' }]}>
                                      {t.l}
                                    </Text>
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

            <Text style={styles.catTitle}>Select Date & Arrival Slot</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              {DATES.map((d) => (
                <TouchableOpacity
                  key={d}
                  style={[styles.slotChip, selectedDate === d && styles.slotChipActive]}
                  onPress={() => setSelectedDate(d)}
                >
                  <Text style={[styles.slotText, selectedDate === d && { color: '#FFFFFF' }]}>{d}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {SLOTS.map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[styles.slotChip, selectedSlot === s && styles.slotChipActive]}
                  onPress={() => setSelectedSlot(s)}
                >
                  <Text style={[styles.slotText, selectedSlot === s && { color: '#FFFFFF' }]}>{s}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}
      </ScrollView>

      {selectedService && (
        <View style={styles.footer}>
          <View>
            <Text style={styles.footerLabel}>{selectedService.name}</Text>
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
