import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Modal, Alert, Image, Platform, KeyboardAvoidingView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useVendor } from '../../context/VendorContext';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

export default function VendorEarningsScreen() {
  const { vendorOrders } = useVendor();
  const [payouts, setPayouts] = useState([]);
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

  const totalCredited = vendorOrders
    .filter(o => (o.status || '').toLowerCase() === 'delivered')
    .reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  const totalDebited = payouts
    .filter(p => p.status === 'approved')
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  const walletBalance = Math.max(0, totalCredited - totalDebited);

  const fetchPayouts = async () => {
    try {
      const token = await AsyncStorage.getItem('paw_partner_token');
      const [limRes, payRes] = await Promise.all([
        fetch(`${API_BASE_URL}/payouts/limits`),
        token ? fetch(`${API_BASE_URL}/payouts/my`, { headers: { Authorization: `Bearer ${token}` } }) : Promise.resolve(null)
      ]);
      const limData = await limRes.json();
      if (limData?.success && limData.limits) setLimits(limData.limits);
      if (payRes) {
        const payData = await payRes.json();
        if (payData?.success && Array.isArray(payData.payouts)) setPayouts(payData.payouts);
      }
    } catch (e) {}
  };

  useEffect(() => {
    fetchPayouts();
  }, []);

  const handlePickQr = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload your QR code.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.7
    });
    if (!res.canceled && res.assets?.[0]?.uri) {
      setQrImage(res.assets[0].uri);
    }
  };

  const handleSubmitWithdraw = async () => {
    const amt = Number(amount);
    if (!amt || amt < limits.minAmount || amt > limits.maxAmount) {
      Alert.alert('Invalid Amount', `Please enter an amount between ₹${limits.minAmount} and ₹${limits.maxAmount}.`);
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
    <SafeScreen backgroundColor={colors.background}>
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Wallet & Payouts</Text>
          <Text style={styles.headerSubtitle}>Real-time earnings & withdrawal history</Text>
        </View>

        {/* Wallet Card */}
        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>AVAILABLE WALLET BALANCE</Text>
          <Text style={styles.balanceVal}>₹{walletBalance.toLocaleString('en-IN')}</Text>
          <Text style={styles.balanceSub}>
            Withdraw Limit: ₹{limits.minAmount} - ₹{limits.maxAmount.toLocaleString('en-IN')}
          </Text>
          <TouchableOpacity
            style={styles.withdrawBtn}
            onPress={() => setWithdrawModalVisible(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="wallet" size={16} color={colors.white} />
            <Text style={styles.withdrawBtnText}>Withdraw</Text>
          </TouchableOpacity>
        </View>

        {/* Transaction History (Credited & Debited) */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Transaction History</Text>
          {payouts.length === 0 && vendorOrders.length === 0 ? (
            <Text style={styles.emptyText}>No transactions yet.</Text>
          ) : (
            <>
              {payouts.map((p) => (
                <View key={p._id} style={styles.txRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.txTitle}>
                      Withdrawal ({p.method?.toUpperCase()})
                    </Text>
                    <Text style={styles.txSub}>
                      {new Date(p.createdAt).toLocaleDateString()} •{' '}
                      <Text style={{ fontWeight: '800', color: p.status === 'approved' ? '#DC2626' : p.status === 'rejected' ? '#64748B' : '#D97706' }}>
                        {p.status.toUpperCase()}
                      </Text>
                    </Text>
                  </View>
                  <Text style={[styles.txAmount, { color: p.status === 'approved' ? '#DC2626' : '#D97706' }]}>
                    {p.status === 'approved' ? `-₹${p.amount} Debited` : `₹${p.amount}`}
                  </Text>
                </View>
              ))}
              {vendorOrders
                .filter(o => (o.status || '').toLowerCase() === 'delivered')
                .map((o) => (
                  <View key={o.id} style={styles.txRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.txTitle}>Order {o.id}</Text>
                      <Text style={styles.txSub}>{o.date || 'Completed'} • Credited</Text>
                    </View>
                    <Text style={[styles.txAmount, { color: '#15803D' }]}>+₹{o.total}</Text>
                  </View>
                ))}
            </>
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
                  style={styles.input}
                  placeholder={`₹${limits.minAmount} - ₹${limits.maxAmount}`}
                  keyboardType="numeric"
                  value={amount}
                  onChangeText={setAmount}
                />

                <Text style={styles.inputLabel}>Payment Method</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                  {[
                    { id: 'upi', label: 'UPI ID' },
                    { id: 'qr', label: 'QR Code' },
                    { id: 'bank', label: 'Bank Transfer' }
                  ].map((m) => (
                    <TouchableOpacity
                      key={m.id}
                      onPress={() => setMethod(m.id)}
                      style={[styles.methodChip, method === m.id && styles.methodChipActive]}
                    >
                      <Text style={[styles.methodChipText, method === m.id && { color: '#FFF' }]}>{m.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {method === 'upi' && (
                  <>
                    <Text style={styles.inputLabel}>UPI ID</Text>
                    <TextInput style={styles.input} placeholder="e.g. storename@okicici" value={upiId} onChangeText={setUpiId} autoCapitalize="none" />
                  </>
                )}

                {method === 'qr' && (
                  <TouchableOpacity style={styles.qrUploadBtn} onPress={handlePickQr}>
                    {qrImage ? (
                      <Image source={{ uri: qrImage }} style={{ width: 120, height: 120, borderRadius: 12 }} />
                    ) : (
                      <>
                        <Ionicons name="qr-code-outline" size={32} color={colors.primaryDark} />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary, marginTop: 6 }}>Tap to Upload UPI QR Code</Text>
                      </>
                    )}
                  </TouchableOpacity>
                )}

                {method === 'bank' && (
                  <>
                    <Text style={styles.inputLabel}>Account Holder Name</Text>
                    <TextInput style={styles.input} placeholder="Full Name" value={accountHolder} onChangeText={setAccountHolder} />
                    <Text style={styles.inputLabel}>Bank Name</Text>
                    <TextInput style={styles.input} placeholder="e.g. HDFC Bank" value={bankName} onChangeText={setBankName} />
                    <Text style={styles.inputLabel}>Account Number</Text>
                    <TextInput style={styles.input} placeholder="Account Number" keyboardType="numeric" value={accountNumber} onChangeText={setAccountNumber} />
                    <Text style={styles.inputLabel}>IFSC Code</Text>
                    <TextInput style={styles.input} placeholder="e.g. HDFC0001244" autoCapitalize="characters" value={ifscCode} onChangeText={setIfscCode} />
                  </>
                )}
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
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: 16 },
  header: { marginBottom: 14 },
  headerTitle: { fontSize: 22, fontWeight: '900', color: colors.textPrimary },
  headerSubtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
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
