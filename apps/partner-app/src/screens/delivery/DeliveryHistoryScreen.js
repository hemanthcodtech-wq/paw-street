import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePartnerAuth } from '../../context/PartnerAuthContext';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

export default function DeliveryHistoryScreen() {
  const { partnerToken } = usePartnerAuth();
  const [deliveredOrders, setDeliveredOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDelivered = useCallback(async () => {
    try {
      let tok = partnerToken;
      if (!tok) {
        for (const k of ['partnerToken', 'paw_partner_token', 'token']) {
          tok = await AsyncStorage.getItem(k);
          if (tok) break;
        }
      }
      if (!tok) {
        setDeliveredOrders([]);
        return;
      }
      const res = await fetch(`${API_URL}/delivery/orders`, {
        headers: { Authorization: `Bearer ${tok}` },
      });
      const data = await res.json();
      const all = Array.isArray(data?.orders) ? data.orders : [];
      const completed = all.filter((o) =>
        ['delivered', 'completed'].includes((o.status || '').toLowerCase())
      );
      setDeliveredOrders(completed);
    } catch (_) {
      setDeliveredOrders([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [partnerToken]);

  useEffect(() => {
    fetchDelivered();
  }, [fetchDelivered]);

  return (
    <SafeScreen style={styles.container} backgroundColor="#FFFFFF" rawTop>
      <HeaderGradient style={styles.header}>
        <Text style={styles.headerTitle}>Delivered Orders</Text>
        <Text style={styles.headerSubtitle}>Your completed store deliveries</Text>
      </HeaderGradient>

      {loading ? (
        <ActivityIndicator size="large" color={colors.delivery} style={{ marginTop: 48 }} />
      ) : (
        <FlatList
          data={deliveredOrders}
          keyExtractor={(item) => item._id || item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchDelivered();
              }}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="checkmark-done-circle-outline" size={46} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No Delivered Orders Yet</Text>
              <Text style={styles.emptySub}>
                Orders you deliver for your store will appear here once completed.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isVan = Boolean(
              item.isVanService ||
                /^VAN-/i.test(String(item.orderId || '')) ||
                item.orderType === 'pet_van' ||
                /pet van/i.test(String(item.appointment?.serviceCategory || '')) ||
                (Array.isArray(item.items) &&
                  item.items.some((i) => /mobile pet van|pet van/i.test(String(i?.title || i?.name || ''))))
            );
            return (
              <View style={styles.orderCard}>
                <View style={styles.cardHeader}>
                  <View>
                    <Text style={styles.orderId}>
                      {item.orderId || `Order #${String(item._id || item.id).slice(-6).toUpperCase()}`}
                    </Text>
                    <Text style={styles.orderTime}>
                      {item.updatedAt
                        ? new Date(item.updatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })
                        : isVan
                        ? 'Service Completed'
                        : 'Delivered'}
                    </Text>
                  </View>
                  <View style={[styles.deliveredBadge, isVan && { backgroundColor: '#FEF3C7' }]}>
                    <Text style={[styles.deliveredText, isVan && { color: '#B45309' }]}>
                      {isVan ? 'Completed Service' : 'Delivered'}
                    </Text>
                  </View>
                </View>

                {!!item.vendorName && (
                  <View style={styles.detailRow}>
                    <Ionicons name="storefront-outline" size={15} color={colors.vendor} />
                    <Text style={styles.detailText}>{item.vendorName}</Text>
                  </View>
                )}

                <View style={styles.detailRow}>
                  <Ionicons name="location-outline" size={15} color={colors.delivery} />
                  <Text style={styles.detailText} numberOfLines={2}>
                    {item.shippingAddress?.street
                      ? `${item.shippingAddress.street}, ${item.shippingAddress.city || ''}`
                      : item.shippingAddress?.address || item.customerAddress || 'Customer Address'}
                  </Text>
                </View>

                <View style={styles.footerRow}>
                  <Text style={styles.amountText}>
                    ₹{item.pricing?.total ?? item.totalAmount ?? 0}
                  </Text>
                  <Text style={styles.paymentText}>
                    {item.payment?.method || item.paymentMethod || 'Paid'}
                  </Text>
                </View>
              </View>
            );
          }}
        />
      )}
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  headerTitle: { fontSize: 22, fontWeight: '900', color: colors.headerText },
  headerSubtitle: { fontSize: 12, fontWeight: '600', color: '#1F2937', marginTop: 2 },
  listContent: { padding: 16, paddingBottom: 110 },
  emptyBox: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginTop: 10 },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', marginTop: 4 },
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  orderId: { fontSize: 14.5, fontWeight: '800', color: '#0F172A' },
  orderTime: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  deliveredBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  deliveredText: { fontSize: 11.5, fontWeight: '800', color: '#059669' },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  detailText: { fontSize: 13, color: '#334155', flex: 1, fontWeight: '600' },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  amountText: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
  paymentText: { fontSize: 12, fontWeight: '700', color: '#64748B' },
});
