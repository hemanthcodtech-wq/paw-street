import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';

const INSTANT_VENDOR_FALLBACK = {
  vendor_terms: [
    { title: '1. Store Registration & KYC', description: 'All partner stores must provide accurate business registration, FSSAI/trade licenses, and bank details for payouts.' },
    { title: '2. Product Quality & Authenticity', description: 'Vendors must only list genuine, unexpired pet food, treats, medications, and accessories.' },
    { title: '3. Order Acceptance & Prep Time', description: 'Orders should be confirmed promptly and packed within 5-10 minutes to support 15-minute delivery.' },
    { title: '4. Pricing & Inventory Accuracy', description: 'Keep stock counts and selling prices updated in real time to avoid order cancellations.' },
    { title: '5. Settlements & Payouts', description: 'Completed order earnings are credited to your Store Wallet and settled to your verified bank/UPI account.' },
  ],
  vendor_privacy: [
    { title: '1. Business & Contact Data', description: 'We collect store name, owner contact details, and store coordinates solely to operate your storefront.' },
    { title: '2. Bank & Payout Security', description: 'Your bank account, IFSC, and UPI details are encrypted and used exclusively for vendor settlements.' },
    { title: '3. Location & Delivery Radius', description: 'Store GPS coordinates are used to match nearby customers and route delivery partners accurately.' },
    { title: '4. Order & Customer Privacy', description: 'Customer phone numbers and addresses must only be used for fulfilling active orders.' },
    { title: '5. Data Retention & Support', description: 'You may request updates or deletion of your store account anytime by contacting Paws Near Partner Support.' },
  ],
  vendor_refund: [
    { title: '1. Vendor Refund Eligibility', description: 'For Pets for Sale subscription billing disputes, duplicate charges, or payout adjustments, please email support@pawsnear.com with your Store Name and Payment ID.' },
    { title: '2. Review & Processing', description: 'Once our verification team confirms your refund request sent to support@pawsnear.com is valid, refunds are processed within 5–7 business days.' },
  ],
};

export default function VendorLegalScreen({ route, navigation }) {
  const type = route.params?.type || 'vendor_terms';
  const [points, setPoints] = useState(INSTANT_VENDOR_FALLBACK[type] || INSTANT_VENDOR_FALLBACK.vendor_terms);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(`legal_cache_${type}`).then((cached) => {
      if (mounted && cached) {
        try {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) setPoints(parsed);
        } catch (_) {}
      }
    }).catch(() => {});

    (async () => {
      try {
        const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
        const res = await fetch(`${baseUrl}/legal/${type}`);
        const data = await res.json();
        if (mounted && data.success && Array.isArray(data.points) && data.points.length > 0) {
          setPoints(data.points);
          AsyncStorage.setItem(`legal_cache_${type}`, JSON.stringify(data.points)).catch(() => {});
        }
      } catch (e) {
        console.warn('Vendor legal fetch error:', e);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [type]);

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      <HeaderGradient style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#18242B" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {type === 'vendor_terms'
            ? 'Vendor Terms & Conditions'
            : type === 'vendor_refund'
              ? 'Vendor Refund Policy'
              : 'Vendor Privacy Policy'}
        </Text>
      </HeaderGradient>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primaryDark} style={{ marginTop: 60 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {points.map((pt, idx) => (
            <View key={pt._id || idx} style={styles.card}>
              <Text style={styles.title}>{pt.title}</Text>
              <Text style={styles.desc}>{pt.description}</Text>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    gap: 12,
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
  headerTitle: { fontSize: 18, fontWeight: '900', color: colors.headerText },
  scroll: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  title: { fontSize: 14, fontWeight: '800', color: colors.textPrimary, marginBottom: 4 },
  desc: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
});
