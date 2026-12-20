import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';
import { formatSubDate } from '../../components/PetSaleSubscriptionModal';
import { colors } from '../../theme/colors';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

const getPartnerToken = async () => {
  for (const key of ['paw_partner_token', 'partnerToken', 'paw_vendor_token', 'token']) {
    const t = await AsyncStorage.getItem(key);
    if (t) return t;
  }
  return null;
};

const formatDateTime = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatDurationLabel = (sub) => {
  if (!sub) return '—';
  const val = Number(sub.durationValue || 0);
  const unit = String(sub.durationUnit || sub.interval || 'months').toLowerCase();
  if (unit === 'manual') return 'Custom Admin Validity';
  if (val > 0) {
    const singular = unit.startsWith('day') ? 'Day' : 'Month';
    return `${val} ${val === 1 ? singular : `${singular}s`}`;
  }
  if (sub.startDate && sub.endDate) {
    const days = Math.max(
      1,
      Math.round((new Date(sub.endDate).getTime() - new Date(sub.startDate).getTime()) / (1000 * 60 * 60 * 24))
    );
    return `${days} ${days === 1 ? 'Day' : 'Days'}`;
  }
  return '—';
};

const resolveDisplayStatus = (sub) => {
  if (!sub) return { key: 'expired', label: 'Expired', bg: '#FEE2E2', color: '#B91C1C', border: '#FECACA' };
  const raw = String(sub.status || '').toLowerCase();
  const isFuture = sub.endDate && new Date(sub.endDate).getTime() > Date.now();
  if (raw === 'cancelled') {
    return { key: 'cancelled', label: 'Cancelled', bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' };
  }
  if (raw === 'active' && isFuture) {
    return { key: 'active', label: 'Active', bg: '#DCFCE7', color: '#047857', border: '#86EFAC' };
  }
  return { key: 'expired', label: 'Expired', bg: '#FEE2E2', color: '#B91C1C', border: '#FECACA' };
};

export default function VendorSubscriptionsScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [subscriptions, setSubscriptions] = useState([]);
  const [activeSub, setActiveSub] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  const loadHistory = useCallback(async () => {
    setErrorMsg('');
    try {
      const token = await getPartnerToken();
      if (!token) {
        setErrorMsg('Please log in again as vendor.');
        return;
      }
      const res = await fetch(`${API_BASE_URL}/subscriptions/my-history`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        const list = Array.isArray(data.subscriptions) ? data.subscriptions : [];
        setSubscriptions(list);
        setActiveSub(data.activeSubscription || null);
        if (list.length > 0) {
          setExpandedId((prev) => prev || String(list[0]._id));
        }
      } else {
        setErrorMsg(data?.message || 'Unable to load subscription history.');
      }
    } catch (_) {
      setErrorMsg('Network error while loading subscriptions.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadHistory();
  };

  const daysLeft = activeSub
    ? Math.max(0, Math.ceil((new Date(activeSub.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : 0;

  return (
    <SafeScreen style={styles.container} backgroundColor="#FFFFFF" rawTop edges={['bottom']}>
      <HeaderGradient style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.8}>
          <Ionicons name="arrow-back" size={22} color="#18242B" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>My Subscriptions</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Purchased plans, duration & payment history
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
            <View style={styles.activeTopRow}>
              <View style={styles.activeBadge}>
                <Ionicons name="checkmark-circle" size={16} color="#047857" />
                <Text style={styles.activeBadgeText}>ACTIVE PLAN</Text>
              </View>
              <Text style={styles.daysLeftPill}>{daysLeft}d left</Text>
            </View>
            <Text style={styles.activePlanName}>{activeSub.planName}</Text>
            <Text style={styles.activeMeta}>
              {formatDurationLabel(activeSub)} • Paid ₹{Number(activeSub.paymentDetails?.amountPaid ?? activeSub.price ?? 0).toLocaleString('en-IN')}
            </Text>
            <Text style={styles.activeDates}>
              Valid from {formatSubDate(activeSub.startDate)} till {formatSubDate(activeSub.endDate)}
            </Text>
          </View>
        ) : !loading ? (
          <View style={styles.inactiveBanner}>
            <Ionicons name="card-outline" size={20} color="#B45309" />
            <View style={{ flex: 1 }}>
              <Text style={styles.inactiveTitle}>No Active Subscription</Text>
              <Text style={styles.inactiveSub}>
                Any subscription you purchase for Pets for Sale will appear here with full billing history.
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Subscription History</Text>
          <Text style={styles.sectionCount}>
            {subscriptions.length} {subscriptions.length === 1 ? 'Record' : 'Records'}
          </Text>
        </View>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#F59E0B" />
            <Text style={styles.centerText}>Loading your subscriptions...</Text>
          </View>
        ) : errorMsg ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={22} color="#B91C1C" />
            <Text style={styles.errorText}>{errorMsg}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={loadHistory} activeOpacity={0.85}>
              <Text style={styles.retryBtnText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : subscriptions.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="receipt-outline" size={34} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Subscriptions Yet</Text>
            <Text style={styles.emptySub}>
              You have not purchased any Pets-for-Sale subscription plans yet.
            </Text>
          </View>
        ) : (
          subscriptions.map((sub) => {
            const id = String(sub._id);
            const isExpanded = expandedId === id;
            const st = resolveDisplayStatus(sub);
            const paidAmount = Number(sub.paymentDetails?.amountPaid ?? sub.price ?? 0);
            const durationStr = formatDurationLabel(sub);
            const paymentId = sub.paymentDetails?.razorpayPaymentId || '';
            const orderId = sub.paymentDetails?.razorpayOrderId || '';

            return (
              <View key={id} style={[styles.card, isExpanded && styles.cardExpanded]}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setExpandedId(isExpanded ? null : id)}
                >
                  <View style={styles.cardTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{sub.planName || 'Subscription Plan'}</Text>
                      <Text style={styles.cardType}>
                        {sub.subscriptionType === 'pet_sale' ? 'Pets for Sale Plan' : 'Store Subscription'} • {durationStr}
                      </Text>
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: st.bg, borderColor: st.border }]}>
                      <Text style={[styles.statusPillText, { color: st.color }]}>{st.label}</Text>
                    </View>
                  </View>

                  <View style={styles.summaryGrid}>
                    <View style={styles.summaryBox}>
                      <Text style={styles.summaryLabel}>Amount Paid</Text>
                      <Text style={styles.summaryValue}>
                        {sub.manuallySetByAdmin && paidAmount === 0
                          ? 'Admin Granted'
                          : `₹${paidAmount.toLocaleString('en-IN')}`}
                      </Text>
                    </View>
                    <View style={styles.summaryBox}>
                      <Text style={styles.summaryLabel}>Duration</Text>
                      <Text style={styles.summaryValue}>{durationStr}</Text>
                    </View>
                  </View>

                  <View style={styles.dateRow}>
                    <Text style={styles.dateText}>
                      Start: {formatSubDate(sub.startDate)}
                    </Text>
                    <Text style={styles.dateText}>
                      Valid Till: {formatSubDate(sub.endDate)}
                    </Text>
                    <Ionicons
                      name={isExpanded ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={colors.textMuted}
                    />
                  </View>
                </TouchableOpacity>

                {isExpanded && (
                  <View style={styles.detailBox}>
                    <Text style={styles.detailHeading}>Full Subscription Details</Text>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailKey}>Plan Name</Text>
                      <Text style={styles.detailVal}>{sub.planName || '—'}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailKey}>Plan Duration</Text>
                      <Text style={styles.detailVal}>{durationStr}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailKey}>Plan Price</Text>
                      <Text style={styles.detailVal}>₹{Number(sub.price ?? 0).toLocaleString('en-IN')}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailKey}>Amount Paid</Text>
                      <Text style={[styles.detailVal, { color: '#047857', fontWeight: '800' }]}>
                        {sub.manuallySetByAdmin && paidAmount === 0
                          ? '₹0 (Granted by Admin)'
                          : `₹${paidAmount.toLocaleString('en-IN')}`}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailKey}>Activated On</Text>
                      <Text style={styles.detailVal}>{formatDateTime(sub.startDate)}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailKey}>Valid Till</Text>
                      <Text style={styles.detailVal}>{formatDateTime(sub.endDate)}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailKey}>Paid On</Text>
                      <Text style={styles.detailVal}>
                        {formatDateTime(sub.paymentDetails?.paidAt || sub.createdAt)}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailKey}>Payment Mode</Text>
                      <Text style={styles.detailVal}>
                        {sub.manuallySetByAdmin ? 'Manual Admin Grant' : 'Razorpay Online'}
                      </Text>
                    </View>
                    {paymentId ? (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailKey}>Payment ID</Text>
                        <Text style={styles.detailVal} selectable>{paymentId}</Text>
                      </View>
                    ) : null}
                    {orderId ? (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailKey}>Order ID</Text>
                        <Text style={styles.detailVal} selectable>{orderId}</Text>
                      </View>
                    ) : null}
                    {Array.isArray(sub.features) && sub.features.length > 0 ? (
                      <View style={styles.featuresWrap}>
                        <Text style={styles.featuresTitle}>Included Features</Text>
                        {sub.features.map((feat, idx) => (
                          <View key={idx} style={styles.featureRow}>
                            <Ionicons name="checkmark-circle" size={14} color="#059669" />
                            <Text style={styles.featureText}>{feat}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                )}
              </View>
            );
          })
        )}

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 48,
    paddingBottom: 16,
    paddingHorizontal: 16,
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '900', color: '#18242B' },
  headerSub: { fontSize: 12, fontWeight: '600', color: '#475569', marginTop: 2 },
  scrollBody: { padding: 16, gap: 14 },
  activeBanner: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#6EE7B7',
    borderRadius: 18,
    padding: 16,
  },
  activeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  activeBadgeText: { fontSize: 10.5, fontWeight: '900', color: '#047857', letterSpacing: 0.5 },
  daysLeftPill: { fontSize: 12, fontWeight: '900', color: '#065F46' },
  activePlanName: { fontSize: 17, fontWeight: '900', color: '#064E3B' },
  activeMeta: { fontSize: 13, fontWeight: '700', color: '#047857', marginTop: 3 },
  activeDates: { fontSize: 12, fontWeight: '600', color: '#065F46', marginTop: 4 },
  inactiveBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 16,
    padding: 14,
  },
  inactiveTitle: { fontSize: 14, fontWeight: '900', color: '#92400E' },
  inactiveSub: { fontSize: 12, fontWeight: '600', color: '#B45309', marginTop: 3, lineHeight: 17 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
  sectionCount: { fontSize: 12, fontWeight: '800', color: '#64748B' },
  centerBox: { paddingVertical: 40, alignItems: 'center', gap: 10 },
  centerText: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    gap: 8,
  },
  errorText: { fontSize: 13, fontWeight: '700', color: '#991B1B', textAlign: 'center' },
  retryBtn: {
    marginTop: 4,
    backgroundColor: '#0F172A',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  retryBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
  emptySub: { fontSize: 12.5, fontWeight: '600', color: '#64748B', textAlign: 'center', lineHeight: 18 },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 18,
    padding: 15,
  },
  cardExpanded: { borderColor: '#F59E0B', borderWidth: 1.5 },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardTitle: { fontSize: 15.5, fontWeight: '900', color: '#0F172A' },
  cardType: { fontSize: 12, fontWeight: '700', color: '#64748B', marginTop: 2 },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillText: { fontSize: 11, fontWeight: '900' },
  summaryGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  summaryBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  summaryLabel: { fontSize: 10.5, fontWeight: '700', color: '#64748B', textTransform: 'uppercase' },
  summaryValue: { fontSize: 14, fontWeight: '900', color: '#0F172A', marginTop: 2 },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  dateText: { fontSize: 11.5, fontWeight: '700', color: '#475569' },
  detailBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 8,
  },
  detailHeading: {
    fontSize: 12,
    fontWeight: '900',
    color: '#92400E',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  detailKey: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  detailVal: { fontSize: 12, fontWeight: '700', color: '#0F172A', textAlign: 'right', flexShrink: 1 },
  featuresWrap: {
    marginTop: 6,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    gap: 5,
  },
  featuresTitle: { fontSize: 11.5, fontWeight: '800', color: '#334155', marginBottom: 2 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  featureText: { fontSize: 12, fontWeight: '600', color: '#334155', flex: 1 },
});
