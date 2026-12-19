import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Animated,
  PanResponder,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNotifications } from '../context/NotificationContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';

const SCREEN_WIDTH = Dimensions.get('window').width;

const ICON_BY_TYPE = {
  order_confirmed: { name: 'checkmark-circle', color: '#16A34A', bg: '#DCFCE7' },
  assigned_rider: { name: 'bicycle', color: '#2563EB', bg: '#DBEAFE' },
  rider_started: { name: 'navigate', color: '#7C3AED', bg: '#EDE9FE' },
  rider_arrived: { name: 'location', color: '#059669', bg: '#D1FAE5' },
  order_cancelled: { name: 'close-circle', color: '#DC2626', bg: '#FEE2E2' },
  lost_pet_alert: { name: 'paw', color: '#DC2626', bg: '#FEE2E2' },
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

function SwipeableNotificationCard({ item, onPress, onDismiss }) {
  const translateX = useRef(new Animated.Value(0)).current;
  const dismissedRef = useRef(false);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gs) =>
        !dismissedRef.current && Math.abs(gs.dx) > 12 && Math.abs(gs.dx) > Math.abs(gs.dy) * 1.35,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, gs) => {
        translateX.setValue(gs.dx);
      },
      onPanResponderRelease: (_, gs) => {
        const shouldDismiss = Math.abs(gs.dx) > 95 || Math.abs(gs.vx) > 0.65;
        if (shouldDismiss) {
          dismissedRef.current = true;
          const dir = gs.dx >= 0 ? 1 : -1;
          Animated.timing(translateX, {
            toValue: dir * (SCREEN_WIDTH + 60),
            duration: 180,
            useNativeDriver: true,
          }).start(() => {
            onDismiss?.(item._id || item.id);
          });
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 6,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 6,
        }).start();
      },
    })
  ).current;

  const visual = ICON_BY_TYPE[item.type] || {
    name: 'notifications-outline',
    color: '#D97706',
    bg: '#FEF3C7',
  };

  const swipeBgOpacity = translateX.interpolate({
    inputRange: [-55, -10, 0, 10, 55],
    outputRange: [1, 0, 0, 0, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.swipeContainer}>
      <Animated.View style={[styles.swipeBg, { opacity: swipeBgOpacity }]} pointerEvents="none">
        <View style={styles.swipeBgSide}>
          <Ionicons name="trash-outline" size={18} color="#DC2626" />
        </View>
        <View style={styles.swipeBgSide}>
          <Ionicons name="trash-outline" size={18} color="#DC2626" />
        </View>
      </Animated.View>

      <Animated.View style={{ transform: [{ translateX }] }} {...panResponder.panHandlers}>
        <TouchableOpacity
          style={[styles.notifCard, !item.read && styles.notifCardUnread]}
          activeOpacity={0.86}
          onPress={onPress}
        >
          <View style={[styles.notifIconWrap, { backgroundColor: visual.bg }]}>
            <Ionicons name={visual.name} size={20} color={visual.color} />
          </View>
          <View style={styles.notifTextCol}>
            <View style={styles.notifTopRow}>
              <Text style={styles.notifTitle} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.notifTime} numberOfLines={1}>
                {formatNotifTime(item.createdAt)}
              </Text>
            </View>
            {!!item.body && <Text style={styles.notifBody}>{item.body}</Text>}
            <View style={styles.cardFooterRow}>
              {item.type === 'lost_pet_alert' ? (
                <Text style={[styles.viewOrderLink, { color: '#DC2626' }]}>Tap to view Lost Pet Alerts →</Text>
              ) : (item.orderCode || item.orderId) ? (
                <Text style={styles.viewOrderLink}>Tap to view in My Orders →</Text>
              ) : <View />}
            </View>
          </View>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

export default function NotificationsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const {
    notifications,
    loading,
    refreshNotifications,
    markAllRead,
    deleteNotification,
    clearAllNotifications,
  } = useNotifications();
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
    <SafeScreen backgroundColor={colors.background} rawTop>
      <HeaderGradient style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            if (navigation.canGoBack()) {
              navigation.goBack();
            } else {
              navigation.navigate('MainTabs', { screen: 'HomeTab' });
            }
          }}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-back" size={22} color="#18242B" />
        </TouchableOpacity>

        <View style={styles.headerTitleCol}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Notifications
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Order updates, rider tracking &amp; alerts
          </Text>
        </View>

        {notifications.length > 0 && (
          <TouchableOpacity
            style={styles.clearAllBtn}
            onPress={clearAllNotifications}
            activeOpacity={0.8}
          >
            <Ionicons name="trash-outline" size={14} color="#DC2626" />
            <Text style={styles.clearAllText}>Clear All</Text>
          </TouchableOpacity>
        )}
      </HeaderGradient>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom + 28, 36) }]}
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
              Updates for Order Confirmed, Rider Assigned, Rider Started, Arrived, Lost Pet SOS Alerts, and Cancellations appear here.
            </Text>
          </View>
        ) : (
          notifications.map((n, idx) => (
            <SwipeableNotificationCard
              key={String(n._id || n.id || idx)}
              item={n}
              onDismiss={(id) => deleteNotification(id)}
              onPress={() => {
                if (n.type === 'lost_pet_alert') {
                  navigation.navigate('LostPet');
                } else if (n.orderCode || n.orderId) {
                  navigation.navigate('MainTabs', { screen: 'OrdersTab' });
                }
              }}
            />
          ))
        )}
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: colors.headerText,
  },
  headerSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 1,
  },
  clearAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    flexShrink: 0,
  },
  clearAllText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#DC2626',
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  swipeContainer: {
    position: 'relative',
    borderRadius: 16,
    overflow: 'hidden',
  },
  swipeBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FEE2E2',
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  swipeBgSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  swipeBgText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#DC2626',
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
    flexShrink: 0,
  },
  notifTextCol: {
    flex: 1,
    minWidth: 0,
  },
  notifTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  notifTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
    flex: 1,
    flexShrink: 1,
  },
  notifTime: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    flexShrink: 0,
    marginTop: 2,
  },
  notifBody: {
    fontSize: 13,
    color: '#475569',
    marginTop: 4,
    lineHeight: 18,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  viewOrderLink: {
    fontSize: 11.5,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  swipeHint: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#94A3B8',
  },
});
