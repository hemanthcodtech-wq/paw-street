import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Modal,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';
import { useOrder } from '../context/OrderContext';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';
import { collectRazorpayPayment } from '../utils/razorpayCheckout';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const BASE_HOST = API_URL.replace(/\/api\/?$/, '');
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const CLOCK_NUMBERS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const toStartOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const toLocalIso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const formatDisplayDate = (d) =>
  `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
const toMinutes24 = ({ hour12, minute, period }) => {
  let h = Number(hour12) % 12;
  if (period === 'PM') h += 12;
  return h * 60 + Number(minute);
};
const fromMinutes24 = (totalMins) => {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, totalMins));
  const h24 = Math.floor(clamped / 60);
  const minute = Math.round((clamped % 60) / 5) * 5;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute: minute >= 60 ? 55 : minute, period };
};
const formatTime12 = ({ hour12, minute, period }) =>
  `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;

const resolveLogoUri = (store) => {
  const raw =
    store?.logo ||
    store?.image ||
    store?.storeImage ||
    store?.photos?.logo ||
    store?.photos?.storeFront ||
    store?.photos?.profilePic ||
    store?.photos?.interior ||
    '';
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('/images/')) return '';
  if (trimmed.startsWith('/')) return `${BASE_HOST}${trimmed}`;
  return trimmed;
};

const TIER_OPTIONS = [
  { k: 'small', l: 'Small', full: 'Small Breed' },
  { k: 'medium', l: 'Medium', full: 'Medium Breed' },
  { k: 'large', l: 'Large', full: 'Large Breed' },
  { k: 'extraLarge', l: 'Extra Large', full: 'Extra Large Breed' },
];

const isFlatPricing = (svc) =>
  svc?.pricingType === 'flat' ||
  (Number(svc?.prices?.flat) > 0 && !Number(svc?.prices?.small) && !Number(svc?.prices?.medium));

const getDefaultItemForService = (svc) => {
  if (!svc?.prices) return null;
  if (isFlatPricing(svc) && Number(svc.prices.flat) > 0) {
    return {
      key: `${svc.subServiceId || svc.name}::flat`,
      serviceName: svc.name,
      tierKey: 'flat',
      breedTier: 'Standard',
      price: Number(svc.prices.flat),
    };
  }
  const firstTier = TIER_OPTIONS.find((t) => Number(svc.prices?.[t.k]) > 0);
  if (!firstTier) return null;
  return {
    key: `${svc.subServiceId || svc.name}::${firstTier.k}`,
    serviceName: svc.name,
    tierKey: firstTier.k,
    breedTier: firstTier.full,
    price: Number(svc.prices[firstTier.k]),
  };
};

export default function VendorPetVanDetailScreen({ navigation, route }) {
  const store = route?.params?.store || {};
  const storeLogoUri = resolveLogoUri(store);
  const [logoFailed, setLogoFailed] = useState(false);
  const { selectedLocation, user } = useAuth();
  const { walletBalance = 0, refreshWallet } = useOrder() || {};
  const [useWallet, setUseWallet] = useState(false);
  const services = Array.isArray(store.petVanServices) ? store.petVanServices : [];

  const today = useMemo(() => toStartOfDay(new Date()), []);
  const tomorrow = useMemo(() => {
    const t = toStartOfDay(new Date());
    t.setDate(t.getDate() + 1);
    return t;
  }, []);

  const [selectedItems, setSelectedItems] = useState(() => {
    const first = getDefaultItemForService(services[0]);
    return first ? [first] : [];
  });
  const [selectedDateObj, setSelectedDateObj] = useState(today);
  const [calendarModalVisible, setCalendarModalVisible] = useState(false);
  const [calendarMonthDate, setCalendarMonthDate] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [fromTime, setFromTime] = useState({ hour12: 10, minute: 0, period: 'AM' });
  const [toTime, setToTime] = useState({ hour12: 11, minute: 30, period: 'AM' });
  const [clockTarget, setClockTarget] = useState(null); // null | 'from' | 'to'
  const [clockMode, setClockMode] = useState('hour'); // 'hour' | 'minute'
  const [tempTime, setTempTime] = useState({ hour12: 10, minute: 0, period: 'AM' });
  const [booking, setBooking] = useState(false);

  const selectedIsoDate = useMemo(() => toLocalIso(selectedDateObj), [selectedDateObj]);
  const timeWindowLabel = `${formatTime12(fromTime)} - ${formatTime12(toTime)}`;

  const openClockPicker = (target) => {
    setClockTarget(target);
    setClockMode('hour');
    setTempTime(target === 'from' ? { ...fromTime } : { ...toTime });
  };

  const confirmClockTime = () => {
    if (clockTarget === 'from') {
      setFromTime(tempTime);
      const fMins = toMinutes24(tempTime);
      const tMins = toMinutes24(toTime);
      if (tMins <= fMins) {
        setToTime(fromMinutes24(fMins + 90));
      }
    } else if (clockTarget === 'to') {
      if (toMinutes24(tempTime) <= toMinutes24(fromTime)) {
        Alert.alert('Invalid Time Window', 'End Time must be later than From Time.');
        return;
      }
      setToTime(tempTime);
    }
    setClockTarget(null);
  };

  const calendarDays = useMemo(() => {
    const year = calendarMonthDate.getFullYear();
    const month = calendarMonthDate.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    return cells;
  }, [calendarMonthDate]);

  const isSameDay = (a, b) =>
    a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  const getSvcPrefix = (svc) => `${svc?.subServiceId || svc?.name || ''}::`;

  const toggleServiceTier = (svc, tierObj) => {
    const itemKey = `${getSvcPrefix(svc)}${tierObj.k}`;
    const itemPrice = Number(svc?.prices?.[tierObj.k] || 0);
    if (itemPrice <= 0) return;
    setSelectedItems((prev) => {
      const exists = prev.some((it) => it.key === itemKey);
      if (exists) return prev.filter((it) => it.key !== itemKey);
      return [
        ...prev,
        {
          key: itemKey,
          serviceName: svc.name,
          tierKey: tierObj.k,
          breedTier: tierObj.full,
          price: itemPrice,
        },
      ];
    });
  };

  const toggleWholeService = (svc) => {
    const prefix = getSvcPrefix(svc);
    const hasAny = selectedItems.some((it) => it.key.startsWith(prefix));
    if (hasAny) {
      setSelectedItems((prev) => prev.filter((it) => !it.key.startsWith(prefix)));
      return;
    }
    const def = getDefaultItemForService(svc);
    if (def) {
      setSelectedItems((prev) => [...prev, def]);
    }
  };

  const activePrice = selectedItems.reduce((sum, it) => sum + (Number(it.price) || 0), 0);

  const handleBook = async () => {
    if (booking || selectedItems.length === 0) return;
    if (toMinutes24(toTime) <= toMinutes24(fromTime)) {
      Alert.alert('Invalid Time Window', 'Please choose an End Time later than From Time.');
      return;
    }
    setBooking(true);
    try {
      const token =
        (await AsyncStorage.getItem('paw_user_token')) ||
        (await AsyncStorage.getItem('paw_token')) ||
        (await AsyncStorage.getItem('token'));
      if (!token) {
        Alert.alert('Login Required', 'Please log in to book Mobile Pet Van service.');
        setBooking(false);
        return;
      }

      const displayDateLabel = isSameDay(selectedDateObj, today)
        ? `Today (${formatDisplayDate(selectedDateObj)})`
        : isSameDay(selectedDateObj, tomorrow)
        ? `Tomorrow (${formatDisplayDate(selectedDateObj)})`
        : formatDisplayDate(selectedDateObj);

      const walletUsedAmount = useWallet ? Math.min(Number(walletBalance || 0), activePrice) : 0;
      const remainingPayable = Math.max(0, activePrice - walletUsedAmount);

      const paymentProof =
        remainingPayable > 0
          ? await collectRazorpayPayment({
              amount: remainingPayable,
              description: `Mobile Pet Van - ${store.storeName}`,
              customerName: user?.name || 'Pet Parent',
              customerEmail: user?.email || '',
              customerPhone: user?.phone || '',
            })
          : {};

      const firstItem = selectedItems[0];

      const res = await fetch(`${API_URL}/van-services/book-vendor-van`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          vendorId: store.id || store._id,
          serviceName:
            selectedItems.length > 1
              ? selectedItems.map((it) => `${it.serviceName} (${it.breedTier})`).join(', ')
              : firstItem.serviceName,
          breedTier: selectedItems.length > 1 ? 'Multiple' : firstItem.breedTier,
          price: activePrice,
          walletUsed: walletUsedAmount,
          selectedItems: selectedItems.map((it) => ({
            serviceName: it.serviceName,
            breedTier: it.breedTier,
            price: it.price,
          })),
          scheduledDate: displayDateLabel,
          bookingDate: selectedIsoDate,
          timeSlot: timeWindowLabel,
          address: selectedLocation?.formattedAddress || selectedLocation?.area || selectedLocation?.city || 'Doorstep Location',
          lat: selectedLocation?.lat,
          lng: selectedLocation?.lng,
          paymentMethod: remainingPayable <= 0 ? 'WALLET' : 'RAZORPAY_ONLINE',
          ...paymentProof,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        Alert.alert('Booking Failed', data?.message || 'Could not book service.');
        return;
      }
      refreshWallet?.();

      Alert.alert(
        '🚐 Pet Van Scheduled!',
        `${store.storeName} received your booking for ${displayDateLabel} (${timeWindowLabel}). A Delivery Fleet captain will be assigned in the Pet Van for this exact timing!`,
        [
          {
            text: 'Track Live on Map',
            onPress: () =>
              navigation.navigate('OrderTracking', {
                orderId: data.order?._id,
                order: data.order,
              }),
          },
        ]
      );
    } catch (err) {
      Alert.alert('Error', err.message || 'Network error');
    } finally {
      setBooking(false);
    }
  };

  const categories = [...new Set(services.map((s) => s.category || 'Services'))];

  return (
    <SafeScreen style={styles.container} backgroundColor="#FFFFFF" rawTop edges={['bottom']}>
      <HeaderGradient style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#18242B" />
        </TouchableOpacity>
        {storeLogoUri && !logoFailed ? (
          <View style={styles.headerLogoBox}>
            <Image
              source={{ uri: storeLogoUri }}
              style={styles.headerLogoImg}
              resizeMode="contain"
              onError={() => setLogoFailed(true)}
            />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>{store.storeName}</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            🚐 Mobile Pet Van • {store.distanceText || store.city}
          </Text>
        </View>
      </HeaderGradient>

      <ScrollView contentContainerStyle={styles.body}>
        {services.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No Sub-Services Added Yet</Text>
            <Text style={styles.emptySub}>This store has not enabled any Mobile Pet Van sub-services yet.</Text>
          </View>
        ) : (
          <>
            <View style={styles.multiHintBanner}>
              <Ionicons name="layers-outline" size={15} color="#B45309" />
              <Text style={styles.multiHintText}>
                You can select one or multiple services & breed sizes
              </Text>
            </View>

            {categories.map((cat) => (
              <View key={cat} style={{ marginBottom: 16 }}>
                <Text style={styles.catTitle}>{cat}</Text>
                {services
                  .filter((s) => (s.category || 'Services') === cat)
                  .map((svc, idx) => {
                    const prefix = getSvcPrefix(svc);
                    const svcSelections = selectedItems.filter((it) => it.key.startsWith(prefix));
                    const isSelected = svcSelections.length > 0;
                    const isFlat = isFlatPricing(svc);
                    return (
                      <TouchableOpacity
                        key={`${svc.subServiceId || svc.name}-${idx}`}
                        style={[styles.svcCard, isSelected && styles.svcCardActive]}
                        onPress={() => toggleWholeService(svc)}
                        activeOpacity={0.85}
                      >
                        <View style={styles.svcTop}>
                          <Text style={styles.svcName}>{svc.name}</Text>
                          {isSelected ? (
                            <View style={styles.svcBadgeCheck}>
                              {svcSelections.length > 1 && (
                                <Text style={styles.svcBadgeCount}>{svcSelections.length}</Text>
                              )}
                              <Ionicons name="checkmark-circle" size={20} color="#D97706" />
                            </View>
                          ) : (
                            <Ionicons name="add-circle-outline" size={20} color="#94A3B8" />
                          )}
                        </View>
                        {!!svc.description && <Text style={styles.svcDesc}>{svc.description}</Text>}

                        {isFlat ? (
                          <View style={[styles.flatPill, isSelected && { backgroundColor: '#FDE68A' }]}>
                            <Text style={styles.flatPillText}>Price: ₹{svc.prices.flat}</Text>
                          </View>
                        ) : (
                          <View style={styles.tierGrid}>
                            {TIER_OPTIONS
                              .filter((t) => Number(svc.prices?.[t.k]) > 0)
                              .map((t) => {
                                const tierKey = `${prefix}${t.k}`;
                                const tierActive = selectedItems.some((it) => it.key === tierKey);
                                return (
                                  <TouchableOpacity
                                    key={t.k}
                                    style={[styles.tierChip, tierActive && styles.tierChipActive]}
                                    onPress={() => toggleServiceTier(svc, t)}
                                  >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                      <Text style={[styles.tierLabel, tierActive && { color: '#B45309' }]}>
                                        {t.l}
                                      </Text>
                                      {tierActive && <Ionicons name="checkmark" size={13} color="#B45309" />}
                                    </View>
                                    <Text style={[styles.tierPrice, tierActive && { color: '#0F172A' }]}>
                                      ₹{svc.prices[t.k]}
                                    </Text>
                                  </TouchableOpacity>
                                );
                              })}
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
              </View>
            ))}

            {/* Scheduled Arrival Date & Time Slot Section */}
            <View style={{ marginTop: 4, marginBottom: 20 }}>
              <Text style={styles.catTitle}>Schedule Pet Van Date &amp; Time Slot</Text>

              <TouchableOpacity
                style={styles.pickerFieldCard}
                onPress={() => {
                  setCalendarMonthDate(new Date(selectedDateObj.getFullYear(), selectedDateObj.getMonth(), 1));
                  setCalendarModalVisible(true);
                }}
                activeOpacity={0.82}
              >
                <View style={styles.pickerIconWrap}>
                  <Ionicons name="calendar" size={18} color="#D97706" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pickerFieldLabel}>Preferred Date</Text>
                  <Text style={styles.pickerFieldValue}>
                    {isSameDay(selectedDateObj, today) ? 'Today • ' : isSameDay(selectedDateObj, tomorrow) ? 'Tomorrow • ' : ''}
                    {formatDisplayDate(selectedDateObj)}
                  </Text>
                </View>
                <Ionicons name="chevron-down" size={18} color="#64748B" />
              </TouchableOpacity>

              <Text style={[styles.pickerFieldLabel, { marginTop: 12, marginBottom: 8 }]}>
                Select Arrival Time Window (Clock)
              </Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity
                  style={[styles.pickerFieldCard, { flex: 1 }]}
                  onPress={() => openClockPicker('from')}
                  activeOpacity={0.82}
                >
                  <View style={styles.pickerIconWrap}>
                    <Ionicons name="time-outline" size={18} color="#D97706" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickerFieldLabel}>From Time</Text>
                    <Text style={styles.pickerFieldValue}>{formatTime12(fromTime)}</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.pickerFieldCard, { flex: 1 }]}
                  onPress={() => openClockPicker('to')}
                  activeOpacity={0.82}
                >
                  <View style={styles.pickerIconWrap}>
                    <Ionicons name="time" size={18} color="#D97706" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickerFieldLabel}>End Time</Text>
                    <Text style={styles.pickerFieldValue}>{formatTime12(toTime)}</Text>
                  </View>
                </TouchableOpacity>
              </View>

              <View style={styles.selectedWindowBanner}>
                <Ionicons name="car-sport-outline" size={16} color="#B45309" />
                <Text style={styles.selectedWindowText}>
                  {`${formatDisplayDate(selectedDateObj)} • ${timeWindowLabel} — Vendor assigns a Delivery Fleet rider in the Pet Van for this exact window.`}
                </Text>
              </View>

              {Number(walletBalance) > 0 && activePrice > 0 && (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setUseWallet((v) => !v)}
                  style={{
                    marginTop: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: useWallet ? '#FFFBEB' : '#F8FAFC',
                    borderWidth: 1.5,
                    borderColor: useWallet ? '#F59E0B' : '#E2E8F0',
                    borderRadius: 14,
                    padding: 13,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <Ionicons
                      name={useWallet ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={useWallet ? '#D97706' : '#64748B'}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0F172A' }}>
                        Use Paws Near Wallet
                      </Text>
                      <Text style={{ fontSize: 11.5, color: '#64748B', marginTop: 1 }}>
                        Available Balance: ₹{Number(walletBalance).toFixed(0)}
                      </Text>
                    </View>
                  </View>
                  {useWallet && (
                    <Text style={{ fontSize: 13.5, fontWeight: '900', color: '#059669' }}>
                      -₹{Math.min(Number(walletBalance), activePrice)}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Calendar Date Modal */}
      <Modal
        visible={calendarModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCalendarModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setCalendarModalVisible(false)}
        >
          <TouchableOpacity style={styles.pickerModalCard} activeOpacity={1} onPress={() => {}}>
            <View style={styles.calHeader}>
              <TouchableOpacity
                style={styles.calNavBtn}
                onPress={() =>
                  setCalendarMonthDate(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                  )
                }
              >
                <Ionicons name="chevron-back" size={18} color="#0F172A" />
              </TouchableOpacity>
              <Text style={styles.calMonthTitle}>
                {MONTH_NAMES[calendarMonthDate.getMonth()]} {calendarMonthDate.getFullYear()}
              </Text>
              <TouchableOpacity
                style={styles.calNavBtn}
                onPress={() =>
                  setCalendarMonthDate(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                  )
                }
              >
                <Ionicons name="chevron-forward" size={18} color="#0F172A" />
              </TouchableOpacity>
            </View>

            <View style={styles.calWeekRow}>
              {WEEKDAYS.map((w) => (
                <Text key={w} style={styles.calWeekLabel}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={styles.calGrid}>
              {calendarDays.map((dayObj, i) => {
                if (!dayObj) return <View key={`e-${i}`} style={styles.calDayCell} />;
                const isPast = dayObj.getTime() < today.getTime();
                const isSelected = isSameDay(dayObj, selectedDateObj);
                const isTodayCell = isSameDay(dayObj, today);
                return (
                  <TouchableOpacity
                    key={dayObj.toISOString()}
                    disabled={isPast}
                    style={[
                      styles.calDayCell,
                      isTodayCell && !isSelected && styles.calDayToday,
                      isSelected && styles.calDaySelected,
                    ]}
                    onPress={() => {
                      setSelectedDateObj(dayObj);
                      setCalendarModalVisible(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.calDayText,
                        isPast && styles.calDayDisabledText,
                        isSelected && styles.calDaySelectedText,
                      ]}
                    >
                      {dayObj.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setCalendarModalVisible(false)}
            >
              <Text style={styles.modalCloseBtnText}>Close</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Circular Analog Clock Modal (From Time / End Time) */}
      <Modal
        visible={Boolean(clockTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setClockTarget(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setClockTarget(null)}
        >
          <TouchableOpacity style={styles.pickerModalCard} activeOpacity={1} onPress={() => {}}>
            <Text style={styles.clockTitle}>
              {clockTarget === 'from' ? 'Select From Time' : 'Select End Time'}
            </Text>

            <View style={styles.clockReadoutRow}>
              <TouchableOpacity
                style={[styles.clockDigitBox, clockMode === 'hour' && styles.clockDigitBoxActive]}
                onPress={() => setClockMode('hour')}
              >
                <Text style={[styles.clockDigitText, clockMode === 'hour' && styles.clockDigitTextActive]}>
                  {String(tempTime.hour12).padStart(2, '0')}
                </Text>
              </TouchableOpacity>

              <Text style={styles.clockColon}>:</Text>

              <TouchableOpacity
                style={[styles.clockDigitBox, clockMode === 'minute' && styles.clockDigitBoxActive]}
                onPress={() => setClockMode('minute')}
              >
                <Text style={[styles.clockDigitText, clockMode === 'minute' && styles.clockDigitTextActive]}>
                  {String(tempTime.minute).padStart(2, '0')}
                </Text>
              </TouchableOpacity>

              <View style={styles.ampmCol}>
                {['AM', 'PM'].map((p) => {
                  const active = tempTime.period === p;
                  return (
                    <TouchableOpacity
                      key={p}
                      style={[styles.ampmBtn, active && styles.ampmBtnActive]}
                      onPress={() => setTempTime((prev) => ({ ...prev, period: p }))}
                    >
                      <Text style={[styles.ampmText, active && styles.ampmTextActive]}>{p}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Circular Analog Clock Face */}
            {(() => {
              const dialSize = 236;
              const center = dialSize / 2;
              const radius = 88;
              const activeIndex =
                clockMode === 'hour'
                  ? tempTime.hour12 % 12
                  : Math.round(tempTime.minute / 5) % 12;
              const handAngleDeg = activeIndex * 30 - 90;

              return (
                <View style={[styles.clockFace, { width: dialSize, height: dialSize, borderRadius: center }]}>
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      width: dialSize,
                      height: dialSize,
                      transform: [{ rotate: `${handAngleDeg}deg` }],
                    }}
                  >
                    <View
                      style={{
                        position: 'absolute',
                        left: center,
                        top: center - 1.5,
                        width: radius - 14,
                        height: 3,
                        borderRadius: 2,
                        backgroundColor: '#F59E0B',
                      }}
                    />
                  </View>
                  <View style={styles.clockCenterDot} />

                  {CLOCK_NUMBERS.map((num, idx) => {
                    const angleRad = ((idx * 30 - 90) * Math.PI) / 180;
                    const x = center + radius * Math.cos(angleRad) - 19;
                    const y = center + radius * Math.sin(angleRad) - 19;
                    const val = clockMode === 'hour' ? num : idx * 5;
                    const label = clockMode === 'hour' ? String(num) : String(idx * 5).padStart(2, '0');
                    const isSelected =
                      clockMode === 'hour' ? tempTime.hour12 === val : tempTime.minute === val;

                    return (
                      <TouchableOpacity
                        key={`${clockMode}-${idx}`}
                        style={[
                          styles.clockNumBtn,
                          { left: x, top: y },
                          isSelected && styles.clockNumBtnActive,
                        ]}
                        onPress={() => {
                          if (clockMode === 'hour') {
                            setTempTime((prev) => ({ ...prev, hour12: val }));
                            setClockMode('minute');
                          } else {
                            setTempTime((prev) => ({ ...prev, minute: val }));
                          }
                        }}
                      >
                        <Text style={[styles.clockNumText, isSelected && styles.clockNumTextActive]}>
                          {label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              );
            })()}

            <Text style={styles.clockHint}>
              {clockMode === 'hour' ? 'Tap an hour on the clock' : 'Tap minutes (5-min steps)'}
            </Text>

            <View style={styles.clockFooterRow}>
              <TouchableOpacity
                style={styles.clockCancelBtn}
                onPress={() => setClockTarget(null)}
              >
                <Text style={styles.clockCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.clockConfirmBtn}
                onPress={confirmClockTime}
              >
                <Text style={styles.clockConfirmText}>Set Time</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {selectedItems.length > 0 && (
        <View style={styles.footer}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={styles.footerLabel} numberOfLines={1}>
              {selectedItems.length === 1
                ? `${selectedItems[0].serviceName} (${selectedItems[0].breedTier})`
                : `${selectedItems.length} Services Selected`}
            </Text>
            <Text style={styles.footerPrice}>
              ₹{Math.max(0, activePrice - (useWallet ? Math.min(Number(walletBalance || 0), activePrice) : 0))}
              {useWallet && Number(walletBalance) > 0 ? `  (Wallet -₹${Math.min(Number(walletBalance), activePrice)})` : ''}
            </Text>
          </View>
          <TouchableOpacity style={styles.bookBtn} onPress={handleBook} disabled={booking}>
            {booking ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.bookBtnText}>Book & Track Live →</Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLogoBox: {
    width: 46,
    height: 46,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLogoImg: { width: '100%', height: '100%' },
  multiHintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  multiHintText: { fontSize: 12, fontWeight: '700', color: '#92400E', flex: 1 },
  svcBadgeCheck: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  svcBadgeCount: {
    fontSize: 11,
    fontWeight: '900',
    color: '#92400E',
    backgroundColor: '#FDE68A',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
  },
  headerTitle: { fontSize: 16.5, fontWeight: '900', color: '#18242B' },
  headerSub: { fontSize: 12, color: '#1F2937', fontWeight: '600', marginTop: 1 },
  body: { padding: 16, paddingBottom: 110 },
  emptyBox: { alignItems: 'center', paddingVertical: 48 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  emptySub: { fontSize: 13, color: '#64748B', marginTop: 4, textAlign: 'center' },
  catTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A', marginBottom: 10 },
  svcCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  svcCardActive: { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  svcTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  svcName: { fontSize: 14.5, fontWeight: '800', color: '#0F172A', flex: 1 },
  svcDesc: { fontSize: 12, color: '#64748B', marginTop: 3, lineHeight: 17 },
  flatPill: { alignSelf: 'flex-start', marginTop: 8, backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  flatPillText: { fontSize: 12.5, fontWeight: '800', color: '#B45309' },
  tierGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  tierChip: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    minWidth: '46%',
  },
  tierChipActive: { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' },
  tierLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  tierPrice: { fontSize: 13.5, fontWeight: '900', color: '#0F172A', marginTop: 1 },
  slotChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  slotChipActive: { backgroundColor: '#F59E0B', borderColor: '#F59E0B' },
  slotText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  pickerFieldCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  pickerIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerFieldLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  pickerFieldValue: { fontSize: 13.5, fontWeight: '800', color: '#0F172A', marginTop: 1 },
  selectedWindowBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  selectedWindowText: { fontSize: 12.5, fontWeight: '800', color: '#92400E', flex: 1 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  pickerModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calNavBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calMonthTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
  calWeekRow: { flexDirection: 'row', marginBottom: 6 },
  calWeekLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
  },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calDayCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    marginVertical: 2,
  },
  calDayToday: { borderWidth: 1.5, borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  calDaySelected: { backgroundColor: '#F59E0B' },
  calDayText: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  calDayDisabledText: { color: '#CBD5E1' },
  calDaySelectedText: { color: '#FFFFFF', fontWeight: '900' },
  modalCloseBtn: {
    marginTop: 12,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  modalCloseBtnText: { fontSize: 13.5, fontWeight: '800', color: '#334155' },
  clockTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A', textAlign: 'center', marginBottom: 12 },
  clockReadoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 14,
  },
  clockDigitBox: {
    width: 66,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockDigitBoxActive: { backgroundColor: '#FEF3C7', borderWidth: 1.5, borderColor: '#F59E0B' },
  clockDigitText: { fontSize: 26, fontWeight: '900', color: '#334155' },
  clockDigitTextActive: { color: '#B45309' },
  clockColon: { fontSize: 26, fontWeight: '900', color: '#64748B' },
  ampmCol: { gap: 4, marginLeft: 4 },
  ampmBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  ampmBtnActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  ampmText: { fontSize: 11, fontWeight: '800', color: '#475569' },
  ampmTextActive: { color: '#FFFFFF' },
  clockFace: {
    alignSelf: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    position: 'relative',
  },
  clockCenterDot: {
    position: 'absolute',
    left: 114,
    top: 114,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#D97706',
  },
  clockNumBtn: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockNumBtnActive: { backgroundColor: '#F59E0B' },
  clockNumText: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  clockNumTextActive: { color: '#FFFFFF', fontWeight: '900' },
  clockHint: { fontSize: 11.5, fontWeight: '700', color: '#64748B', textAlign: 'center', marginTop: 10 },
  clockFooterRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  clockCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  clockCancelText: { fontSize: 13.5, fontWeight: '800', color: '#334155' },
  clockConfirmBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
  },
  clockConfirmText: { fontSize: 13.5, fontWeight: '900', color: '#FFFFFF' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  footerLabel: { fontSize: 12, color: '#64748B', fontWeight: '700' },
  footerPrice: { fontSize: 20, fontWeight: '900', color: '#0F172A' },
  bookBtn: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 14,
  },
  bookBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
});
