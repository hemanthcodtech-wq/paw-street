import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../../theme/colors';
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

export default function VendorOrdersScreen() {
  const {
    vendorOrders,
    deliveryTeam,
    updateOrderStatus,
    assignOrderToRider,
    refreshVendorData,
  } = useVendor();

  const [selectedFilter, setSelectedFilter] = useState('Pending Orders');
  const [refreshing, setRefreshing] = useState(false);
  const [assignModalOrder, setAssignModalOrder] = useState(null);
  const [assigningId, setAssigningId] = useState(null);

  const pendingOrders = useMemo(
    () =>
      (vendorOrders || []).filter((o) => {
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
        const raw = getRawStatus(o);
        return isOrderAssigned(o, raw);
      }),
    [vendorOrders]
  );

  const completedOrders = useMemo(
    () =>
      (vendorOrders || []).filter((o) => {
        const raw = getRawStatus(o);
        return DELIVERED_STATUSES.includes(raw);
      }),
    [vendorOrders]
  );

  const cancelledOrders = useMemo(
    () =>
      (vendorOrders || []).filter((o) => {
        const raw = getRawStatus(o);
        return CANCELLED_STATUSES.includes(raw);
      }),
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
      : cancelledOrders;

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

  const handleAssignRider = async (member) => {
    if (!assignModalOrder || !member?._id) return;
    setAssigningId(member._id);
    try {
      const ok = await assignOrderToRider(assignModalOrder.id, member._id);
      if (ok) {
        setAssignModalOrder(null);
        setSelectedFilter('Assigned Orders');
        Alert.alert(
          'Rider Assigned',
          `${member.name || 'Delivery partner'} has been assigned to order ${
            assignModalOrder.orderNumber || assignModalOrder.id
          }.`
        );
      } else {
        Alert.alert('Assignment Failed', 'Could not assign this rider. Please try again.');
      }
    } finally {
      setAssigningId(null);
    }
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
              {item.status || 'Pending'}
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
          <Text style={styles.assignedRider}>
            Rider: {riderLabel}
            {item.riderPhone ? ` (${item.riderPhone})` : ''}
          </Text>
        </View>

        <View style={styles.actionsColumn}>
          {isPending && (
            <TouchableOpacity
              style={styles.actionBtnConfirm}
              onPress={() => handleStatusChange(item.id, 'confirmed')}
              activeOpacity={0.85}
            >
              <Ionicons name="checkmark-circle" size={16} color={colors.white} />
              <Text style={styles.actionBtnText}>Confirm Order</Text>
            </TouchableOpacity>
          )}

          {!isPending && !isAssigned && !isDelivered && !isCancelled && (
            <TouchableOpacity
              style={styles.actionBtnDispatch}
              onPress={() => setAssignModalOrder(item)}
              activeOpacity={0.85}
            >
              <Ionicons name="bicycle" size={16} color={colors.white} />
              <Text style={styles.actionBtnText}>Assign Order to Delivery Fleet</Text>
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
                  ? 'Rider arrived at customer location'
                  : raw === 'out_for_delivery' || raw === 'picked_up'
                  ? 'Rider picked up & out for delivery'
                  : raw === 'accepted'
                  ? 'Rider accepted order'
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
              <Text style={styles.deliveredFlagText}>Delivered &amp; Completed</Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.headerBlock}>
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
      </View>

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

      <Modal
        visible={Boolean(assignModalOrder)}
        transparent
        animationType="slide"
        onRequestClose={() => setAssignModalOrder(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Assign to Delivery Fleet</Text>
                <Text style={styles.modalSubtitle}>
                  Order {assignModalOrder?.orderNumber || assignModalOrder?.id}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setAssignModalOrder(null)}>
                <Ionicons name="close" size={24} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {(!deliveryTeam || deliveryTeam.length === 0) ? (
              <View style={styles.emptyFleetBox}>
                <Ionicons name="bicycle-outline" size={38} color={colors.textSecondary} />
                <Text style={styles.emptyFleetTitle}>No Delivery Partners Found</Text>
                <Text style={styles.emptyFleetSub}>
                  Add delivery partners in Store &gt; Delivery Fleet first so you can assign orders to them.
                </Text>
              </View>
            ) : (
              <FlatList
                data={deliveryTeam}
                keyExtractor={(m, idx) => String(m._id || idx)}
                style={{ maxHeight: 340 }}
                renderItem={({ item: member }) => {
                  const busy = assigningId === member._id;
                  return (
                    <TouchableOpacity
                      style={styles.fleetRow}
                      onPress={() => handleAssignRider(member)}
                      disabled={Boolean(assigningId)}
                      activeOpacity={0.85}
                    >
                      <View style={styles.fleetAvatar}>
                        <Ionicons name="bicycle" size={18} color={colors.delivery} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fleetName}>
                          {member.name || 'Delivery Partner'}
                        </Text>
                        <Text style={styles.fleetMeta}>
                          {member.phone || 'No phone'} • {member.vehicleType || 'Two-Wheeler'}
                        </Text>
                      </View>
                      {busy ? (
                        <ActivityIndicator size="small" color={colors.delivery} />
                      ) : (
                        <View style={styles.fleetAssignPill}>
                          <Text style={styles.fleetAssignPillText}>Assign</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF9F2',
  },
  headerBlock: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: '#FFF9F2',
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  screenSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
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
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillActive: {
    backgroundColor: colors.vendor,
    borderColor: colors.vendor,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  filterPillTextActive: {
    color: colors.white,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  modalSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  fleetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
    marginBottom: 8,
  },
  fleetAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fleetName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  fleetMeta: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  fleetAssignPill: {
    backgroundColor: colors.delivery,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  fleetAssignPillText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '800',
  },
  emptyFleetBox: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  emptyFleetTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  emptyFleetSub: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
});
