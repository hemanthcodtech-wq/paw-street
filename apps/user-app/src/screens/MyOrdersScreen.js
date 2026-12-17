import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOrder } from '../context/OrderContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';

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
  cancelled: { label: 'CANCELLED', bg: '#FEE2E2', text: '#991B1B' },
};

export default function MyOrdersScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { orders, refreshOrders, cancelOrder } = useOrder();
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);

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

  return (
    <SafeScreen backgroundColor={colors.background}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Orders</Text>
        <Text style={styles.headerSub}>Track your orders, OTP &amp; live delivery status</Text>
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
              Once you place a product or service order, it will appear here for live tracking.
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
            const riderAssigned = Boolean(
              ord.assignedRider ||
              ord.assignedDeliveryBoyId ||
              ['assigned_rider', 'accepted', 'picked_up', 'out_for_delivery', 'arrived'].includes(stKey)
            );
            const canCancel = !riderAssigned && !['delivered', 'completed', 'cancelled'].includes(stKey);
            const ordKey = ord._id || ord.orderId || ord.id;
            const handleCancelOrder = () => {
              Alert.alert(
                'Cancel Order',
                `Are you sure you want to cancel order ${ord.orderId || ord.id}?`,
                [
                  { text: 'Keep Order', style: 'cancel' },
                  {
                    text: 'Cancel Order',
                    style: 'destructive',
                    onPress: async () => {
                      setCancellingId(ordKey);
                      try {
                        await cancelOrder(ordKey, 'Cancelled by customer');
                        Alert.alert('Order Cancelled', `Order ${ord.orderId || ord.id} has been cancelled.`);
                      } catch (e) {
                        Alert.alert('Cannot Cancel', e.message || 'Could not cancel this order.');
                      } finally {
                        setCancellingId(null);
                      }
                    },
                  },
                ]
              );
            };
            return (
              <View key={ord._id || ord.id} style={styles.orderCard}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.orderId}>{ord.orderId || ord.id}</Text>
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

                <View style={styles.metaRow}>
                  <Text style={styles.totalText}>
                    Total: ₹{ord.total} ({payMethod === 'COD' ? 'Cash on Delivery' : 'Online Paid'})
                  </Text>
                  {otp && otp !== '----' && stKey !== 'delivered' && stKey !== 'cancelled' && (
                    <View style={styles.otpPill}>
                      <Text style={styles.otpText}>OTP: {otp}</Text>
                    </View>
                  )}
                </View>

                <View style={styles.cardActionsRow}>
                  <TouchableOpacity
                    style={[styles.trackBtn, { flex: 1 }]}
                    activeOpacity={0.85}
                    onPress={() => navigation.navigate('OrderTracking', { order: ord })}
                  >
                    <Ionicons name="navigate" size={16} color="#0F172A" />
                    <Text style={styles.trackBtnText}>Track Your Order</Text>
                  </TouchableOpacity>
                  {canCancel && (
                    <TouchableOpacity
                      style={styles.cancelBtn}
                      activeOpacity={0.85}
                      disabled={cancellingId === ordKey}
                      onPress={handleCancelOrder}
                    >
                      {cancellingId === ordKey ? (
                        <ActivityIndicator size="small" color="#DC2626" />
                      ) : (
                        <>
                          <Ionicons name="close-circle-outline" size={16} color="#DC2626" />
                          <Text style={styles.cancelBtnText}>Cancel</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  )}
                </View>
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
  scrollContent: {
    paddingHorizontal: 16,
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
  orderId: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
  },
  orderDate: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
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
    fontSize: 12,
    fontWeight: '800',
    color: '#B45309',
  },
  itemsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    gap: 4,
    marginBottom: 10,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
    flex: 1,
    paddingRight: 8,
  },
  itemPrice: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  totalText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  otpPill: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  otpText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#92400E',
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
