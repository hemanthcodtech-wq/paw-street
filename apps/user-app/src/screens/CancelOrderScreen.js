import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useOrder } from '../context/OrderContext';
import { useKeyboardInset } from '../components/SafeScreen';
import { copyToClipboard, readFromClipboard } from '../utils/clipboard';
import { colors } from '../theme/colors';

export default function CancelOrderScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const containerRef = useRef(null);
  const { kbBottom, onContainerLayout } = useKeyboardInset(true, containerRef);
  const { user } = useAuth();
  const { cancelOrder, submitRefundCancel } = useOrder();

  const ord = route?.params?.order || {};
  const ordKey = ord._id || ord.orderId || ord.id;
  const displayOrderCode = String(ord.orderId || ord.id || '').trim();
  const payMethod = String(ord.payment?.method || 'RAZORPAY_ONLINE').toUpperCase();
  const payStatus = String(ord.payment?.status || '').toLowerCase();
  const walletUsed = Number(ord.pricing?.walletUsed || 0);
  const isPaidOrder =
    payStatus === 'paid' || payMethod === 'RAZORPAY_ONLINE' || payMethod === 'WALLET' || walletUsed > 0;
  const totalAmount = Number(ord.total ?? ord.pricing?.total ?? 0);

  const [copiedId, setCopiedId] = useState(false);
  const [refundMode, setRefundMode] = useState('wallet');
  const [payoutMethod, setPayoutMethod] = useState('upi');
  const [enteredOrderCode, setEnteredOrderCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [qrImage, setQrImage] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [paymentProofRef, setPaymentProofRef] = useState(ord?.payment?.razorpayPaymentId || '');
  const [paymentProofImage, setPaymentProofImage] = useState('');
  const [reason, setReason] = useState('');
  const [customerEmail, setCustomerEmail] = useState(ord?.customerEmail || user?.email || '');
  const [submitting, setSubmitting] = useState(false);

  const handleCopyCode = async () => {
    const ok = await copyToClipboard(displayOrderCode);
    if (ok) {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  const handlePasteCode = async () => {
    const text = await readFromClipboard();
    if (text && text.trim()) {
      setEnteredOrderCode(text.trim().replace(/^#/, ''));
    } else {
      setEnteredOrderCode(displayOrderCode);
    }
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

  const handleSubmit = async () => {
    if (!ordKey) {
      Alert.alert('Order Missing', 'Could not identify order.');
      return;
    }

    if (!isPaidOrder) {
      setSubmitting(true);
      try {
        await cancelOrder(ordKey, reason.trim() || 'Cancelled by customer');
        Alert.alert('Order Cancelled', `Order #${displayOrderCode} has been cancelled.`, [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      } catch (e) {
        Alert.alert('Cannot Cancel', e.message || 'Could not cancel this order.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const typedCode = enteredOrderCode.trim().replace(/^#/, '');
    if (!typedCode || typedCode.toLowerCase() !== displayOrderCode.replace(/^#/, '').toLowerCase()) {
      Alert.alert(
        'Order ID Required',
        `Please enter or paste the exact Order ID (${displayOrderCode}) to submit cancellation & refund.`
      );
      return;
    }

    if (refundMode === 'account') {
      if (!paymentProofImage && !paymentProofRef.trim()) {
        Alert.alert(
          'Payment Proof Required',
          'Please upload payment screenshot proof or enter your Razorpay Payment ID / UTR.'
        );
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
      if (
        payoutMethod === 'bank' &&
        (!accountHolder.trim() || !bankName.trim() || !accountNumber.trim() || !ifscCode.trim())
      ) {
        Alert.alert(
          'Bank Details Required',
          'Please fill Account Holder, Bank Name, Account Number, and IFSC Code.'
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await submitRefundCancel({
        orderId: ordKey,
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
      Alert.alert(
        refundMode === 'wallet' ? 'Refunded to Wallet!' : 'Refund Request Sent!',
        res?.message || 'Your order has been cancelled.',
        [
          {
            text: 'View Refund Orders',
            onPress: () => navigation.replace('RefundOrders'),
          },
          {
            text: 'OK',
            onPress: () => navigation.goBack(),
          },
        ]
      );
    } catch (e) {
      Alert.alert('Refund Error', e.message || 'Could not process refund request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View ref={containerRef} collapsable={false} onLayout={onContainerLayout} style={[styles.root, { paddingBottom: kbBottom }]}>
      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 20) + 28 },
        ]}
      >
        {/* Order Summary Banner */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTopRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.summaryLabel}>ORDER ID</Text>
              <Text style={styles.summaryOrderId} selectable>
                #{displayOrderCode}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.copyChip, copiedId && styles.copyChipSuccess]}
              onPress={handleCopyCode}
              activeOpacity={0.85}
            >
              <Ionicons
                name={copiedId ? 'checkmark' : 'copy-outline'}
                size={14}
                color={copiedId ? '#15803D' : '#0F172A'}
              />
              <Text style={[styles.copyChipText, copiedId && { color: '#15803D' }]}>
                {copiedId ? 'Copied' : 'Copy ID'}
              </Text>
            </TouchableOpacity>
          </View>
          <View style={styles.summaryMetaRow}>
            <Text style={styles.summaryStore} numberOfLines={1}>
              {ord.store?.name || 'Pet Store'}
            </Text>
            <Text style={styles.summaryAmount}>
              ₹{totalAmount} • {isPaidOrder ? 'Paid Order' : 'Cash on Delivery'}
            </Text>
          </View>
        </View>

        {!isPaidOrder ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Cancel COD Order</Text>
            <Text style={styles.sectionSub}>
              No online refund is required because this order uses Cash on Delivery.
            </Text>
            <Text style={styles.fieldLabel}>Reason for Cancellation (Optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="Reason for cancellation"
              placeholderTextColor="#94A3B8"
              value={reason}
              onChangeText={setReason}
            />
          </View>
        ) : (
          <View style={styles.sectionCard}>
            <Text style={styles.fieldLabel}>
              Enter or Paste Order ID to Confirm ({displayOrderCode}) *
            </Text>
            <View style={styles.orderIdInputRow}>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                placeholder={`Paste ${displayOrderCode || 'PAWS-XXXXXX'}`}
                placeholderTextColor="#94A3B8"
                value={enteredOrderCode}
                onChangeText={setEnteredOrderCode}
                autoCapitalize="characters"
              />
              <TouchableOpacity
                style={styles.pasteBtn}
                onPress={handlePasteCode}
                activeOpacity={0.85}
              >
                <Ionicons name="clipboard-outline" size={15} color="#0F172A" />
                <Text style={styles.pasteBtnText}>Paste</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Choose Refund Destination *</Text>
            <View style={styles.modeRow}>
              <TouchableOpacity
                style={[styles.modeBtn, refundMode === 'wallet' && styles.modeBtnActive]}
                onPress={() => setRefundMode('wallet')}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="wallet"
                  size={20}
                  color={refundMode === 'wallet' ? '#0F172A' : '#64748B'}
                />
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
                <Ionicons
                  name="card"
                  size={20}
                  color={refundMode === 'account' ? '#0F172A' : '#64748B'}
                />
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
                  ₹{totalAmount} will be added immediately to your Paws Near Wallet upon cancellation. Use it on your next order at Checkout!
                </Text>
              </View>
            ) : (
              <View style={{ marginTop: 4 }}>
                <Text style={styles.fieldLabel}>Cancellation Reason &amp; Email</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Reason for cancellation"
                  placeholderTextColor="#94A3B8"
                  value={reason}
                  onChangeText={setReason}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Email for refund updates"
                  placeholderTextColor="#94A3B8"
                  value={customerEmail}
                  onChangeText={setCustomerEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />

                <Text style={styles.fieldLabel}>Payment Proof (Screenshot or Payment ID / UTR) *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Razorpay Payment ID / UTR Reference"
                  placeholderTextColor="#94A3B8"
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
                    {paymentProofImage
                      ? 'Payment Screenshot Uploaded ✓ (Tap to change)'
                      : 'Upload Payment Screenshot Proof'}
                  </Text>
                </TouchableOpacity>
                {!!paymentProofImage && (
                  <Image source={{ uri: paymentProofImage }} style={styles.proofThumb} />
                )}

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
                        style={[
                          styles.payoutTabText,
                          payoutMethod === t.key && styles.payoutTabTextActive,
                        ]}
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
                    placeholderTextColor="#94A3B8"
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
                      placeholderTextColor="#94A3B8"
                      value={accountHolder}
                      onChangeText={setAccountHolder}
                    />
                    <TextInput
                      style={styles.input}
                      placeholder="Bank Name *"
                      placeholderTextColor="#94A3B8"
                      value={bankName}
                      onChangeText={setBankName}
                    />
                    <TextInput
                      style={styles.input}
                      placeholder="Bank Account Number *"
                      placeholderTextColor="#94A3B8"
                      value={accountNumber}
                      onChangeText={setAccountNumber}
                      keyboardType="number-pad"
                    />
                    <TextInput
                      style={styles.input}
                      placeholder="IFSC Code *"
                      placeholderTextColor="#94A3B8"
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
          </View>
        )}

        <TouchableOpacity
          style={[styles.submitBtn, submitting && { opacity: 0.6 }]}
          onPress={handleSubmit}
          disabled={submitting}
          activeOpacity={0.85}
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.submitBtnText}>
              {!isPaidOrder
                ? `Confirm Cancel Order #${displayOrderCode}`
                : refundMode === 'wallet'
                  ? `Cancel & Credit ₹${totalAmount} to Wallet`
                  : `Submit Account Refund Request (₹${totalAmount})`}
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    padding: 16,
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  summaryLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.6,
  },
  summaryOrderId: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  copyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  copyChipSuccess: {
    backgroundColor: '#DCFCE7',
    borderColor: '#BBF7D0',
  },
  copyChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  summaryMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 8,
  },
  summaryStore: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  summaryAmount: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#B45309',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0F172A',
  },
  sectionSub: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 10,
    lineHeight: 18,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 6,
    marginTop: 8,
  },
  orderIdInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pasteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFB703',
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderRadius: 12,
  },
  pasteBtnText: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#0F172A',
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
    padding: 13,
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
    paddingVertical: 12,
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
    height: 140,
    borderRadius: 12,
    marginBottom: 10,
    resizeMode: 'cover',
  },
  qrPreview: {
    width: 150,
    height: 150,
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
    paddingVertical: 10,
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
  submitBtn: {
    backgroundColor: '#DC2626',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#FFFFFF',
  },
});
