import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Linking,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { useOrder } from '../context/OrderContext';
import { copyToClipboard } from '../utils/clipboard';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';

const SOCKET_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api').replace(/\/api\/?$/, '');

const STATUS_BADGE = {
  placed: { label: 'ORDER PLACED', bg: '#FEF3C7', text: '#92400E' },
  pending: { label: 'PENDING', bg: '#FEF3C7', text: '#92400E' },
  confirmed: { label: 'ORDER CONFIRMED', bg: '#DBEAFE', text: '#1E40AF' },
  store_preparing: { label: 'ORDER CONFIRMED', bg: '#DBEAFE', text: '#1E40AF' },
  assigned_rider: { label: 'RIDER ASSIGNED', bg: '#E0E7FF', text: '#3730A3' },
  accepted: { label: 'RIDER ACCEPTED', bg: '#E0E7FF', text: '#3730A3' },
  picked_up: { label: 'OUT FOR DELIVERY', bg: '#EDE9FE', text: '#5B21B6' },
  out_for_delivery: { label: 'OUT FOR DELIVERY', bg: '#EDE9FE', text: '#5B21B6' },
  arrived: { label: 'ARRIVED AT LOCATION', bg: '#DCFCE7', text: '#166534' },
  delivered: { label: 'DELIVERED', bg: '#DCFCE7', text: '#166534' },
  completed: { label: 'DELIVERED', bg: '#DCFCE7', text: '#166534' },
  cancelled: { label: 'CANCELLED', bg: '#FEE2E2', text: '#991B1B' },
};

export default function MyOrdersScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { orders, refreshOrders, walletBalance } = useOrder();
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState('');

  const load = useCallback(async () => {
    try {
      await refreshOrders?.();
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshOrders]);

  useEffect(() => {
    load();
    const unsub = navigation?.addListener?.('focus', load);
    return unsub;
  }, [navigation, load]);

  const hasActiveOrders =
    Array.isArray(orders) &&
    orders.some((o) => {
      const st = String(o?.status || 'placed').toLowerCase().replace(/\s+/g, '_');
      return !['delivered', 'completed', 'cancelled'].includes(st);
    });

  // Real-time Socket.io + background refresh while orders are active so DELIVERED updates without manual pull
  useEffect(() => {
    if (!hasActiveOrders) return undefined;

    const timer = setInterval(() => {
      refreshOrders?.().catch(() => {});
    }, 10000);

    const uid = user?._id || user?.id;
    let socket = null;
    if (uid) {
      socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
      socket.on('connect', () => socket.emit('join_user', String(uid)));
      socket.emit('join_user', String(uid));
      socket.on('order_status_changed', () => {
        refreshOrders?.().catch(() => {});
      });
    }

    return () => {
      clearInterval(timer);
      if (socket) socket.disconnect();
    };
  }, [hasActiveOrders, user?._id, user?.id, refreshOrders]);

  const handleCopyOrderId = async (code, key) => {
    const ok = await copyToClipboard(code);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? '' : prev));
      }, 2000);
    }
  };

  const getClinicLocationInfo = (ord) => {
    const apptMode = String(ord?.appointment?.mode || '').toLowerCase();
    const apptCat = String(ord?.appointment?.serviceCategory || '').toLowerCase();
    const firstSvcMode = String(ord?.items?.[0]?.serviceMode || '').toLowerCase();
    const isClinicVisit =
      apptMode === 'vet_consultation' ||
      apptMode === 'clinic_visit' ||
      apptMode === 'pet_boarding' ||
      firstSvcMode.includes('clinic') ||
      (apptCat.includes('vet') && apptMode !== 'home_service' && !firstSvcMode.includes('at-home'));

    if (!isClinicVisit) return null;

    const sLoc = ord?.appointment?.serviceLocation;
    const storeLoc = ord?.store;
    const shipLoc = ord?.shippingAddress;
    const lat = Number(sLoc?.lat ?? storeLoc?.lat ?? shipLoc?.lat);
    const lng = Number(sLoc?.lng ?? storeLoc?.lng ?? shipLoc?.lng);
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0;

    const address =
      [sLoc?.address, sLoc?.city].filter(Boolean).join(', ') ||
      [storeLoc?.address, storeLoc?.city].filter(Boolean).join(', ') ||
      [shipLoc?.street, shipLoc?.city, shipLoc?.pincode].filter(Boolean).join(', ');

    const mapLink = typeof sLoc?.mapLink === 'string' && /^https?:\/\//i.test(sLoc.mapLink.trim())
      ? sLoc.mapLink.trim()
      : hasCoords
        ? `https://www.google.com/maps?q=${lat},${lng}`
        : address
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
          : '';

    if (!mapLink && !address) return null;

    const label =
      apptMode === 'pet_boarding'
        ? 'Hostel Drop-off Location'
        : 'Veterinary Clinic Location';

    return {
      label,
      address: address || (hasCoords ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : 'View on Google Maps'),
      mapLink,
    };
  };

  const handleOpenClinicMap = (clinicLoc) => {
    if (!clinicLoc?.mapLink) {
      Alert.alert('Location Unavailable', 'Clinic coordinates are not available for this booking yet.');
      return;
    }
    Linking.openURL(clinicLoc.mapLink).catch(() => {
      Alert.alert('Map Error', 'Could not open Google Maps on this device.');
    });
  };

  return (
    <SafeScreen backgroundColor={colors.background}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>My Orders</Text>
            <Text style={styles.headerSub} numberOfLines={1}>Track Order ID, OTP &amp; live delivery</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.headerPill} onPress={() => navigation.navigate('Wallet')} activeOpacity={0.85}>
              <Ionicons name="wallet" size={13} color="#0F172A" />
              <Text style={styles.headerPillText}>₹{Number(walletBalance || 0).toLocaleString('en-IN')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.refundOrdersPill} onPress={() => navigation.navigate('RefundOrders')} activeOpacity={0.85}>
              <Text style={styles.refundOrdersPillText}>Refund Orders</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 110 + insets.bottom }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            colors={[colors.primaryDark]}
            tintColor={colors.primaryDark}
          />
        }
      >
        {loading && (!orders || orders.length === 0) ? (
          <ActivityIndicator size="large" color={colors.primaryDark} style={{ marginTop: 48 }} />
        ) : !orders || orders.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="receipt-outline" size={48} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Orders Yet</Text>
            <Text style={styles.emptySub}>
              Once you place a product or service order, it will appear here with a unique Order ID for live tracking.
            </Text>
            <TouchableOpacity
              style={styles.shopBtn}
              onPress={() => navigation.navigate('CatalogTab')}
            >
              <Text style={styles.shopBtnText}>Browse Shop →</Text>
            </TouchableOpacity>
          </View>
        ) : (
          orders.map((ord) => {
            const stKey = String(ord.status || 'placed').toLowerCase().replace(/\s+/g, '_');
            const badge = STATUS_BADGE[stKey] || STATUS_BADGE.placed;
            const itemsList = Array.isArray(ord.items) ? ord.items : [];
            const otp = ord.deliveryOtp || ord.otp || '';
            const payMethod = String(ord.payment?.method || 'RAZORPAY_ONLINE').toUpperCase();

            const isDelivered = ['delivered', 'completed'].includes(stKey);
            const isCancelled = stKey === 'cancelled';
            const showTrackBtn = !isDelivered && !isCancelled;

            // Cancel is strictly allowed ONLY BEFORE rider assignment!
            const riderAssigned = Boolean(
              ord.assignedRider ||
              ord.assignedDeliveryBoyId ||
              ['assigned_rider', 'accepted', 'picked_up', 'out_for_delivery', 'arrived'].includes(stKey)
            );
            const canCancel = !riderAssigned && !isDelivered && !isCancelled;
            const ordKey = String(ord._id || ord.orderId || ord.id);
            const displayOrderCode = String(ord.orderId || ord.id || '');
            const isCopied = copiedKey === ordKey;
            const clinicLoc = getClinicLocationInfo(ord);

            return (
              <View key={ordKey} style={styles.orderCard}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                    <View style={styles.orderIdPillRow}>
                      <Text style={styles.orderId} selectable numberOfLines={1}>
                        #{displayOrderCode}
                      </Text>
                      <TouchableOpacity
                        style={[styles.copyIdBtn, isCopied && styles.copyIdBtnDone]}
                        onPress={() => handleCopyOrderId(displayOrderCode, ordKey)}
                        activeOpacity={0.8}
                      >
                        <Ionicons
                          name={isCopied ? 'checkmark' : 'copy-outline'}
                          size={12}
                          color={isCopied ? '#15803D' : '#0F172A'}
                        />
                        <Text style={[styles.copyIdBtnText, isCopied && { color: '#15803D' }]}>
                          {isCopied ? 'Copied' : 'Copy'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.orderDate}>{ord.date}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.statusBadgeText, { color: badge.text }]}>{badge.label}</Text>
                  </View>
                </View>

                {!!ord.store?.name && (
                  <View style={styles.storeRow}>
                    <Ionicons name="storefront-outline" size={14} color={colors.primaryDark} />
                    <Text style={styles.storeName}>{ord.store.name}</Text>
                  </View>
                )}

                <View style={styles.itemsBox}>
                  {itemsList.map((it, idx) => (
                    <View key={idx} style={styles.itemRow}>
                      <Text style={styles.itemTitle} numberOfLines={1}>
                        • {it.quantity || 1}x {it.title || it.name || 'Item'}
                      </Text>
                      <Text style={styles.itemPrice}>₹{Number(it.price || 0) * Number(it.quantity || 1)}</Text>
                    </View>
                  ))}
                </View>

                {!!ord.appointment?.scheduledSlot && (
                  <View style={styles.slotPillRow}>
                    <Ionicons name="calendar-outline" size={14} color="#1E40AF" />
                    <Text style={styles.slotPillText} numberOfLines={1}>
                      Slot: {ord.appointment.scheduledSlot}
                    </Text>
                  </View>
                )}

                {clinicLoc && (
                  <TouchableOpacity
                    style={styles.clinicLocCard}
                    onPress={() => handleOpenClinicMap(clinicLoc)}
                    activeOpacity={0.82}
                  >
                    <Ionicons name="location" size={17} color="#15803D" style={{ marginTop: 1 }} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.clinicLocTitle}>{clinicLoc.label}</Text>
                      <Text style={styles.clinicLocAddress} numberOfLines={2}>
                        {clinicLoc.address}
                      </Text>
                    </View>
                    <View style={styles.clinicMapBadge}>
                      <Ionicons name="map-outline" size={13} color="#15803D" />
                      <Text style={styles.clinicMapBadgeText}>Map ↗</Text>
                    </View>
                  </TouchableOpacity>
                )}

                <View style={styles.metaRow}>
                  <Text style={styles.totalText}>
                    Total: ₹{ord.total} ({payMethod === 'COD' ? 'Cash on Delivery' : payMethod === 'WALLET' ? 'Wallet Paid' : 'Online Paid'})
                  </Text>
                  {otp && otp !== '----' && stKey !== 'delivered' && stKey !== 'cancelled' && (
                    <View style={styles.otpPill}>
                      <Text style={styles.otpText}>OTP: {otp}</Text>
                    </View>
                  )}
                </View>

                {stKey === 'cancelled' && !!ord.payment?.refundStatus && (
                  <View style={styles.refundBanner}>
                    <Ionicons name="refresh-circle" size={16} color="#15803D" />
                    <Text style={styles.refundBannerText}>
                      {ord.payment.refundStatus === 'refunded'
                        ? `Refunded ₹${ord.payment.refundedAmount || ord.total}`
                        : ord.payment.refundStatus === 'pending_admin'
                        ? `Account Refund Pending Approval (₹${ord.payment.refundedAmount || ord.total})`
                        : `Refund Status: ${ord.payment.refundStatus}`}
                    </Text>
                  </View>
                )}

                {isDelivered ? (
                  <View style={styles.deliveredFooter}>
                    <Ionicons name="checkmark-circle" size={18} color="#15803D" />
                    <Text style={styles.deliveredFooterText}>Delivered Successfully</Text>
                  </View>
                ) : (showTrackBtn || canCancel) ? (
                  <View style={styles.cardActionsRow}>
                    {showTrackBtn && (
                      <TouchableOpacity
                        style={[styles.trackBtn, { flex: 1 }]}
                        activeOpacity={0.85}
                        onPress={() => navigation.navigate('OrderTracking', { order: ord })}
                      >
                        <Ionicons name="navigate" size={16} color="#0F172A" />
                        <Text style={styles.trackBtnText}>Track Order</Text>
                      </TouchableOpacity>
                    )}
                    {canCancel && (
                      <TouchableOpacity
                        style={styles.cancelBtn}
                        activeOpacity={0.85}
                        onPress={() => navigation.navigate('CancelOrder', { order: ord })}
                      >
                        <Ionicons name="close-circle-outline" size={16} color="#DC2626" />
                        <Text style={styles.cancelBtnText}>Cancel</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  headerSub: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  headerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  headerPillText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#0F172A',
  },
  refundOrdersPill: {
    backgroundColor: '#0F172A',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  refundOrdersPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  emptyBox: {
    marginTop: 32,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 28,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 12,
  },
  emptySub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  shopBtn: {
    marginTop: 16,
    backgroundColor: '#FFB703',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  shopBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#0F172A',
  },
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  orderIdPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  orderId: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: 0.3,
  },
  copyIdBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  copyIdBtnDone: {
    backgroundColor: '#DCFCE7',
    borderColor: '#BBF7D0',
  },
  copyIdBtnText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  orderDate: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 3,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 0,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '900',
  },
  storeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  storeName: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  itemsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
    gap: 4,
  },
  slotPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 8,
  },
  slotPillText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#1E40AF',
  },
  clinicLocCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
    marginBottom: 10,
  },
  clinicLocTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#166534',
  },
  clinicLocAddress: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
    marginTop: 2,
  },
  clinicMapBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    flexShrink: 0,
  },
  clinicMapBadgeText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#15803D',
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTitle: {
    flex: 1,
    fontSize: 12,
    color: '#334155',
    fontWeight: '600',
  },
  itemPrice: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  totalText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  otpPill: {
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  otpText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#B45309',
  },
  refundBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCFCE7',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 10,
  },
  refundBannerText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#15803D',
    flex: 1,
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deliveredFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    paddingVertical: 10,
  },
  deliveredFooterText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#15803D',
  },
  trackBtn: {
    backgroundColor: '#FFB703',
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  trackBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#0F172A',
  },
  cancelBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#DC2626',
  },
});
