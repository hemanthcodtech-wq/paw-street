import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';

const INSTANT_USER_FALLBACK = {
  terms: [
    { title: '1. Acceptance of Terms', description: 'By using PAWS NEAR, you agree to these Terms & Conditions for pet care, food delivery, and grooming services.' },
    { title: '2. 15-Minute Delivery & Availability', description: 'Delivery times are estimates based on store proximity, traffic, and product availability.' },
    { title: '3. Orders & Cancellations', description: 'Orders may be cancelled before dispatch; once out for delivery, standard cancellation policies apply.' },
    { title: '4. Pet Care & Veterinary Disclaimer', description: 'PawBot and general care tips are informational and do not replace licensed veterinary diagnosis.' },
    { title: '5. Payments & Refunds', description: 'All online payments and refunds are processed securely through verified payment gateways.' },
  ],
  privacy: [
    { title: '1. Information We Collect', description: 'We collect your name, email, phone number, delivery addresses, and pet profiles to fulfill orders.' },
    { title: '2. Location Data', description: 'Your pinned or GPS location is used solely to show nearby pet stores and deliver orders accurately.' },
    { title: '3. Data Security', description: 'Your account credentials and payment details are encrypted and never sold to third parties.' },
    { title: '4. PawBot Chat Privacy', description: 'Your PawBot conversations are stored privately for your account only and can be cleared anytime.' },
    { title: '5. Contact & Deletion', description: 'You can update or request deletion of your account data anytime through PAWS NEAR Support.' },
  ],
  refund: [
    { title: '1. Refund Eligibility', description: 'Refund requests for Pet Store orders, Veterinary Clinic, Pet Grooming, Pet Boarding, and Mobile Pet Van services must be emailed to support@pawsnear.com.' },
    { title: '2. How to Claim via Email', description: 'Send your Order/Booking ID, phone number, reason, and photo evidence to support@pawsnear.com. If validated as eligible, your refund will be processed within 5–7 business days.' },
  ],
};

export default function LegalScreen({ route, navigation }) {
  const type = route.params?.type || 'terms';
  const [points, setPoints] = useState(INSTANT_USER_FALLBACK[type] || INSTANT_USER_FALLBACK.terms);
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
        console.warn('Legal fetch error:', e);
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
          {type === 'terms' ? 'Terms & Conditions' : type === 'refund' ? 'Refund Policy' : 'Privacy Policy'}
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
  headerTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.headerText,
  },
  scroll: {
    padding: 16,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  desc: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
  },
});
