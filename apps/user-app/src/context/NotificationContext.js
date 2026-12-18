import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Platform, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const SOCKET_URL = API_URL.replace(/\/api\/?$/, '');
const SEEN_IDS_KEY = 'paw_user_seen_notif_ids';
const PROJECT_ID = '9b36cf42-5c64-4ed2-9924-11e89605d6f7';

const NotificationContext = createContext();

export function NotificationProvider({ children }) {
  const { user, isLoggedIn } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const seenIdsRef = useRef(new Set());
  const pushReceivedIdsRef = useRef(new Set());
  const initialLoadDoneRef = useRef(false);
  const registeredPushTokenRef = useRef('');

  const getToken = async () => {
    for (const k of ['paw_user_token', 'paw_token', 'token']) {
      const t = await AsyncStorage.getItem(k).catch(() => null);
      if (t) return t;
    }
    return null;
  };

  const persistSeenIds = async () => {
    try {
      const arr = Array.from(seenIdsRef.current).slice(-120);
      seenIdsRef.current = new Set(arr);
      await AsyncStorage.setItem(SEEN_IDS_KEY, JSON.stringify(arr));
    } catch (_) {}
  };

  const showStatusBarAlert = useCallback(async (notif) => {
    if (Platform.OS === 'web' || !notif?.title) return;
    const nId = String(notif._id || notif.id || '');
    if (nId && (seenIdsRef.current.has(nId) || pushReceivedIdsRef.current.has(nId))) {
      return;
    }
    if (nId) {
      seenIdsRef.current.add(nId);
      persistSeenIds();
    }
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: notif.title,
          body: notif.body || 'Tap to view order details.',
          sound: 'default',
          data: {
            notificationId: nId,
            orderId: notif.orderId || '',
            orderCode: notif.orderCode || '',
            type: notif.type || 'order_update',
            recipientRole: notif.recipientRole || 'customer',
          },
          ...(Platform.OS === 'android'
            ? { channelId: notif.type === 'lost_pet_alert' ? 'lost-pet-alerts' : 'order-updates' }
            : {}),
        },
        trigger: null,
      });
    } catch (_) {}
  }, []);

  const refreshNotifications = useCallback(async ({ triggerLocalForNew = true } = {}) => {
    if (!isLoggedIn) {
      setNotifications([]);
      setUnreadCount(0);
      initialLoadDoneRef.current = false;
      return [];
    }
    const token = await getToken();
    if (!token) return [];
    try {
      const res = await fetch(`${API_URL}/notifications?role=customer`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.notifications)) {
        const list = data.notifications;
        setNotifications(list);
        setUnreadCount(Number(data.unreadCount ?? list.filter((n) => !n.read).length));

        if (!initialLoadDoneRef.current) {
          initialLoadDoneRef.current = true;
          const now = Date.now();
          for (const n of list) {
            const id = String(n._id || n.id || '');
            const ageMs = n.createdAt ? now - new Date(n.createdAt).getTime() : 999999;
            if (!n.read && ageMs < 60000 && triggerLocalForNew && !seenIdsRef.current.has(id)) {
              await showStatusBarAlert(n);
            } else if (id) {
              seenIdsRef.current.add(id);
            }
          }
          persistSeenIds();
        } else if (triggerLocalForNew) {
          for (const n of list) {
            const id = String(n._id || n.id || '');
            if (!n.read && id && !seenIdsRef.current.has(id)) {
              await showStatusBarAlert(n);
            }
          }
        }
        return list;
      }
    } catch (_) {}
    return [];
  }, [isLoggedIn, showStatusBarAlert]);

  const markAllRead = useCallback(async () => {
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      const token = await getToken();
      if (token) {
        await fetch(`${API_URL}/notifications/read-all?role=customer`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch (_) {}
  }, []);

  const deleteNotification = useCallback(async (notifId) => {
    if (!notifId) return;
    const idStr = String(notifId);
    setNotifications((prev) => {
      const next = prev.filter((n) => String(n._id || n.id) !== idStr);
      setUnreadCount(next.filter((n) => !n.read).length);
      return next;
    });
    try {
      const token = await getToken();
      if (token) {
        await fetch(`${API_URL}/notifications/${idStr}?role=customer`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch (_) {}
  }, []);

  const clearAllNotifications = useCallback(async () => {
    setNotifications([]);
    setUnreadCount(0);
    try {
      const token = await getToken();
      if (token) {
        await fetch(`${API_URL}/notifications?role=customer`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch (_) {}
  }, []);

  const syncPushTokenToBackend = useCallback(async () => {
    if (Platform.OS === 'web' || !isLoggedIn) return;
    try {
      const { status: existing } = await Notifications.getPermissionsAsync();
      let finalStatus = existing;
      if (existing !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') return;
      const [tokenObj, devTokenObj] = await Promise.all([
        Notifications.getExpoPushTokenAsync({ projectId: PROJECT_ID }).catch(() =>
          Notifications.getExpoPushTokenAsync().catch(() => null)
        ),
        Notifications.getDevicePushTokenAsync().catch(() => null),
      ]);
      const expoPushToken = tokenObj?.data || '';
      const fcmToken =
        devTokenObj?.type === 'fcm' || Platform.OS === 'android'
          ? String(devTokenObj?.data || '')
          : '';
      const authTok = await getToken();
      const cacheSig = `${authTok ? authTok.slice(-10) : ''}:${expoPushToken}:${fcmToken}`;
      if ((expoPushToken || fcmToken) && authTok && registeredPushTokenRef.current !== cacheSig) {
        const res = await fetch(`${API_URL}/auth/profile`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authTok}`,
          },
          body: JSON.stringify({
            ...(expoPushToken ? { expoPushToken } : {}),
            ...(fcmToken ? { fcmToken } : {}),
          }),
        }).catch(() => null);
        if (res?.ok) {
          registeredPushTokenRef.current = cacheSig;
        }
      }
    } catch (_) {}
  }, [isLoggedIn]);

  // Load seen notification IDs and set up Android order-updates channel + push registration
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(SEEN_IDS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            seenIdsRef.current = new Set(parsed.map(String));
          }
        }
      } catch (_) {}

      if (Platform.OS === 'android') {
        try {
          await Notifications.setNotificationChannelAsync('order-updates', {
            name: 'Order & Delivery Updates',
            importance: Notifications.AndroidImportance.MAX,
            sound: 'default',
            vibrationPattern: [0, 250, 250, 250],
            lightColor: '#FFB703',
          });
          await Notifications.setNotificationChannelAsync('lost-pet-alerts', {
            name: 'Lost Pet SOS Alerts',
            importance: Notifications.AndroidImportance.MAX,
            sound: 'default',
            vibrationPattern: [0, 300, 200, 300],
            lightColor: '#DC2626',
          });
        } catch (_) {}
      }

      await syncPushTokenToBackend();
    })();
  }, [isLoggedIn, user?._id, user?.id, syncPushTokenToBackend]);

  // Listen to foreground push events + Socket.io + polling + AppState resume
  useEffect(() => {
    if (!isLoggedIn) {
      setNotifications([]);
      setUnreadCount(0);
      registeredPushTokenRef.current = '';
      return;
    }

    setLoading(true);
    refreshNotifications({ triggerLocalForNew: true }).finally(() => setLoading(false));

    let pushSub = null;
    if (Platform.OS !== 'web') {
      pushSub = Notifications.addNotificationReceivedListener((notification) => {
        const nid = notification?.request?.content?.data?.notificationId;
        if (nid) pushReceivedIdsRef.current.add(String(nid));
        refreshNotifications({ triggerLocalForNew: false });
      });
    }

    const socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
    const uid = user?._id || user?.id;
    if (uid) {
      socket.on('connect', () => {
        socket.emit('join_user', String(uid));
      });
      socket.emit('join_user', String(uid));
    }
    socket.on('new_notification', async (payload) => {
      if (payload?.recipientRole && payload.recipientRole !== 'customer') return;
      await showStatusBarAlert(payload);
      refreshNotifications({ triggerLocalForNew: false });
    });

    const interval = setInterval(() => {
      refreshNotifications({ triggerLocalForNew: true });
    }, 12000);

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        syncPushTokenToBackend();
        refreshNotifications({ triggerLocalForNew: true });
      }
    });

    return () => {
      clearInterval(interval);
      socket.disconnect();
      if (pushSub && typeof pushSub.remove === 'function') pushSub.remove();
      if (appSub && typeof appSub.remove === 'function') appSub.remove();
    };
  }, [isLoggedIn, user?._id, user?.id, refreshNotifications, showStatusBarAlert, syncPushTokenToBackend]);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        refreshNotifications,
        markAllRead,
        deleteNotification,
        clearAllNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be within NotificationProvider');
  return ctx;
}
