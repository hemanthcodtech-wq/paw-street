import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNotifications } from '../context/NotificationContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';

const ICON_BY_TYPE = {
  order_confirmed: { name: 'checkmark-circle', color: '#16A34A', bg: '#DCFCE7' },
  assigned_rider: { name: 'bicycle', color: '#2563EB', bg: '#DBEAFE' },
  rider_started: { name: 'navigate', color: '#7C3AED', bg: '#EDE9FE' },
  rider_arrived: { name: 'location', color: '#059669', bg: '#D1FAE5' },
  order_cancelled: { name: 'close-circle', color: '#DC2626', bg: '#FEE2E2' },
};

const formatNotifTime = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'short',
    });
  } catch (_) {
    return '';
  }
};

export default function NotificationsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { notifications, unreadCount, loading, refreshNotifications, markAllRead } = useNotifications();
  const [refreshing, setRefreshing] = useState(false);

  const loadAndMarkRead = useCallback(async () => {
    try {
      await refreshNotifications({ triggerLocalForNew: false });
      await markAllRead();
    } finally {
      setRefreshing(false);
    }
  }, [refreshNotifications, markAllRead]);

  useEffect(() => {
    loadAndMarkRead();
  }, [loadAndMarkRead]);

  return (
    <SafeScreen backgroundColor={colors.background}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>

        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Notifications</Text>
          <Text style={styles.headerSub}>Order updates, rider tracking &amp; alerts</Text>
        </View>

        {unreadCount > 0 && (
          <TouchableOpacity style={styles.markReadBtn} onPress={markAllRead} activeOpacity={0.8}>
            <Text style={styles.markReadText}>Mark Read</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom + 24, 32) }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAndMarkRead();
            }}
            colors={[colors.primaryDark]}
            tintColor={colors.primaryDark}
          />
        }
      >
        {loading && notifications.length === 0 ? (
          <ActivityIndicator size="large" color={colors.primaryDark} style={{ marginTop: 48 }} />
        ) : notifications.length === 0 ? (
          <View style={styles.emptyBox}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="notifications-off-outline" size={42} color="#94A3B8" />
            </View>
            <Text style={styles.emptyTitle}>No Notifications Yet</Text>
            <Text style={styles.emptySub}>
              Updates for Order Confirmed, Rider Assigned, Rider Started, Arrived, and Cancellations appear here.
            </Text>
          </View>
        ) : (
          notifications.map((n, idx) => {
            const visual = ICON_BY_TYPE[n.type] || {
              name: 'notifications-outline',
              color: '#D97706',
              bg: '#FEF3C7',
            };
            return (
              <TouchableOpacity
                key={n._id || n.id || idx}
                style={[styles.notifCard, !n.read && styles.notifCardUnread]}
                activeOpacity={0.82}
                onPress={() => {
                  if (n.orderCode || n.orderId) {
                    navigation.navigate('MainTabs', { screen: 'OrdersTab' });
                  }
                }}
              >
                <View style={[styles.notifIconWrap, { backgroundColor: visual.bg }]}>
                  <Ionicons name={visual.name} size={20} color={visual.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.notifTopRow}>
                    <Text style={styles.notifTitle} numberOfLines={1}>
                      {n.title}
                    </Text>
                    <Text style={styles.notifTime}>{formatNotifTime(n.createdAt)}</Text>
                  </View>
                  {!!n.body && <Text style={styles.notifBody}>{n.body}</Text>}
                  {(n.orderCode || n.orderId) ? (
                    <Text style={styles.viewOrderLink}>Tap to view in My Orders →</Text>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
  },
  headerSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  markReadBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  markReadText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
  },
  scrollContent: {
    padding: 16,
    gap: 10,
  },
  emptyBox: {
    marginTop: 48,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 28,
    alignItems: 'center',
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0F172A',
  },
  emptySub: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  notifCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  notifCardUnread: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  notifIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  notifTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  notifTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
    flex: 1,
  },
  notifTime: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
  },
  notifBody: {
    fontSize: 13,
    color: '#475569',
    marginTop: 4,
    lineHeight: 18,
  },
  viewOrderLink: {
    fontSize: 11.5,
    fontWeight: '800',
    color: colors.primaryDark,
    marginTop: 6,
  },
});
