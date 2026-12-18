import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Platform, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io } from 'socket.io-client';
import { usePartnerAuth } from './PartnerAuthContext';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const SOCKET_URL = API_URL.replace(/\/api\/?$/, '');
const SEEN_IDS_KEY = 'paw_partner_seen_notif_ids';
const PROJECT_ID = '0a2c5441-8cae-4e94-8b04-4eb12f1a33a2';

let Notifications = null;
try {
  Notifications = require('expo-notifications');
  if (Notifications?.setNotificationHandler) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  }
} catch (_) {}

const PartnerNotificationContext = createContext();

export function PartnerNotificationProvider({ children }) {
  const { partnerUser, partnerToken, partnerRole, isLoggedIn } = usePartnerAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const seenIdsRef = useRef(new Set());
  const pushReceivedIdsRef = useRef(new Set());
  const initialLoadDoneRef = useRef(false);
  const registeredPushTokenRef = useRef('');

  const getToken = useCallback(async () => {
    if (partnerToken) return partnerToken;
    for (const k of ['paw_partner_token', 'partnerToken', 'paw_vendor_token', 'token']) {
      const t = await AsyncStorage.getItem(k).catch(() => null);
      if (t) return t;
    }
    return null;
  }, [partnerToken]);

  const persistSeenIds = async () => {
    try {
      const arr = Array.from(seenIdsRef.current).slice(-120);
      seenIdsRef.current = new Set(arr);
      await AsyncStorage.setItem(SEEN_IDS_KEY, JSON.stringify(arr));
    } catch (_) {}
  };

  const showStatusBarAlert = useCallback(async (notif) => {
    if (Platform.OS === 'web' || !notif?.title || !Notifications?.scheduleNotificationAsync) return;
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
          body: notif.body || 'Tap to check partner updates.',
          sound: 'default',
          data: {
            notificationId: nId,
            orderId: notif.orderId || '',
            orderCode: notif.orderCode || '',
            type: notif.type || 'order_update',
            recipientRole: notif.recipientRole || partnerRole || 'vendor',
          },
          ...(Platform.OS === 'android' ? { channelId: 'order-updates' } : {}),
        },
        trigger: null,
      });
    } catch (_) {}
  }, []);

  const refreshNotifications = useCallback(async ({ triggerLocalForNew = true } = {}) => {
    if (!isLoggedIn || !partnerRole) {
      setNotifications([]);
      setUnreadCount(0);
      initialLoadDoneRef.current = false;
      return [];
    }
    const token = await getToken();
    if (!token) return [];
    try {
      const res = await fetch(`${API_URL}/notifications?role=${encodeURIComponent(partnerRole)}`, {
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
  }, [isLoggedIn, partnerRole, getToken, showStatusBarAlert]);

  const markAllRead = useCallback(async () => {
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      const token = await getToken();
      if (token) {
        await fetch(`${API_URL}/notifications/read-all?role=${encodeURIComponent(partnerRole || 'vendor')}`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch (_) {}
  }, [partnerRole, getToken]);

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
        await fetch(`${API_URL}/notifications/${idStr}?role=${encodeURIComponent(partnerRole || 'vendor')}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch (_) {}
  }, [partnerRole, getToken]);

  const clearAllNotifications = useCallback(async () => {
    setNotifications([]);
    setUnreadCount(0);
    try {
      const token = await getToken();
      if (token) {
        await fetch(`${API_URL}/notifications?role=${encodeURIComponent(partnerRole || 'vendor')}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch (_) {}
  }, [partnerRole, getToken]);

  const syncPushTokenToBackend = useCallback(async () => {
    if (Platform.OS === 'web' || !isLoggedIn || !Notifications?.getPermissionsAsync) return;
    try {
      const { status: existing } = await Notifications.getPermissionsAsync();
      let finalStatus = existing;
      if (existing !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus === 'granted' && Notifications?.getExpoPushTokenAsync) {
        const [tokenObj, devTokenObj] = await Promise.all([
          Notifications.getExpoPushTokenAsync({ projectId: PROJECT_ID }).catch(() =>
            Notifications.getExpoPushTokenAsync().catch(() => null)
          ),
          typeof Notifications.getDevicePushTokenAsync === 'function'
            ? Notifications.getDevicePushTokenAsync().catch(() => null)
            : Promise.resolve(null),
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
      }
    } catch (_) {}
  }, [isLoggedIn, getToken]);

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

      if (Platform.OS === 'android' && Notifications?.setNotificationChannelAsync) {
        try {
          await Notifications.setNotificationChannelAsync('order-updates', {
            name: 'Partner & Delivery Alerts',
            importance: Notifications.AndroidImportance?.MAX || 5,
            sound: 'default',
            vibrationPattern: [0, 250, 250, 250],
            lightColor: '#FB8500',
          });
        } catch (_) {}
      }

      await syncPushTokenToBackend();
    })();
  }, [isLoggedIn, partnerUser?._id, partnerUser?.id, partnerRole, syncPushTokenToBackend]);

  useEffect(() => {
    if (!isLoggedIn || !partnerRole) {
      setNotifications([]);
      setUnreadCount(0);
      initialLoadDoneRef.current = false;
      registeredPushTokenRef.current = '';
      return;
    }

    setLoading(true);
    refreshNotifications({ triggerLocalForNew: true }).finally(() => setLoading(false));

    let pushSub = null;
    if (Platform.OS !== 'web' && Notifications?.addNotificationReceivedListener) {
      try {
        pushSub = Notifications.addNotificationReceivedListener((notification) => {
          const nid = notification?.request?.content?.data?.notificationId;
          if (nid) pushReceivedIdsRef.current.add(String(nid));
          refreshNotifications({ triggerLocalForNew: false });
        });
      } catch (_) {}
    }

    const socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
    const uid = partnerUser?._id || partnerUser?.id;
    const vid = partnerUser?.vendorId || partnerUser?.vendor?._id || partnerUser?.vendor || null;
    const joinRooms = () => {
      if (uid) socket.emit('join_user', String(uid));
      if (vid && partnerRole === 'vendor') socket.emit('join_vendor', String(vid));
    };
    socket.on('connect', joinRooms);
    joinRooms();

    socket.on('new_notification', async (payload) => {
      if (payload?.recipientRole && payload.recipientRole !== partnerRole) return;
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
  }, [isLoggedIn, partnerRole, partnerUser?._id, partnerUser?.id, partnerUser?.vendorId, refreshNotifications, showStatusBarAlert, syncPushTokenToBackend]);

  return (
    <PartnerNotificationContext.Provider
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
    </PartnerNotificationContext.Provider>
  );
}

export function usePartnerNotifications() {
  const ctx = useContext(PartnerNotificationContext);
  if (!ctx) throw new Error('usePartnerNotifications must be within PartnerNotificationProvider');
  return ctx;
}
