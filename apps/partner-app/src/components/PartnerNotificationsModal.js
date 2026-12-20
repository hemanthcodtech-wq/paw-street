import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';

const ICON_BY_TYPE = {
  new_order: { name: 'bag-add', color: '#EA580C', bg: '#FFEDD5' },
  order_accepted: { name: 'checkmark-circle', color: '#16A34A', bg: '#DCFCE7' },
  assigned_rider: { name: 'bicycle', color: '#2563EB', bg: '#DBEAFE' },
  rider_started: { name: 'navigate', color: '#7C3AED', bg: '#EDE9FE' },
  rider_arrived: { name: 'location', color: '#059669', bg: '#D1FAE5' },
  order_cancelled: { name: 'close-circle', color: '#DC2626', bg: '#FEE2E2' },
  subscription_activated: { name: 'ribbon', color: '#D97706', bg: '#FEF3C7' },
  listing_removed: { name: 'alert-circle', color: '#DC2626', bg: '#FEE2E2' },
};

const formatTime = (iso) => {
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

export default function PartnerNotificationsModal({
  visible,
  onClose,
  notifications = [],
  accentColor = colors.vendor,
  onPressItem,
}) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={Boolean(visible)}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="notifications" size={20} color={accentColor} />
              <Text style={styles.title}>Notifications</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
            {notifications.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="notifications-off-outline" size={40} color="#94A3B8" />
                <Text style={styles.emptyTitle}>No Notifications Yet</Text>
                <Text style={styles.emptySub}>
                  Real-time order updates, rider assignments, and cancellations appear here.
                </Text>
              </View>
            ) : (
              notifications.map((n, idx) => {
                const visual = ICON_BY_TYPE[n.type] || {
                  name: 'notifications',
                  color: accentColor,
                  bg: '#FEF3C7',
                };
                return (
                  <TouchableOpacity
                    key={n._id || n.id || idx}
                    style={[styles.card, !n.read && styles.cardUnread]}
                    activeOpacity={0.85}
                    onPress={() => {
                      onClose?.();
                      onPressItem?.(n);
                    }}
                  >
                    <View style={[styles.iconWrap, { backgroundColor: visual.bg }]}>
                      <Ionicons name={visual.name} size={18} color={visual.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.topRow}>
                        <Text style={styles.cardTitle} numberOfLines={1}>
                          {n.title}
                        </Text>
                        <Text style={styles.timeText}>{n.time || formatTime(n.createdAt)}</Text>
                      </View>
                      {!!n.body && <Text style={styles.cardBody}>{n.body}</Text>}
                      {!!n.reason && (
                        <View style={styles.reasonBox}>
                          <Text style={styles.reasonLabel}>REASON</Text>
                          <Text style={styles.reasonText}>{n.reason}</Text>
                        </View>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 18,
    maxHeight: '78%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceBorder,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12.5,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 18,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    marginBottom: 10,
  },
  cardUnread: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontSize: 13.5,
    fontWeight: '900',
    color: colors.textPrimary,
    flex: 1,
  },
  timeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: colors.textMuted,
  },
  cardBody: {
    fontSize: 12.5,
    color: colors.textSecondary,
    marginTop: 3,
    lineHeight: 17,
  },
  reasonBox: {
    marginTop: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  reasonLabel: {
    fontSize: 9,
    fontWeight: '900',
    color: '#DC2626',
    marginBottom: 1,
  },
  reasonText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#7F1D1D',
  },
});
