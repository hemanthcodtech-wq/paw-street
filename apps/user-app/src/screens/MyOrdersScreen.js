import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  Image,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOrder } from '../context/OrderContext';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';

const STATUS_BADGE = {
  placed: { label: 'ORDER PLACED', bg: '#FEF3C7', text: '#92400E' },
  pending: { label: 'PENDING', bg: '#FEF3C7', text: '#92400E' },
  confirmed: { label: 'ORDER CONFIRMED', bg: '#DBEAFE', text: '#1E40AF' },
  store_preparing: { label: 'ORDER CONFIRMED', bg: '#DBEAFE', text: '#1E40AF' },
  assigned_rider: { label: 'RIDER ASSIGNED', bg: '#E0E7FF', text: '#3730A3' },
  accepted: { label: 'RIDER ACCEPTED', bg: '#E0E7FF', text: '#3730A3' },
  picked_up: { label: 'OUT FOR DELIVERY', bg: '#EDE9FE', text: '#5B21B6' },
  out_for_delivery: { label: 'OUT FOR DELIVERY', bg: '#EDE9FE', text: '#5B21B6' },
  arrived: { label: 'ARRIVED AT LOCATION', bg: '#DCFCE7', text: '#166534' },
  delivered: { label: 'DELIVERED', bg: '#DCFCE7', text: '#166534' },
  cancelled: { label: 'CANCELLED', bg: '#FEE2E2', text: '#991B1B' },
};

export default function MyOrdersScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { orders, refreshOrders, cancelOrder, submitRefundCancel, walletBalance } = useOrder();
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);

  // Dual Refund Cancel Modal State
  const [refundOrderTarget, setRefundOrderTarget] = useState(null);
  const [refundMode, setRefundMode] = useState('wallet'); // 'wallet' | 'account'
  const [payoutMethod, setPayoutMethod] = useState('upi'); // 'upi' | 'bank' | 'qr'
  const [enteredOrderCode, setEnteredOrderCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [qrImage, setQrImage] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [paymentProofRef, setPaymentProofRef] = useState('');
  const [paymentProofImage, setPaymentProofImage] = useState('');
  const [reason, setReason] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);

  const load = useCallback(async () => {
    try {
      await refreshOrders?.();
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshOrders]);

  useEffect(() => {
    load();
    const unsub = navigation?.addListener?.('focus', load);
    return unsub;
  }, [navigation, load]);

  const openRefundModal = (ord) => {
    setRefundOrderTarget(ord);
    setRefundMode('wallet');
    setPayoutMethod('upi');
    setEnteredOrderCode('');
    setUpiId('');
    setQrImage('');
    setAccountHolder('');
    setBankName('');
    setAccountNumber('');
    setIfscCode('');
    setPaymentProofRef(ord?.payment?.razorpayPaymentId || '');
    setPaymentProofImage('');
    setReason('');
    setCustomerEmail(ord?.customerEmail || user?.email || '');
  };

  const pickImageAsDataUri = async (onPick) => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Needed', 'Please allow photo library access to upload this image.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.5,
        base64: true,
      });
      if (!res.canceled && res.assets?.[0]) {
        const a = res.assets[0];
        onPick(a.base64 ? `data:image/jpeg;base64,${a.base64}` : a.uri);
      }
    } catch (_) {
      Alert.alert('Error', 'Could not select image.');
    }
  };

  const handleSubmitRefund = async () => {
    if (!refundOrderTarget) return;
    const expectedCode = String(refundOrderTarget.orderId || refundOrderTarget.id || '').trim();
    const typedCode = enteredOrderCode.trim().replace(/^#/, '');
    if (!typedCode || typedCode.toLowerCase() !== expectedCode.replace(/^#/, '').toLowerCase()) {
      Alert.alert('Order ID Required', `Please enter the exact Order ID (${expectedCode}) to submit your cancellation & refund.`);
      return;
    }

    if (refundMode === 'account') {
      if (!paymentProofImage && !paymentProofRef.trim()) {
        Alert.alert('Payment Proof Required', 'Please upload payment screenshot proof or enter your Razorpay Payment ID / UTR.');
        return;
      }
      if (payoutMethod === 'upi' && !upiId.trim()) {
        Alert.alert('UPI ID Required', 'Please enter your UPI ID.');
        return;
      }
      if (payoutMethod === 'qr' && !qrImage) {
        Alert.alert('QR Code Required', 'Please upload your payment QR code image.');
        return;
      }
      if (payoutMethod === 'bank' && (!accountHolder.trim() || !bankName.trim() || !accountNumber.trim() || !ifscCode.trim())) {
        Alert.alert('Bank Details Required', 'Please fill Account Holder, Bank Name, Account Number, and IFSC Code.');
        return;
      }
    }

    setSubmittingRefund(true);
    try {
      const res = await submitRefundCancel({
        orderId: refundOrderTarget._id || refundOrderTarget.orderId || refundOrderTarget.id,
        enteredOrderCode: typedCode,
        refundMode,
        payoutMethod: refundMode === 'wallet' ? 'wallet' : payoutMethod,
        upiId: upiId.trim(),
        qrImage,
        bankDetails: {
          accountHolder: accountHolder.trim(),
          bankName: bankName.trim(),
          accountNumber: accountNumber.trim(),
          ifscCode: ifscCode.trim().toUpperCase(),
        },
        paymentProofImage,
        paymentProofRef: paymentProofRef.trim(),
        reason: reason.trim() || 'Cancelled by customer',
        customerEmail: customerEmail.trim(),
      });
      setRefundOrderTarget(null);
      Alert.alert(
        refundMode === 'wallet' ? 'Refunded to Wallet!' : 'Refund Request Sent!',
        res?.message || 'Your order has been cancelled.',
        [
          {
            text: 'View Refund Orders',
            onPress: () => navigation.navigate('RefundOrders'),
          },
          { text: 'OK' },
        ]
      );
    } catch (e) {
      Alert.alert('Refund Error', e.message || 'Could not process refund request.');
    } finally {
      setSubmittingRefund(false);
    }
  };

  return (
    <SafeScreen backgroundColor={colors.background}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>My Orders</Text>
            <Text style={styles.headerSub} numberOfLines={1}>Track Order ID, OTP &amp; live delivery</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.headerPill} onPress={() => navigation.navigate('Wallet')} activeOpacity={0.85}>
              <Ionicons name="wallet" size={13} color="#0F172A" />
              <Text style={styles.headerPillText}>₹{Number(walletBalance || 0).toLocaleString('en-IN')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.refundOrdersPill} onPress={() => navigation.navigate('RefundOrders')} activeOpacity={0.85}>
              <Text style={styles.refundOrdersPillText}>Refund Orders</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 110 + insets.bottom }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            colors={[colors.primaryDark]}
            tintColor={colors.primaryDark}
          />
        }
      >
        {loading && (!orders || orders.length === 0) ? (
          <ActivityIndicator size="large" color={colors.primaryDark} style={{ marginTop: 48 }} />
        ) : !orders || orders.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="receipt-outline" size={48} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Orders Yet</Text>
            <Text style={styles.emptySub}>
              Once you place a product or service order, it will appear here with a unique Order ID for live tracking.
            </Text>
            <TouchableOpacity
              style={styles.shopBtn}
              onPress={() => navigation.navigate('CatalogTab')}
            >
              <Text style={styles.shopBtnText}>Browse Shop →</Text>
            </TouchableOpacity>
          </View>
        ) : (
          orders.map((ord) => {
            const stKey = String(ord.status || 'placed').toLowerCase().replace(/\s+/g, '_');
            const badge = STATUS_BADGE[stKey] || STATUS_BADGE.placed;
            const itemsList = Array.isArray(ord.items) ? ord.items : [];
            const otp = ord.deliveryOtp || ord.otp || '';
            const payMethod = String(ord.payment?.method || 'RAZORPAY_ONLINE').toUpperCase();
            const payStatus = String(ord.payment?.status || '').toLowerCase();
            const walletUsed = Number(ord.pricing?.walletUsed || 0);
            const isPaidOrder = payStatus === 'paid' || payMethod === 'RAZORPAY_ONLINE' || payMethod === 'WALLET' || walletUsed > 0;

            // Cancel is strictly allowed ONLY BEFORE rider assignment!
            const riderAssigned = Boolean(
              ord.assignedRider ||
              ord.assignedDeliveryBoyId ||
              ['assigned_rider', 'accepted', 'picked_up', 'out_for_delivery', 'arrived'].includes(stKey)
            );
            const canCancel = !riderAssigned && !['delivered', 'completed', 'cancelled'].includes(stKey);
            const ordKey = ord._id || ord.orderId || ord.id;
            const displayOrderCode = ord.orderId || ord.id;

            const handleCancelOrder = () => {
              if (isPaidOrder) {
                openRefundModal(ord);
                return;
              }
              Alert.alert(
                'Cancel Order',
                `Are you sure you want to cancel COD order #${displayOrderCode}?`,
                [
                  { text: 'Keep Order', style: 'cancel' },
                  {
                    text: 'Cancel Order',
                    style: 'destructive',
                    onPress: async () => {
                      setCancellingId(ordKey);
                      try {
                        await cancelOrder(ordKey, 'Cancelled by customer');
                        Alert.alert('Order Cancelled', `Order #${displayOrderCode} has been cancelled.`);
                      } catch (e) {
                        Alert.alert('Cannot Cancel', e.message || 'Could not cancel this order.');
                      } finally {
                        setCancellingId(null);
                      }
                    },
                  },
                ]
              );
            };

            return (
              <View key={ord._id || ord.id} style={styles.orderCard}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <View style={styles.orderIdPillRow}>
                      <Text style={styles.orderId}>Order ID: #{displayOrderCode}</Text>
                    </View>
                    <Text style={styles.orderDate}>{ord.date}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.statusBadgeText, { color: badge.text }]}>{badge.label}</Text>
                  </View>
                </View>

                {!!ord.store?.name && (
                  <View style={styles.storeRow}>
                    <Ionicons name="storefront-outline" size={14} color={colors.primaryDark} />
                    <Text style={styles.storeName}>{ord.store.name}</Text>
                  </View>
                )}

                <View style={styles.itemsBox}>
                  {itemsList.map((it, idx) => (
                    <View key={idx} style={styles.itemRow}>
                      <Text style={styles.itemTitle} numberOfLines={1}>
                        • {it.quantity || 1}x {it.title || it.name || 'Item'}
                      </Text>
                      <Text style={styles.itemPrice}>₹{Number(it.price || 0) * Number(it.quantity || 1)}</Text>
                    </View>
                  ))}
                </View>

                <View style={styles.metaRow}>
                  <Text style={styles.totalText}>
                    Total: ₹{ord.total} ({payMethod === 'COD' ? 'Cash on Delivery' : payMethod === 'WALLET' ? 'Wallet Paid' : 'Online Paid'})
                  </Text>
                  {otp && otp !== '----' && stKey !== 'delivered' && stKey !== 'cancelled' && (
                    <View style={styles.otpPill}>
                      <Text style={styles.otpText}>OTP: {otp}</Text>
                    </View>
                  )}
                </View>

                {stKey === 'cancelled' && !!ord.payment?.refundStatus && (
                  <View style={styles.refundBanner}>
                    <Ionicons name="refresh-circle" size={16} color="#15803D" />
                    <Text style={styles.refundBannerText}>
                      {ord.payment.refundStatus === 'refunded'
                        ? `Refunded ₹${ord.payment.refundedAmount || ord.total}`
                        : ord.payment.refundStatus === 'pending_admin'
                        ? `Account Refund Pending Approval (₹${ord.payment.refundedAmount || ord.total})`
                        : `Refund Status: ${ord.payment.refundStatus}`}
                    </Text>
                  </View>
                )}

                <View style={styles.cardActionsRow}>
                  <TouchableOpacity
                    style={[styles.trackBtn, { flex: 1 }]}
                    activeOpacity={0.85}
                    onPress={() => navigation.navigate('OrderTracking', { order: ord })}
                  >
                    <Ionicons name="navigate" size={16} color="#0F172A" />
                    <Text style={styles.trackBtnText}>Track Order</Text>
                  </TouchableOpacity>
                  {canCancel && (
                    <TouchableOpacity
                      style={styles.cancelBtn}
                      activeOpacity={0.85}
                      disabled={cancellingId === ordKey}
                      onPress={handleCancelOrder}
                    >
                      {cancellingId === ordKey ? (
                        <ActivityIndicator size="small" color="#DC2626" />
                      ) : (
                        <>
                          <Ionicons name="close-circle-outline" size={16} color="#DC2626" />
                          <Text style={styles.cancelBtnText}>Cancel</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Zepto-Style Dual Refund Request Modal */}
      <Modal
        visible={Boolean(refundOrderTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => setRefundOrderTarget(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.modalTitle} numberOfLines={1}>Cancel &amp; Refund Order</Text>
                <Text style={styles.modalSub} numberOfLines={1}>
                  Order #{refundOrderTarget?.orderId || refundOrderTarget?.id} • ₹{refundOrderTarget?.total || 0}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setRefundOrderTarget(null)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color="#0F172A" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* Mandatory Order ID Confirmation */}
              <Text style={styles.fieldLabel}>
                Enter Order ID to Confirm ({refundOrderTarget?.orderId || refundOrderTarget?.id}) *
              </Text>
              <TextInput
                style={styles.input}
                placeholder={`Type ${refundOrderTarget?.orderId || 'ORD-XXXXXX'}`}
                value={enteredOrderCode}
                onChangeText={setEnteredOrderCode}
                autoCapitalize="characters"
              />

              {/* Choose Refund Destination: Wallet vs Account */}
              <Text style={styles.fieldLabel}>Choose Refund Option *</Text>
              <View style={styles.modeRow}>
                <TouchableOpacity
                  style={[styles.modeBtn, refundMode === 'wallet' && styles.modeBtnActive]}
                  onPress={() => setRefundMode('wallet')}
                  activeOpacity={0.85}
                >
                  <Ionicons name="wallet" size={18} color={refundMode === 'wallet' ? '#0F172A' : '#64748B'} />
                  <Text style={[styles.modeBtnTitle, refundMode === 'wallet' && { color: '#0F172A' }]}>
                    Credit to Wallet
                  </Text>
                  <Text style={styles.modeBtnSub}>Instant 100% credit</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modeBtn, refundMode === 'account' && styles.modeBtnActive]}
                  onPress={() => setRefundMode('account')}
                  activeOpacity={0.85}
                >
                  <Ionicons name="card" size={18} color={refundMode === 'account' ? '#0F172A' : '#64748B'} />
                  <Text style={[styles.modeBtnTitle, refundMode === 'account' && { color: '#0F172A' }]}>
                    Credit to Account
                  </Text>
                  <Text style={styles.modeBtnSub}>UPI / Bank / QR</Text>
                </TouchableOpacity>
              </View>

              {refundMode === 'wallet' ? (
                <View style={styles.walletInstantBox}>
                  <Ionicons name="flash" size={18} color="#15803D" />
                  <Text style={styles.walletInstantText}>
                    ₹{refundOrderTarget?.total || 0} will be added immediately to your Paws Near Wallet upon cancellation. Use it on your next order at Checkout!
                  </Text>
                </View>
              ) : (
                <View style={{ marginTop: 6 }}>
                  <Text style={styles.fieldLabel}>Cancellation Reason &amp; Email</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Reason for cancellation"
                    value={reason}
                    onChangeText={setReason}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Email for refund updates"
                    value={customerEmail}
                    onChangeText={setCustomerEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />

                  <Text style={styles.fieldLabel}>Payment Proof (Screenshot or Payment ID / UTR) *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Razorpay Payment ID / UTR Reference"
                    value={paymentProofRef}
                    onChangeText={setPaymentProofRef}
                  />
                  <TouchableOpacity
                    style={styles.uploadBtn}
                    onPress={() => pickImageAsDataUri(setPaymentProofImage)}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="cloud-upload-outline" size={18} color="#0F172A" />
                    <Text style={styles.uploadBtnText}>
                      {paymentProofImage ? 'Payment Screenshot Uploaded ✓ (Tap to change)' : 'Upload Payment Screenshot Proof'}
                    </Text>
                  </TouchableOpacity>
                  {!!paymentProofImage && (
                    <Image source={{ uri: paymentProofImage }} style={styles.proofThumb} />
                  )}

                  {/* 3 Payout Tabs: UPI ID | Bank Details | QR Code */}
                  <Text style={styles.fieldLabel}>Refund Receiving Method (Choose 1 Tab) *</Text>
                  <View style={styles.tabRow}>
                    {[
                      { key: 'upi', label: 'UPI ID' },
                      { key: 'bank', label: 'Bank Details' },
                      { key: 'qr', label: 'QR Code' },
                    ].map((t) => (
                      <TouchableOpacity
                        key={t.key}
                        style={[styles.payoutTab, payoutMethod === t.key && styles.payoutTabActive]}
                        onPress={() => setPayoutMethod(t.key)}
                        activeOpacity={0.85}
                      >
                        <Text
                          style={[styles.payoutTabText, payoutMethod === t.key && styles.payoutTabTextActive]}
                          numberOfLines={1}
                        >
                          {t.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {payoutMethod === 'upi' && (
                    <TextInput
                      style={styles.input}
                      placeholder="Enter your UPI ID (e.g. name@okaxis)"
                      value={upiId}
                      onChangeText={setUpiId}
                      autoCapitalize="none"
                    />
                  )}

                  {payoutMethod === 'bank' && (
                    <View>
                      <TextInput
                        style={styles.input}
                        placeholder="Account Holder Name *"
                        value={accountHolder}
                        onChangeText={setAccountHolder}
                      />
                      <TextInput
                        style={styles.input}
                        placeholder="Bank Name *"
                        value={bankName}
                        onChangeText={setBankName}
                      />
                      <TextInput
                        style={styles.input}
                        placeholder="Bank Account Number *"
                        value={accountNumber}
                        onChangeText={setAccountNumber}
                        keyboardType="number-pad"
                      />
                      <TextInput
                        style={styles.input}
                        placeholder="IFSC Code *"
                        value={ifscCode}
                        onChangeText={setIfscCode}
                        autoCapitalize="characters"
                      />
                    </View>
                  )}

                  {payoutMethod === 'qr' && (
                    <View>
                      <TouchableOpacity
                        style={styles.uploadBtn}
                        onPress={() => pickImageAsDataUri(setQrImage)}
                        activeOpacity={0.85}
                      >
                        <Ionicons name="qr-code-outline" size={18} color="#0F172A" />
                        <Text style={styles.uploadBtnText}>
                          {qrImage ? 'QR Code Uploaded ✓ (Tap to change)' : 'Upload Your Payment QR Code'}
                        </Text>
                      </TouchableOpacity>
                      {!!qrImage && <Image source={{ uri: qrImage }} style={styles.qrPreview} />}
                    </View>
                  )}
                </View>
              )}

              <TouchableOpacity
                style={[styles.submitRefundBtn, submittingRefund && { opacity: 0.6 }]}
                onPress={handleSubmitRefund}
                disabled={submittingRefund}
                activeOpacity={0.85}
              >
                {submittingRefund ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitRefundBtnText}>
                    {refundMode === 'wallet'
                      ? `Cancel & Credit ₹${refundOrderTarget?.total || 0} to Wallet`
                      : `Submit Account Refund Request (₹${refundOrderTarget?.total || 0})`}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  headerSub: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  headerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFB703',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
  },
  headerPillText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#0F172A',
  },
  refundOrdersPill: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
  },
  refundOrdersPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 12,
  },
  emptyBox: {
    marginTop: 32,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 28,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 12,
  },
  emptySub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  shopBtn: {
    marginTop: 16,
    backgroundColor: '#FFB703',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  shopBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#0F172A',
  },
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  orderIdPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  orderId: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
  },
  orderDate: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 0,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '900',
  },
  storeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  storeName: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B45309',
  },
  itemsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    gap: 4,
    marginBottom: 10,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
    flex: 1,
    paddingRight: 8,
  },
  itemPrice: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  totalText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  otpPill: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  otpText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#92400E',
  },
  refundBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 10,
  },
  refundBannerText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#15803D',
    flex: 1,
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  trackBtn: {
    backgroundColor: '#FFB703',
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  trackBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#0F172A',
  },
  cancelBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#DC2626',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 18,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 12,
    gap: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  modalSub: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    marginBottom: 8,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  modeBtn: {
    flex: 1,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    gap: 4,
  },
  modeBtnActive: {
    borderColor: '#FFB703',
    backgroundColor: '#FFFBEB',
  },
  modeBtnTitle: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#475569',
    textAlign: 'center',
  },
  modeBtnSub: {
    fontSize: 10.5,
    color: '#64748B',
    textAlign: 'center',
  },
  walletInstantBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    padding: 12,
    marginTop: 4,
  },
  walletInstantText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#166534',
    flex: 1,
    lineHeight: 18,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  uploadBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  proofThumb: {
    width: '100%',
    height: 120,
    borderRadius: 12,
    marginBottom: 10,
    resizeMode: 'cover',
  },
  qrPreview: {
    width: 140,
    height: 140,
    borderRadius: 12,
    alignSelf: 'center',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  payoutTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  payoutTabActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  payoutTabText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  payoutTabTextActive: {
    color: '#FFFFFF',
  },
  submitRefundBtn: {
    marginTop: 12,
    backgroundColor: '#DC2626',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitRefundBtnText: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
});
