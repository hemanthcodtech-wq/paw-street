import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';

const DATES = ['Today', 'Tomorrow'];
const SLOTS = ['09:00 AM - 10:30 AM', '11:00 AM - 12:30 PM', '02:00 PM - 03:30 PM', '04:30 PM - 06:00 PM'];

export default function ServiceDetailScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const service = route?.params?.service || {};

  const [selectedDate, setSelectedDate] = useState(DATES[0]);
  const [selectedSlot, setSelectedSlot] = useState(SLOTS[0]);

  const channelLabel =
    service.deliveryChannel === 'clinic'
      ? 'In-Clinic Visit'
      : service.deliveryChannel === 'both'
        ? 'At-Home Doorstep & In-Clinic Visit'
        : 'At-Home Doorstep Service';

  const featuresList = Array.isArray(service.features) && service.features.length > 0
    ? service.features
    : service.description
      ? service.description.split(/[•\n]/).map((s) => s.trim()).filter(Boolean)
      : [];

  const totalPrice = Number(service.price || 0) + Number(service.visitingFee || 0);

  const handleBookAppointment = () => {
    Alert.alert(
      'Appointment Booked! 🎉',
      `${service.title} with ${service.provider || 'Verified Pet Center'} is scheduled for ${selectedDate} (${selectedSlot}).`,
      [{ text: 'OK', onPress: () => navigation.goBack() }]
    );
  };

  return (
    <SafeScreen backgroundColor={colors.background} edges={['top']}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={20} color="#0F172A" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Service Details
          </Text>
          <View style={{ width: 38 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
          {/* Service Hero Image */}
          {service.image ? (
            <Image source={{ uri: service.image }} style={styles.heroImg} />
          ) : (
            <View style={[styles.heroImg, styles.heroFallback]}>
              <Ionicons name="paw-outline" size={48} color="#CBD5E1" />
            </View>
          )}

          <View style={styles.content}>
            {/* Category + Rating */}
            <View style={styles.topMetaRow}>
              <View style={styles.catBadge}>
                <Text style={styles.catBadgeText}>{service.category || 'Pet Care Service'}</Text>
              </View>
              <View style={styles.ratingPill}>
                <Ionicons name="star" size={13} color="#F59E0B" />
                <Text style={styles.ratingText}>{service.rating || 4.8}</Text>
              </View>
            </View>

            {/* Title & Provider */}
            <Text style={styles.title}>{service.title || 'Pet Service'}</Text>
            <View style={styles.providerRow}>
              <Ionicons name="storefront-outline" size={15} color="#D97706" />
              <Text style={styles.providerText}>{service.provider || 'Verified Pet Center'}</Text>
            </View>

            {/* Pricing Card */}
            <View style={styles.priceCard}>
              <View style={styles.priceRow}>
                <Text style={styles.price}>₹{service.price || 0}</Text>
                {service.mrp && Number(service.mrp) > Number(service.price) && (
                  <Text style={styles.mrp}>₹{service.mrp}</Text>
                )}
              </View>
              {Number(service.visitingFee) > 0 && (
                <Text style={styles.visitingFee}>
                  + ₹{service.visitingFee} Home Visiting Fee (Total: ₹{totalPrice})
                </Text>
              )}
            </View>

            {/* Key Service Info */}
            <View style={styles.infoCard}>
              <View style={styles.infoItem}>
                <Ionicons name="home-outline" size={18} color="#D97706" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoLabel}>Service Delivery Channel</Text>
                  <Text style={styles.infoValue}>{channelLabel}</Text>
                </View>
              </View>
              {!!service.petType && (
                <View style={[styles.infoItem, { borderBottomWidth: 0 }]}>
                  <Ionicons name="paw-outline" size={18} color="#D97706" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.infoLabel}>Supported Pet Type</Text>
                    <Text style={styles.infoValue}>{service.petType}</Text>
                  </View>
                </View>
              )}
            </View>

            {/* Description */}
            {!!service.description && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Service Description</Text>
                <View style={styles.featuresCard}>
                  <Text style={styles.featureText}>{service.description}</Text>
                </View>
              </View>
            )}

            {/* Features & Inclusions */}
            {featuresList.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Features & Inclusions</Text>
                <View style={styles.featuresCard}>
                  {featuresList.map((feat, idx) => (
                    <View key={idx} style={styles.featureRow}>
                      <Ionicons name="checkmark-circle" size={16} color="#059669" />
                      <Text style={styles.featureText}>{feat}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Preferred Date & Slot */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Select Appointment Slot</Text>
              <View style={styles.chipRow}>
                {DATES.map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[styles.chip, selectedDate === d && styles.chipActive]}
                    onPress={() => setSelectedDate(d)}
                  >
                    <Text style={[styles.chipText, selectedDate === d && { color: '#FFFFFF' }]}>{d}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={[styles.chipRow, { marginTop: 8 }]}>
                {SLOTS.map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[styles.chip, selectedSlot === s && styles.chipActive]}
                    onPress={() => setSelectedSlot(s)}
                  >
                    <Text style={[styles.chipText, selectedSlot === s && { color: '#FFFFFF' }]}>{s}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
        </ScrollView>

        {/* Sticky Footer */}
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
          <View>
            <Text style={styles.footerLabel}>Total Payable</Text>
            <Text style={styles.footerPrice}>₹{totalPrice}</Text>
          </View>
          <TouchableOpacity style={styles.bookBtn} onPress={handleBookAppointment}>
            <Ionicons name="calendar-outline" size={18} color="#FFFFFF" />
            <Text style={styles.bookBtnText}>Book Appointment</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFDF7' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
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
  scrollBody: { paddingBottom: 110 },
  heroImg: { width: '100%', height: 240, resizeMode: 'cover' },
  heroFallback: { backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16 },
  topMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  catBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  catBadgeText: { fontSize: 11.5, fontWeight: '800', color: '#B45309' },
  ratingPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFBEB', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: '#FDE68A' },
  ratingText: { fontSize: 12, fontWeight: '800', color: '#B45309' },
  title: { fontSize: 21, fontWeight: '900', color: '#0F172A' },
  providerRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  providerText: { fontSize: 13.5, fontWeight: '700', color: '#475569' },
  priceCard: {
    marginTop: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  price: { fontSize: 22, fontWeight: '900', color: '#0F172A' },
  mrp: { fontSize: 14, color: '#94A3B8', textDecorationLine: 'line-through', fontWeight: '600' },
  visitingFee: { fontSize: 12, color: '#B45309', fontWeight: '700', marginTop: 4 },
  infoCard: {
    marginTop: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  infoLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  infoValue: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginTop: 2 },
  section: { marginTop: 18 },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A', marginBottom: 10 },
  featuresCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  featureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  featureText: { flex: 1, fontSize: 13.5, color: '#334155', fontWeight: '600', lineHeight: 19 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipActive: { backgroundColor: '#F59E0B', borderColor: '#F59E0B' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  footerLabel: { fontSize: 11.5, fontWeight: '700', color: '#64748B' },
  footerPrice: { fontSize: 20, fontWeight: '900', color: '#0F172A' },
  bookBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F59E0B',
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 14,
  },
  bookBtnText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '900' },
});
