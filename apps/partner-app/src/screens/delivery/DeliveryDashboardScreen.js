import React, { useState, useEffect, useCallback, useRef } from 'react';
import { CommonActions } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Image,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePartnerAuth } from '../../context/PartnerAuthContext';
import { useDelivery } from '../../context/DeliveryContext';
import { usePartnerNotifications } from '../../context/PartnerNotificationContext';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';
import BackgroundGpsDisclosureModal from '../../components/BackgroundGpsDisclosureModal';
import {
  startBackgroundLocationTracking,
  stopBackgroundLocationTracking,
  hasLocationPermissionsGranted,
  requestBackgroundLocationPermissions,
} from '../../services/backgroundLocationService';

const API_URL = 'https://pawsnear.com/api';

let Notifications = null;
try {
  Notifications = require('expo-notifications');
} catch (_) {}

export default function DeliveryDashboardScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { partnerUser, partnerToken, updatePartnerProfile, logoutPartner } = usePartnerAuth();
  const { selectOrderForDelivery, acceptOrder, refreshDeliveryOrders } = useDelivery();
  const { unreadCount, refreshNotifications } = usePartnerNotifications();

  const [activeView, setActiveView] = useState('orders'); // 'orders' | 'profile'
  const [orderFilter, setOrderFilter] = useState('assigned'); // 'assigned' | 'delivered'
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [acceptingId, setAcceptingId] = useState(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [gpsDisclosureVisible, setGpsDisclosureVisible] = useState(false);
  const [requestingGps, setRequestingGps] = useState(false);
  const gpsPromptedRef = useRef(false);
  const activeOrderIdsRef = useRef([]);
  const seenOrderIds = useRef(new Set());

  const triggerStatusBarNotification = async (order) => {
    if (!Notifications?.scheduleNotificationAsync) return;
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'New Order Assigned! 🐾',
          body: `Order #${String(order._id || order.id).slice(-6)} is ready for pickup.`,
          sound: true,
        },
        trigger: null,
      });
    } catch (_) {}
  };

  const fetchOrders = useCallback(async () => {
    let tok = partnerToken;
    if (!tok) {
      for (const k of ['paw_partner_token', 'partnerToken', 'token']) {
        tok = await AsyncStorage.getItem(k);
        if (tok) break;
      }
    }
    if (!tok) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`${API_URL}/delivery/my-orders`, {
        headers: { Authorization: `Bearer ${tok}` },
      });
      const data = await res.json();
      const rawList = Array.isArray(data?.orders) ? data.orders : Array.isArray(data) ? data : [];
      const assignmentsList = Array.isArray(data?.assignments) ? data.assignments : [];
      const assignMap = {};
      assignmentsList.forEach((a) => {
        assignMap[String(a._dbOrderId || a.orderId)] = a;
      });
      const merged = rawList.map((o) => ({
        ...o,
        _assignment: assignMap[String(o._id || o.orderId)] || null,
      }));
      setOrders(merged);

      // Start background GPS automatically if rider has active in-transit orders
      const activeIds = merged
        .filter((o) => ['assigned_rider', 'accepted', 'picked_up', 'out_for_delivery', 'arrived'].includes(String(o.status || '').toLowerCase()))
        .map((o) => String(o._id || o.orderId));
      activeOrderIdsRef.current = activeIds;
      if (activeIds.length > 0) {
        const perm = await hasLocationPermissionsGranted();
        if (perm.allGranted) {
          startBackgroundLocationTracking(activeIds).catch(() => {});
        } else if (!gpsPromptedRef.current) {
          gpsPromptedRef.current = true;
          setGpsDisclosureVisible(true);
        }
      } else {
        stopBackgroundLocationTracking().catch(() => {});
      }
      refreshNotifications({ triggerLocalForNew: true });
    } catch (_) {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [partnerToken, refreshNotifications]);

  useEffect(() => {
    fetchOrders();
    const timer = setInterval(fetchOrders, 20000);
    return () => clearInterval(timer);
  }, [fetchOrders]);

  useEffect(() => {
    hasLocationPermissionsGranted().then((perm) => {
      if (!perm.allGranted && !gpsPromptedRef.current) {
        gpsPromptedRef.current = true;
        setGpsDisclosureVisible(true);
      }
    }).catch(() => {});
  }, []);

  const handleAllowBackgroundGps = async () => {
    setRequestingGps(true);
    try {
      await requestBackgroundLocationPermissions();
      if (activeOrderIdsRef.current.length > 0) {
        await startBackgroundLocationTracking(activeOrderIdsRef.current).catch(() => {});
      }
    } finally {
      setRequestingGps(false);
      setGpsDisclosureVisible(false);
    }
  };

  const handlePickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload your profile photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true,
    });
    if (result.canceled || !result.assets?.[0]?.base64) return;

    setUploadingAvatar(true);
    try {
      const dataUri = `data:image/jpeg;base64,${result.assets[0].base64}`;
      await updatePartnerProfile({ avatar: dataUri });
      Alert.alert('Updated', 'Profile photo saved!');
    } catch (e) {
      Alert.alert('Error', e.message || 'Could not save photo.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleLogout = () => {
    setSidebarOpen(false);
    Alert.alert('Sign Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          try {
            await logoutPartner();
          } finally {
            navigation.dispatch(
              CommonActions.reset({
                index: 0,
                routes: [{ name: 'PartnerWelcome' }],
              })
            );
          }
        },
      },
    ]);
  };

  const filteredOrders = orders.filter((o) => {
    const isDelivered = String(o.status || '').toLowerCase() === 'delivered';
    return orderFilter === 'delivered' ? isDelivered : !isDelivered;
  });

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      {/* Clean Top Header (No Hamburger / No Sidebar) */}
      <HeaderGradient style={styles.header}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Assigned Deliveries
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
            <Ionicons name="storefront-outline" size={13} color={colors.headerText} />
            <Text style={styles.headerSub} numberOfLines={1}>
              {partnerUser?.storeName || 'Assigned Vendor Store'}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity
            style={[styles.iconBtn, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}
            onPress={handleLogout}
          >
            <Ionicons name="log-out-outline" size={20} color="#DC2626" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => navigation.navigate('PartnerNotifications')}
          >
            <Ionicons name="notifications-outline" size={21} color="#18242B" />
            {unreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </HeaderGradient>

      {activeView === 'profile' ? (
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: Math.max(insets.bottom + 90, 110) }]}>
          <View style={styles.profileCard}>
            <TouchableOpacity onPress={handlePickAvatar} style={styles.avatarWrap} disabled={uploadingAvatar}>
              {partnerUser?.avatar ? (
                <Image source={{ uri: partnerUser.avatar }} style={styles.avatarImg} />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Ionicons name="person" size={36} color={colors.delivery} />
                </View>
              )}
              <View style={styles.camBadge}>
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Ionicons name="camera" size={14} color="#FFF" />
                )}
              </View>
            </TouchableOpacity>
            <Text style={styles.profileName}>{partnerUser?.name || 'Delivery Captain'}</Text>
            <Text style={styles.profileMeta}>{partnerUser?.email}</Text>
            <Text style={styles.profileMeta}>{partnerUser?.phone}</Text>
          </View>

          <View style={styles.storeCard}>
            <Text style={styles.sectionLabel}>Assigned Vendor Store</Text>
            <Text style={styles.storeName}>{partnerUser?.storeName || 'Partner Store'}</Text>
            {!!partnerUser?.address && <Text style={styles.storeAddr}>{partnerUser.address}</Text>}
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.body, { paddingBottom: Math.max(insets.bottom + 90, 110) }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchOrders(); }} />}
        >
          {/* Assigned / Delivered Filter */}
          <View style={styles.filterRow}>
            <TouchableOpacity
              style={[styles.filterPill, orderFilter === 'assigned' && styles.filterPillActive]}
              onPress={() => setOrderFilter('assigned')}
            >
              <Text style={[styles.filterText, orderFilter === 'assigned' && styles.filterTextActive]}>
                Assigned Orders
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.filterPill, orderFilter === 'delivered' && styles.filterPillActive]}
              onPress={() => setOrderFilter('delivered')}
            >
              <Text style={[styles.filterText, orderFilter === 'delivered' && styles.filterTextActive]}>
                Delivered Orders
              </Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={colors.delivery} style={{ marginTop: 40 }} />
          ) : filteredOrders.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="cube-outline" size={44} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>
                {orderFilter === 'delivered' ? 'No Delivered Orders Yet' : 'No Assigned Orders'}
              </Text>
              <Text style={styles.emptySub}>Pull down to refresh for new assignments.</Text>
            </View>
          ) : (
            filteredOrders.map((order) => {
              const oid = String(order._id || order.id);
              const isDelivered = String(order.status || '').toLowerCase() === 'delivered';
              const addrText =
                order.shippingAddress?.street
                  ? `${order.shippingAddress.street}, ${order.shippingAddress.city || ''}`
                  : order.shippingAddress?.fullAddress || order.shippingAddress?.area || 'Customer Address';
              const displayTotal = order.pricing?.total ?? order.totalAmount ?? 0;
              const isVanJob = Boolean(
                order?._assignment?.isVanService ||
                  /^VAN-/i.test(String(order.orderId || '')) ||
                  /pet van/i.test(String(order.appointment?.serviceCategory || ''))
              );
              const scheduledSlotText =
                order?._assignment?.scheduledSlot || order.appointment?.scheduledSlot || '';
              return (
                <View key={oid} style={styles.orderCard}>
                  <View style={styles.orderTop}>
                    <Text style={styles.orderId}>{order.orderId || `Order #${oid.slice(-6)}`}</Text>
                    <View style={styles.statusChip}>
                      <Text style={styles.statusChipText}>
                        {isVanJob && isDelivered
                          ? 'COMPLETED SERVICE'
                          : String(order.status || 'Assigned').replace(/_/g, ' ').toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  {(isVanJob || !!scheduledSlotText) && (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: '#FEF3C7',
                        borderWidth: 1,
                        borderColor: '#FDE68A',
                        borderRadius: 8,
                        paddingHorizontal: 9,
                        paddingVertical: 5,
                        marginBottom: 6,
                      }}
                    >
                      <Ionicons name={isVanJob ? 'car-sport' : 'time-outline'} size={14} color="#B45309" />
                      <Text style={{ flex: 1, fontSize: 11.5, fontWeight: '800', color: '#78350F' }}>
                        {isVanJob ? '🚐 Pet Van' : 'Scheduled'}
                        {scheduledSlotText ? ` • ${scheduledSlotText}` : ''}
                      </Text>
                    </View>
                  )}
                  {!!order.customerName && (
                    <Text style={[styles.orderTotal, { marginBottom: 4 }]}>{order.customerName} • {order.customerPhone || ''}</Text>
                  )}
                  <Text style={styles.orderAddr} numberOfLines={2}>
                    {addrText}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                    <Text style={styles.orderTotal}>Total: ₹{displayTotal}</Text>
                    <View
                      style={{
                        backgroundColor: order.payment?.method === 'COD' ? '#FEF3C7' : '#DCFCE7',
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: order.payment?.method === 'COD' ? '#F59E0B' : '#22C55E',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '800',
                          color: order.payment?.method === 'COD' ? '#B45309' : '#15803D',
                        }}
                      >
                        {order.payment?.method === 'COD'
                          ? `Cash on Delivery (Collect ₹${displayTotal})`
                          : 'Online Paid'}
                      </Text>
                    </View>
                  </View>
                  {!isDelivered && (
                    <TouchableOpacity
                      style={{
                        backgroundColor: colors.delivery,
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        borderRadius: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        marginTop: 10,
                        opacity: acceptingId === oid ? 0.7 : 1,
                      }}
                      disabled={acceptingId === oid}
                      onPress={async () => {
                        const raw = String(order.rawStatus || order.dbStatus || order.status || '').toLowerCase();
                        setAcceptingId(oid);
                        try {
                          if (raw === 'assigned_rider' || raw === 'placed') {
                            await acceptOrder(order._assignment || order);
                            await fetchOrders();
                          } else {
                            selectOrderForDelivery(order._assignment || order);
                          }
                          refreshDeliveryOrders?.();
                          navigation.navigate('ActiveDelivery');
                        } catch (e) {
                          Alert.alert('Accept Error', e?.message || 'Could not accept this order. Please try again.');
                        } finally {
                          setAcceptingId(null);
                        }
                      }}
                    >
                      <Ionicons name="navigate" size={14} color="#FFF" />
                      <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '800' }}>
                        {acceptingId === oid
                          ? 'Accepting...'
                          : ['assigned_rider', 'placed'].includes(String(order.rawStatus || order.dbStatus || order.status || '').toLowerCase())
                            ? 'Accept Order'
                            : 'Track & Deliver'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Sidebar removed — bottom navigation handles Assigned Deliveries, Delivered Orders & Profile */}
      <BackgroundGpsDisclosureModal
        visible={gpsDisclosureVisible}
        requesting={requestingGps}
        onAllow={handleAllowBackgroundGps}
        onCancel={() => setGpsDisclosureVisible(false)}
      />
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '900', color: colors.headerText },
  headerSub: { fontSize: 12, fontWeight: '600', color: '#1F2937' },
  badge: { position: 'absolute', top: 4, right: 4, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: '#DC2626', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  badgeText: { color: '#FFF', fontSize: 10, fontWeight: '800' },
  body: { padding: 16 },
  filterRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  filterPill: { flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.surfaceBorder, alignItems: 'center' },
  filterPillActive: { backgroundColor: '#18242B', borderColor: '#18242B' },
  filterText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  filterTextActive: { color: colors.primary },
  emptyCard: { backgroundColor: colors.surface, borderRadius: 18, padding: 28, alignItems: 'center', borderWidth: 1, borderColor: colors.surfaceBorder },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: colors.textPrimary, marginTop: 10 },
  emptySub: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginTop: 4 },
  orderCard: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: colors.surfaceBorder },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  orderId: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  statusChip: { backgroundColor: '#FFF9E6', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusChipText: { fontSize: 11, fontWeight: '800', color: '#B45309' },
  orderAddr: { fontSize: 13, color: colors.textSecondary, marginBottom: 6 },
  orderTotal: { fontSize: 13, fontWeight: '800', color: colors.textPrimary },
  profileCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 20, alignItems: 'center', borderWidth: 1, borderColor: colors.surfaceBorder, marginBottom: 14 },
  avatarWrap: { position: 'relative', marginBottom: 12 },
  avatarImg: { width: 88, height: 88, borderRadius: 44 },
  avatarPlaceholder: { width: 88, height: 88, borderRadius: 44, backgroundColor: '#FFF9E6', justifyContent: 'center', alignItems: 'center' },
  camBadge: { position: 'absolute', bottom: 0, right: 0, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.delivery, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#FFF' },
  profileName: { fontSize: 18, fontWeight: '900', color: colors.textPrimary },
  profileMeta: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  storeCard: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.surfaceBorder },
  sectionLabel: { fontSize: 12, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', marginBottom: 4 },
  storeName: { fontSize: 16, fontWeight: '800', color: colors.textPrimary },
  storeAddr: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  sidebarOverlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(15,23,42,0.45)' },
  sidebar: { width: '74%', maxWidth: 300, backgroundColor: colors.surface, paddingHorizontal: 18 },
  sidebarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.surfaceBorder },
  sidebarBrand: { fontSize: 18, fontWeight: '900', color: colors.delivery },
  sidebarItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 12, borderRadius: 12, paddingHorizontal: 8 },
  sidebarItemText: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  logoutItem: { borderTopWidth: 1, borderTopColor: colors.surfaceBorder, marginTop: 12, paddingTop: 16 },
  notifOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.45)' },
  notifSheet: { backgroundColor: colors.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20 },
  notifHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  notifTitle: { fontSize: 18, fontWeight: '900', color: colors.textPrimary },
  notifRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.surfaceBorder },
  notifRowTitle: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
  notifRowBody: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  notifTime: { fontSize: 11, color: colors.textMuted },
});
