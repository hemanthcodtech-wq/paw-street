import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';
import { usePartnerAuth } from '../../context/PartnerAuthContext';
import { usePartnerNotifications } from '../../context/PartnerNotificationContext';
import {
  fetchPetSaleSubscriptionStatus,
  formatSubDate,
  payAndActivateSubscriptionPlan,
} from '../../components/PetSaleSubscriptionModal';
import { colors } from '../../theme/colors';

export default function PetSaleSubscriptionScreen({ navigation, route }) {
  const { partnerUser } = usePartnerAuth();
  const { refreshNotifications } = usePartnerNotifications();
  const nextAction = route?.params?.nextAction || null; // 'add' | 'edit' | 'back' | 'manage'
  const editProduct = route?.params?.product || null;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [payingPlanId, setPayingPlanId] = useState(null);
  const [statusData, setStatusData] = useState(route?.params?.initialStatus || null);

  const loadStatus = useCallback(async () => {
    try {
      const data = await fetchPetSaleSubscriptionStatus();
      if (data) setStatusData(data);
    } catch (_) {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadStatus();
  };

  const plans = Array.isArray(statusData?.plans) ? statusData.plans : [];
  const activeSub = statusData?.hasActiveSubscription ? statusData.subscription : null;
  const latest = statusData?.latestSubscription;

  const proceedAfterActivation = () => {
    if (nextAction === 'add') {
      navigation.replace('VendorAddProduct', { mode: 'pets' });
    } else if (nextAction === 'edit' && editProduct) {
      navigation.replace('VendorAddProduct', { product: editProduct, mode: 'pets' });
    } else {
      navigation.goBack();
    }
  };

  const handleSubscribe = async (plan) => {
    if (payingPlanId) return;
    setPayingPlanId(plan._id);
    try {
      const result = await payAndActivateSubscriptionPlan({ plan, partnerUser });
      if (result.statusData) setStatusData(result.statusData);

      if (result.activated) {
        refreshNotifications?.({ triggerLocalForNew: true }).catch(() => {});
        Alert.alert(
          'Subscription Activated!',
          `${result.message}\n\nYou can now upload & list Pets for Sale until your subscription ends.`,
          [{ text: 'Continue', onPress: proceedAfterActivation }]
        );
      } else if (!result.dismissed) {
        Alert.alert('Payment Pending', result.message);
      }
    } catch (err) {
      Alert.alert('Payment Error', err.message || 'Could not process subscription payment.');
    } finally {
      setPayingPlanId(null);
    }
  };

  return (
    <SafeScreen style={styles.container} backgroundColor="#FFFFFF" rawTop edges={['bottom']}>
      <HeaderGradient style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.8}>
          <Ionicons name="arrow-back" size={22} color="#18242B" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>Pet-for-Sale Subscription</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Choose an Admin plan to list & sell pets
          </Text>
        </View>
      </HeaderGradient>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollBody}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={['#F59E0B']} />
        }
      >
        {activeSub ? (
          <View style={styles.activeBanner}>
            <View style={styles.bannerRow}>
              <Ionicons name="checkmark-circle" size={22} color="#059669" />
              <View style={{ flex: 1 }}>
                <Text style={styles.activeTitle}>Plan Active: {activeSub.planName}</Text>
                <Text style={styles.activeSubText}>
                  Valid until {formatSubDate(activeSub.endDate)} ({statusData?.daysRemaining || 0}d left). You can upload Pets for Sale until expiry.
                </Text>
              </View>
            </View>
            {(nextAction === 'add' || nextAction === 'edit') && (
              <TouchableOpacity
                style={styles.continueBtn}
                onPress={proceedAfterActivation}
                activeOpacity={0.85}
              >
                <Text style={styles.continueBtnText}>
                  {nextAction === 'edit' ? 'Continue to Edit Pet for Sale' : 'Continue to Add Pet for Sale'}
                </Text>
                <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.alertBanner}>
            <Ionicons name="alert-circle" size={20} color="#B91C1C" />
            <Text style={styles.alertText}>
              {latest
                ? `Your previous plan "${latest.planName}" expired on ${formatSubDate(latest.endDate)}. Subscribe below to upload or restore your Pets for Sale.`
                : 'Active Pet-for-Sale subscription is mandatory to upload & display Pets for Sale on Paws Near Partner.'}
            </Text>
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Available Subscription Plans</Text>
          <Text style={styles.sectionCount}>
            {plans.length} {plans.length === 1 ? 'Plan' : 'Plans'}
          </Text>
        </View>

        {loading && !statusData ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color="#F59E0B" />
            <Text style={styles.loadingText}>Loading subscription plans...</Text>
          </View>
        ) : plans.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="card-outline" size={34} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Subscription Plans Available</Text>
            <Text style={styles.emptyText}>
              Admin has not configured any Pet-for-Sale subscription plans yet. Please contact Admin.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            {plans.map((pl) => {
              const isBusy = payingPlanId === pl._id;
              const valNum = Math.max(1, Number(pl.durationValue) || 1);
              const validityText =
                pl.durationUnit === 'days'
                  ? `Valid for ${valNum} ${valNum === 1 ? 'Day' : 'Days'}`
                  : `Valid for ${valNum} ${valNum === 1 ? 'Month' : 'Months'} (${valNum * 30} Days)`;
              const priceNum = Number(pl.price) || 0;
              const isLockedByActive = Boolean(activeSub);
              const btnText = isLockedByActive
                ? 'Active Plan Running'
                : priceNum <= 0
                  ? 'Activate Free Plan'
                  : `Subscribe & Pay ₹${priceNum}`;

              return (
                <View key={pl._id} style={styles.planCard}>
                  <View style={styles.planTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.planName}>{pl.name}</Text>
                      <View style={styles.validityPill}>
                        <Ionicons name="time-outline" size={13} color="#B45309" />
                        <Text style={styles.planValidity}>{validityText}</Text>
                      </View>
                    </View>
                    <View style={styles.priceBadge}>
                      <Text style={styles.planPrice}>₹{priceNum}</Text>
                    </View>
                  </View>

                  {!!pl.description && (
                    <Text style={styles.planDesc}>{pl.description}</Text>
                  )}

                  {Array.isArray(pl.features) && pl.features.length > 0 && (
                    <View style={styles.featuresWrap}>
                      {pl.features.map((feat, idx) => (
                        <View key={`${pl._id}-feat-${idx}`} style={styles.featureRow}>
                          <Ionicons name="checkmark-circle" size={15} color="#059669" />
                          <Text style={styles.featureText}>{feat}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  <TouchableOpacity
                    style={[styles.payBtn, (Boolean(payingPlanId) || isLockedByActive) && styles.payBtnDisabled]}
                    disabled={Boolean(payingPlanId) || isLockedByActive}
                    onPress={() => handleSubscribe(pl)}
                    activeOpacity={0.85}
                  >
                    {isBusy ? (
                      <ActivityIndicator size="small" color="#0F172A" />
                    ) : (
                      <>
                        <Ionicons name="shield-checkmark" size={17} color="#0F172A" />
                        <Text style={styles.payBtnText}>{btnText}</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}

        <View style={styles.securityNote}>
          <Ionicons name="lock-closed-outline" size={15} color="#64748B" />
          <Text style={styles.securityNoteText}>
            Payments open directly inside Paws Near Partner via Razorpay Secure Checkout. Validity begins immediately once payment succeeds.
          </Text>
        </View>
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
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
  headerTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#18242B',
  },
  headerSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 1,
  },
  scrollBody: {
    padding: 16,
    paddingBottom: 40,
  },
  activeBanner: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 18,
    gap: 12,
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  activeTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#065F46',
  },
  activeSubText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#047857',
    marginTop: 3,
    lineHeight: 18,
  },
  continueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    paddingVertical: 11,
    borderRadius: 10,
  },
  continueBtnText: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 14,
    padding: 14,
    marginBottom: 18,
  },
  alertText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#991B1B',
    lineHeight: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.vendor,
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    overflow: 'hidden',
  },
  loadingWrap: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
  },
  planCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    borderRadius: 18,
    padding: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  planTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  planName: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0F172A',
  },
  validityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 5,
    backgroundColor: '#FFFBEB',
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  planValidity: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B45309',
  },
  priceBadge: {
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  planPrice: {
    fontSize: 21,
    fontWeight: '900',
    color: '#0F172A',
  },
  planDesc: {
    fontSize: 13,
    color: '#475569',
    marginTop: 10,
    lineHeight: 19,
  },
  featuresWrap: {
    marginTop: 12,
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  featureText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
    flex: 1,
  },
  payBtn: {
    marginTop: 14,
    backgroundColor: '#F59E0B',
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  payBtnDisabled: {
    opacity: 0.7,
  },
  payBtnText: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#0F172A',
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 20,
    paddingHorizontal: 4,
  },
  securityNoteText: {
    flex: 1,
    fontSize: 11.5,
    color: '#64748B',
    lineHeight: 17,
  },
});
