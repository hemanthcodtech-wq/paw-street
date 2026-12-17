import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePartnerAuth } from '../../context/PartnerAuthContext';
import { useVendor } from '../../context/VendorContext';
import { usePartnerNotifications } from '../../context/PartnerNotificationContext';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import PartnerNotificationsModal from '../../components/PartnerNotificationsModal';
import { checkOtaUpdate } from '../../utils/otaCheck';

const toLocalDayKey = (val) => {
  if (!val) return '';
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return '';
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

export default function VendorDashboardScreen({ navigation }) {
  const { partnerUser } = usePartnerAuth();
  const { isStoreOpen, toggleStoreStatus, vendorOrders, products, refreshVendorData } = useVendor();
  const { notifications, unreadCount, markAllRead, refreshNotifications } = usePartnerNotifications();
  const [refreshing, setRefreshing] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const todayKey = toLocalDayKey(new Date());

  const { pendingOrders, totalRevenue, todayRevenue, catalogSkusCount, productsCount } = useMemo(() => {
    const ordersList = Array.isArray(vendorOrders) ? vendorOrders : [];
    const activeOrders = ordersList.filter((o) => {
      const raw = String(o.rawStatus || o.orderStatus || o.status || '').toLowerCase();
      return raw !== 'delivered' && raw !== 'completed' && raw !== 'cancelled';
    });
    const revOrders = ordersList.filter((o) => {
      const raw = String(o.rawStatus || o.orderStatus || o.status || '').toLowerCase();
      return raw !== 'cancelled';
    });
    const totRev = revOrders.reduce((sum, o) => sum + (Number(o.totalAmount ?? o.total) || 0), 0);
    const todRev = revOrders
      .filter((o) => toLocalDayKey(o.placedAt || o.createdAt) === todayKey)
      .reduce((sum, o) => sum + (Number(o.totalAmount ?? o.total) || 0), 0);

    const allItems = Array.isArray(products) ? products : [];
    const skus = allItems.reduce((sum, p) => {
      const vLen = Array.isArray(p.variants) && p.variants.length > 0 ? p.variants.length : 1;
      return sum + vLen;
    }, 0);
    const prodsOnly = allItems.filter((p) => p.type !== 'service').length;

    return {
      pendingOrders: activeOrders,
      totalRevenue: totRev,
      todayRevenue: todRev,
      catalogSkusCount: skus,
      productsCount: prodsOnly,
    };
  }, [vendorOrders, products, todayKey]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshVendorData?.();
      checkOtaUpdate({ reloadImmediately: true });
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SafeScreen backgroundColor={colors.background}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 110 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.vendor} />}
      >
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.storeInfo}>
          <Text style={styles.storeName} numberOfLines={1}>{partnerUser?.storeName || 'Pet Store'}</Text>
          <Text style={styles.ownerSubtitle} numberOfLines={1}>Logged in as {partnerUser?.ownerName || partnerUser?.name || 'Vendor'}</Text>
        </View>

        <View style={styles.headerRightGroup}>
          <TouchableOpacity
            style={[styles.statusToggle, isStoreOpen ? styles.statusOpen : styles.statusClosed]}
            onPress={toggleStoreStatus}
          >
            <View style={[styles.statusDot, isStoreOpen ? styles.dotOpen : styles.dotClosed]} />
            <Text style={styles.statusToggleText}>{isStoreOpen ? 'STORE OPEN' : 'STORE CLOSED'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.notifBellBtn}
            onPress={() => {
              setNotifOpen(true);
              refreshNotifications({ triggerLocalForNew: false });
              if (unreadCount > 0) markAllRead();
            }}
            activeOpacity={0.85}
          >
            <Ionicons name="notifications-outline" size={20} color={colors.textPrimary} />
            {unreadCount > 0 && (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>


      {/* 2 Boxes Per Row Dashboard Grid */}
      <View style={styles.metricsSection}>
        <View style={styles.metricsRow}>
          <View style={styles.metricCard}>
            <Ionicons name="wallet-outline" size={22} color="#059669" />
            <Text style={styles.metricVal} numberOfLines={1}>₹{totalRevenue.toLocaleString('en-IN')}</Text>
            <Text style={styles.metricLabel}>Total Revenue</Text>
          </View>

          <View style={styles.metricCard}>
            <Ionicons name="cash-outline" size={22} color={colors.accent} />
            <Text style={styles.metricVal} numberOfLines={1}>₹{todayRevenue.toLocaleString('en-IN')}</Text>
            <Text style={styles.metricLabel}>Today Revenue</Text>
          </View>
        </View>

        <View style={styles.metricsRow}>
          <View style={styles.metricCard}>
            <Ionicons name="layers-outline" size={22} color={colors.delivery} />
            <Text style={styles.metricVal}>{catalogSkusCount}</Text>
            <Text style={styles.metricLabel}>Catalog SKUs</Text>
          </View>

          <View style={styles.metricCard}>
            <Ionicons name="cube-outline" size={22} color={colors.vendor} />
            <Text style={styles.metricVal}>{productsCount}</Text>
            <Text style={styles.metricLabel}>Products Count</Text>
          </View>
        </View>
      </View>

      {/* Live Orders Alerts */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Incoming Orders ({pendingOrders.length})</Text>
        <TouchableOpacity onPress={() => navigation.navigate('OrdersTab')}>
          <Text style={styles.seeAllText}>View All →</Text>
        </TouchableOpacity>
      </View>

      {pendingOrders.map(ord => (
        <View key={ord.id} style={styles.orderCard}>
          <View style={styles.orderHeader}>
            <View>
              <Text style={styles.orderId}>{ord.orderNumber || ord.id}</Text>
              <Text style={styles.orderCustomer}>{ord.customerName} • {ord.orderTime}</Text>
            </View>
            <View style={styles.statusBadge}>
              <Text style={styles.statusBadgeText}>{ord.status}</Text>
            </View>
          </View>

          <View style={styles.orderItemsBox}>
            {(ord.items || []).map((it, idx) => (
              <Text key={idx} style={styles.orderItemLine}>
                • {it.quantity}x {it.name}
              </Text>
            ))}
          </View>

          <View style={styles.orderBottom}>
            <Text style={styles.orderTotal}>₹{Number(ord.totalAmount ?? ord.total ?? 0)} ({ord.paymentMethod})</Text>
            <TouchableOpacity
              style={styles.manageBtn}
              onPress={() => navigation.navigate('OrdersTab')}
            >
              <Text style={styles.manageBtnText}>Manage Order</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}

      <View style={{ height: 40 }} />
    </ScrollView>

      <PartnerNotificationsModal
        visible={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifications={notifications}
        accentColor={colors.vendor}
        onPressItem={() => navigation.navigate('OrdersTab')}
      />
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    gap: 8,
  },
  storeInfo: {
    flex: 1,
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  notifBellBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#DC2626',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  notifBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
  },
  storeName: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  ownerSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  statusToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  statusOpen: {
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
    borderColor: '#22C55E',
  },
  statusClosed: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderColor: '#EF4444',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotOpen: {
    backgroundColor: '#22C55E',
  },
  dotClosed: {
    backgroundColor: '#EF4444',
  },
  statusToggleText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  switchRoleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    gap: 8,
  },
  switchRoleText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.delivery,
  },
  metricsSection: {
    gap: 12,
    marginBottom: 20,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  metricCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  metricVal: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.textPrimary,
    marginVertical: 4,
  },
  metricLabel: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  seeAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  orderCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  orderId: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  orderCustomer: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  statusBadge: {
    backgroundColor: 'rgba(255, 183, 3, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.vendor,
  },
  orderItemsBox: {
    backgroundColor: colors.surfaceLight,
    padding: 10,
    borderRadius: 10,
    marginVertical: 8,
    gap: 4,
  },
  orderItemLine: {
    fontSize: 12,
    color: colors.textPrimary,
  },
  orderBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  orderTotal: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  manageBtn: {
    backgroundColor: colors.vendor,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  manageBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.white,
  },
  stockAlertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.accent,
    marginTop: 10,
  },
  stockAlertTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.accent,
  },
  stockAlertSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
});

