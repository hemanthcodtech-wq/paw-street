import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Alert,
  Linking,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useOrder } from '../context/OrderContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';
import { collectRazorpayPayment } from '../utils/razorpayCheckout';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const SLOTS = ['09:00 AM - 10:30 AM', '11:00 AM - 12:30 PM', '02:00 PM - 03:30 PM', '04:30 PM - 06:00 PM'];

const toLocalIso = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const buildDateOptions = () => {
  const out = [];
  const base = new Date();
  for (let i = 0; i < 5; i++) {
    const dt = new Date(base);
    dt.setDate(base.getDate() + i);
    const shortDay = dt.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
    out.push({
      label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : shortDay,
      iso: toLocalIso(dt),
    });
  }
  return out;
};

const normalizeSlotKey = (s) =>
  String(s || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*(?:to|→|–|-)\s*/gi, ' - ')
    .toLowerCase();

const parseTimeTokenToMinutes = (token) => {
  const m = String(token || '').trim().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)?$/i);
  if (!m) return null;
  let hh = parseInt(m[1], 10);
  const mm = parseInt(m[2] || '0', 10);
  const mer = (m[3] || '').toUpperCase();
  if (mer === 'PM' && hh < 12) hh += 12;
  if (mer === 'AM' && hh === 12) hh = 0;
  return hh * 60 + mm;
};

const isSlotPassedForToday = (slotStr, now = new Date()) => {
  const parts = String(slotStr || '').split(/\s*(?:-|–|→|\bto\b)\s*/i);
  const startMin = parseTimeTokenToMinutes(parts[0]);
  const rawEndMin = parts.length > 1 ? parseTimeTokenToMinutes(parts[1]) : null;
  if (startMin === null && rawEndMin === null) return false;
  const endMin = rawEndMin !== null ? (rawEndMin === 0 && startMin > 0 ? 1440 : rawEndMin) : startMin;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return nowMin >= endMin;
};

export default function ServiceDetailScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { walletBalance = 0, refreshWallet } = useOrder() || {};
  const [useWallet, setUseWallet] = useState(false);
  const initialService = route?.params?.service || {};
  const [service, setService] = useState(initialService);

  useEffect(() => {
    const svcId = String(initialService.id || initialService._id || '');
    if (!/^[a-f\d]{24}$/i.test(svcId)) return;
    fetch(`${API_URL}/products/${svcId}`, { headers: { 'Cache-Control': 'no-cache' } })
      .then((r) => r.json())
      .then((d) => {
        const fresh = d?.product;
        if (!d?.success || !fresh) return;
        setService((prev) => ({
          ...prev,
          ...fresh,
          id: String(fresh._id || fresh.id || prev.id || ''),
          title: fresh.title || fresh.name || prev.title,
          variants: Array.isArray(fresh.variants) ? fresh.variants : (prev.variants || []),
          availableSlots: Array.isArray(fresh.availableSlots) ? fresh.availableSlots : (prev.availableSlots || []),
          deliveryChannel: fresh.deliveryChannel || prev.deliveryChannel || 'clinic',
          visitingFee: fresh.visitingFee !== undefined ? Number(fresh.visitingFee) : Number(prev.visitingFee || 0),
          isPaused: Boolean(fresh.isPaused),
          isAcceptingBookings: fresh.isAcceptingBookings !== undefined ? Boolean(fresh.isAcceptingBookings) : !fresh.isPaused,
        }));
      })
      .catch(() => {});
  }, [initialService.id, initialService._id]);

  const isVetService = /vet|clinic|vaccin/i.test(String(service.category || service.title || ''));
  const isBoardingService = /board|hostel|daycare/i.test(String(service.category || service.title || ''));
  const isGroomingService = /groom|spa/i.test(String(service.category || service.title || ''));
  const dateOptions = useMemo(() => buildDateOptions(), []);

  const vetSlotsList = useMemo(() => {
    if (Array.isArray(service.availableSlots) && service.availableSlots.length > 0) {
      return service.availableSlots.map((s) =>
        s.fromTime && s.toTime ? `${s.fromTime} - ${s.toTime}` : (s.label || '')
      ).filter(Boolean);
    }
    return SLOTS;
  }, [service.availableSlots]);

  const [selectedDateObj, setSelectedDateObj] = useState(dateOptions[0]);
  const selectedDate = selectedDateObj.label;
  const [bookedSlots, setBookedSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const isTodaySelected = selectedDateObj?.iso === dateOptions[0]?.iso;

  const upcomingSlots = useMemo(() => {
    if (!isTodaySelected) return vetSlotsList;
    const now = new Date();
    return vetSlotsList.filter((s) => !isSlotPassedForToday(s, now));
  }, [vetSlotsList, isTodaySelected]);

  const availableSlots = useMemo(() => {
    const bookedNorms = new Set(bookedSlots.map(normalizeSlotKey));
    return upcomingSlots.filter((s) => !bookedNorms.has(normalizeSlotKey(s)));
  }, [upcomingSlots, bookedSlots]);

  const [selectedSlot, setSelectedSlot] = useState(vetSlotsList[0] || SLOTS[0]);
  const effectiveSelectedSlot = availableSlots.includes(selectedSlot) ? selectedSlot : (availableSlots[0] || '');

  const [chosenChannel, setChosenChannel] = useState(() =>
    service.deliveryChannel === 'clinic' ? 'clinic' : 'home'
  );
  const [submitting, setSubmitting] = useState(false);

  const loadBookedSlots = useCallback(async (isoDate) => {
    if (isBoardingService || !service.vendorId) {
      setBookedSlots([]);
      return;
    }
    setLoadingSlots(true);
    try {
      const res = await fetch(
        `${API_URL}/orders/booked-slots?vendorId=${encodeURIComponent(String(service.vendorId))}&date=${encodeURIComponent(isoDate)}&t=${Date.now()}`,
        { cache: 'no-store' }
      );
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.bookedSlots)) {
        setBookedSlots(data.bookedSlots);
      } else {
        setBookedSlots([]);
      }
    } catch (_) {
      setBookedSlots([]);
    } finally {
      setLoadingSlots(false);
    }
  }, [isBoardingService, service.vendorId]);

  useEffect(() => {
    loadBookedSlots(selectedDateObj.iso);
  }, [selectedDateObj.iso, loadBookedSlots]);

  useEffect(() => {
    const unsub = navigation?.addListener?.('focus', () => {
      loadBookedSlots(selectedDateObj.iso);
    });
    return unsub;
  }, [navigation, selectedDateObj.iso, loadBookedSlots]);

  // Boarding State
  const boardingPricing = service.boardingConfig?.pricing || {};
  const hasAcRates =
    Number(boardingPricing?.ac?.hour) > 0 ||
    Number(boardingPricing?.ac?.day) > 0 ||
    Number(boardingPricing?.ac?.month) > 0;
  const hasNonAcRates =
    Number(boardingPricing?.nonAc?.hour) > 0 ||
    Number(boardingPricing?.nonAc?.day) > 0 ||
    Number(boardingPricing?.nonAc?.month) > 0;
  const getRoomSlotStats = useCallback((rt) => {
    const bCfg = service.boardingConfig || {};
    const rtKey = rt === 'AC' ? 'ac' : 'nonAc';
    const rawSlots = Array.isArray(bCfg.slots)
      ? bCfg.slots.filter((s) => (rt === 'AC' ? s.roomType === 'AC' : s.roomType !== 'AC'))
      : [];
    const capVal = bCfg.capacity?.[rtKey];
    const occVal = bCfg.occupied?.[rtKey];
    const hasCapField = bCfg.capacity && (Number(bCfg.capacity.nonAc) > 0 || Number(bCfg.capacity.ac) > 0);
    const total = hasCapField ? Math.max(0, Math.floor(Number(capVal) || 0)) : rawSlots.length;
    const occupied = hasCapField
      ? Math.max(0, Math.floor(Number(occVal) || 0))
      : rawSlots.filter((s) => s.isOccupied).length;
    const available = Math.max(0, total - occupied);
    return {
      total,
      occupied,
      available,
      isFilled: total > 0 && available <= 0,
      hasCapField,
      rawSlots,
    };
  }, [service.boardingConfig]);

  const nonAcStats = useMemo(() => getRoomSlotStats('Non-AC'), [getRoomSlotStats]);
  const acStats = useMemo(() => getRoomSlotStats('AC'), [getRoomSlotStats]);
  const hasAnyBoardingCap = nonAcStats.total + acStats.total > 0;
  const activeStats = roomType === 'AC' ? acStats : nonAcStats;
  const boardingSlots = activeStats.rawSlots;
  const isSelectedRoomFilled = isBoardingService && hasAnyBoardingCap && activeStats.available <= 0;

  const [roomType, setRoomType] = useState(() => {
    const bCfg = service.boardingConfig || {};
    const nCap = Number(bCfg.capacity?.nonAc || 0);
    const aCap = Number(bCfg.capacity?.ac || 0);
    if (nCap > 0) return 'Non-AC';
    if (aCap > 0) return 'AC';
    return !hasNonAcRates && hasAcRates ? 'AC' : 'Non-AC';
  });
  const [durationUnit, setDurationUnit] = useState('day'); // 'hour' | 'day' | 'month'
  const [durationCount, setDurationCount] = useState(1);

  const [selectedBoardingSlot, setSelectedBoardingSlot] = useState(null);

  const serviceVariants = useMemo(() => {
    const raw = Array.isArray(service.variants) ? service.variants : [];
    return raw.filter((v) => v && v.label && Number(v.price) > 0);
  }, [service.variants]);
  const [selectedVariantsMap, setSelectedVariantsMap] = useState(() =>
    Array.isArray(initialService?.variants) && initialService.variants.length > 0 ? { 0: 1 } : {}
  );

  useEffect(() => {
    if (serviceVariants.length > 0 && Object.keys(selectedVariantsMap).length === 0) {
      setSelectedVariantsMap({ 0: 1 });
    }
  }, [serviceVariants.length]);

  const selectedVariantEntries = useMemo(
    () =>
      Object.entries(selectedVariantsMap)
        .map(([idxStr, qty]) => {
          const v = serviceVariants[Number(idxStr)];
          return v && qty > 0 ? { idx: Number(idxStr), qty: Number(qty), ...v } : null;
        })
        .filter(Boolean),
    [selectedVariantsMap, serviceVariants]
  );

  const packagesSubtotal = useMemo(
    () => selectedVariantEntries.reduce((sum, entry) => sum + Number(entry.price) * entry.qty, 0),
    [selectedVariantEntries]
  );

  const selectedPackagesLabel = useMemo(
    () =>
      selectedVariantEntries
        .map((e) => (e.qty > 1 ? `${e.label} x${e.qty}` : e.label))
        .join(', '),
    [selectedVariantEntries]
  );

  const toggleVariantSelection = (idx) => {
    setSelectedVariantsMap((prev) => {
      const next = { ...prev };
      if (next[idx]) delete next[idx];
      else next[idx] = 1;
      return next;
    });
  };

  const adjustVariantQty = (idx, delta) => {
    setSelectedVariantsMap((prev) => {
      const cur = Number(prev[idx] || 0);
      const nextQty = cur + delta;
      const next = { ...prev };
      if (nextQty <= 0) delete next[idx];
      else next[idx] = nextQty;
      return next;
    });
  };

  const unitRate = useMemo(() => {
    if (!isBoardingService) {
      return serviceVariants.length > 0 ? packagesSubtotal : Number(service.price || 0);
    }
    const tier = roomType === 'AC' ? boardingPricing?.ac : boardingPricing?.nonAc;
    return Number(tier?.[durationUnit] || service.price || 0);
  }, [isBoardingService, serviceVariants.length, packagesSubtotal, roomType, durationUnit, boardingPricing, service.price]);

  const activeVisitingFee =
    !isBoardingService && !isVetService && service.deliveryChannel !== 'clinic' && (service.deliveryChannel === 'home' || chosenChannel === 'home')
      ? Number(service.visitingFee || 0)
      : 0;

  const totalPrice = isBoardingService
    ? unitRate * Math.max(1, durationCount)
    : unitRate + activeVisitingFee;

  const resolvedLocation = useMemo(() => {
    const sl = service.serviceLocation;
    if (sl && (sl.address || (sl.lat && sl.lng))) return sl;
    const vl = service.vendorLocation;
    if (vl && (vl.address || (vl.lat && vl.lng))) return vl;
    return null;
  }, [service.serviceLocation, service.vendorLocation]);

  const openGoogleMaps = () => {
    if (!resolvedLocation) return;
    const url =
      resolvedLocation.mapLink ||
      (resolvedLocation.lat && resolvedLocation.lng
        ? `https://www.google.com/maps?q=${resolvedLocation.lat},${resolvedLocation.lng}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            [resolvedLocation.address, resolvedLocation.city].filter(Boolean).join(', ')
          )}`);
    Linking.openURL(url).catch(() => {});
  };

  const channelLabel =
    isVetService || service.deliveryChannel === 'clinic'
      ? (isGroomingService ? 'At Grooming Store' : 'In-Clinic Visit')
      : service.deliveryChannel === 'both'
        ? (isGroomingService ? 'At-Home & Grooming Store' : 'In-Clinic Visit')
        : 'At-Home Service';

  const isServicePaused =
    Boolean(service.isPaused) ||
    service.isAcceptingBookings === false ||
    (typeof service.stock === 'number' && service.stock <= 0);

  const handleBookAppointment = async () => {
    if (isServicePaused) {
      Alert.alert('Appointments Unavailable', 'Appointments are currently not available.');
      return;
    }
    if (!isBoardingService && serviceVariants.length > 0 && selectedVariantEntries.length === 0) {
      Alert.alert('Select Package', 'Please select at least one Breed / Size package.');
      return;
    }
    if (isBoardingService && hasAnyBoardingCap) {
      if (activeStats.total <= 0) {
        Alert.alert('Room Unavailable', `${roomType} hostel slots are not available. Please select ${roomType === 'AC' ? 'Non-AC' : 'AC'}.`);
        return;
      }
      if (activeStats.available <= 0) {
        Alert.alert('Booking Filled', `All ${activeStats.total} ${roomType} hostel slots are currently filled. Please try ${roomType === 'AC' ? 'Non-AC' : 'AC'} or check back after Check Out.`);
        return;
      }
      if (!activeStats.hasCapField && boardingSlots.length > 0) {
        const chosen = selectedBoardingSlot || boardingSlots.find((s) => !s.isOccupied);
        if (!chosen || chosen.isOccupied) {
          Alert.alert('Booking Filled', `All ${roomType} hostel slots are currently occupied.`);
          return;
        }
      }
    }

    if (!isBoardingService && !effectiveSelectedSlot) {
      Alert.alert('No Slot Selected', 'All slots for this date are already booked. Please choose another date.');
      return;
    }

    setSubmitting(true);
    try {
      const token =
        (await AsyncStorage.getItem('paw_token')) ||
        (await AsyncStorage.getItem('paw_user_token')) ||
        (await AsyncStorage.getItem('token'));
      if (!token) {
        Alert.alert('Login Required', 'Please log in to book and pay for this service.');
        setSubmitting(false);
        return;
      }

      const walletUsedAmount = useWallet ? Math.min(Number(walletBalance || 0), totalPrice) : 0;
      const remainingPayable = Math.max(0, totalPrice - walletUsedAmount);

      const paymentProof =
        remainingPayable > 0
          ? await collectRazorpayPayment({
              amount: remainingPayable,
              description: `${service.title} (${service.provider || 'PAWS NEAR Partner'})`,
              customerName: user?.name || 'Pet Parent',
              customerEmail: user?.email || '',
              customerPhone: user?.phone || '',
            })
          : {};

      const chosenSlot = isBoardingService
        ? (selectedBoardingSlot || boardingSlots.find((s) => !s.isOccupied) || null)
        : null;

      const effectiveServiceMode = isBoardingService
        ? 'Pet Boarding'
        : service.deliveryChannel === 'clinic' || (service.deliveryChannel === 'both' && chosenChannel === 'clinic')
          ? 'Clinic Visit'
          : 'At-Home Service';

      if (token) {
        const res = await fetch(`${API_URL}/orders`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            customerName: user?.name || 'Pet Parent',
            customerEmail: user?.email || 'customer@pawnear.com',
            customerPhone: user?.phone || '+91 98451 22334',
            items: [
              {
                product: service.id,
                name: isBoardingService
                  ? `${service.title} (${roomType} · ${durationCount} ${durationUnit}${durationCount > 1 ? 's' : ''})`
                  : selectedPackagesLabel
                    ? `${service.title} (${selectedPackagesLabel})`
                    : service.title,
                price: totalPrice,
                quantity: 1,
                type: 'service',
                vendorId: service.vendorId || '',
                vendorName: service.provider || '',
                serviceMode: selectedPackagesLabel ? `${effectiveServiceMode} • ${selectedPackagesLabel}` : effectiveServiceMode,
              },
            ],
            shippingAddress: {
              street: resolvedLocation?.address || user?.address || 'Clinic / Hostel Drop-off',
              city: resolvedLocation?.city || user?.city || 'Hyderabad',
              pincode: '500001',
              lat: resolvedLocation?.lat || undefined,
              lng: resolvedLocation?.lng || undefined,
            },
            pricing: {
              subtotal: totalPrice,
              deliveryFee: 0,
              walletUsed: walletUsedAmount,
              total: totalPrice,
            },
            payment: {
              method: remainingPayable <= 0 ? 'WALLET' : 'RAZORPAY_ONLINE',
              status: 'paid',
              razorpayOrderId: paymentProof.razorpayOrderId || '',
              razorpayPaymentId: paymentProof.razorpayPaymentId || '',
              razorpaySignature: paymentProof.razorpaySignature || '',
            },
            appointment: {
              mode: isBoardingService ? 'pet_boarding' : isVetService ? 'vet_consultation' : (effectiveServiceMode === 'Clinic Visit' ? 'clinic_visit' : 'home_service'),
              scheduledSlot: isBoardingService
                ? `${selectedDate} · ${durationCount} ${durationUnit}${durationCount > 1 ? 's' : ''} (${chosenSlot?.name || roomType})`
                : `${selectedDate} (${effectiveSelectedSlot})`,
              bookingDate: selectedDateObj.iso,
              slotLabel: isBoardingService ? '' : effectiveSelectedSlot,
              serviceCategory: service.category || '',
              serviceName: service.title || '',
              serviceLocation: resolvedLocation || undefined,
              ...(isBoardingService
                ? {
                    boardingDetails: {
                      serviceId: service.id,
                      ...(chosenSlot ? { slotId: chosenSlot.id, slotName: chosenSlot.name } : { slotName: `${roomType} Hostel Slot` }),
                      roomType,
                      durationUnit,
                      durationCount,
                    },
                  }
                : {}),
            },
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || data?.success === false) {
          if (res.status === 409) {
            loadBookedSlots(selectedDateObj.iso);
          }
          Alert.alert('Booking Notice', data?.message || 'Could not complete booking.');
          setSubmitting(false);
          return;
        }
        refreshWallet?.();
      }

      Alert.alert(
        isBoardingService ? 'Hostel Slot Booked! 🏨' : 'Appointment Booked! 🎉',
        isBoardingService
          ? `${roomType} hostel slot reserved for ${durationCount} ${durationUnit}${durationCount > 1 ? 's' : ''} (₹${totalPrice}). Please drop off your pet at the Hostel Location.`
          : `${service.title} with ${service.provider || 'Verified Pet Center'} is scheduled for ${selectedDate} (${effectiveSelectedSlot}).`,
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (e) {
      Alert.alert('Error', e.message || 'Booking failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      <View style={styles.container}>
        {/* Header */}
        <HeaderGradient style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={20} color="#18242B" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Service Details
          </Text>
          <View style={{ width: 38 }} />
        </HeaderGradient>

        <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
          {/* Service Hero Image */}
          {service.image ? (
            <Image source={{ uri: service.image }} style={styles.heroImg} fadeDuration={0} />
          ) : (
            <View style={[styles.heroImg, styles.heroFallback]}>
              <Ionicons name="paw-outline" size={48} color="#CBD5E1" />
            </View>
          )}

          <View style={styles.content}>
            {/* Category + Rating */}
            <View style={styles.topMetaRow}>
              <View style={styles.catBadge}>
                <Text style={styles.catBadgeText}>{service.category || 'Pet Care Service'}</Text>
              </View>
              <View style={styles.ratingPill}>
                <Ionicons name="star" size={13} color="#F59E0B" />
                <Text style={styles.ratingText}>{service.rating || 4.8}</Text>
              </View>
            </View>

            {/* Title & Provider */}
            <Text style={styles.title}>{service.title || 'Pet Service'}</Text>
            <View style={styles.providerRow}>
              <Ionicons name="storefront-outline" size={15} color="#D97706" />
              <Text style={styles.providerText}>{service.provider || 'Verified Pet Center'}</Text>
            </View>

            {isServicePaused && (
              <View style={styles.unavailableBanner}>
                <Ionicons name="pause-circle" size={18} color="#B91C1C" />
                <Text style={styles.unavailableBannerText}>
                  Appointments are currently not available
                </Text>
              </View>
            )}

            {/* Pricing Card */}
            <View style={styles.priceCard}>
              <View style={styles.priceRow}>
                <Text style={styles.price}>
                  ₹{serviceVariants.length > 0 ? packagesSubtotal : (service.price || 0)}
                </Text>
                {serviceVariants.length === 0 && service.mrp && Number(service.mrp) > Number(service.price) && (
                  <>
                    <Text style={styles.mrp}>₹{service.mrp}</Text>
                    <Text style={{ fontSize: 11, fontWeight: '900', color: '#047857', backgroundColor: '#ECFDF5', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                      {Math.round(((Number(service.mrp) - Number(service.price)) / Number(service.mrp)) * 100)}% OFF
                    </Text>
                  </>
                )}
                {!!selectedPackagesLabel && (
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#B45309', flex: 1 }}>
                    • {selectedPackagesLabel}
                  </Text>
                )}
              </View>
              {activeVisitingFee > 0 && (
                <Text style={styles.visitingFee}>
                  + ₹{activeVisitingFee} Home Visiting Fee (Total: ₹{totalPrice})
                </Text>
              )}
            </View>

            {!isBoardingService && serviceVariants.length > 0 && (
              <View style={[styles.section, { marginTop: 14 }]}>
                <Text style={styles.sectionTitle}>Select Breed / Size Packages (Multi-Select)</Text>
                <Text style={{ fontSize: 11.5, color: '#64748B', marginTop: -6, marginBottom: 10 }}>
                  Select one or more breed sizes needed for grooming.
                </Text>
                <View style={{ gap: 8 }}>
                  {serviceVariants.map((v, idx) => {
                    const qty = Number(selectedVariantsMap[idx] || 0);
                    const isSel = qty > 0;
                    return (
                      <TouchableOpacity
                        key={`${v.label}-${idx}`}
                        activeOpacity={0.85}
                        onPress={() => toggleVariantSelection(idx)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          backgroundColor: isSel ? '#FFFBEB' : '#FFFFFF',
                          borderWidth: 1.5,
                          borderColor: isSel ? '#F59E0B' : '#E2E8F0',
                          borderRadius: 12,
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                          <Ionicons
                            name={isSel ? 'checkbox' : 'square-outline'}
                            size={20}
                            color={isSel ? '#D97706' : '#94A3B8'}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0F172A' }}>
                              {v.label}
                            </Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#B45309' }}>
                              ₹{v.price}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {!isBoardingService && !isVetService && service.deliveryChannel === 'both' && (
              <View style={[styles.section, { marginTop: 14 }]}>
                <Text style={styles.sectionTitle}>Choose Service Mode</Text>
                <View style={styles.chipRow}>
                  {[
                    {
                      id: 'home',
                      label:
                        Number(service.visitingFee || 0) > 0
                          ? `🏡 At-Home (+₹${Number(service.visitingFee)})`
                          : '🏡 At-Home Doorstep',
                    },
                    {
                      id: 'clinic',
                      label: isGroomingService ? '🏪 At Salon / Store' : '🏥 In-Clinic Visit',
                    },
                  ].map((opt) => (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.chip, chosenChannel === opt.id && styles.chipActive]}
                      onPress={() => setChosenChannel(opt.id)}
                    >
                      <Text style={[styles.chipText, chosenChannel === opt.id && { color: '#FFFFFF' }]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Key Service Info */}
            <View style={styles.infoCard}>
              <View style={styles.infoItem}>
                <Ionicons name="home-outline" size={18} color="#D97706" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoLabel}>Service Delivery Channel</Text>
                  <Text style={styles.infoValue}>{channelLabel}</Text>
                </View>
              </View>
              {!!service.petType && (
                <View style={[styles.infoItem, { borderBottomWidth: 0 }]}>
                  <Ionicons name="paw-outline" size={18} color="#D97706" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.infoLabel}>Supported Pet Type</Text>
                    <Text style={styles.infoValue}>{service.petType}</Text>
                  </View>
                </View>
              )}
            </View>

            {/* Description */}
            {!!service.description && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Service Description</Text>
                <View style={styles.featuresCard}>
                  <Text style={styles.featureText}>{service.description}</Text>
                </View>
              </View>
            )}

            {/* Veterinary / Grooming Contact Details + Direct Call Button */}
            {(isVetService || isGroomingService) && service.consultationContact && (service.consultationContact.name || service.consultationContact.phone || service.consultationContact.email) && (
              <View style={styles.infoCard}>
                {!!service.consultationContact.name && (
                  <View style={styles.infoItem}>
                    <Ionicons name={isGroomingService ? 'cut-outline' : 'medkit-outline'} size={18} color="#D97706" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.infoLabel}>
                        {isGroomingService ? 'Salon / Groomer Name' : 'Doctor / Clinic Name'}
                      </Text>
                      <Text style={styles.infoValue}>{service.consultationContact.name}</Text>
                    </View>
                  </View>
                )}
                {!!service.consultationContact.phone && (
                  <View style={[styles.infoItem, !service.consultationContact.email && { borderBottomWidth: 0 }]}>
                    <Ionicons name="call-outline" size={18} color="#D97706" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.infoLabel}>Phone Number</Text>
                      <Text style={styles.infoValue}>{service.consultationContact.phone}</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        const cleanPhone = String(service.consultationContact.phone || '').replace(/[^+\d]/g, '');
                        if (cleanPhone) Linking.openURL(`tel:${cleanPhone}`).catch(() => {});
                      }}
                      activeOpacity={0.8}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        backgroundColor: '#16A34A',
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 10,
                      }}
                    >
                      <Ionicons name="call" size={13} color="#FFFFFF" />
                      <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF' }}>Call</Text>
                    </TouchableOpacity>
                  </View>
                )}
                {!!service.consultationContact.email && (
                  <View style={[styles.infoItem, { borderBottomWidth: 0 }]}>
                    <Ionicons name="mail-outline" size={18} color="#D97706" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.infoLabel}>Email Address</Text>
                      <Text style={styles.infoValue}>{service.consultationContact.email}</Text>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Dedicated Clinic / Boarding / Grooming Salon Location Card */}
            {(isVetService || isBoardingService || isGroomingService) &&
              resolvedLocation &&
              !(isGroomingService && (service.deliveryChannel === 'home' || (service.deliveryChannel === 'both' && chosenChannel === 'home'))) && (
              <View style={[styles.infoCard, { paddingVertical: 12 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.infoLabel}>
                      {isBoardingService
                        ? '📍 Pet Boarding Hostel Location (Drop-Off)'
                        : isGroomingService
                          ? '📍 Grooming Salon / Store Location'
                          : '📍 Veterinary Clinic Location'}
                    </Text>
                    <Text style={[styles.infoValue, { fontSize: 13 }]}>
                      {[resolvedLocation.address, resolvedLocation.city].filter(Boolean).join(', ')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={openGoogleMaps}
                    style={{ backgroundColor: '#DCFCE7', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#15803D' }}>View Map</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Preferred Date & Slot OR Pet Boarding Selector */}
            {isBoardingService ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>1. Select Room Type</Text>
                <View style={styles.chipRow}>
                  {['Non-AC', 'AC'].map((rt) => {
                    const stats = rt === 'AC' ? acStats : nonAcStats;
                    const rtFilled = hasAnyBoardingCap && stats.total > 0 && stats.available <= 0;
                    const rtNone = hasAnyBoardingCap && stats.total <= 0;
                    return (
                      <TouchableOpacity
                        key={rt}
                        style={[
                          styles.chip,
                          roomType === rt && styles.chipActive,
                          rtFilled && { borderColor: '#FCA5A5', backgroundColor: roomType === rt ? '#DC2626' : '#FEF2F2' },
                          rtNone && { opacity: 0.5 },
                        ]}
                        onPress={() => {
                          setRoomType(rt);
                          setSelectedBoardingSlot(null);
                        }}
                      >
                        <Text style={[styles.chipText, roomType === rt && { color: '#FFFFFF' }, rtFilled && roomType !== rt && { color: '#DC2626' }]}>
                          {rt} Hostel {rtFilled ? '· Booking Filled' : stats.total > 0 ? `(${stats.available} left)` : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={[styles.sectionTitle, { marginTop: 14 }]}>2. Duration Unit & Stay Length</Text>
                <View style={styles.chipRow}>
                  {[
                    { id: 'hour', label: `Hourly (₹${Number((roomType === 'AC' ? boardingPricing?.ac?.hour : boardingPricing?.nonAc?.hour) || 0)})` },
                    { id: 'day', label: `Daily (₹${Number((roomType === 'AC' ? boardingPricing?.ac?.day : boardingPricing?.nonAc?.day) || service.price || 0)})` },
                    { id: 'month', label: `Monthly (₹${Number((roomType === 'AC' ? boardingPricing?.ac?.month : boardingPricing?.nonAc?.month) || 0)})` },
                  ].map((u) => (
                    <TouchableOpacity
                      key={u.id}
                      style={[styles.chip, durationUnit === u.id && styles.chipActive]}
                      onPress={() => setDurationUnit(u.id)}
                    >
                      <Text style={[styles.chipText, durationUnit === u.id && { color: '#FFFFFF' }]}>{u.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#E2E8F0' }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#0F172A' }}>
                    How many {durationUnit}{durationCount > 1 ? 's' : ''}?
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <TouchableOpacity
                      onPress={() => setDurationCount((c) => Math.max(1, c - 1))}
                      style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Text style={{ fontSize: 18, fontWeight: '900', color: '#0F172A' }}>-</Text>
                    </TouchableOpacity>
                    <Text style={{ fontSize: 16, fontWeight: '900', color: '#0F172A', minWidth: 24, textAlign: 'center' }}>
                      {durationCount}
                    </Text>
                    <TouchableOpacity
                      onPress={() => setDurationCount((c) => c + 1)}
                      style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Text style={{ fontSize: 18, fontWeight: '900', color: '#B45309' }}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={[styles.sectionTitle, { marginTop: 14 }]}>3. Select Check-In Date</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {dateOptions.map((d) => (
                    <TouchableOpacity
                      key={d.iso}
                      style={[styles.chip, selectedDateObj.iso === d.iso && styles.chipActive]}
                      onPress={() => setSelectedDateObj(d)}
                    >
                      <Text style={[styles.chipText, selectedDateObj.iso === d.iso && { color: '#FFFFFF' }]}>{d.label}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                {hasAnyBoardingCap && (
                  <View
                    style={{
                      marginTop: 10,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: isSelectedRoomFilled || activeStats.total <= 0 ? '#FECACA' : '#A7F3D0',
                      backgroundColor: isSelectedRoomFilled || activeStats.total <= 0 ? '#FEF2F2' : '#ECFDF5',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '800',
                        color: isSelectedRoomFilled || activeStats.total <= 0 ? '#DC2626' : '#047857',
                      }}
                    >
                      {activeStats.total <= 0
                        ? `No ${roomType} slots configured`
                        : isSelectedRoomFilled
                          ? `Booking Filled · All ${activeStats.total} ${roomType} slots are full`
                          : `${activeStats.available} of ${activeStats.total} ${roomType} slots available`}
                    </Text>
                  </View>
                )}
                {!activeStats.hasCapField && boardingSlots.length > 0 && (
                  <View style={[styles.chipRow, { marginTop: 10 }]}>
                    {boardingSlots.map((sl) => {
                      const isSel = (selectedBoardingSlot?.id || boardingSlots.find((x) => !x.isOccupied)?.id) === sl.id;
                      return (
                        <TouchableOpacity
                          key={sl.id}
                          disabled={sl.isOccupied}
                          style={[
                            styles.chip,
                            sl.isOccupied && { backgroundColor: '#FEE2E2', borderColor: '#FECACA', opacity: 0.6 },
                            !sl.isOccupied && isSel && styles.chipActive,
                          ]}
                          onPress={() => setSelectedBoardingSlot(sl)}
                        >
                          <Text style={[styles.chipText, !sl.isOccupied && isSel && { color: '#FFFFFF' }]}>
                            {sl.name} {sl.isOccupied ? '(Booked)' : ''}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Select Appointment Slot</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {dateOptions.map((d) => (
                    <TouchableOpacity
                      key={d.iso}
                      style={[styles.chip, selectedDateObj.iso === d.iso && styles.chipActive]}
                      onPress={() => setSelectedDateObj(d)}
                    >
                      <Text style={[styles.chipText, selectedDateObj.iso === d.iso && { color: '#FFFFFF' }]}>{d.label}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                {isServicePaused ? (
                  <View style={{ marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA' }}>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#B91C1C' }}>
                      Appointments are currently not available.
                    </Text>
                  </View>
                ) : loadingSlots ? (
                  <ActivityIndicator size="small" color={colors.primaryDark} style={{ marginTop: 12, alignSelf: 'flex-start' }} />
                ) : availableSlots.length === 0 ? (
                  <View style={{ marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA' }}>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#B91C1C' }}>
                      {isTodaySelected && upcomingSlots.length === 0
                        ? 'Slots are not available now. Please select another date.'
                        : `Slots are not available for ${selectedDate}. Please select another date.`}
                    </Text>
                  </View>
                ) : (
                  <View style={[styles.chipRow, { marginTop: 10 }]}>
                    {availableSlots.map((s) => (
                      <TouchableOpacity
                        key={s}
                        style={[styles.chip, effectiveSelectedSlot === s && styles.chipActive]}
                        onPress={() => setSelectedSlot(s)}
                      >
                        <Text style={[styles.chipText, effectiveSelectedSlot === s && { color: '#FFFFFF' }]}>{s}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            )}

            {Number(walletBalance) > 0 && totalPrice > 0 && (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setUseWallet((v) => !v)}
                style={{
                  marginTop: 14,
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
                    -₹{Math.min(Number(walletBalance), totalPrice)}
                  </Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>

        {/* Sticky Footer */}
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
          <View>
            <Text style={styles.footerLabel}>
              {useWallet && Number(walletBalance) > 0 ? 'Payable After Wallet' : 'Total Payable'}
            </Text>
            <Text style={styles.footerPrice}>
              ₹{Math.max(0, totalPrice - (useWallet ? Math.min(Number(walletBalance || 0), totalPrice) : 0))}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.bookBtn, (isServicePaused || isSelectedRoomFilled || (!isBoardingService && availableSlots.length === 0)) && { opacity: 0.55, backgroundColor: isSelectedRoomFilled ? '#DC2626' : '#94A3B8' }]}
            onPress={handleBookAppointment}
            disabled={submitting || isServicePaused || isSelectedRoomFilled || (!isBoardingService && availableSlots.length === 0)}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="calendar-outline" size={18} color="#FFFFFF" />
                <Text style={styles.bookBtnText}>
                  {isServicePaused
                    ? 'Not Available'
                    : isSelectedRoomFilled
                      ? 'Booking Filled'
                      : isBoardingService
                        ? 'Book Boarding Slot'
                        : 'Book Appointment'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  headerTitle: { fontSize: 17, fontWeight: '900', color: colors.headerText },
  scrollBody: { paddingBottom: 110 },
  heroImg: { width: '100%', height: 240, resizeMode: 'contain', backgroundColor: '#FFFFFF' },
  heroFallback: { backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16 },
  topMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  catBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  catBadgeText: { fontSize: 11.5, fontWeight: '800', color: '#B45309' },
  ratingPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFBEB', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: '#FDE68A' },
  ratingText: { fontSize: 12, fontWeight: '800', color: '#B45309' },
  title: { fontSize: 21, fontWeight: '900', color: '#0F172A' },
  providerRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  providerText: { fontSize: 13.5, fontWeight: '700', color: '#475569' },
  unavailableBanner: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  unavailableBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: '#B91C1C',
  },
  priceCard: {
    marginTop: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  price: { fontSize: 22, fontWeight: '900', color: '#0F172A' },
  mrp: { fontSize: 14, color: '#94A3B8', textDecorationLine: 'line-through', fontWeight: '600' },
  visitingFee: { fontSize: 12, color: '#B45309', fontWeight: '700', marginTop: 4 },
  infoCard: {
    marginTop: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  infoLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  infoValue: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginTop: 2 },
  section: { marginTop: 18 },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A', marginBottom: 10 },
  featuresCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  featureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  featureText: { flex: 1, fontSize: 13.5, color: '#334155', fontWeight: '600', lineHeight: 19 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipActive: { backgroundColor: '#F59E0B', borderColor: '#F59E0B' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  footerLabel: { fontSize: 11.5, fontWeight: '700', color: '#64748B' },
  footerPrice: { fontSize: 20, fontWeight: '900', color: '#0F172A' },
  bookBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F59E0B',
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 14,
  },
  bookBtnText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '900' },
});
