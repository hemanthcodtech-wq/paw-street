import { useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import api from '../services/api';

function resolveSocketOrigin() {
  const base = api.getBaseUrl();
  if (/^https?:\/\//i.test(base)) {
    return base.replace(/\/api\/?$/, '');
  }
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return '';
}

export default function useRealtimeNotifications({
  role = 'customer',
  token = '',
  userId = '',
  vendorId = '',
  enabled = true,
}) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveToast, setLiveToast] = useState(null);

  const seenIdsRef = useRef(new Set());
  const initialLoadedRef = useRef(false);
  const toastTimerRef = useRef(null);

  const apiBase = api.getBaseUrl();

  const triggerToast = useCallback((notif) => {
    if (!notif?.title) return;
    setLiveToast({
      id: notif._id || notif.id || String(Date.now()),
      title: notif.title,
      body: notif.body || '',
    });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setLiveToast(null);
    }, 5500);
  }, []);

  const dismissLiveToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setLiveToast(null);
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!enabled || !token) {
      setNotifications([]);
      setUnreadCount(0);
      initialLoadedRef.current = false;
      return;
    }
    try {
      const res = await fetch(`${apiBase}/notifications?role=${encodeURIComponent(role)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.notifications)) {
        const list = data.notifications;
        setNotifications(list);
        setUnreadCount(Number(data.unreadCount ?? list.filter((n) => !n.read).length));

        if (!initialLoadedRef.current) {
          initialLoadedRef.current = true;
          list.forEach((n) => {
            const nid = String(n._id || n.id || '');
            if (nid) seenIdsRef.current.add(nid);
          });
        } else {
          for (const n of list) {
            const nid = String(n._id || n.id || '');
            if (nid && !seenIdsRef.current.has(nid)) {
              seenIdsRef.current.add(nid);
              if (!n.read) {
                triggerToast(n);
                break;
              }
            }
          }
        }
      }
    } catch {
      // ignore transient network errors
    }
  }, [apiBase, enabled, role, token, triggerToast]);

  useEffect(() => {
    fetchNotifications();
    if (!enabled || !token) return undefined;

    const timer = setInterval(fetchNotifications, 15000);
    const onFocus = () => fetchNotifications();
    const onVis = () => {
      if (document.visibilityState === 'visible') fetchNotifications();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVis);

    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [enabled, token, fetchNotifications]);

  // Live Socket.IO subscription for instant notifications
  useEffect(() => {
    if (!enabled || !token) return undefined;
    const origin = resolveSocketOrigin();
    if (!origin) return undefined;

    let socket = null;
    try {
      socket = io(origin, {
        transports: ['websocket', 'polling'],
        reconnection: true,
      });

      socket.on('connect', () => {
        if (userId) socket.emit('join_user', String(userId));
        if (role === 'vendor' && vendorId) socket.emit('join_vendor', String(vendorId));
      });

      socket.on('new_notification', (payload) => {
        if (!payload) return;
        const pRole = String(payload.recipientRole || '').toLowerCase();
        if (pRole && pRole !== role) return;

        const nid = String(payload._id || payload.id || '');
        if (nid && seenIdsRef.current.has(nid)) return;
        if (nid) seenIdsRef.current.add(nid);

        setNotifications((prev) => [payload, ...prev]);
        setUnreadCount((prev) => prev + 1);
        triggerToast(payload);
      });
    } catch {
      // fallback to polling
    }

    return () => {
      if (socket) socket.disconnect();
    };
  }, [enabled, token, role, userId, vendorId, triggerToast]);

  const markAllRead = useCallback(async () => {
    if (!token) return;
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    fetch(`${apiBase}/notifications/read-all?role=${encodeURIComponent(role)}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }, [apiBase, role, token]);

  const deleteOne = useCallback(
    async (id) => {
      setNotifications((prev) => prev.filter((n) => (n._id || n.id) !== id));
      if (!token || !id) return;
      fetch(`${apiBase}/notifications/${id}?role=${encodeURIComponent(role)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    },
    [apiBase, role, token]
  );

  const clearAll = useCallback(async () => {
    setNotifications([]);
    setUnreadCount(0);
    if (!token) return;
    fetch(`${apiBase}/notifications?role=${encodeURIComponent(role)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }, [apiBase, role, token]);

  return {
    notifications,
    unreadCount,
    liveToast,
    dismissLiveToast,
    refresh: fetchNotifications,
    markAllRead,
    deleteOne,
    clearAll,
  };
}
