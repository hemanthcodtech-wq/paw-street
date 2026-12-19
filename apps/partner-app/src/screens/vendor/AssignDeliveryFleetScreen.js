import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SafeScreen from '../../components/SafeScreen';
import { useVendor } from '../../context/VendorContext';
import { colors } from '../../theme/colors';

const ACTIVE_RIDER_STATUSES = [
  'assigned_rider',
  'rider assigned',
  'accepted',
  'picked_up',
  'out_for_delivery',
  'out for delivery',
  'arrived',
];

const getRawStatus = (order) =>
  String(order?.rawStatus || order?.orderStatus || order?.status || '').toLowerCase();

export default function AssignDeliveryFleetScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { order } = route?.params || {};
  const { vendorOrders, deliveryTeam, assignOrderToRider, refreshVendorData } = useVendor();
  const [assigningId, setAssigningId] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const activeAssignedOrders = useMemo(
    () =>
      (vendorOrders || []).filter((o) => {
        const raw = getRawStatus(o);
        if (['delivered', 'completed', 'cancelled', 'rejected'].includes(raw)) return false;
        return ACTIVE_RIDER_STATUSES.includes(raw) || Boolean(o?.riderId || o?.assignedDeliveryBoyId);
      }),
    [vendorOrders]
  );

  const fleetWithCounts = useMemo(() => {
    const members = Array.isArray(deliveryTeam) ? deliveryTeam : [];
    return members.map((member) => {
      const mId = String(member?._id || member?.id || '');
      const mEmail = String(member?.email || '').trim().toLowerCase();
      const mPhone = String(member?.phone || '').trim();
      const mName = String(member?.name || '').trim().toLowerCase();

      const matching = activeAssignedOrders.filter((o) => {
        const oSubId = String(o?.assignedDeliveryBoyId || '');
        const oRiderId = String(o?.riderId || '');
        const oEmail = String(o?.riderEmail || '').trim().toLowerCase();
        const oPhone = String(o?.riderPhone || '').trim();
        const oName = String(o?.riderName || '').trim().toLowerCase();

        if (mId && (oSubId === mId || oRiderId === mId)) return true;
        if (mEmail && oEmail && mEmail === oEmail) return true;
        if (mPhone && oPhone && mPhone === oPhone) return true;
        if (mName && oName && mName === oName) return true;
        return false;
      });

      return {
        member,
        activeCount: matching.length,
        isBusy: matching.length > 0,
      };
    });
  }, [deliveryTeam, activeAssignedOrders]);

  const availableCount = fleetWithCounts.filter((f) => !f.isBusy).length;
  const busyCount = fleetWithCounts.filter((f) => f.isBusy).length;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshVendorData?.();
    } finally {
      setRefreshing(false);
    }
  };

  const handleAssignRider = async (member) => {
    if (!order?.id && !order?._id) {
      Alert.alert('Order Error', 'Order reference is missing.');
      return;
    }
    const targetOrderId = order.id || order._id;
    const memberId = member?._id || member?.id;
    if (!memberId) return;

    setAssigningId(memberId);
    try {
      const ok = await assignOrderToRider(targetOrderId, memberId);
      if (ok) {
        const vanFlag = Boolean(
          order?.isVanOrder ||
            /^VAN-/i.test(String(order?.orderNumber || order?.id || '')) ||
            /pet van/i.test(String(order?.serviceCategory || order?.appointment?.serviceCategory || ''))
        );
        navigation.navigate('MainTabs', {
          screen: 'OrdersTab',
          params: { focusTab: vanFlag ? 'Pet Van Bookings' : 'Assigned Orders', assignedAt: Date.now() },
        });
        Alert.alert(
          'Rider Assigned',
          `${member.name || 'Delivery partner'} assigned${vanFlag ? ' (Mobile Pet Van)' : ''} to order ${order.orderNumber || order.id}.`
        );
      } else {
        Alert.alert('Assignment Failed', 'Could not assign this rider. Please try again.');
      }
    } catch (err) {
      Alert.alert('Assignment Failed', err?.message || 'Could not assign this delivery partner.');
    } finally {
      setAssigningId(null);
    }
  };

  const orderCode = order?.orderNumber || order?.id || 'ORDER';
  const orderTotal = Number(order?.totalAmount ?? order?.total ?? 0);
  const isVanOrder = Boolean(
    order?.isVanOrder ||
      /^VAN-/i.test(String(orderCode)) ||
      /pet van/i.test(String(order?.serviceCategory || order?.appointment?.serviceCategory || ''))
  );
  const scheduledTiming =
    (order?.scheduledSlot && order.scheduledSlot !== 'Instant 15-Min Delivery'
      ? order.scheduledSlot
      : order?.appointment?.scheduledSlot) || '';

  return (
    <SafeScreen backgroundColor="#FFFFFF" topColor={colors.headerBg} edges={['top', 'bottom']}>
      {/* Full-Page Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.8}>
          <Ionicons name="arrow-back" size={20} color="#18242B" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {isVanOrder ? 'Assign Fleet for Pet Van' : 'Assign to Delivery Fleet'}
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Order {orderCode} • ₹{orderTotal} • {order?.customerName || 'Customer'}
          </Text>
        </View>
      </View>

      {!!scheduledTiming && (
        <View style={styles.scheduleStrip}>
          <Ionicons name="time-outline" size={16} color="#92400E" />
          <View style={{ flex: 1 }}>
            <Text style={styles.scheduleStripTitle}>
              {isVanOrder ? '🚐 Mobile Pet Van Scheduled Slot (Assign Rider for This Time)' : '📅 Scheduled Slot'}
            </Text>
            <Text style={styles.scheduleStripValue}>{scheduledTiming}</Text>
          </View>
        </View>
      )}

      {/* Availability Overview Strip */}
      <View style={styles.statsStrip}>
        <View style={styles.statPill}>
          <Text style={styles.statNum}>{fleetWithCounts.length}</Text>
          <Text style={styles.statLbl}>Total Fleet</Text>
        </View>
        <View style={[styles.statPill, { backgroundColor: '#DCFCE7', borderColor: '#BBF7D0' }]}>
          <Text style={[styles.statNum, { color: '#15803D' }]}>{availableCount}</Text>
          <Text style={[styles.statLbl, { color: '#166534' }]}>Available</Text>
        </View>
        <View style={[styles.statPill, { backgroundColor: '#FEF3C7', borderColor: '#FDE68A' }]}>
          <Text style={[styles.statNum, { color: '#B45309' }]}>{busyCount}</Text>
          <Text style={[styles.statLbl, { color: '#92400E' }]}>Already Assigned</Text>
        </View>
      </View>

      <FlatList
        data={fleetWithCounts}
        keyExtractor={(entry, idx) => String(entry.member?._id || entry.member?.id || idx)}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom, 20) + 16 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.vendor}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Ionicons name="bicycle-outline" size={42} color={colors.textSecondary} />
            <Text style={styles.emptyTitle}>No Delivery Fleet Partners Found</Text>
            <Text style={styles.emptySub}>
              Add delivery partners in Store &gt; Delivery Fleet first so you can assign orders to them.
            </Text>
            <TouchableOpacity
              style={styles.manageFleetBtn}
              onPress={() => navigation.navigate('VendorDeliveryFleet')}
              activeOpacity={0.85}
            >
              <Ionicons name="add-circle" size={16} color="#FFFFFF" />
              <Text style={styles.manageFleetBtnText}>Add Delivery Fleet</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item: { member, activeCount, isBusy } }) => {
          const mId = member?._id || member?.id;
          const isAssigning = assigningId === mId;
          return (
            <View style={[styles.fleetCard, isBusy && styles.fleetCardBusy]}>
              <View style={styles.fleetTopRow}>
                <View style={[styles.fleetAvatar, isBusy ? { backgroundColor: '#FEF3C7' } : { backgroundColor: '#DCFCE7' }]}>
                  <Ionicons name="person" size={20} color={isBusy ? '#B45309' : '#15803D'} />
                </View>

                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.nameBadgeRow}>
                    <Text style={styles.fleetName} numberOfLines={1}>
                      {member.name || 'Delivery Partner'}
                    </Text>
                    <View style={[styles.statusChip, isBusy ? styles.statusChipBusy : styles.statusChipAvail]}>
                      <Text style={[styles.statusChipText, isBusy ? { color: '#B45309' } : { color: '#15803D' }]}>
                        {isBusy ? `Already Assigned (${activeCount})` : 'Available (0)'}
                      </Text>
                    </View>
                  </View>

                  {!!member.phone && (
                    <Text style={styles.fleetMeta} numberOfLines={1}>
                      {member.phone}
                    </Text>
                  )}
                  {!!member.email && (
                    <Text style={styles.fleetEmail} numberOfLines={1}>
                      {member.email}
                    </Text>
                  )}
                </View>
              </View>

              <View style={styles.fleetFooterRow}>
                <Text style={[styles.activeCountHint, isBusy && { color: '#B45309' }]}>
                  {isBusy
                    ? `Currently has ${activeCount} active ${activeCount === 1 ? 'delivery' : 'deliveries'} • Already Assigned`
                    : 'No active deliveries • Ready to pick up'}
                </Text>
                <TouchableOpacity
                  style={[
                    styles.assignBtn,
                    isBusy && styles.assignBtnSecondary,
                    Boolean(assigningId) && { opacity: 0.6 },
                  ]}
                  onPress={() => handleAssignRider(member)}
                  disabled={Boolean(assigningId)}
                  activeOpacity={0.85}
                >
                  {isAssigning ? (
                    <ActivityIndicator size="small" color={isBusy ? '#0F172A' : '#FFFFFF'} />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle" size={15} color={isBusy ? '#0F172A' : '#FFFFFF'} />
                      <Text style={[styles.assignBtnText, isBusy && { color: '#0F172A' }]}>
                        Assign
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: colors.headerBg,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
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
  headerSub: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1F2937',
    marginTop: 2,
  },
  scheduleStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 10,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  scheduleStripTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#B45309',
  },
  scheduleStripValue: {
    fontSize: 13,
    fontWeight: '900',
    color: '#78350F',
    marginTop: 1,
  },
  statsStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  statPill: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  statNum: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0F172A',
  },
  statLbl: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 1,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  fleetCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#BBF7D0',
    marginBottom: 10,
  },
  fleetCardBusy: {
    borderColor: '#FDE68A',
    backgroundColor: '#FFFDF7',
  },
  fleetTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fleetAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  fleetName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    flexShrink: 1,
  },
  statusChip: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusChipAvail: {
    backgroundColor: '#DCFCE7',
  },
  statusChipBusy: {
    backgroundColor: '#FEF3C7',
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  fleetMeta: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
    marginTop: 3,
  },
  fleetEmail: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  fleetFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  activeCountHint: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#15803D',
  },
  assignBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.delivery,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 10,
  },
  assignBtnSecondary: {
    backgroundColor: '#FDE68A',
  },
  assignBtnText: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  emptyCard: {
    marginTop: 32,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
  },
  emptySub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  manageFleetBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.vendor,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  manageFleetBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
