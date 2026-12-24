import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  Alert,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';
import { useVendor } from '../../context/VendorContext';
import { checkOtaUpdate } from '../../utils/otaCheck';

const ASSIGNED_STATUSES = [
  'assigned_rider',
  'rider assigned',
  'accepted',
  'picked_up',
  'out_for_delivery',
  'out for delivery',
  'arrived',
];

const DELIVERED_STATUSES = ['delivered', 'completed'];
const CANCELLED_STATUSES = ['cancelled', 'rejected'];
const PENDING_RAW_STATUSES = ['', 'placed', 'pending', 'new'];

const getRawStatus = (order) =>
  String(order?.rawStatus || order?.orderStatus || order?.status || '').toLowerCase();

const isOrderPending = (raw) => PENDING_RAW_STATUSES.includes(raw);

const isOrderAssigned = (order, raw) => {
  if (CANCELLED_STATUSES.includes(raw) || DELIVERED_STATUSES.includes(raw)) return false;
  if (ASSIGNED_STATUSES.includes(raw)) return true;
  return Boolean(order?.riderId || order?.assignedDeliveryBoyId);
};

const isVanBooking = (order) =>
  Boolean(
    order?.isVanOrder ||
      /^VAN-/i.test(String(order?.orderNumber || order?.id || '')) ||
      /pet van/i.test(String(order?.serviceCategory || ''))
  );

const isVetClinicBooking = (order) => {
  if (isVanBooking(order)) return false;
  const typeStr = String(order?.orderType || '').toLowerCase();
  const catStr = String(order?.serviceCategory || '').toLowerCase();
  if (typeStr === 'vet_consultation' || typeStr === 'clinic_visit') return true;
  if (/vet|clinic|doctor|vaccin|consult/i.test(catStr)) return true;
  return (
    Array.isArray(order?.items) &&
    order.items.some((it) => /vet|clinic|doctor|vaccin/i.test(String(it?.name || it?.title || '')))
  );
};

export default function VendorOrdersScreen({ navigation, route }) {
  const {
    vendorOrders,
    updateOrderStatus,
    refreshVendorData,
  } = useVendor();

  const [selectedFilter, setSelectedFilter] = useState('Pending Orders');
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      refreshVendorData?.();
    }, [refreshVendorData])
  );

  useEffect(() => {
    if (route?.params?.focusTab) {
      setSelectedFilter(route.params.focusTab);
    }
  }, [route?.params?.focusTab, route?.params?.assignedAt]);

  const pendingOrders = useMemo(
    () =>
      (vendorOrders || []).filter((o) => {
        if (isVanBooking(o) || isVetClinicBooking(o)) return false;
        const raw = getRawStatus(o);
        return (
          !CANCELLED_STATUSES.includes(raw) &&
          !DELIVERED_STATUSES.includes(raw) &&
          !isOrderAssigned(o, raw) &&
          isOrderPending(raw)
        );
      }),
    [vendorOrders]
  );

  const confirmedOrders = useMemo(
    () =>
      (vendorOrders || []).filter((o) => {
        if (isVanBooking(o) || isVetClinicBooking(o)) return false;
        const raw = getRawStatus(o);
        return (
          !CANCELLED_STATUSES.includes(raw) &&
          !DELIVERED_STATUSES.includes(raw) &&
          !isOrderAssigned(o, raw) &&
          !isOrderPending(raw)
        );
      }),
    [vendorOrders]
  );

  const assignedOrders = useMemo(
    () =>
      (vendorOrders || []).filter((o) => {
        if (isVanBooking(o) || isVetClinicBooking(o)) return false;
        const raw = getRawStatus(o);
        return isOrderAssigned(o, raw);
      }),
    [vendorOrders]
  );

  const completedOrders = useMemo(
    () =>
      (vendorOrders || []).filter((o) => {
        if (isVanBooking(o) || isVetClinicBooking(o)) return false;
        const raw = getRawStatus(o);
        return DELIVERED_STATUSES.includes(raw);
      }),
    [vendorOrders]
  );

  const cancelledOrders = useMemo(
    () =>
      (vendorOrders || []).filter((o) => {
        if (isVanBooking(o) || isVetClinicBooking(o)) return false;
        const raw = getRawStatus(o);
        return CANCELLED_STATUSES.includes(raw);
      }),
    [vendorOrders]
  );

  const petVanOrders = useMemo(
    () => (vendorOrders || []).filter((o) => isVanBooking(o)),
    [vendorOrders]
  );

  const vetClinicOrders = useMemo(
    () => (vendorOrders || []).filter((o) => isVetClinicBooking(o)),
    [vendorOrders]
  );

  const displayedOrders =
    selectedFilter === 'Pending Orders'
      ? pendingOrders
      : selectedFilter === 'Confirmed Orders'
      ? confirmedOrders
      : selectedFilter === 'Assigned Orders'
      ? assignedOrders
      : selectedFilter === 'Completed Orders'
      ? completedOrders
      : selectedFilter === 'Cancelled Orders'
      ? cancelledOrders
      : selectedFilter === 'Pet Van Bookings'
      ? petVanOrders
      : vetClinicOrders;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshVendorData?.();
      checkOtaUpdate({ reloadImmediately: true });
    } finally {
      setRefreshing(false);
    }
  };

  const handleStatusChange = async (orderId, nextStatus) => {
    await updateOrderStatus(orderId, nextStatus);
    if (selectedFilter === 'Pet Van Bookings' || selectedFilter === 'Vet Clinic Bookings') {
      return;
    }
    const low = String(nextStatus || '').toLowerCase();
    if (low === 'confirmed') setSelectedFilter('Confirmed Orders');
    else if (low === 'cancelled') setSelectedFilter('Cancelled Orders');
    else if (low === 'delivered') setSelectedFilter('Completed Orders');
  };

  const handleConfirmCancelOrder = (item) => {
    Alert.alert(
      'Cancel Order',
      `Are you sure you want to cancel order ${item.orderNumber || item.id}?`,
      [
        { text: 'Keep Order', style: 'cancel' },
        {
          text: 'Cancel Order',
          style: 'destructive',
          onPress: () => handleStatusChange(item.id, 'cancelled'),
        },
      ]
    );
  };

  const renderOrderCard = ({ item }) => {
    const raw = getRawStatus(item);
    const isPending = isOrderPending(raw);
    const isCancelled = CANCELLED_STATUSES.includes(raw);
    const isDelivered = DELIVERED_STATUSES.includes(raw);
    const isAssigned = isOrderAssigned(item, raw);
    const isBoarding = Boolean(
      item.boardingDetails?.slotId ||
        item.boardingDetails?.roomType ||
        item.orderType === 'pet_boarding'
    );
    const needsBoardingCheckout =
      isBoarding && !item.boardingDetails?.checkedOut && !isDelivered && !isCancelled;

    const orderTotal = Number(item.totalAmount ?? item.total ?? 0);
    const riderLabel =
      item.riderName || item.deliveryPartnerAssigned || 'Not Assigned';
    const addressLabel =
      item.customerAddress || item.deliveryAddress || 'Store Pickup / Local Address';
    const isVanOrder = isVanBooking(item);
    const isVetClinic = isVetClinicBooking(item);
    const hasScheduledTiming = Boolean(
      item.scheduledSlot && item.scheduledSlot !== 'Instant 15-Min Delivery'
    );

    const statusColors =
      raw === 'cancelled'
        ? { bg: '#FEE2E2', text: '#DC2626' }
        : isDelivered
        ? { bg: '#DCFCE7', text: '#16A34A' }
        : isAssigned
        ? { bg: '#DBEAFE', text: '#1D4ED8' }
        : raw === 'confirmed'
        ? { bg: '#FEF3C7', text: '#D97706' }
        : { bg: '#FFEDD5', text: '#EA580C' };

    return (
      <View style={styles.orderCard}>
        <View style={styles.orderHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.orderIdText}>
              {item.orderNumber || item.id}
            </Text>
            {!!item.orderTime && (
              <Text style={styles.orderTimeText}>{item.orderTime}</Text>
            )}
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusColors.bg }]}>
            <Text style={[styles.statusBadgeText, { color: statusColors.text }]}>
              {isDelivered && isVanOrder
                ? 'Service Completed'
                : isDelivered && isVetClinic
                ? 'Visit Completed'
                : item.status || 'Pending'}
            </Text>
          </View>
        </View>

        <View style={styles.customerRow}>
          <Ionicons name="person-outline" size={14} color={colors.textSecondary} />
          <Text style={styles.customerText}>
            {item.customerName || 'Customer'}
            {item.customerPhone ? ` (${item.customerPhone})` : ''}
          </Text>
        </View>

        {(isVanOrder || isVetClinic || hasScheduledTiming) && (
          <View style={[styles.scheduleBanner, isVetClinic && { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
            <Ionicons
              name={isVanOrder ? 'car-sport-outline' : isVetClinic ? 'medkit-outline' : 'time-outline'}
              size={15}
              color={isVetClinic ? '#1D4ED8' : '#92400E'}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.scheduleBannerTitle, isVetClinic && { color: '#1E40AF' }]}>
                {isVanOrder
                  ? '🚐 Mobile Pet Van • Scheduled Timing'
                  : isVetClinic
                  ? '🏥 Veterinary Clinic • Booked Appointment'
                  : '📅 Scheduled Timing'}
              </Text>
              <Text style={[styles.scheduleBannerValue, isVetClinic && { color: '#0F172A' }]}>
                {item.scheduledSlot || 'Scheduled Slot'}
              </Text>
            </View>
          </View>
        )}

        <View style={styles.addressBox}>
          <Ionicons name="location-outline" size={14} color={colors.textSecondary} />
          <Text style={styles.addressText} numberOfLines={2}>
            {addressLabel}
          </Text>
        </View>

        <View style={styles.itemsWrapper}>
          {(item.items || []).map((prod, idx) => (
            <View key={idx} style={styles.itemRow}>
              <Text style={styles.itemName}>
                • {prod.quantity || prod.qty || 1}x {prod.name || 'Item'}
              </Text>
              <Text style={styles.itemPrice}>
                ₹{Number(prod.price || 0) * Number(prod.quantity || prod.qty || 1)}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.orderSummaryRow}>
          <Text style={styles.totalText}>
            Total: ₹{orderTotal} ({item.paymentMethod || 'ONLINE'})
          </Text>
          {!isVetClinic && (
            <Text style={styles.assignedRider}>
              Rider: {riderLabel}
              {item.riderPhone ? ` (${item.riderPhone})` : ''}
            </Text>
          )}
        </View>

        <View style={styles.actionsColumn}>
          {isPending && (
            <TouchableOpacity
              style={styles.actionBtnConfirm}
              onPress={() => handleStatusChange(item.id, 'confirmed')}
              activeOpacity={0.85}
            >
              <Ionicons name="checkmark-circle" size={16} color={colors.white} />
              <Text style={styles.actionBtnText}>
                {isVetClinic ? 'Confirm Appointment' : 'Confirm Order'}
              </Text>
            </TouchableOpacity>
          )}

          {!isPending && !isAssigned && !isDelivered && !isCancelled && !isVetClinic && (
            <TouchableOpacity
              style={styles.actionBtnDispatch}
              onPress={() => navigation.navigate('AssignDeliveryFleet', { order: item })}
              activeOpacity={0.85}
            >
              <Ionicons name={isVanOrder ? 'car-sport' : 'bicycle'} size={16} color={colors.white} />
              <Text style={styles.actionBtnText}>
                {isVanOrder ? 'Assign Delivery Fleet (Mobile Pet Van)' : 'Assign Order to Delivery Fleet'}
              </Text>
            </TouchableOpacity>
          )}

          {isVetClinic && !isPending && !isDelivered && !isCancelled && (
            <TouchableOpacity
              style={styles.actionBtnCheckout}
              onPress={() => handleStatusChange(item.id, 'Delivered')}
              activeOpacity={0.85}
            >
              <Ionicons name="checkmark-done" size={16} color={colors.white} />
              <Text style={styles.actionBtnText}>Mark Visit Completed</Text>
            </TouchableOpacity>
          )}

          {needsBoardingCheckout && (
            <TouchableOpacity
              style={styles.actionBtnCheckout}
              onPress={() => handleStatusChange(item.id, 'Delivered')}
              activeOpacity={0.85}
            >
              <Ionicons name="log-out-outline" size={16} color={colors.white} />
              <Text style={styles.actionBtnText}>Check Out Pet &amp; Free Slot</Text>
            </TouchableOpacity>
          )}

          {isAssigned && !isDelivered && (
            <View style={styles.assignedInfoBanner}>
              <Ionicons name="navigate-circle" size={16} color="#1D4ED8" />
              <Text style={styles.assignedInfoText}>
                {raw === 'arrived'
                  ? isVanOrder
                    ? 'Captain arrived at customer location for PetVan service'
                    : 'Rider arrived at customer location'
                  : raw === 'out_for_delivery' || raw === 'picked_up'
                  ? isVanOrder
                    ? 'Mobile Pet Van on the way to customer'
                    : 'Rider picked up & out for delivery'
                  : raw === 'accepted'
                  ? isVanOrder
                    ? 'Captain accepted PetVan service'
                    : 'Rider accepted order'
                  : isVanOrder
                  ? 'Assigned PetVan to captain • waiting for accept'
                  : 'Assigned to rider • waiting for accept'}
              </Text>
            </View>
          )}

          {!isDelivered && !isCancelled && (
            <TouchableOpacity
              style={styles.actionBtnCancel}
              onPress={() => handleConfirmCancelOrder(item)}
              activeOpacity={0.85}
            >
              <Ionicons name="close-circle-outline" size={16} color="#DC2626" />
              <Text style={styles.actionBtnCancelText}>Cancel Order</Text>
            </TouchableOpacity>
          )}

          {isCancelled ? (
            <View style={styles.cancelledFlag}>
              <Ionicons name="close-circle" size={18} color="#DC2626" />
              <Text style={styles.cancelledFlagText}>Order Cancelled</Text>
            </View>
          ) : isDelivered && (
            <View style={styles.deliveredFlag}>
              <Ionicons name="checkmark-done-circle" size={18} color="#16A34A" />
              <Text style={styles.deliveredFlagText}>
                {isVanOrder
                  ? 'PetVan Service Completed'
                  : isVetClinic
                  ? 'Appointment Completed'
                  : 'Delivered & Completed'}
              </Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeScreen style={styles.container} backgroundColor="#FFFFFF" rawTop>
      <HeaderGradient style={styles.headerBlock}>
        <Text style={styles.screenTitle}>Order Fulfillment</Text>
        <Text style={styles.screenSubtitle}>
          Confirm pending orders and assign them to your delivery fleet
        </Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {[
            'Pending Orders',
            'Confirmed Orders',
            'Assigned Orders',
            'Completed Orders',
            'Cancelled Orders',
            'Pet Van Bookings',
            'Vet Clinic Bookings',
          ].map((title) => {
            const active = selectedFilter === title;
            return (
              <TouchableOpacity
                key={title}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setSelectedFilter(title)}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    active && styles.filterPillTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {title}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </HeaderGradient>

      <FlatList
        data={displayedOrders}
        keyExtractor={(item, idx) => String(item.id || item._id || idx)}
        renderItem={renderOrderCard}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.vendor}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="receipt-outline" size={44} color={colors.textSecondary} />
            <Text style={styles.emptyTitle}>No {selectedFilter}</Text>
            <Text style={styles.emptySubtitle}>
              Pull down to refresh when new orders arrive.
            </Text>
          </View>
        }
      />
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  headerBlock: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    marginBottom: 8,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.headerText,
  },
  screenSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 2,
    marginBottom: 12,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  filterPill: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillActive: {
    backgroundColor: '#18242B',
    borderColor: '#18242B',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#18242B',
  },
  filterPillTextActive: {
    color: colors.primary,
    fontWeight: '800',
  },
  listContent: {
    padding: 16,
    paddingTop: 4,
    paddingBottom: 90,
    gap: 12,
  },
  orderCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F3ECE2',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  orderHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  orderIdText: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  orderTimeText: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginVertical: 2,
  },
  customerText: {
    fontSize: 12,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  scheduleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 6,
    marginBottom: 4,
  },
  scheduleBannerTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#B45309',
  },
  scheduleBannerValue: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#78350F',
    marginTop: 1,
  },
  addressBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginVertical: 3,
  },
  addressText: {
    flex: 1,
    fontSize: 11,
    color: colors.textSecondary,
  },
  itemsWrapper: {
    backgroundColor: colors.surfaceLight,
    padding: 10,
    borderRadius: 10,
    marginVertical: 10,
    gap: 4,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  itemName: {
    fontSize: 12,
    color: colors.textPrimary,
    flex: 1,
  },
  itemPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  orderSummaryRow: {
    marginBottom: 10,
  },
  totalText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  assignedRider: {
    fontSize: 11,
    color: colors.delivery,
    fontWeight: '600',
    marginTop: 2,
  },
  actionsColumn: {
    flexDirection: 'column',
    gap: 8,
  },
  actionBtnConfirm: {
    backgroundColor: colors.vendor,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
    gap: 6,
  },
  actionBtnDispatch: {
    backgroundColor: colors.delivery,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
    gap: 6,
  },
  actionBtnCheckout: {
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
    gap: 6,
  },
  actionBtnCancel: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    gap: 6,
  },
  actionBtnCancelText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '800',
  },
  cancelledFlag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  cancelledFlagText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '700',
  },
  actionBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  assignedInfoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  assignedInfoText: {
    color: '#1D4ED8',
    fontSize: 12,
    fontWeight: '700',
  },
  deliveredFlag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  deliveredFlagText: {
    color: '#16A34A',
    fontSize: 12,
    fontWeight: '700',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 56,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  emptySubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
  },
});
