import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { colors } from '../theme/colors';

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

export default function FloatingNotificationBell({ onNavigateToOrders }) {
  const insets = useSafeAreaInsets();
  const { isLoggedIn } = useAuth();
  const { notifications, unreadCount, markAllRead, refreshNotifications } = useNotifications();
  const [modalOpen, setModalOpen] = useState(false);

  if (!isLoggedIn) return null;

  const tabBarBottomPad =
    Math.max(insets.bottom, Platform.OS === 'web' ? 8 : Platform.OS === 'android' ? 16 : 10) +
    (insets.bottom > 0 ? 4 : 8);
  const bellBottom = tabBarBottomPad + 64;

  const handleOpen = () => {
    setModalOpen(true);
    refreshNotifications({ triggerLocalForNew: false });
    if (unreadCount > 0) {
      markAllRead();
    }
  };

  return (
    <>
      <View style={[styles.floatingWrap, { bottom: bellBottom }]} pointerEvents="box-none">
        <TouchableOpacity
          style={styles.bellButton}
          onPress={handleOpen}
          activeOpacity={0.85}
          accessibilityLabel="Notifications"
        >
          <Ionicons name="notifications" size={22} color="#0F172A" />
          {unreadCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="notifications" size={20} color={colors.primaryDark} />
                <Text style={styles.modalTitle}>Notifications</Text>
              </View>
              <TouchableOpacity
                onPress={() => setModalOpen(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={22} color="#334155" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {notifications.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Ionicons name="notifications-off-outline" size={40} color="#94A3B8" />
                  <Text style={styles.emptyTitle}>No Notifications Yet</Text>
                  <Text style={styles.emptySub}>
                    Order updates like Order Confirmed, Rider Started, Arrived, and Cancellations appear here.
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
                      activeOpacity={0.8}
                      onPress={() => {
                        setModalOpen(false);
                        if (n.orderCode || n.orderId) {
                          onNavigateToOrders?.();
                        }
                      }}
                    >
                      <View style={[styles.notifIconWrap, { backgroundColor: visual.bg }]}>
                        <Ionicons name={visual.name} size={18} color={visual.color} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.notifTopRow}>
                          <Text style={styles.notifTitle} numberOfLines={1}>
                            {n.title}
                          </Text>
                          <Text style={styles.notifTime}>{formatNotifTime(n.createdAt)}</Text>
                        </View>
                        {!!n.body && <Text style={styles.notifBody}>{n.body}</Text>}
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  floatingWrap: {
    position: 'absolute',
    right: 14,
    zIndex: 999,
  },
  bellButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFB703',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 8,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#DC2626',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 18,
    maxHeight: '78%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 38,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  notifCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  notifCardUnread: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  notifIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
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
    fontSize: 13.5,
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
    fontSize: 12.5,
    color: '#475569',
    marginTop: 3,
    lineHeight: 17,
  },
});
