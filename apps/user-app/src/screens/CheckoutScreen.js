import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useOrder } from '../context/OrderContext';
import { colors } from '../theme/colors';
import { useKeyboardInset } from '../components/SafeScreen';
import { collectRazorpayPayment } from '../utils/razorpayCheckout';

export default function CheckoutScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { kbBottom, onContainerLayout } = useKeyboardInset(true);
  const {
    cartItems,
    subtotal,
    discountAmount,
    deliveryFee,
    gstRate,
    gstAmount,
    refreshBillingSettings,
    total,
    clearCart
  } = useCart();
  const { selectedLocation, user } = useAuth();
  const { placeOrder } = useOrder();

  const [paymentMethod, setPaymentMethod] = useState('online'); // online | cod
  const [addressLine, setAddressLine] = useState(
    selectedLocation?.formattedAddress || selectedLocation?.area || ''
  );
  const [tipAmount, setTipAmount] = useState(0);
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    refreshBillingSettings?.();
    const unsub = navigation?.addListener?.('focus', () => {
      refreshBillingSettings?.();
    });
    return unsub;
  }, [navigation, refreshBillingSettings]);

  const finalPayable = total + tipAmount;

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
      if (paymentMethod === 'online') {
        paymentProof = await collectRazorpayPayment({
          amount: finalPayable,
          description: `PAWS NEAR Order (${cartItems.length} item${cartItems.length === 1 ? '' : 's'})`,
          customerName: user?.name || 'Pet Parent',
          customerEmail: user?.email || '',
          customerPhone: user?.phone || '',
        });
      }

      const order = await placeOrder({
        customerName: user?.name || 'Pet Parent',
        customerEmail: user?.email || '',
        customerPhone: user?.phone || '',
        subtotal: Math.max(0, subtotal - discountAmount),
        deliveryFee,
        gstRate,
        gstAmount,
        tip: tipAmount,
        total: finalPayable,
        items: cartItems,
        deliveryAddress: `${addressLine.trim()}, ${selectedLocation?.area || ''}, ${selectedLocation?.city || 'Hyderabad'}`,
        shippingAddress: {
          label: selectedLocation?.label || 'Home',
          street: addressLine.trim(),
          city: selectedLocation?.city || 'Hyderabad',
          pincode: selectedLocation?.pincode || '500034',
          lat: selectedLocation?.lat ?? undefined,
          lng: selectedLocation?.lng ?? undefined
        },
        paymentMethod: paymentMethod === 'online' ? 'RAZORPAY_ONLINE' : 'COD',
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
    <View onLayout={onContainerLayout} style={[styles.container, { paddingBottom: kbBottom }]}>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, { paddingBottom: 110 + Math.max(insets.bottom, 12) }]}>
        {/* Delivery Address Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="location" size={20} color={colors.primaryDark} />
            <Text style={styles.cardTitle}>Delivery Address</Text>
          </View>
          <Text style={styles.cityText}>{selectedLocation.city} ({selectedLocation.pincode})</Text>
          <TextInput
            style={styles.addressInput}
            value={addressLine}
            onChangeText={setAddressLine}
            placeholder="Flat, House No, Street name"
          />
          <Text style={styles.areaNote}>Delivering to: {selectedLocation.area}</Text>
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

        {/* Payment Methods */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="card" size={20} color={colors.secondary} />
            <Text style={styles.cardTitle}>Payment Method</Text>
          </View>

          <TouchableOpacity
            style={[styles.payOption, paymentMethod === 'online' && styles.payOptionActive]}
            onPress={() => setPaymentMethod('online')}
          >
            <Ionicons name="qr-code" size={20} color={colors.primaryDark} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.payOptionTitle}>UPI, Cards & NetBanking (Razorpay)</Text>
              <Text style={styles.payOptionSubtitle}>Instant 100% secure payment</Text>
            </View>
            {paymentMethod === 'online' && (
              <Ionicons name="checkmark-circle" size={20} color={colors.primaryDark} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.payOption, paymentMethod === 'cod' && styles.payOptionActive]}
            onPress={() => setPaymentMethod('cod')}
          >
            <Ionicons name="cash" size={20} color={colors.accent} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.payOptionTitle}>Cash on Delivery (COD)</Text>
              <Text style={styles.payOptionSubtitle}>Pay cash or scan QR upon rider arrival</Text>
            </View>
            {paymentMethod === 'cod' && (
              <Ionicons name="checkmark-circle" size={20} color={colors.primaryDark} />
            )}
          </TouchableOpacity>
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

          <View style={styles.tipPillRow}>
            {[
              { label: 'No Tip', amount: 0 },
              { label: '₹20 😊', amount: 20 },
              { label: '₹30 ❤️', amount: 30 },
              { label: '₹50 ⭐', amount: 50 }
            ].map(pill => (
              <TouchableOpacity
                key={pill.amount}
                style={[styles.tipPill, tipAmount === pill.amount && styles.tipPillActive]}
                onPress={() => setTipAmount(pill.amount)}
                activeOpacity={0.8}
              >
                <Text style={[styles.tipPillText, tipAmount === pill.amount && styles.tipPillTextActive]}>
                  {pill.label}
                </Text>
              </TouchableOpacity>
            ))}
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
          {tipAmount > 0 && (
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryItemText, { color: '#EF4444', fontWeight: '700' }]}>Rider Tip ❤️</Text>
              <Text style={[styles.summaryItemPrice, { color: '#EF4444', fontWeight: '800' }]}>+₹{tipAmount}</Text>
            </View>
          )}
          <View style={styles.divider} />
          <View style={styles.summaryTotalRow}>
            <Text style={styles.summaryTotalLabel}>Total Payable</Text>
            <Text style={styles.summaryTotalValue}>₹{finalPayable}</Text>
          </View>
        </View>
      </ScrollView>

      {/* Place Order CTA */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        <View style={{ paddingRight: 10 }}>
          <Text style={styles.amountLabel}>Total Payable</Text>
          <Text style={styles.amountValue}>₹{finalPayable}</Text>
        </View>
        <TouchableOpacity
          style={[styles.placeOrderBtn, loading && { opacity: 0.65 }]}
          onPress={handlePlaceOrder}
          disabled={loading}
        >
          <Text style={styles.placeOrderBtnText} numberOfLines={1}>
            {loading
              ? 'Placing Order...'
              : paymentMethod === 'cod'
                ? `Place COD Order (₹${finalPayable})`
                : `Pay Online (₹${finalPayable})`}
          </Text>
        </TouchableOpacity>
      </View>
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
});

