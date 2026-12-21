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
import HeaderGradient from '../components/HeaderGradient';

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

const isPetVanOrder = (ord) => {
  if (!ord) return false;
  const idStr = String(ord.orderId || ord.id || '');
  const typeStr = String(ord.orderType || '').toLowerCase();
  const catStr = String(ord.appointment?.serviceCategory || '').toLowerCase();
  return (
    /^VAN-/i.test(idStr) ||
    typeStr === 'pet_van' ||
    /pet van/i.test(catStr) ||
    (Array.isArray(ord.items) &&
      ord.items.some((it) => /mobile pet van|pet van/i.test(String(it?.title || it?.name || ''))))
  );
};

const isVetClinicAppointment = (ord) => {
  if (!ord || isPetVanOrder(ord)) return false;
  const typeStr = String(ord.orderType || '').toLowerCase();
  const apptMode = String(ord.appointment?.mode || '').toLowerCase();
  const apptCat = String(ord.appointment?.serviceCategory || '').toLowerCase();
  const firstSvcMode = String(ord.items?.[0]?.serviceMode || '').toLowerCase();
  if (
    typeStr === 'vet_consultation' ||
    typeStr === 'clinic_visit' ||
    apptMode === 'vet_consultation' ||
    apptMode === 'clinic_visit'
  ) {
    return true;
  }
  if (/vet|clinic|doctor|vaccin|consult/i.test(apptCat) && apptMode !== 'home_service' && !firstSvcMode.includes('at-home')) {
    return true;
  }
  if (
    firstSvcMode.includes('clinic') ||
    (Array.isArray(ord.items) &&
      ord.items.some((it) => /vet|clinic|doctor|vaccin|consult/i.test(String(it?.title || it?.name || ''))))
  ) {
    return true;
  }
  return false;
};

export default function MyOrdersScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { orders, refreshOrders, walletBalance } = useOrder();
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState('');
  const [activeFilter, setActiveFilter] = useState('orders'); // 'orders' | 'appointments'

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
    const isAtHomeService =
      apptMode === 'home_service' || firstSvcMode.includes('at-home') || firstSvcMode.includes('home service');
    const isGrooming = apptCat.includes('groom') || apptCat.includes('spa') || /groom|spa/i.test(String(ord?.items?.[0]?.name || ''));
    const isClinicVisit =
      !isAtHomeService &&
      (apptMode === 'vet_consultation' ||
        apptMode === 'clinic_visit' ||
        apptMode === 'pet_boarding' ||
        firstSvcMode.includes('clinic') ||
        firstSvcMode.includes('salon') ||
        apptCat.includes('vet') ||
        isGrooming);

    if (!isClinicVisit && !isAtHomeService) return null;

    const sLoc = ord?.appointment?.serviceLocation;
    const storeLoc = ord?.store;
    const shipLoc = ord?.shippingAddress;

    if (isAtHomeService) {
      const lat = Number(shipLoc?.lat);
      const lng = Number(shipLoc?.lng);
      const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0;
      const address = [shipLoc?.street, shipLoc?.city, shipLoc?.pincode].filter(Boolean).join(', ');
      const mapLink = hasCoords
        ? `https://www.google.com/maps?q=${lat},${lng}`
        : address
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
          : '';
      if (!mapLink && !address) return null;
      return {
        label: isGrooming ? 'At-Home Grooming Address' : 'At-Home Service Address',
        address: address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        mapLink,
      };
    }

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
        : isGrooming
          ? 'Grooming Salon Location'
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
    <SafeScreen backgroundColor={colors.background} rawTop>
      <HeaderGradient style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>My Orders</Text>
            <Text style={styles.headerSub} numberOfLines={1}>Orders, PetVan Services &amp; Vet Appointments</Text>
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

        <View style={styles.filterPillsRow}>
          <TouchableOpacity
            style={[styles.filterPill, activeFilter === 'orders' && styles.filterPillActive]}
            onPress={() => setActiveFilter('orders')}
            activeOpacity={0.85}
          >
            <Ionicons
              name={activeFilter === 'orders' ? 'receipt' : 'receipt-outline'}
              size={14}
              color={activeFilter === 'orders' ? colors.primary : '#18242B'}
            />
            <Text style={[styles.filterPillText, activeFilter === 'orders' && styles.filterPillTextActive]}>
              Orders
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterPill, activeFilter === 'appointments' && styles.filterPillActive]}
            onPress={() => setActiveFilter('appointments')}
            activeOpacity={0.85}
          >
            <Ionicons
              name={activeFilter === 'appointments' ? 'medkit' : 'medkit-outline'}
              size={14}
              color={activeFilter === 'appointments' ? colors.primary : '#18242B'}
            />
            <Text style={[styles.filterPillText, activeFilter === 'appointments' && styles.filterPillTextActive]}>
              Appointments
            </Text>
          </TouchableOpacity>
        </View>
      </HeaderGradient>

      {(() => {
        const filteredOrders = (orders || []).filter((ord) =>
          activeFilter === 'appointments' ? isVetClinicAppointment(ord) : !isVetClinicAppointment(ord)
        );
        return (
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
        ) : filteredOrders.length === 0 ? (
          activeFilter === 'appointments' ? (
            <View style={styles.emptyBox}>
              <Ionicons name="calendar-outline" size={48} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No Appointments Yet</Text>
              <Text style={styles.emptySub}>
                Not yet booked. Once you book a Veterinary Clinic appointment, it will appear here.
              </Text>
              <TouchableOpacity
                style={styles.shopBtn}
                onPress={() => navigation.navigate('ServicesTab')}
              >
                <Text style={styles.shopBtnText}>Book Vet Clinic →</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <Ionicons name="receipt-outline" size={48} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No Orders Yet</Text>
              <Text style={styles.emptySub}>
                Once you place a product or PetVan service order, it will appear here with a unique Order ID for live tracking.
              </Text>
              <TouchableOpacity
                style={styles.shopBtn}
                onPress={() => navigation.navigate('CatalogTab')}
              >
                <Text style={styles.shopBtnText}>Browse Shop →</Text>
              </TouchableOpacity>
            </View>
          )
        ) : (
          filteredOrders.map((ord) => {
            const stKey = String(ord.status || 'placed').toLowerCase().replace(/\s+/g, '_');
            const isVanService = isPetVanOrder(ord);
            const isVetAppt = isVetClinicAppointment(ord);
            const isDelivered = ['delivered', 'completed'].includes(stKey);
            const isCancelled = stKey === 'cancelled';

            let badge = STATUS_BADGE[stKey] || STATUS_BADGE.placed;
            if (isDelivered && isVanService) {
              badge = { label: 'COMPLETED SERVICE', bg: '#DCFCE7', text: '#166534' };
            } else if (isDelivered && isVetAppt) {
              badge = { label: 'VISIT COMPLETED', bg: '#DCFCE7', text: '#166534' };
            }

            const itemsList = Array.isArray(ord.items) ? ord.items : [];
            const otp = ord.deliveryOtp || ord.otp || '';
            const payMethod = String(ord.payment?.method || 'RAZORPAY_ONLINE').toUpperCase();

            const showTrackBtn = !isDelivered && !isCancelled && !isVetAppt;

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

                {isVanService && (
                  <View style={styles.vanServiceTypePill}>
                    <Ionicons name="car-sport" size={14} color="#B45309" />
                    <Text style={styles.vanServiceTypeText}>PetVan Service Booking</Text>
                  </View>
                )}

                {isVetAppt && (
                  <View style={styles.vetTypePill}>
                    <Ionicons name="medkit" size={14} color="#1D4ED8" />
                    <Text style={styles.vetTypeText}>Veterinary Clinic Appointment</Text>
                  </View>
                )}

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
                  <View style={styles.clinicLocCard}>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, flex: 1, minWidth: 0 }}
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
                    </TouchableOpacity>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {!!(ord?.appointment?.consultationContact?.phone || ord?.store?.phone) && (
                        <TouchableOpacity
                          onPress={() => {
                            const rawPhone = ord?.appointment?.consultationContact?.phone || ord?.store?.phone || '';
                            const cleanPhone = String(rawPhone).replace(/[^+\d]/g, '');
                            if (cleanPhone) Linking.openURL(`tel:${cleanPhone}`).catch(() => {});
                          }}
                          activeOpacity={0.82}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            backgroundColor: '#16A34A',
                            paddingHorizontal: 9,
                            paddingVertical: 6,
                            borderRadius: 9,
                          }}
                        >
                          <Ionicons name="call" size={12} color="#FFFFFF" />
                          <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' }}>Call</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={styles.clinicMapBadge}
                        onPress={() => handleOpenClinicMap(clinicLoc)}
                        activeOpacity={0.82}
                      >
                        <Ionicons name="map-outline" size={13} color="#15803D" />
                        <Text style={styles.clinicMapBadgeText}>Map ↗</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                <View style={styles.metaRow}>
                  <Text style={styles.totalText}>
                    Total: ₹{ord.total} ({payMethod === 'COD' ? 'Cash on Delivery' : payMethod === 'WALLET' ? 'Wallet Paid' : 'Online Paid'})
                  </Text>
                  {!isVetAppt && otp && otp !== '----' && !isDelivered && !isCancelled && (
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
                    <Text style={styles.deliveredFooterText}>
                      {isVanService
                        ? 'Service Completed Successfully'
                        : isVetAppt
                        ? 'Appointment Completed'
                        : 'Delivered Successfully'}
                    </Text>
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
                        <Text style={styles.trackBtnText}>
                          {isVanService ? 'Track PetVan Live' : 'Track Order'}
                        </Text>
                      </TouchableOpacity>
                    )}
                    {canCancel && (
                      <TouchableOpacity
                        style={[styles.cancelBtn, !showTrackBtn && { flex: 1 }]}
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
        );
      })()}
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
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
    color: colors.headerText,
  },
  headerSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1F2937',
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
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  headerPillText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#18242B',
  },
  refundOrdersPill: {
    backgroundColor: '#18242B',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  refundOrdersPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  filterPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  filterPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
  },
  filterPillActive: {
    backgroundColor: '#18242B',
    borderColor: '#18242B',
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#18242B',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  vanServiceTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
    marginBottom: 8,
  },
  vanServiceTypeText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#B45309',
  },
  vetTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
    marginBottom: 8,
  },
  vetTypeText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#1D4ED8',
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
