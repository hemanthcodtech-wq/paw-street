import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Modal, Alert, Image, Platform, KeyboardAvoidingView, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useVendor } from '../../context/VendorContext';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

export default function VendorEarningsScreen({ navigation }) {
  const { vendorOrders } = useVendor();
  const [payouts, setPayouts] = useState([]);
  const [walletSummary, setWalletSummary] = useState(null);
  const [walletTransactions, setWalletTransactions] = useState([]);
  const [limits, setLimits] = useState({ minAmount: 100, maxAmount: 50000 });
  const [withdrawModalVisible, setWithdrawModalVisible] = useState(false);
  const [method, setMethod] = useState('upi'); // 'upi' | 'qr' | 'bank'
  const [amount, setAmount] = useState('');
  const [upiId, setUpiId] = useState('');
  const [qrImage, setQrImage] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [proofPreviewUrl, setProofPreviewUrl] = useState('');

  const fallbackCredited = vendorOrders
    .filter(o => (o.status || '').toLowerCase() === 'delivered')
    .reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  const fallbackDebited = payouts
    .filter(p => p.status === 'approved')
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  const walletBalance =
    walletSummary && typeof walletSummary.availableBalance === 'number'
      ? walletSummary.availableBalance
      : Math.max(0, fallbackCredited - fallbackDebited);

  const fetchPayouts = async () => {
    try {
      const token = await AsyncStorage.getItem('paw_partner_token');
      const [limRes, payRes, walletRes] = await Promise.all([
        fetch(`${API_BASE_URL}/payouts/limits`),
        token ? fetch(`${API_BASE_URL}/payouts/my`, { headers: { Authorization: `Bearer ${token}` } }) : Promise.resolve(null),
        token ? fetch(`${API_BASE_URL}/wallets/vendor`, { headers: { Authorization: `Bearer ${token}` } }) : Promise.resolve(null),
      ]);
      const limData = await limRes.json().catch(() => null);
      if (limData?.success && limData.limits) setLimits(limData.limits);
      if (payRes) {
        const payData = await payRes.json().catch(() => null);
        if (payData?.success && Array.isArray(payData.payouts)) setPayouts(payData.payouts);
      }
      if (walletRes) {
        const wData = await walletRes.json().catch(() => null);
        if (wData?.success) {
          setWalletSummary(wData);
          if (Array.isArray(wData.transactions)) setWalletTransactions(wData.transactions);
        }
      }
    } catch (e) {}
  };

  useEffect(() => {
    fetchPayouts();
    const unsub = navigation?.addListener?.('focus', fetchPayouts);
    return unsub;
  }, [navigation]);

  const handlePickQr = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload your QR code.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.6,
      base64: true,
    });
    if (!result.canceled && result.assets?.[0]) {
      const asset = result.assets[0];
      const fallbackUri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
      setQrImage(fallbackUri);
      try {
        const formData = new FormData();
        formData.append('image', {
          uri: asset.uri,
          type: asset.mimeType || 'image/jpeg',
          name: `qr_${Date.now()}.jpg`,
        });
        const upRes = await fetch('https://pawsnear.com/api/upload', { method: 'POST', body: formData });
        const upData = await upRes.json();
        const cloudUrl = upData?.url || upData?.imageUrl || upData?.secure_url;
        if (cloudUrl) setQrImage(cloudUrl);
      } catch (_) {}
    }
  };

  const handleSubmitWithdraw = async () => {
    const amt = Number(amount);
    if (!amt || amt < limits.minAmount) {
      Alert.alert('Invalid Amount', `Minimum withdrawal amount is ₹${limits.minAmount}.`);
      return;
    }
    if (amt > walletBalance) {
      Alert.alert('Insufficient Balance', 'Withdrawal amount exceeds your available wallet balance.');
      return;
    }
    if (method === 'upi' && !upiId.trim()) {
      Alert.alert('Required', 'Please enter your UPI ID.');
      return;
    }
    if (method === 'qr' && !qrImage) {
      Alert.alert('Required', 'Please upload your UPI QR Code.');
      return;
    }
    if (method === 'bank' && (!accountHolder.trim() || !bankName.trim() || !accountNumber.trim() || !ifscCode.trim())) {
      Alert.alert('Required', 'Please fill all bank transfer details.');
      return;
    }

    setSubmitting(true);
    try {
      const token = await AsyncStorage.getItem('paw_partner_token');
      const res = await fetch(`${API_BASE_URL}/payouts/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          amount: amt,
          method,
          upiId: upiId.trim(),
          qrImage,
          bankDetails: { accountHolder, bankName, accountNumber, ifscCode }
        })
      });
      const data = await res.json();
      if (data.success) {
        setWithdrawModalVisible(false);
        setAmount('');
        fetchPayouts();
        Alert.alert('Request Submitted', 'Your withdrawal request is Pending Admin Approval. Wallet balance will be deducted once approved.');
      } else {
        Alert.alert('Error', data.message || 'Could not submit withdrawal request.');
      }
    } catch (e) {
      Alert.alert('Error', 'Network error while submitting request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      <HeaderGradient style={styles.header}>
        <Text style={styles.headerTitle}>Wallet & Payouts</Text>
        <Text style={styles.headerSubtitle}>Real-time earnings & withdrawal history</Text>
      </HeaderGradient>
      <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>

        {/* Wallet Card */}
        <View style={styles.balanceCard}>
          <View
            style={{
              alignSelf: 'flex-start',
              backgroundColor: '#FEF3C7',
              borderWidth: 1,
              borderColor: '#FDE68A',
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 4,
              marginBottom: 10,
              maxWidth: '100%',
            }}
          >
            <Text style={{ fontSize: 10.5, fontWeight: '900', color: '#92400E' }}>
              {walletSummary?.commissionRate ?? 15}% Platform Commission
            </Text>
          </View>
          <Text style={styles.balanceLabel}>AVAILABLE WALLET BALANCE</Text>
          <Text style={[styles.balanceVal, walletBalance < 0 && { color: '#DC2626' }]}>
            {walletBalance < 0
              ? `-₹${Math.abs(walletBalance).toLocaleString('en-IN')}`
              : `₹${walletBalance.toLocaleString('en-IN')}`}
          </Text>
          {walletBalance < 0 && (
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#DC2626', marginBottom: 4 }}>
              COD commission due to Admin — auto-adjusts from future online orders
            </Text>
          )}
          {walletSummary && (
            <Text style={styles.balanceSub}>
              Net Credited: ₹{Number(walletSummary.netCredited || 0).toLocaleString('en-IN')}
              {Number(walletSummary.codCommissionDebited || 0) > 0
                ? ` • COD Comm: -₹${Number(walletSummary.codCommissionDebited).toLocaleString('en-IN')}`
                : ''}
              {` • Refund Debits: -₹${Number(walletSummary.refundDebited || 0).toLocaleString('en-IN')} • Withdrawn: -₹${Number(walletSummary.withdrawnAmount || 0).toLocaleString('en-IN')}`}
            </Text>
          )}
          <Text style={styles.balanceSub}>
            Min Withdraw: ₹{limits.minAmount}
          </Text>
          <TouchableOpacity
            style={[styles.withdrawBtn, walletBalance < 0 && { opacity: 0.45 }]}
            disabled={walletBalance < 0}
            onPress={() => setWithdrawModalVisible(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="wallet" size={16} color={colors.white} />
            <Text style={styles.withdrawBtnText}>
              {walletBalance < 0 ? 'Balance Due' : 'Withdraw'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Transaction History (Order Credits, Refund Debits & Withdrawals) */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Transaction History</Text>
          {walletTransactions.length === 0 ? (
            <Text style={styles.emptyText}>No transactions yet.</Text>
          ) : (
            walletTransactions.map((tx) => {
              const isCredit = tx.type === 'credit';
              const isRefund = tx.category === 'refund_debit';
              const isPendingWithdraw = tx.category === 'withdrawal_debit' && tx.status === 'pending';
              const isRejectedWithdraw = tx.category === 'withdrawal_debit' && tx.status === 'rejected';
              const amountColor = isCredit
                ? '#15803D'
                : isPendingWithdraw
                ? '#D97706'
                : isRejectedWithdraw
                ? '#64748B'
                : '#DC2626';
              const amountText = isCredit
                ? `+₹${tx.amount}`
                : isRefund
                ? `-₹${tx.amount} Refunded`
                : isPendingWithdraw
                ? `₹${tx.amount} Pending`
                : isRejectedWithdraw
                ? `₹${tx.amount} Not Debited`
                : `-₹${tx.amount} Debited`;
              return (
                <View key={tx.id} style={styles.txRow}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.txTitle}>{tx.title}</Text>
                    <Text style={styles.txSub}>
                      {tx.createdAt ? new Date(tx.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : ''} • {tx.subtitle}
                    </Text>
                    {!!tx.proofReceipt && (
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => {
                          const url = String(tx.proofReceipt || '').trim();
                          if (/^data:image\//i.test(url) || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(url) || url.includes('cloudinary.com') || url.includes('/api/upload')) {
                            setProofPreviewUrl(url);
                          } else if (/^https?:\/\//i.test(url)) {
                            Linking.openURL(url).catch(() => {});
                          } else {
                            Alert.alert('Payment Proof', url);
                          }
                        }}
                        style={{
                          alignSelf: 'flex-start',
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          backgroundColor: '#ECFDF5',
                          borderWidth: 1,
                          borderColor: '#A7F3D0',
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                          borderRadius: 8,
                          marginTop: 6,
                        }}
                      >
                        <Ionicons name="receipt-outline" size={12} color="#15803D" />
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803D' }}>
                          View Payment Proof
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <Text style={[styles.txAmount, { color: amountColor }]}>{amountText}</Text>
                </View>
              );
            })
          )}
        </View>

        {/* Withdraw Modal */}
        <Modal visible={withdrawModalVisible} transparent animationType="fade" onRequestClose={() => setWithdrawModalVisible(false)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <Text style={styles.modalTitle}>Withdraw Funds</Text>
                <TouchableOpacity onPress={() => setWithdrawModalVisible(false)}>
                  <Ionicons name="close" size={22} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ maxHeight: 400 }}>
                <Text style={styles.inputLabel}>Amount (₹)</Text>
                <TextInput
                  style={[styles.input, { color: '#111827' }]}
                  placeholder={`Min ₹${limits.minAmount}`}
                  placeholderTextColor="#4B5563"
                  keyboardType="numeric"
                  value={amount}
                  onChangeText={setAmount}
                />

                <Text style={styles.inputLabel}>Payout Method</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                  {[
                    { id: 'upi', label: 'UPI ID', icon: 'at-outline' },
                    { id: 'qr', label: 'QR Code', icon: 'qr-code-outline' },
                    { id: 'bank', label: 'Bank', icon: 'business-outline' },
                  ].map((m) => {
                    const active = method === m.id;
                    return (
                      <TouchableOpacity
                        key={m.id}
                        onPress={() => setMethod(m.id)}
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 5,
                          paddingVertical: 10,
                          borderRadius: 10,
                          borderWidth: 1.5,
                          borderColor: active ? colors.primaryDark : '#CBD5E1',
                          backgroundColor: active ? '#FFFBEB' : '#F8FAFC',
                        }}
                      >
                        <Ionicons name={m.icon} size={15} color={active ? '#B45309' : '#64748B'} />
                        <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#0F172A' : '#475569' }}>
                          {m.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {method === 'upi' && (
                  <>
                    <Text style={styles.inputLabel}>UPI ID *</Text>
                    <TextInput
                      style={[styles.input, { color: '#111827' }]}
                      placeholder="e.g. storename@upi"
                      placeholderTextColor="#6B7280"
                      autoCapitalize="none"
                      value={upiId}
                      onChangeText={setUpiId}
                    />
                  </>
                )}

                {method === 'qr' && (
                  <>
                    <Text style={styles.inputLabel}>Upload Payment QR Code *</Text>
                    <TouchableOpacity style={styles.qrUploadBtn} onPress={handlePickQr}>
                      {qrImage ? (
                        <Image source={{ uri: qrImage }} style={{ width: 160, height: 160, borderRadius: 10 }} resizeMode="contain" />
                      ) : (
                        <>
                          <Ionicons name="qr-code-outline" size={32} color={colors.primaryDark} />
                          <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F172A', marginTop: 6 }}>
                            Tap to upload QR Code image
                          </Text>
                          <Text style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                            PhonePe / GPay / Paytm QR
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                    {!!qrImage && (
                      <TouchableOpacity onPress={() => setQrImage('')} style={{ alignSelf: 'flex-end', marginTop: 6 }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#DC2626' }}>Remove QR</Text>
                      </TouchableOpacity>
                    )}
                  </>
                )}

                {method === 'bank' && (
                  <>
                    <Text style={styles.inputLabel}>Account Holder Name *</Text>
                    <TextInput
                      style={[styles.input, { color: '#111827' }]}
                      placeholder="Full Name as per Bank"
                      placeholderTextColor="#6B7280"
                      value={accountHolder}
                      onChangeText={setAccountHolder}
                    />
                    <Text style={styles.inputLabel}>Bank Name *</Text>
                    <TextInput
                      style={[styles.input, { color: '#111827' }]}
                      placeholder="e.g. HDFC Bank, SBI"
                      placeholderTextColor="#6B7280"
                      value={bankName}
                      onChangeText={setBankName}
                    />
                    <Text style={styles.inputLabel}>Account Number *</Text>
                    <TextInput
                      style={[styles.input, { color: '#111827' }]}
                      placeholder="Enter Bank Account Number"
                      placeholderTextColor="#6B7280"
                      keyboardType="numeric"
                      value={accountNumber}
                      onChangeText={setAccountNumber}
                    />
                    <Text style={styles.inputLabel}>IFSC Code *</Text>
                    <TextInput
                      style={[styles.input, { color: '#111827' }]}
                      placeholder="e.g. HDFC0001234"
                      placeholderTextColor="#6B7280"
                      autoCapitalize="characters"
                      value={ifscCode}
                      onChangeText={setIfscCode}
                    />
                  </>
                )}

                <View style={{ backgroundColor: '#ECFDF5', borderRadius: 12, padding: 10, marginTop: 12, marginBottom: 4, borderWidth: 1, borderColor: '#A7F3D0' }}>
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#065F46' }}>
                    Wallet balance will NOT be deducted until Admin approves and transfers funds.
                  </Text>
                </View>
              </ScrollView>

              <TouchableOpacity
                style={[styles.withdrawBtn, { marginTop: 14 }]}
                onPress={handleSubmitWithdraw}
                disabled={submitting}
              >
                <Text style={styles.withdrawBtnText}>{submitting ? 'Submitting...' : 'Submit Withdrawal Request'}</Text>
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Payment Proof Preview Modal */}
        <Modal visible={Boolean(proofPreviewUrl)} transparent animationType="fade" onRequestClose={() => setProofPreviewUrl('')}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, { alignItems: 'center' }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: 12 }}>
                <Text style={styles.modalTitle}>Payment Proof</Text>
                <TouchableOpacity onPress={() => setProofPreviewUrl('')}>
                  <Ionicons name="close" size={22} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
              {!!proofPreviewUrl && (
                <Image
                  source={{ uri: proofPreviewUrl }}
                  style={{ width: '100%', height: 340, borderRadius: 12, backgroundColor: '#F1F5F9' }}
                  resizeMode="contain"
                />
              )}
              <TouchableOpacity
                style={[styles.withdrawBtn, { width: '100%', marginTop: 14 }]}
                onPress={() => setProofPreviewUrl('')}
              >
                <Text style={styles.withdrawBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  headerTitle: { fontSize: 22, fontWeight: '900', color: colors.headerText },
  headerSubtitle: { fontSize: 12, fontWeight: '600', color: '#1F2937', marginTop: 2 },
  balanceCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.surfaceBorder, marginBottom: 14 },
  balanceLabel: { fontSize: 11, fontWeight: '800', color: colors.textSecondary, letterSpacing: 0.5 },
  balanceVal: { fontSize: 32, fontWeight: '900', color: colors.textPrimary, marginTop: 4 },
  balanceSub: { fontSize: 11, color: colors.textMuted, marginTop: 4, marginBottom: 14 },
  withdrawBtn: { backgroundColor: colors.primaryDark, borderRadius: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  withdrawBtnText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  sectionCard: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.surfaceBorder },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary, marginBottom: 10 },
  emptyText: { fontSize: 12, color: colors.textMuted, textAlign: 'center', paddingVertical: 20 },
  txRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.surfaceSecondary },
  txTitle: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  txSub: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  txAmount: { fontSize: 13, fontWeight: '900' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', paddingHorizontal: 16 },
  modalCard: { backgroundColor: colors.surface, borderRadius: 24, padding: 20, maxHeight: '85%' },
  modalTitle: { fontSize: 18, fontWeight: '900', color: colors.textPrimary },
  inputLabel: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, marginTop: 8, marginBottom: 4 },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, padding: 11, fontSize: 13, color: colors.textPrimary },
  methodChip: { flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.surfaceSecondary, alignItems: 'center' },
  methodChipActive: { backgroundColor: colors.primaryDark },
  methodChipText: { fontSize: 12, fontWeight: '700', color: colors.textPrimary },
  qrUploadBtn: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primaryDark, borderRadius: 14, padding: 20, alignItems: 'center', marginTop: 6 }
});
