import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, Platform, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useOrder } from '../context/OrderContext';
import { colors } from '../theme/colors';
import { useKeyboardInset } from '../components/SafeScreen';
import { collectRazorpayPayment } from '../utils/razorpayCheckout';
import LocationPinModal from '../components/LocationPinModal';
import { reverseGeocodeCoords, getFreshDeviceCoords } from '../services/geocoding';

export default function CheckoutScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const containerRef = useRef(null);
  const { kbBottom, onContainerLayout } = useKeyboardInset(true, containerRef);
  const {
    cartItems,
    subtotal,
    discountAmount,
    deliveryFee,
    gstRate,
    gstAmount,
    vendorBillingBreakdown = [],
    refreshBillingSettings,
    total,
    clearCart
  } = useCart();
  const { selectedLocation, updateLocation, user } = useAuth();
  const { placeOrder, walletBalance, refreshWallet } = useOrder();

  const [useWallet, setUseWallet] = useState(false);
  const [selectedPayMode, setSelectedPayMode] = useState('ONLINE'); // 'ONLINE' | 'COD'

  const isCodEligible = cartItems.length > 0 && cartItems.every((it) => {
    const t = String(it?.type || '').toLowerCase();
    const c = String(it?.category || '').toLowerCase();
    const isSvc = it?.isService || t === 'service' || /pet.?for.?sale|pet-sale|vet|groom|board|van/.test(c);
    return !isSvc;
  });
  const [addressLine, setAddressLine] = useState(
    selectedLocation?.formattedAddress || selectedLocation?.area || ''
  );
  const [checkoutMapsLink, setCheckoutMapsLink] = useState(
    selectedLocation?.mapsUrl ||
      (selectedLocation?.lat != null && selectedLocation?.lng != null
        ? `https://www.google.com/maps?q=${selectedLocation.lat},${selectedLocation.lng}`
        : '')
  );
  const [locatingMe, setLocatingMe] = useState(false);
  const [pinningLink, setPinningLink] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [tipAmount, setTipAmount] = useState(0);
  const [customTipText, setCustomTipText] = useState('');
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    const nextAddr = selectedLocation?.formattedAddress || selectedLocation?.area || '';
    if (nextAddr) setAddressLine(nextAddr);
    const nextUrl =
      selectedLocation?.mapsUrl ||
      (selectedLocation?.lat != null && selectedLocation?.lng != null
        ? `https://www.google.com/maps?q=${selectedLocation.lat},${selectedLocation.lng}`
        : '');
    if (nextUrl) setCheckoutMapsLink(nextUrl);
  }, [selectedLocation?.formattedAddress, selectedLocation?.area, selectedLocation?.lat, selectedLocation?.lng, selectedLocation?.mapsUrl]);

  const handleLocateMe = async () => {
    setLocatingMe(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Needed', 'Please allow location permission to auto-detect your address.');
        setLocatingMe(false);
        return;
      }
      const fresh = await getFreshDeviceCoords({ maxAcceptableAccuracyMeters: 300 });
      if (!fresh) throw new Error('Accurate GPS unavailable');

      const { lat, lng } = fresh;
      const geo = await reverseGeocodeCoords(lat, lng);
      const generatedUrl = `https://www.google.com/maps?q=${lat},${lng}`;
      const fullAddr = geo.formattedAddress || [geo.area || 'Current Location', geo.city].filter(Boolean).join(', ');
      const nextLoc = {
        label: 'Current Location',
        area: geo.area || 'Current Location',
        city: geo.city || '',
        pincode: geo.pincode || '',
        lat,
        lng,
        mapsUrl: generatedUrl,
        formattedAddress: fullAddr,
      };
      setAddressLine(fullAddr);
      setCheckoutMapsLink(generatedUrl);
      updateLocation?.(nextLoc);
    } catch (_) {
      Alert.alert('GPS Notice', 'Could not detect current GPS. Try pasting a Google Maps link below.');
    } finally {
      setLocatingMe(false);
    }
  };

  const handlePinCheckoutLink = async () => {
    const trimmed = checkoutMapsLink.trim();
    if (!trimmed) {
      Alert.alert('Link Required', 'Paste a Google Maps link first.');
      return;
    }
    setPinningLink(true);
    try {
      let coords = null;
      const mPin = trimmed.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
      const mQ = trimmed.match(/[?&](?:q|ll|query|center)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/i);
      const mAt = trimmed.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
      const mPlace = trimmed.match(/place\/[^@]+@(-?\d+\.\d+),(-?\d+\.\d+)/);
      if (mPin) coords = { lat: parseFloat(mPin[1]), lng: parseFloat(mPin[2]) };
      else if (mQ) coords = { lat: parseFloat(mQ[1]), lng: parseFloat(mQ[2]) };
      else if (mAt) coords = { lat: parseFloat(mAt[1]), lng: parseFloat(mAt[2]) };
      else if (mPlace) coords = { lat: parseFloat(mPlace[1]), lng: parseFloat(mPlace[2]) };

      let backendAddr = '';
      let backendArea = '';
      let backendCity = '';
      let backendPincode = '';
      if (!coords) {
        const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
        const res = await fetch(`${baseUrl}/auth/resolve-maps-link`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: trimmed }),
        });
        const data = await res.json();
        if (data?.success && data.lat && data.lng) {
          coords = { lat: Number(data.lat), lng: Number(data.lng) };
          if (data.formattedAddress && !/^-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+$/.test(data.formattedAddress)) {
            backendAddr = String(data.formattedAddress).trim();
          }
          backendArea = data.area || '';
          backendCity = data.city || '';
          backendPincode = data.pincode || '';
        }
      }

      if (!coords) {
        Alert.alert('Invalid Link', 'Could not extract coordinates from this Google Maps link.');
        setPinningLink(false);
        return;
      }

      const geo = await reverseGeocodeCoords(coords.lat, coords.lng).catch(() => ({}));
      const resolvedCity = geo?.city || backendCity || '';
      const fullAddr =
        (geo?.formattedAddress && !/^-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+$/.test(geo.formattedAddress) && geo.formattedAddress) ||
        backendAddr ||
        [geo?.area || backendArea || 'Pinned Location', resolvedCity].filter(Boolean).join(', ');
      const resolvedUrl = `https://www.google.com/maps?q=${coords.lat},${coords.lng}`;
      const nextLoc = {
        label: 'Pinned Location',
        area: geo?.area || backendArea || 'Pinned Location',
        city: resolvedCity,
        pincode: geo?.pincode || backendPincode || '',
        lat: coords.lat,
        lng: coords.lng,
        mapsUrl: resolvedUrl,
        formattedAddress: fullAddr,
      };
      setAddressLine(fullAddr);
      setCheckoutMapsLink(resolvedUrl);
      updateLocation?.(nextLoc);
      Alert.alert('Pinned!', `Delivery address updated:\n${fullAddr}`);
    } catch (_) {
      Alert.alert('Error', 'Could not pin location from link.');
    } finally {
      setPinningLink(false);
    }
  };

  useEffect(() => {
    refreshBillingSettings?.();
    refreshWallet?.();
    const unsub = navigation?.addListener?.('focus', () => {
      refreshBillingSettings?.();
      refreshWallet?.();
    });
    return unsub;
  }, [navigation, refreshBillingSettings, refreshWallet]);

  const finalPayable = total + tipAmount;
  const walletUsedAmount = useWallet && walletBalance > 0 ? Math.min(finalPayable, Number(walletBalance || 0)) : 0;
  const remainingPayable = Math.max(0, finalPayable - walletUsedAmount);

  const handlePlaceOrder = async () => {
    if (submittingRef.current || loading) return;
    if (cartItems.length === 0) {
      Alert.alert('Empty Cart', 'Please add items to your cart first.');
      return;
    }
    if (!addressLine.trim()) {
      Alert.alert('Delivery Address', 'Please enter your house/flat and street address.');
      return;
    }
    submittingRef.current = true;
    setLoading(true);
    try {
      let paymentProof = {};
      const useCod = isCodEligible && selectedPayMode === 'COD' && remainingPayable > 0;
      if (remainingPayable > 0 && !useCod) {
        paymentProof = await collectRazorpayPayment({
          amount: remainingPayable,
          description: `PAWS NEAR Order (${cartItems.length} item${cartItems.length === 1 ? '' : 's'})`,
          customerName: user?.name || 'Pet Parent',
          customerEmail: user?.email || '',
          customerPhone: user?.phone || '',
        });
      }

      const finalMethod = remainingPayable <= 0 && walletUsedAmount > 0
        ? 'WALLET'
        : useCod
          ? 'COD'
          : 'RAZORPAY_ONLINE';

      const order = await placeOrder({
        customerName: user?.name || 'Pet Parent',
        customerEmail: user?.email || '',
        customerPhone: user?.phone || '',
        subtotal: Math.max(0, subtotal - discountAmount),
        deliveryFee,
        gstRate,
        gstAmount,
        tip: tipAmount,
        walletUsed: walletUsedAmount,
        total: finalPayable,
        items: cartItems,
        deliveryAddress: [addressLine.trim(), selectedLocation?.area, selectedLocation?.city].filter(Boolean).join(', '),
        shippingAddress: {
          label: selectedLocation?.label || 'Home',
          street: addressLine.trim(),
          city: selectedLocation?.city || '',
          pincode: selectedLocation?.pincode || '',
          lat: selectedLocation?.lat ?? undefined,
          lng: selectedLocation?.lng ?? undefined
        },
        paymentMethod: finalMethod,
        ...paymentProof,
      });
      clearCart();
      navigation.replace('OrderSuccess', { order });
    } catch (e) {
      Alert.alert('Order Failed', e.message || 'Could not place your order. Please try again.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <View ref={containerRef} collapsable={false} onLayout={onContainerLayout} style={[styles.container, { paddingBottom: kbBottom }]}>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, { paddingBottom: 110 + Math.max(insets.bottom, 12) }]}>
        {/* Delivery Address Card */}
        <View style={styles.card}>
          <View style={styles.addressHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <Ionicons name="location" size={20} color={colors.primaryDark} />
              <Text style={styles.cardTitle}>Delivery Address</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <TouchableOpacity
                style={styles.locateMeBtn}
                onPress={handleLocateMe}
                disabled={locatingMe}
                activeOpacity={0.85}
              >
                {locatingMe ? (
                  <ActivityIndicator size="small" color="#0F172A" />
                ) : (
                  <Ionicons name="navigate" size={13} color="#0F172A" />
                )}
                <Text style={styles.locateMeText}>Locate Me</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.changePinBtn}
                onPress={() => setPinModalOpen(true)}
                activeOpacity={0.85}
              >
                <Ionicons name="pin" size={13} color="#0F172A" />
                <Text style={styles.changePinText}>Pin</Text>
              </TouchableOpacity>
            </View>
          </View>
          <Text style={styles.cityText}>
            {[selectedLocation?.area, selectedLocation?.city].filter(Boolean).join(', ') || 'Select Location'}
            {selectedLocation?.pincode ? ` (${selectedLocation.pincode})` : ''}
          </Text>
          <TextInput
            style={styles.addressInput}
            value={addressLine}
            onChangeText={setAddressLine}
            placeholder="Flat, House No, Street name"
            multiline
          />
          <View style={styles.linkPinRow}>
            <TextInput
              style={styles.linkPinInput}
              value={checkoutMapsLink}
              onChangeText={setCheckoutMapsLink}
              placeholder="Paste Google Maps link or tap Locate Me"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
            />
            <TouchableOpacity
              style={[styles.linkPinBtn, pinningLink && { opacity: 0.6 }]}
              onPress={handlePinCheckoutLink}
              disabled={pinningLink}
              activeOpacity={0.85}
            >
              {pinningLink ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={styles.linkPinBtnText}>Pin Link</Text>
              )}
            </TouchableOpacity>
          </View>
          <Text style={styles.areaNote}>
            Delivering to: {selectedLocation?.area || 'Current Location'}
            {selectedLocation?.lat != null && selectedLocation?.lng != null
              ? ` (${Number(selectedLocation.lat).toFixed(4)}, ${Number(selectedLocation.lng).toFixed(4)})`
              : ''}
          </Text>
        </View>

        {/* Delivery Slot */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="flash" size={20} color="#EAB308" />
            <Text style={styles.cardTitle}>Delivery Speed</Text>
          </View>
          <View style={styles.speedOptionActive}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.speedTitle}>⚡ 15-Minute Priority Flash</Text>
              <Text style={styles.speedSubtitle}>Delivered straight from nearest verified store</Text>
            </View>
            {deliveryFee > 0 && (
              <Text style={styles.freeText}>₹{deliveryFee}</Text>
            )}
          </View>
        </View>

        {/* Payment Methods & Wallet Checkbox */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="card" size={20} color={colors.secondary} />
            <Text style={styles.cardTitle}>Payment Method</Text>
          </View>

          {Number(walletBalance || 0) > 0 && (
            <TouchableOpacity
              style={[styles.walletCheckRow, useWallet && styles.walletCheckRowActive]}
              onPress={() => setUseWallet((prev) => !prev)}
              activeOpacity={0.85}
            >
              <Ionicons
                name={useWallet ? 'checkbox' : 'square-outline'}
                size={22}
                color={useWallet ? '#15803D' : '#64748B'}
              />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.payOptionTitle}>
                  Use Paws Near Wallet (Available: ₹{Number(walletBalance || 0).toLocaleString('en-IN')})
                </Text>
                <Text style={styles.payOptionSubtitle}>
                  {useWallet
                    ? `Deducting ₹${walletUsedAmount} from Wallet • Remaining ₹${remainingPayable}`
                    : 'Tick to deduct from your wallet balance'}
                </Text>
              </View>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.payOption, (!isCodEligible || selectedPayMode === 'ONLINE') && styles.payOptionActive]}
            onPress={() => setSelectedPayMode('ONLINE')}
            activeOpacity={0.85}
          >
            <Ionicons name="qr-code" size={20} color={(!isCodEligible || selectedPayMode === 'ONLINE') ? colors.primaryDark : '#64748B'} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.payOptionTitle}>UPI, Cards & NetBanking (Razorpay)</Text>
              <Text style={styles.payOptionSubtitle}>Instant 100% secure online payment</Text>
            </View>
            <Ionicons
              name={(!isCodEligible || selectedPayMode === 'ONLINE') ? 'checkmark-circle' : 'ellipse-outline'}
              size={20}
              color={(!isCodEligible || selectedPayMode === 'ONLINE') ? colors.primaryDark : '#94A3B8'}
            />
          </TouchableOpacity>

          {isCodEligible && (
            <TouchableOpacity
              style={[
                styles.payOption,
                { marginTop: 10 },
                selectedPayMode === 'COD' && { borderColor: '#16A34A', backgroundColor: '#F0FDF4' },
              ]}
              onPress={() => setSelectedPayMode('COD')}
              activeOpacity={0.85}
            >
              <Ionicons name="cash-outline" size={20} color={selectedPayMode === 'COD' ? '#15803D' : '#64748B'} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.payOptionTitle}>Cash on Delivery (COD)</Text>
                <Text style={styles.payOptionSubtitle}>Pay cash to Delivery Captain on arrival (Products only)</Text>
              </View>
              <Ionicons
                name={selectedPayMode === 'COD' ? 'checkmark-circle' : 'ellipse-outline'}
                size={20}
                color={selectedPayMode === 'COD' ? '#15803D' : '#94A3B8'}
              />
            </TouchableOpacity>
          )}
        </View>

        {/* Delivery Captain Tip Section */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="heart" size={20} color="#EF4444" />
            <Text style={styles.cardTitle}>Tip Your Delivery Captain</Text>
          </View>
          <Text style={styles.tipSubtitle}>
            100% of your tip goes directly to your rider for fast 15-min flash delivery!
          </Text>

          <View style={styles.tipControlsRow}>
            <TouchableOpacity
              style={[styles.noTipBtn, tipAmount === 0 && styles.tipPillActive]}
              onPress={() => {
                setTipAmount(0);
                setCustomTipText('');
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.tipPillText, tipAmount === 0 && styles.tipPillTextActive]}>
                No Tip
              </Text>
            </TouchableOpacity>

            <View style={[styles.tipInputWrap, tipAmount > 0 && styles.tipInputWrapActive]}>
              <Text style={styles.tipCurrency}>₹</Text>
              <TextInput
                style={styles.tipTextInput}
                value={customTipText}
                onChangeText={(txt) => {
                  const cleaned = txt.replace(/[^0-9]/g, '');
                  setCustomTipText(cleaned);
                  setTipAmount(cleaned ? Math.max(0, parseInt(cleaned, 10) || 0) : 0);
                }}
                placeholder="Enter tip amount"
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                maxLength={5}
              />
            </View>
          </View>
        </View>

        {/* Order Summary */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Order Summary ({cartItems.length} items)</Text>
          {cartItems.map((item, idx) => (
            <View key={idx} style={styles.summaryRow}>
              <Text style={styles.summaryItemText} numberOfLines={1}>{item.quantity}x {item.name}</Text>
              <Text style={styles.summaryItemPrice}>₹{item.price * item.quantity}</Text>
            </View>
          ))}
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryItemText, { fontWeight: '700', color: colors.textPrimary }]}>Product Amount</Text>
            <Text style={styles.summaryItemPrice}>₹{subtotal}</Text>
          </View>
          {discountAmount > 0 && (
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryItemText, { color: '#15803D', fontWeight: '700' }]}>Coupon Discount</Text>
              <Text style={[styles.summaryItemPrice, { color: '#15803D', fontWeight: '800' }]}>-₹{discountAmount}</Text>
            </View>
          )}
          {vendorBillingBreakdown.length > 1 ? (
            vendorBillingBreakdown.map((vb) => (
              <React.Fragment key={vb.vendorKey}>
                {vb.gstAmount > 0 && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryItemText}>{vb.storeName} GST ({vb.gstRate}%)</Text>
                    <Text style={styles.summaryItemPrice}>₹{vb.gstAmount}</Text>
                  </View>
                )}
                {vb.deliveryFee > 0 && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryItemText}>{vb.storeName} Delivery</Text>
                    <Text style={styles.summaryItemPrice}>₹{vb.deliveryFee}</Text>
                  </View>
                )}
              </React.Fragment>
            ))
          ) : (
            <>
              {gstAmount > 0 && (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryItemText}>GST ({gstRate}% on Products)</Text>
                  <Text style={styles.summaryItemPrice}>₹{gstAmount}</Text>
                </View>
              )}
              {deliveryFee > 0 && (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryItemText}>Delivery Amount</Text>
                  <Text style={styles.summaryItemPrice}>₹{deliveryFee}</Text>
                </View>
              )}
            </>
          )}
          {tipAmount > 0 && (
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryItemText, { color: '#EF4444', fontWeight: '700' }]}>Rider Tip ❤️</Text>
              <Text style={[styles.summaryItemPrice, { color: '#EF4444', fontWeight: '800' }]}>+₹{tipAmount}</Text>
            </View>
          )}
          {walletUsedAmount > 0 && (
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryItemText, { color: '#15803D', fontWeight: '700' }]}>Wallet Balance Used</Text>
              <Text style={[styles.summaryItemPrice, { color: '#15803D', fontWeight: '800' }]}>-₹{walletUsedAmount}</Text>
            </View>
          )}
          <View style={styles.divider} />
          <View style={styles.summaryTotalRow}>
            <Text style={styles.summaryTotalLabel}>{walletUsedAmount > 0 ? 'Remaining Payable' : 'Total Payable'}</Text>
            <Text style={styles.summaryTotalValue}>₹{remainingPayable}</Text>
          </View>
        </View>
      </ScrollView>

      {/* Place Order CTA */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        <View style={{ paddingRight: 10 }}>
          <Text style={styles.amountLabel}>To Pay</Text>
          <Text style={styles.amountValue}>₹{remainingPayable}</Text>
        </View>
        <TouchableOpacity
          style={[styles.placeOrderBtn, loading && { opacity: 0.65 }]}
          onPress={handlePlaceOrder}
          disabled={loading}
        >
          <Text style={styles.placeOrderBtnText} numberOfLines={1}>
            {loading
              ? 'Placing Order...'
              : remainingPayable <= 0 && walletUsedAmount > 0
                ? `Pay ₹${walletUsedAmount} via Wallet`
                : isCodEligible && selectedPayMode === 'COD'
                  ? `Place COD Order (₹${remainingPayable})`
                  : `Pay Online (₹${remainingPayable})`}
          </Text>
        </TouchableOpacity>
      </View>
      <LocationPinModal visible={pinModalOpen} onClose={() => setPinModalOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    padding: 16,
    paddingBottom: 100,
    gap: 12,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  cityText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 6,
  },
  walletCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    marginBottom: 10,
  },
  walletCheckRowActive: {
    borderColor: '#16A34A',
    backgroundColor: '#DCFCE7',
  },
  addressInput: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 10,
    padding: 10,
    fontSize: 13,
    color: colors.textPrimary,
  },
  areaNote: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 6,
  },
  speedOptionActive: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  speedTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#92400E',
  },
  speedSubtitle: {
    fontSize: 11,
    color: '#B45309',
  },
  freeText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#15803D',
  },
  payOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceSecondary,
    padding: 12,
    borderRadius: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  payOptionActive: {
    borderColor: colors.primaryDark,
    backgroundColor: '#FFF8E7',
  },
  payOptionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  payOptionSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 4,
  },
  summaryItemText: {
    fontSize: 12,
    color: colors.textSecondary,
    flex: 1,
    paddingRight: 10,
  },
  summaryItemPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginVertical: 10,
  },
  summaryTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryTotalLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  summaryTotalValue: {
    fontSize: 16,
    fontWeight: '900',
    color: colors.primaryDark,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  amountLabel: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  amountValue: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  placeOrderBtn: {
    flex: 1,
    backgroundColor: colors.primaryDark,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeOrderBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
  },
  tipSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    marginBottom: 10,
  },
  tipPillRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tipControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  noTipBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  tipInputWrapActive: {
    borderColor: '#EF4444',
    backgroundColor: '#FEF2F2',
  },
  tipCurrency: {
    fontSize: 15,
    fontWeight: '900',
    color: colors.textPrimary,
    marginRight: 6,
  },
  tipTextInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
    paddingVertical: 2,
  },
  tipPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipPillActive: {
    backgroundColor: '#FEE2E2',
    borderColor: '#EF4444',
  },
  tipPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  tipPillTextActive: {
    color: '#DC2626',
    fontWeight: '900',
  },
  addressHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  locateMeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFB703',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  locateMeText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#0F172A',
  },
  changePinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
  },
  changePinText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  linkPinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  linkPinInput: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 11.5,
    color: colors.textPrimary,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  linkPinBtn: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkPinBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
});

