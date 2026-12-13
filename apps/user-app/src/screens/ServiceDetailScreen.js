import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Alert,
  TextInput,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import { API_URL } from '../config/api';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useOrder } from '../context/OrderContext';

const DEFAULT_DATES = ['Today', 'Tomorrow'];
const DEFAULT_SLOTS = ['09:00 AM - 10:30 AM', '11:00 AM - 12:30 PM', '02:00 PM - 03:30 PM', '04:30 PM - 06:00 PM'];

export default function ServiceDetailScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { user, selectedLocation } = useAuth();
  const { placeOrder } = useOrder();

  const initialService = route?.params?.service || {};
  const [service, setService] = useState(initialService);
  const [submitting, setSubmitting] = useState(false);

  // Sync latest service slots & pricing from server on focus so occupied slots stay accurate
  useEffect(() => {
    let active = true;
    const refreshService = async () => {
      try {
        const res = await fetch(`${API_URL}/products`);
        const data = await res.json();
        if (!active || !Array.isArray(data?.products)) return;
        const found = data.products.find((p) => String(p._id || p.id) === String(initialService.id));
        if (found) {
          setService((prev) => ({
            ...prev,
            price: found.price ?? prev.price,
            mrp: found.mrp ?? prev.mrp,
            visitingFee: found.visitingFee ?? prev.visitingFee,
            deliveryChannel: found.deliveryChannel || prev.deliveryChannel,
            description: found.description ?? prev.description,
            features: Array.isArray(found.features) ? found.features : prev.features,
            effectiveLocation: found.effectiveLocation || found.serviceLocation || found.vendor?.location || prev.effectiveLocation,
            serviceLocation: found.serviceLocation || prev.serviceLocation,
            vendorLocation: found.vendor?.location || prev.vendorLocation,
            vetConfig: found.vetConfig || prev.vetConfig,
            boardingConfig: found.boardingConfig || prev.boardingConfig,
            vendorPhone: found.vendor?.phone || found.vetConfig?.phone || prev.vendorPhone,
            vendorEmail: found.vendor?.email || found.vetConfig?.email || prev.vendorEmail,
          }));
        }
      } catch (_) {}
    };
    refreshService();
    const unsub = navigation?.addListener ? navigation.addListener('focus', refreshService) : null;
    return () => {
      active = false;
      if (typeof unsub === 'function') unsub();
    };
  }, [initialService.id, navigation]);

  const catLower = String(service.category || service.title || '').toLowerCase();
  const isVet = catLower.includes('veterinary') || catLower.includes('clinic') || Boolean(service.vetConfig && (service.vetConfig.clinicName || service.vetConfig.doctorName || (service.vetConfig.slots || []).length > 0));
  const isBoarding = catLower.includes('boarding') || catLower.includes('daycare') || Boolean(service.boardingConfig && ((service.boardingConfig.slots || []).length > 0 || service.boardingConfig.acRates?.daily > 0 || service.boardingConfig.nonAcRates?.daily > 0));

  const locObj = useMemo(() => {
    if (service.effectiveLocation && (service.effectiveLocation.lat != null || service.effectiveLocation.address)) {
      return service.effectiveLocation;
    }
    if (service.serviceLocation && (service.serviceLocation.lat != null || service.serviceLocation.address)) {
      return service.serviceLocation;
    }
    return service.vendorLocation || null;
  }, [service]);

  const formattedLocation = useMemo(() => {
    if (!locObj) return '';
    return [locObj.address, locObj.city, locObj.pincode].filter(Boolean).join(', ');
  }, [locObj]);

  // Delivery mode selection (for Vet / Grooming when 'both')
  const [chosenChannel, setChosenChannel] = useState(
    service.deliveryChannel === 'clinic' ? 'clinic' : 'home'
  );
  useEffect(() => {
    if (service.deliveryChannel === 'clinic') setChosenChannel('clinic');
    else if (service.deliveryChannel === 'home') setChosenChannel('home');
  }, [service.deliveryChannel]);

  // Vet slots
  const vetSlots = useMemo(() => {
    const configured = Array.isArray(service.vetConfig?.slots) ? service.vetConfig.slots : [];
    const active = configured.filter((s) => s && s.isActive !== false && (s.from || s.to));
    if (active.length > 0) {
      return active.map((s, idx) => ({
        id: s.id || `vet_${idx}`,
        display: `${s.from || ''} - ${s.to || ''}`.trim().replace(/^-|-$/g, '').trim(),
        label: s.label || '',
      }));
    }
    return DEFAULT_SLOTS.map((d, idx) => ({ id: `def_${idx}`, display: d, label: '' }));
  }, [service.vetConfig]);

  const [selectedDate, setSelectedDate] = useState(DEFAULT_DATES[0]);
  const [selectedSlotObj, setSelectedSlotObj] = useState(null);
  useEffect(() => {
    if (vetSlots.length > 0 && (!selectedSlotObj || !vetSlots.some((s) => s.id === selectedSlotObj.id))) {
      setSelectedSlotObj(vetSlots[0]);
    }
  }, [vetSlots]);

  // Boarding state
  const acRates = service.boardingConfig?.acRates || {};
  const nonAcRates = service.boardingConfig?.nonAcRates || {};
  const allBoardingSlots = Array.isArray(service.boardingConfig?.slots) ? service.boardingConfig.slots : [];

  const [roomType, setRoomType] = useState(() => {
    const hasAc = Number(acRates.daily || acRates.hourly || acRates.monthly || 0) > 0 || allBoardingSlots.some((s) => s.roomType === 'AC');
    const hasNonAc = Number(nonAcRates.daily || nonAcRates.hourly || nonAcRates.monthly || 0) > 0 || allBoardingSlots.some((s) => s.roomType === 'Non-AC');
    if (hasNonAc && !hasAc) return 'Non-AC';
    return 'AC';
  });
  const [durationUnit, setDurationUnit] = useState('daily'); // 'hourly' | 'daily' | 'monthly'
  const [durationCount, setDurationCount] = useState(1);
  const [selectedBoardingSlotId, setSelectedBoardingSlotId] = useState('');
  const [petName, setPetName] = useState('');
  const [notes, setNotes] = useState('');

  const filteredBoardingSlots = useMemo(() => {
    return allBoardingSlots.filter((s) => (s.roomType || 'AC') === roomType);
  }, [allBoardingSlots, roomType]);

  useEffect(() => {
    const firstAvail = filteredBoardingSlots.find((s) => s.status !== 'occupied');
    setSelectedBoardingSlotId(firstAvail ? (firstAvail.id || firstAvail._id) : '');
  }, [roomType, filteredBoardingSlots.length]);

  // Calculate current boarding unit rate
  const getRateFor = (type, unit) => {
    const bag = type === 'AC' ? acRates : nonAcRates;
    const val = Number(bag?.[unit] || 0);
    if (val > 0) return val;
    return Number(bag?.daily || bag?.hourly || bag?.monthly || service.price || 0);
  };
  const boardingUnitRate = getRateFor(roomType, durationUnit);

  // Compute total price cleanly
  const vetSlotFee = Number(service.vetConfig?.slotFee) > 0 ? Number(service.vetConfig.slotFee) : Number(service.price || 0);
  const effectiveVisitingFee =
    !isBoarding && (service.deliveryChannel === 'home' || (service.deliveryChannel === 'both' && chosenChannel === 'home'))
      ? Number(service.visitingFee || 0)
      : 0;

  const totalPrice = isBoarding
    ? boardingUnitRate * Math.max(1, durationCount)
    : isVet
      ? vetSlotFee + effectiveVisitingFee
      : Number(service.price || 0) + effectiveVisitingFee;

  const channelLabel =
    service.deliveryChannel === 'both'
      ? 'Home Service & In-Clinic Available'
      : service.deliveryChannel === 'clinic'
        ? 'In-Clinic / Center Visit'
        : 'At-Home Doorstep Service';

  const featuresList = Array.isArray(service.features) ? service.features.filter(Boolean) : [];

  const handleOpenMaps = () => {
    if (!locObj && !formattedLocation) return;
    const lat = Number(locObj?.lat);
    const lng = Number(locObj?.lng);
    const url = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0
      ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formattedLocation)}`;
    Linking.openURL(url).catch(() => Alert.alert('Unable to open Maps'));
  };

  const handleCallClinic = (phone) => {
    if (!phone) return;
    Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`).catch(() => {});
  };

  const handleBookAppointment = async () => {
    if (isBoarding && filteredBoardingSlots.length > 0 && !selectedBoardingSlotId) {
      Alert.alert('No Slot Selected', `All ${roomType} boarding slots are currently occupied. Please check back later or select another room type.`);
      return;
    }

    const chosenSlot = filteredBoardingSlots.find((s) => (s.id || s._id) === selectedBoardingSlotId);
    const unitLabel = durationUnit === 'hourly' ? 'Hour(s)' : durationUnit === 'monthly' ? 'Month(s)' : 'Day(s)';

    setSubmitting(true);
    try {
      const payload = {
        customerName: user?.name || 'Pet Parent',
        customerEmail: user?.email || 'customer@pawsnear.com',
        customerPhone: user?.phone || '+91 98000 00000',
        items: [
          {
            product: service.id,
            id: service.id,
            name: service.title || 'Pet Service',
            title: service.title || 'Pet Service',
            image: service.image || '',
            price: isBoarding ? boardingUnitRate : totalPrice,
            quantity: isBoarding ? durationCount : 1,
            vendorId: service.vendorId || '',
            storeName: service.provider || 'Verified Pet Center',
            type: 'service',
            serviceMode: isBoarding
              ? `${roomType} • ${durationCount} ${unitLabel}`
              : chosenChannel === 'clinic' || service.deliveryChannel === 'clinic'
                ? 'Clinic Visit'
                : 'Home Service',
          },
        ],
        shippingAddress: {
          street: formattedLocation || selectedLocation?.area || 'Hyderabad',
          city: locObj?.city || selectedLocation?.city || 'Hyderabad',
          pincode: locObj?.pincode || selectedLocation?.pincode || '500033',
          lat: locObj?.lat || selectedLocation?.lat || 17.4156,
          lng: locObj?.lng || selectedLocation?.lng || 78.435,
        },
        pricing: {
          subtotal: totalPrice,
          deliveryFee: 0,
          total: totalPrice,
        },
        payment: {
          method: 'RAZORPAY_ONLINE',
          status: 'paid',
        },
        appointment: {
          mode: isBoarding
            ? 'boarding'
            : chosenChannel === 'clinic' || service.deliveryChannel === 'clinic'
              ? 'clinic_visit'
              : 'home_service',
          bookingDate: selectedDate,
          scheduledSlot: isBoarding
            ? `${selectedDate} • ${durationCount} ${unitLabel}${chosenSlot ? ` (${chosenSlot.name})` : ''}`
            : `${selectedDate} • ${selectedSlotObj?.display || DEFAULT_SLOTS[0]}`,
          petName: petName.trim(),
          serviceCategory: service.category || '',
          serviceName: service.title || 'Pet Service',
          serviceId: service.id || '',
          vetSlotId: isVet ? (selectedSlotObj?.id || '') : '',
          roomType: isBoarding ? roomType : '',
          boardingSlotId: isBoarding ? (selectedBoardingSlotId || '') : '',
          boardingSlotName: isBoarding ? (chosenSlot?.name || '') : '',
          durationUnit: isBoarding ? durationUnit : '',
          durationCount: isBoarding ? durationCount : 1,
          serviceLocation: locObj || undefined,
          notes: notes.trim(),
        },
      };

      const res = await api.request('/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res && !res.success && !res.isOffline) {
        Alert.alert('Booking Failed', res.message || 'Unable to complete booking.');
        setSubmitting(false);
        return;
      }

      // Mirror in local OrderContext as well
      placeOrder({
        id: res?.order?.orderId,
        total: totalPrice,
        deliveryFee: 0,
        items: payload.items,
        deliveryAddress: formattedLocation || selectedLocation?.area || 'Hyderabad',
        paymentMethod: 'Paid Online',
      });

      Alert.alert(
        isBoarding ? 'Hostel Stay Booked! 🏨' : 'Appointment Booked! 🎉',
        isBoarding
          ? `${service.title} (${roomType}, ${durationCount} ${unitLabel}${chosenSlot ? `, Slot: ${chosenSlot.name}` : ''}) is confirmed! Drop-off Location: ${formattedLocation || service.provider}.`
          : `${service.title} with ${service.vetConfig?.clinicName || service.provider || 'Verified Pet Center'} is scheduled for ${selectedDate} (${selectedSlotObj?.display || ''}).`,
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (err) {
      Alert.alert('Error', 'Something went wrong while booking.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeScreen backgroundColor={colors.background} edges={['top']}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={20} color="#0F172A" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {isBoarding ? 'Pet Boarding Hostel' : isVet ? 'Veterinary Consultation' : 'Service Details'}
          </Text>
          <View style={{ width: 38 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
          {service.image ? (
            <Image source={{ uri: service.image }} style={styles.heroImg} />
          ) : (
            <View style={[styles.heroImg, styles.heroFallback]}>
              <Ionicons name="paw-outline" size={48} color="#CBD5E1" />
            </View>
          )}

          <View style={styles.content}>
            <View style={styles.topMetaRow}>
              <View style={styles.catBadge}>
                <Text style={styles.catBadgeText}>{service.category || 'Pet Care Service'}</Text>
              </View>
              <View style={styles.ratingPill}>
                <Ionicons name="star" size={13} color="#F59E0B" />
                <Text style={styles.ratingText}>{service.rating || 4.8}</Text>
              </View>
            </View>

            <Text style={styles.title}>{service.title || 'Pet Service'}</Text>
            <View style={styles.providerRow}>
              <Ionicons name="storefront-outline" size={15} color="#D97706" />
              <Text style={styles.providerText}>
                {isVet && service.vetConfig?.clinicName ? `${service.vetConfig.clinicName} • ` : ''}
                {service.provider || 'Verified Pet Center'}
              </Text>
            </View>

            {/* Pricing Summary Card */}
            {!isBoarding && (
              <View style={styles.priceCard}>
                <View style={styles.priceRow}>
                  <Text style={styles.price}>₹{isVet ? vetSlotFee : service.price || 0}</Text>
                  {service.mrp && Number(service.mrp) > Number(service.price) && (
                    <Text style={styles.mrp}>₹{service.mrp}</Text>
                  )}
                  {isVet && <Text style={styles.slotFeeTag}>Consultancy Slot Fee</Text>}
                </View>
                {effectiveVisitingFee > 0 && (
                  <Text style={styles.visitingFee}>
                    + ₹{effectiveVisitingFee} Home Visiting Fee (Total: ₹{totalPrice})
                  </Text>
                )}
              </View>
            )}

            {/* Vet Clinic Details Card (Doctor, Phone, Email) */}
            {isVet && (service.vetConfig?.clinicName || service.vetConfig?.doctorName || service.vetConfig?.phone || service.vendorPhone || service.vetConfig?.email || service.vendorEmail) && (
              <View style={styles.infoCard}>
                {!!(service.vetConfig?.doctorName || service.vetConfig?.clinicName) && (
                  <View style={styles.infoItem}>
                    <Ionicons name="medkit-outline" size={18} color="#D97706" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.infoLabel}>Doctor / Clinic</Text>
                      <Text style={styles.infoValue}>
                        {[service.vetConfig?.doctorName, service.vetConfig?.clinicName].filter(Boolean).join(' • ')}
                      </Text>
                    </View>
                  </View>
                )}
                {!!(service.vetConfig?.phone || service.vendorPhone) && (
                  <TouchableOpacity
                    style={styles.infoItem}
                    onPress={() => handleCallClinic(service.vetConfig?.phone || service.vendorPhone)}
                  >
                    <Ionicons name="call-outline" size={18} color="#059669" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.infoLabel}>Clinic Phone (Tap to call)</Text>
                      <Text style={[styles.infoValue, { color: '#059669' }]}>
                        {service.vetConfig?.phone || service.vendorPhone}
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}
                {!!(service.vetConfig?.email || service.vendorEmail) && (
                  <View style={[styles.infoItem, { borderBottomWidth: 0 }]}>
                    <Ionicons name="mail-outline" size={18} color="#D97706" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.infoLabel}>Clinic Email</Text>
                      <Text style={styles.infoValue}>{service.vetConfig?.email || service.vendorEmail}</Text>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Service Info (Channel & Pet Type) */}
            <View style={styles.infoCard}>
              {!isBoarding && (
                <View style={styles.infoItem}>
                  <Ionicons name="home-outline" size={18} color="#D97706" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.infoLabel}>Service Delivery Channel</Text>
                    <Text style={styles.infoValue}>{channelLabel}</Text>
                  </View>
                </View>
              )}
              {!!service.petType && (
                <View style={[styles.infoItem, !formattedLocation && { borderBottomWidth: 0 }]}>
                  <Ionicons name="paw-outline" size={18} color="#D97706" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.infoLabel}>Supported Pet Type</Text>
                    <Text style={styles.infoValue}>{service.petType}</Text>
                  </View>
                </View>
              )}
              {(formattedLocation || isVet || isBoarding) && (
                <View style={[styles.infoItem, { borderBottomWidth: 0 }]}>
                  <Ionicons name="location-outline" size={18} color="#E11D48" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.infoLabel}>
                      {isBoarding ? 'Hostel Drop-Off Location' : isVet ? 'Veterinary Clinic Location' : 'Service Center Location'}
                    </Text>
                    <Text style={styles.infoValue}>{formattedLocation || 'Pinned by Vendor Store'}</Text>
                  </View>
                  {(formattedLocation || locObj?.lat) && (
                    <TouchableOpacity style={styles.mapPillBtn} onPress={handleOpenMaps}>
                      <Ionicons name="navigate-outline" size={14} color="#FFFFFF" />
                      <Text style={styles.mapPillText}>Maps</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>

            {/* PET BOARDING: Room Type (AC vs Non-AC), Duration Multipliers & Slots */}
            {isBoarding && (
              <>
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Select Room Type (AC / Non-AC)</Text>
                  <View style={styles.roomRow}>
                    {['AC', 'Non-AC'].map((rType) => {
                      const active = roomType === rType;
                      const availCount = allBoardingSlots.filter((s) => (s.roomType || 'AC') === rType && s.status !== 'occupied').length;
                      const totalCount = allBoardingSlots.filter((s) => (s.roomType || 'AC') === rType).length;
                      const dayRate = getRateFor(rType, durationUnit);
                      return (
                        <TouchableOpacity
                          key={rType}
                          style={[styles.roomCard, active && styles.roomCardActive]}
                          onPress={() => setRoomType(rType)}
                        >
                          <View style={styles.roomCardTop}>
                            <Ionicons name={rType === 'AC' ? 'snow-outline' : 'bed-outline'} size={18} color={active ? '#B45309' : '#475569'} />
                            <Text style={[styles.roomTitle, active && { color: '#92400E' }]}>{rType} Room</Text>
                          </View>
                          <Text style={styles.roomRate}>₹{dayRate} / {durationUnit === 'hourly' ? 'hr' : durationUnit === 'monthly' ? 'mo' : 'day'}</Text>
                          {totalCount > 0 && (
                            <Text style={[styles.roomAvail, availCount === 0 && { color: '#DC2626' }]}>
                              {availCount} of {totalCount} Free
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Stay Duration & Multiplier</Text>
                  <View style={styles.chipRow}>
                    {[
                      { id: 'hourly', label: 'Per Hour', rate: getRateFor(roomType, 'hourly') },
                      { id: 'daily', label: 'Per Day', rate: getRateFor(roomType, 'daily') },
                      { id: 'monthly', label: 'Per Month', rate: getRateFor(roomType, 'monthly') },
                    ].map((opt) => (
                      <TouchableOpacity
                        key={opt.id}
                        style={[styles.chip, durationUnit === opt.id && styles.chipActive]}
                        onPress={() => setDurationUnit(opt.id)}
                      >
                        <Text style={[styles.chipText, durationUnit === opt.id && { color: '#FFFFFF' }]}>
                          {opt.label} (₹{opt.rate})
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={styles.stepperCard}>
                    <View>
                      <Text style={styles.stepperLabel}>
                        Duration ({durationUnit === 'hourly' ? 'Hours' : durationUnit === 'monthly' ? 'Months' : 'Days'})
                      </Text>
                      <Text style={styles.stepperSub}>
                        ₹{boardingUnitRate} × {durationCount} = ₹{totalPrice}
                      </Text>
                    </View>
                    <View style={styles.stepperBtns}>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() => setDurationCount((c) => Math.max(1, c - 1))}
                      >
                        <Ionicons name="remove" size={18} color="#0F172A" />
                      </TouchableOpacity>
                      <Text style={styles.stepVal}>{durationCount}</Text>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() => setDurationCount((c) => c + 1)}
                      >
                        <Ionicons name="add" size={18} color="#0F172A" />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>

                {filteredBoardingSlots.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Select Available {roomType} Kennel / Slot</Text>
                    <View style={styles.chipRow}>
                      {filteredBoardingSlots.map((slot) => {
                        const sId = slot.id || slot._id;
                        const occupied = slot.status === 'occupied';
                        const isSel = !occupied && selectedBoardingSlotId === sId;
                        return (
                          <TouchableOpacity
                            key={sId}
                            disabled={occupied}
                            style={[
                              styles.chip,
                              isSel && styles.chipActive,
                              occupied && styles.slotOccupiedChip,
                            ]}
                            onPress={() => setSelectedBoardingSlotId(sId)}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                isSel && { color: '#FFFFFF' },
                                occupied && { color: '#94A3B8', textDecorationLine: 'line-through' },
                              ]}
                            >
                              {slot.name || 'Slot'} {occupied ? '(Occupied)' : ''}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}
              </>
            )}

            {/* When service supports 'both', let customer pick Home vs Clinic */}
            {!isBoarding && service.deliveryChannel === 'both' && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Choose Visit Mode</Text>
                <View style={styles.chipRow}>
                  <TouchableOpacity
                    style={[styles.chip, chosenChannel === 'home' && styles.chipActive]}
                    onPress={() => setChosenChannel('home')}
                  >
                    <Text style={[styles.chipText, chosenChannel === 'home' && { color: '#FFFFFF' }]}>
                      At-Home Doorstep {Number(service.visitingFee) > 0 ? `(+₹${service.visitingFee})` : ''}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.chip, chosenChannel === 'clinic' && styles.chipActive]}
                    onPress={() => setChosenChannel('clinic')}
                  >
                    <Text style={[styles.chipText, chosenChannel === 'clinic' && { color: '#FFFFFF' }]}>
                      In-Clinic Visit
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Description */}
            {!!service.description && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Service Description</Text>
                <View style={styles.featuresCard}>
                  <Text style={styles.featureText}>{service.description}</Text>
                </View>
              </View>
            )}

            {/* Features & Inclusions */}
            {featuresList.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Features & Inclusions</Text>
                <View style={styles.featuresCard}>
                  {featuresList.map((feat, idx) => (
                    <View key={idx} style={styles.featureRow}>
                      <Ionicons name="checkmark-circle" size={16} color="#059669" />
                      <Text style={styles.featureText}>{feat}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Preferred Date & Slot */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                {isBoarding ? 'Check-In Date' : 'Select Appointment Slot'}
              </Text>
              <View style={styles.chipRow}>
                {DEFAULT_DATES.map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[styles.chip, selectedDate === d && styles.chipActive]}
                    onPress={() => setSelectedDate(d)}
                  >
                    <Text style={[styles.chipText, selectedDate === d && { color: '#FFFFFF' }]}>{d}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {!isBoarding && (
                <View style={[styles.chipRow, { marginTop: 8 }]}>
                  {vetSlots.map((s) => {
                    const active = selectedSlotObj?.id === s.id;
                    return (
                      <TouchableOpacity
                        key={s.id}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setSelectedSlotObj(s)}
                      >
                        <Text style={[styles.chipText, active && { color: '#FFFFFF' }]}>
                          {s.display}{s.label ? ` (${s.label})` : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Optional Pet Name & Notes */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Pet Details (Optional)</Text>
              <TextInput
                style={styles.inputBox}
                value={petName}
                onChangeText={setPetName}
                placeholder="e.g. Bruno (Golden Retriever, 2 yrs)"
                placeholderTextColor="#94A3B8"
              />
              <TextInput
                style={[styles.inputBox, { marginTop: 8 }]}
                value={notes}
                onChangeText={setNotes}
                placeholder={isBoarding ? 'Feeding instructions / drop-off timing notes' : 'Any symptoms or special requests'}
                placeholderTextColor="#94A3B8"
              />
            </View>
          </View>
        </ScrollView>

        {/* Sticky Footer */}
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
          <View>
            <Text style={styles.footerLabel}>Total Payable</Text>
            <Text style={styles.footerPrice}>₹{totalPrice}</Text>
          </View>
          <TouchableOpacity
            style={[styles.bookBtn, submitting && { opacity: 0.7 }]}
            disabled={submitting}
            onPress={handleBookAppointment}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="calendar-outline" size={18} color="#FFFFFF" />
            )}
            <Text style={styles.bookBtnText}>
              {submitting ? 'Booking...' : isBoarding ? 'Book Hostel Stay' : 'Book Appointment'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFDF7' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 16.5, fontWeight: '900', color: '#0F172A', maxWidth: '72%' },
  scrollBody: { paddingBottom: 120 },
  heroImg: { width: '100%', height: 220, resizeMode: 'cover' },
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
  priceCard: {
    marginTop: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  price: { fontSize: 22, fontWeight: '900', color: '#0F172A' },
  mrp: { fontSize: 14, color: '#94A3B8', textDecorationLine: 'line-through', fontWeight: '600' },
  slotFeeTag: { fontSize: 11.5, fontWeight: '800', color: '#059669', backgroundColor: '#ECFDF5', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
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
  infoValue: { fontSize: 13.5, fontWeight: '800', color: '#0F172A', marginTop: 2 },
  mapPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#0F172A',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  mapPillText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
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
  roomRow: { flexDirection: 'row', gap: 10 },
  roomCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  roomCardActive: { backgroundColor: '#FFFBEB', borderColor: '#F59E0B' },
  roomCardTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  roomTitle: { fontSize: 14.5, fontWeight: '900', color: '#0F172A' },
  roomRate: { fontSize: 13, fontWeight: '800', color: '#334155', marginTop: 4 },
  roomAvail: { fontSize: 11, fontWeight: '800', color: '#059669', marginTop: 3 },
  stepperCard: {
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepperLabel: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  stepperSub: { fontSize: 12, fontWeight: '700', color: '#B45309', marginTop: 2 },
  stepperBtns: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: { fontSize: 16, fontWeight: '900', color: '#0F172A', minWidth: 24, textAlign: 'center' },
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
  slotOccupiedChip: { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0', opacity: 0.7 },
  chipText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  inputBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0F172A',
  },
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
