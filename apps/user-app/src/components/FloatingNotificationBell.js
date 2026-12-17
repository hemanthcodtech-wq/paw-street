import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';

export default function FloatingNotificationBell({ visible = true, onOpenNotifications }) {
  const insets = useSafeAreaInsets();
  const { isLoggedIn } = useAuth();
  const { unreadCount } = useNotifications();

  if (!visible || !isLoggedIn) return null;

  const tabBarBottomPad =
    Math.max(insets.bottom, Platform.OS === 'web' ? 8 : Platform.OS === 'android' ? 16 : 10) +
    (insets.bottom > 0 ? 4 : 8);
  const bellBottom = tabBarBottomPad + 64;

  return (
    <View style={[styles.floatingWrap, { bottom: bellBottom }]} pointerEvents="box-none">
      <TouchableOpacity
        style={styles.bellButton}
        onPress={() => onOpenNotifications?.()}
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
});
