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
import { usePartnerAuth } from '../context/PartnerAuthContext';
import { usePartnerNotifications } from '../context/PartnerNotificationContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';

const SCREEN_WIDTH = Dimensions.get('window').width;

const ICON_BY_TYPE = {
  new_order: { name: 'bag-add', color: '#EA580C', bg: '#FFEDD5' },
  order_accepted: { name: 'checkmark-circle', color: '#16A34A', bg: '#DCFCE7' },
  assigned_rider: { name: 'bicycle', color: '#2563EB', bg: '#DBEAFE' },
  rider_started: { name: 'navigate', color: '#7C3AED', bg: '#EDE9FE' },
  rider_arrived: { name: 'location', color: '#059669', bg: '#D1FAE5' },
  order_cancelled: { name: 'close-circle', color: '#DC2626', bg: '#FEE2E2' },
  subscription_activated: { name: 'ribbon', color: '#D97706', bg: '#FEF3C7' },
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

function SwipeablePartnerNotifCard({ item, accentColor, onPress, onDismiss }) {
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
    color: accentColor,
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
          style={[styles.card, !item.read && styles.cardUnread]}
          activeOpacity={0.86}
          onPress={onPress}
        >
          <View style={[styles.iconWrap, { backgroundColor: visual.bg }]}>
            <Ionicons name={visual.name} size={20} color={visual.color} />
          </View>
          <View style={styles.textCol}>
            <View style={styles.topRow}>
              <Text style={styles.cardTitle} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.timeText} numberOfLines={1}>
                {formatNotifTime(item.createdAt)}
              </Text>
            </View>
            {!!item.body && <Text style={styles.cardBody}>{item.body}</Text>}
            <View style={styles.footerRow}>
              {item.type === 'subscription_activated' ? (
                <Text style={[styles.viewLink, { color: accentColor }]}>Tap to view Pets for Sale →</Text>
              ) : (item.orderCode || item.orderId) ? (
                <Text style={[styles.viewLink, { color: accentColor }]}>Tap to view orders →</Text>
              ) : <View />}
            </View>
          </View>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

export default function PartnerNotificationsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { partnerRole } = usePartnerAuth();
  const {
    notifications,
    loading,
    refreshNotifications,
    markAllRead,
    deleteNotification,
    clearAllNotifications,
  } = usePartnerNotifications();
  const [refreshing, setRefreshing] = useState(false);

  const isDelivery = partnerRole === 'delivery';
  const accentColor = isDelivery ? colors.delivery : colors.vendor;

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

  const targetTab = isDelivery ? 'DutyTab' : 'OrdersTab';
  const fallbackTab = isDelivery ? 'DutyTab' : 'VendorHomeTab';

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      <HeaderGradient style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            if (navigation.canGoBack()) {
              navigation.goBack();
            } else {
              navigation.navigate('MainTabs', { screen: fallbackTab });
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
            {isDelivery ? 'Delivery Captain Alerts' : 'Store Orders & Captain Alerts'}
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
            colors={[accentColor]}
            tintColor={accentColor}
          />
        }
      >
        {loading && notifications.length === 0 ? (
          <ActivityIndicator size="large" color={accentColor} style={{ marginTop: 48 }} />
        ) : notifications.length === 0 ? (
          <View style={styles.emptyBox}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="notifications-off-outline" size={42} color="#94A3B8" />
            </View>
            <Text style={styles.emptyTitle}>No Notifications Yet</Text>
            <Text style={styles.emptySub}>
              {isDelivery
                ? 'Assigned orders, start trip alerts, arrival confirmations, and cancellations appear here.'
                : 'New orders, accepted orders, delivery assignments, and cancellations appear here.'}
            </Text>
          </View>
        ) : (
          notifications.map((n, idx) => (
            <SwipeablePartnerNotifCard
              key={String(n._id || n.id || idx)}
              item={n}
              accentColor={accentColor}
              onDismiss={(id) => deleteNotification(id)}
              onPress={() => {
                if (n.type === 'subscription_activated') {
                  navigation.navigate('MainTabs', { screen: 'ProductsTab' });
                } else if (n.orderCode || n.orderId) {
                  navigation.navigate('MainTabs', { screen: targetTab });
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
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    padding: 28,
    alignItems: 'center',
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  emptySub: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  cardUnread: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    flexShrink: 0,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.textPrimary,
    flex: 1,
    flexShrink: 1,
  },
  timeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: colors.textMuted,
    flexShrink: 0,
    marginTop: 2,
  },
  cardBody: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 4,
    lineHeight: 18,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  viewLink: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  swipeHint: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#94A3B8',
  },
});
