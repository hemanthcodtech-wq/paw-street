import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  Image,
  Platform,
  KeyboardAvoidingView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

export default function DeliveryWalletScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [wallet, setWallet] = useState({
    availableBalance: 0,
    withdrawableBalance: 0,
    totalTipsCredited: 0,
    withdrawnAmount: 0,
    pendingWithdrawals: 0,
    totalTipsOrdersCount: 0,
    transactions: [],
  });
  const [limits, setLimits] = useState({ minAmount: 10, maxAmount: 50000 });
  const [txFilter, setTxFilter] = useState('all'); // 'all' | 'credit' | 'debit'

  const [withdrawModalVisible, setWithdrawModalVisible] = useState(false);
  const [method, setMethod] = useState('upi'); // 'upi' | 'qr' | 'bank'
  const [amount, setAmount] = useState('');
  const [upiId, setUpiId] = useState('');
  const [qrImage, setQrImage] = useState('');
  const [uploadingQr, setUploadingQr] = useState(false);
  const [accountHolder, setAccountHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [proofModalTx, setProofModalTx] = useState(null);

  const getToken = async () => {
    for (const k of ['partnerToken', 'paw_partner_token', 'token']) {
      const t = await AsyncStorage.getItem(k);
      if (t) return t;
    }
    return null;
  };

  const loadWallet = useCallback(async () => {
    try {
      const tok = await getToken();
      const [limRes, wRes] = await Promise.all([
        fetch(`${API_URL}/payouts/limits`).catch(() => null),
        tok
          ? fetch(`${API_URL}/wallets/delivery`, {
              headers: { Authorization: `Bearer ${tok}` },
            }).catch(() => null)
          : Promise.resolve(null),
      ]);
      const limData = await limRes?.json?.().catch(() => null);
      if (limData?.success) {
        const dl = limData.deliveryLimits || limData.limits;
        if (dl) setLimits({ minAmount: dl.minAmount ?? 10, maxAmount: dl.maxAmount ?? 50000 });
      }
      const wData = await wRes?.json?.().catch(() => null);
      if (wData?.success) {
        setWallet({
          availableBalance: Number(wData.availableBalance || 0),
          withdrawableBalance: Number(wData.withdrawableBalance ?? wData.availableBalance ?? 0),
          totalTipsCredited: Number(wData.totalTipsCredited || 0),
          withdrawnAmount: Number(wData.withdrawnAmount || 0),
          pendingWithdrawals: Number(wData.pendingWithdrawals || 0),
          totalTipsOrdersCount: Number(wData.totalTipsOrdersCount || 0),
          transactions: Array.isArray(wData.transactions) ? wData.transactions : [],
        });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadWallet();
    const unsub = navigation?.addListener?.('focus', loadWallet);
    return unsub;
  }, [navigation, loadWallet]);

  const handlePickQr = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload your QR code.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.65,
      base64: true,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    setUploadingQr(true);
    try {
      const formData = new FormData();
      formData.append('image', {
        uri: asset.uri,
        name: `captain-qr-${Date.now()}.jpg`,
        type: asset.mimeType || 'image/jpeg',
      });
      formData.append('folder', 'pawnear/captain-qr');
      const upRes = await fetch(`${API_URL}/upload`, {
        method: 'POST',
        body: formData,
      });
      const upData = await upRes.json().catch(() => null);
      if (upData?.success && (upData.url || upData.imageUrl)) {
        setQrImage(upData.url || upData.imageUrl);
        return;
      }
      if (asset.base64) {
        setQrImage(`data:image/jpeg;base64,${asset.base64}`);
      } else {
        setQrImage(asset.uri);
      }
    } catch (_) {
      if (asset.base64) {
        setQrImage(`data:image/jpeg;base64,${asset.base64}`);
      } else {
        setQrImage(asset.uri);
      }
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSubmitWithdraw = async () => {
    const amt = Number(amount);
    if (!amt || amt < limits.minAmount || amt > limits.maxAmount) {
      Alert.alert('Invalid Amount', `Please enter an amount between ₹${limits.minAmount} and ₹${limits.maxAmount}.`);
      return;
    }
    const maxAllowed = Math.max(0, wallet.availableBalance - wallet.pendingWithdrawals);
    if (amt > maxAllowed) {
      Alert.alert('Insufficient Balance', `Withdrawable tip balance is ₹${maxAllowed}.`);
      return;
    }

    const hasUpi = Boolean(upiId.trim());
    const hasQr = Boolean(qrImage);
    const hasBank = Boolean(
      accountHolder.trim() && bankName.trim() && accountNumber.trim() && ifscCode.trim()
    );

    if (method === 'upi' && !hasUpi) {
      Alert.alert('Required', 'Please enter your UPI ID.');
      return;
    }
    if (method === 'qr' && !hasQr) {
      Alert.alert('Required', 'Please upload your UPI QR Code image.');
      return;
    }
    if (method === 'bank' && !hasBank) {
      Alert.alert('Required', 'Please fill Account Holder Name, Bank Name, Account Number, and IFSC Code.');
      return;
    }

    setSubmitting(true);
    try {
      const tok = await getToken();
      const res = await fetch(`${API_URL}/payouts/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(tok ? { Authorization: `Bearer ${tok}` } : {}),
        },
        body: JSON.stringify({
          amount: amt,
          method,
          upiId: upiId.trim(),
          qrImage,
          bankDetails: {
            accountHolder: accountHolder.trim(),
            bankName: bankName.trim(),
            accountNumber: accountNumber.trim(),
            ifscCode: ifscCode.trim().toUpperCase(),
          },
        }),
      });
      const data = await res.json().catch(() => null);
      if (data?.success) {
        setWithdrawModalVisible(false);
        setAmount('');
        loadWallet();
        Alert.alert(
          'Request Sent to Admin',
          'Your tip withdrawal request has been sent to Admin for approval and payment proof upload.'
        );
      } else {
        Alert.alert('Error', data?.message || 'Could not submit withdrawal request.');
      }
    } catch (_) {
      Alert.alert('Error', 'Network error while submitting withdrawal request.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredTx = wallet.transactions.filter((t) =>
    txFilter === 'all' ? true : t.type === txFilter
  );

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      <HeaderGradient style={styles.headerRow}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          activeOpacity={0.85}
        >
          <Ionicons name="arrow-back" size={20} color="#18242B" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Tip Wallet &amp; Payouts</Text>
          <Text style={styles.headerSubtitle}>
            Customer tips per Order ID &amp; Admin withdrawals
          </Text>
        </View>
      </HeaderGradient>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ padding: 16, paddingBottom: 110 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadWallet();
            }}
          />
        }
      >

        {/* Main Tip Wallet Balance Card */}
        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>AVAILABLE TIP WALLET BALANCE</Text>
          <Text style={styles.balanceVal}>
            ₹{wallet.availableBalance.toLocaleString('en-IN')}
          </Text>
          <Text style={styles.balanceStats}>
            Tips Credited: +₹{wallet.totalTipsCredited.toLocaleString('en-IN')} ({wallet.totalTipsOrdersCount} orders) • Withdrawn: -₹{wallet.withdrawnAmount.toLocaleString('en-IN')}
          </Text>
          {wallet.pendingWithdrawals > 0 && (
            <Text style={styles.pendingWarn}>
              Pending Admin Approval: ₹{wallet.pendingWithdrawals.toLocaleString('en-IN')}
            </Text>
          )}
          <Text style={styles.limitNote}>
            Withdraw Limit: ₹{limits.minAmount} – ₹{limits.maxAmount.toLocaleString('en-IN')}
          </Text>

          <TouchableOpacity
            style={[
              styles.withdrawBtn,
              wallet.withdrawableBalance < limits.minAmount && { opacity: 0.55 },
            ]}
            onPress={() => setWithdrawModalVisible(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="cash-outline" size={18} color={colors.white} />
            <Text style={styles.withdrawBtnText}>Withdraw Tip Balance</Text>
          </TouchableOpacity>
        </View>

        {/* Summary Tiles */}
        <View style={styles.summaryGrid}>
          <View style={styles.summaryTile}>
            <Text style={styles.tileLabel}>Total Tips Earned</Text>
            <Text style={styles.tileValGreen}>+₹{wallet.totalTipsCredited.toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.summaryTile}>
            <Text style={styles.tileLabel}>Total Withdrawn</Text>
            <Text style={styles.tileValRed}>-₹{wallet.withdrawnAmount.toLocaleString('en-IN')}</Text>
          </View>
        </View>

        {/* Filter Pills */}
        <View style={styles.filterRow}>
          {[
            { key: 'all', label: 'All' },
            { key: 'credit', label: 'Credited' },
            { key: 'debit', label: 'Debited / Payouts' },
          ].map((pill) => {
            const active = txFilter === pill.key;
            return (
              <TouchableOpacity
                key={pill.key}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setTxFilter(pill.key)}
                activeOpacity={0.85}
              >
                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                  {pill.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Transaction History */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Tip &amp; Withdrawal History</Text>
          {loading ? (
            <ActivityIndicator size="small" color={colors.delivery} style={{ paddingVertical: 20 }} />
          ) : filteredTx.length === 0 ? (
            <Text style={styles.emptyText}>
              {txFilter === 'credit'
                ? 'No credited tip transactions yet.'
                : txFilter === 'debit'
                ? 'No withdrawal requests yet.'
                : 'Completed orders with customer tips will appear here.'}
            </Text>
          ) : (
            filteredTx.map((tx) => {
              const isCredit = tx.type === 'credit';
              const isPending = tx.status === 'pending';
              const isRejected = tx.status === 'rejected';
              const amountColor = isCredit
                ? '#15803D'
                : isPending
                ? '#D97706'
                : isRejected
                ? '#64748B'
                : '#DC2626';
              const amountText = isCredit
                ? `+₹${tx.amount} Credited`
                : isPending
                ? `₹${tx.amount} Pending`
                : isRejected
                ? `₹${tx.amount} Rejected`
                : `-₹${tx.amount} Debited`;

              return (
                <View key={tx.id} style={styles.txRow}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.txTitle}>{tx.title}</Text>
                    {!!tx.orderCode && (
                      <Text style={styles.txOrderBadge}>Order ID: #{tx.orderCode}</Text>
                    )}
                    <Text style={styles.txSub}>
                      {tx.createdAt
                        ? new Date(tx.createdAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })
                        : ''}
                      {tx.subtitle ? ` • ${tx.subtitle}` : ''}
                    </Text>
                    {!isCredit && tx.status === 'approved' && (tx.proofReceipt || tx.adminNote) && (
                      <TouchableOpacity
                        style={styles.viewProofBtn}
                        onPress={() => setProofModalTx(tx)}
                        activeOpacity={0.85}
                      >
                        <Ionicons name="receipt-outline" size={13} color="#047857" />
                        <Text style={styles.viewProofBtnText}>View Admin Payment Proof</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <Text style={[styles.txAmount, { color: amountColor }]}>{amountText}</Text>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Withdraw Request Modal (Bank / UPI / QR) */}
      <Modal
        visible={withdrawModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setWithdrawModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={styles.modalTitle}>Withdraw Tip Earnings</Text>
              <TouchableOpacity onPress={() => setWithdrawModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ maxHeight: 430 }}>
              <Text style={styles.inputLabel}>Withdrawal Amount (₹)</Text>
              <TextInput
                style={styles.input}
                placeholder={`Min ₹${limits.minAmount} • Available ₹${wallet.withdrawableBalance}`}
                placeholderTextColor="#64748B"
                keyboardType="numeric"
                value={amount}
                onChangeText={setAmount}
              />

              <Text style={styles.inputLabel}>Select Payout Method</Text>
              <View style={styles.methodRow}>
                {[
                  { key: 'upi', label: 'UPI ID' },
                  { key: 'qr', label: 'QR Code' },
                  { key: 'bank', label: 'Bank Account' },
                ].map((m) => (
                  <TouchableOpacity
                    key={m.key}
                    style={[styles.methodChip, method === m.key && styles.methodChipActive]}
                    onPress={() => setMethod(m.key)}
                  >
                    <Text style={[styles.methodChipText, method === m.key && { color: '#FFFFFF' }]}>
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {method === 'upi' && (
                <>
                  <Text style={styles.inputLabel}>UPI ID (Required)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. captain@okaxis"
                    placeholderTextColor="#64748B"
                    autoCapitalize="none"
                    value={upiId}
                    onChangeText={setUpiId}
                  />
                </>
              )}

              {method === 'qr' && (
                <>
                  <Text style={styles.inputLabel}>Upload Payment QR Code (Required)</Text>
                  <TouchableOpacity
                    style={styles.qrUploadBtn}
                    onPress={handlePickQr}
                    disabled={uploadingQr}
                    activeOpacity={0.85}
                  >
                    {uploadingQr ? (
                      <ActivityIndicator size="small" color={colors.delivery} />
                    ) : qrImage ? (
                      <View style={{ alignItems: 'center', gap: 6 }}>
                        <Image source={{ uri: qrImage }} style={{ width: 110, height: 110, borderRadius: 12 }} />
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#047857' }}>
                          QR Code Ready ✓ (Tap to change)
                        </Text>
                      </View>
                    ) : (
                      <View style={{ alignItems: 'center', gap: 4 }}>
                        <Ionicons name="qr-code-outline" size={26} color={colors.delivery} />
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>
                          Tap to Upload QR Code Screenshot
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                </>
              )}

              {method === 'bank' && (
                <>
                  <Text style={styles.inputLabel}>Bank Account Details (Required)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Account Holder Full Name"
                    placeholderTextColor="#64748B"
                    value={accountHolder}
                    onChangeText={setAccountHolder}
                  />
                  <TextInput
                    style={[styles.input, { marginTop: 8 }]}
                    placeholder="Bank Name (e.g. SBI, HDFC)"
                    placeholderTextColor="#64748B"
                    value={bankName}
                    onChangeText={setBankName}
                  />
                  <TextInput
                    style={[styles.input, { marginTop: 8 }]}
                    placeholder="Account Number"
                    placeholderTextColor="#64748B"
                    keyboardType="numeric"
                    value={accountNumber}
                    onChangeText={setAccountNumber}
                  />
                  <TextInput
                    style={[styles.input, { marginTop: 8 }]}
                    placeholder="IFSC Code (e.g. SBIN0001234)"
                    placeholderTextColor="#64748B"
                    autoCapitalize="characters"
                    value={ifscCode}
                    onChangeText={setIfscCode}
                  />
                </>
              )}
            </ScrollView>

            <TouchableOpacity
              style={[styles.withdrawBtn, { marginTop: 14 }]}
              onPress={handleSubmitWithdraw}
              disabled={submitting}
            >
              <Text style={styles.withdrawBtnText}>
                {submitting ? 'Submitting...' : 'Send Withdrawal Request to Admin'}
              </Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Admin Payment Proof Viewer Modal */}
      <Modal
        visible={Boolean(proofModalTx)}
        transparent
        animationType="fade"
        onRequestClose={() => setProofModalTx(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={styles.modalTitle}>Admin Payment Proof</Text>
              <TouchableOpacity onPress={() => setProofModalTx(null)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            {!!proofModalTx && (
              <View style={{ gap: 10 }}>
                <Text style={{ fontSize: 15, fontWeight: '900', color: colors.delivery }}>
                  Paid Amount: ₹{proofModalTx.amount}
                </Text>
                {!!proofModalTx.adminNote && (
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0F172A' }}>
                    UTR / Reference: {proofModalTx.adminNote}
                  </Text>
                )}
                {proofModalTx.proofReceipt ? (
                  <Image
                    source={{ uri: proofModalTx.proofReceipt }}
                    style={{ width: '100%', height: 280, borderRadius: 14, backgroundColor: '#F8FAFC' }}
                    resizeMode="contain"
                  />
                ) : (
                  <Text style={{ fontSize: 12, color: '#64748B' }}>
                    No proof image attached, approved by Admin.
                  </Text>
                )}
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  headerTitle: { fontSize: 21, fontWeight: '900', color: colors.headerText },
  headerSubtitle: { fontSize: 12, fontWeight: '600', color: '#1F2937', marginTop: 1 },
  balanceCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    marginBottom: 14,
  },
  balanceLabel: { fontSize: 11, fontWeight: '800', color: colors.textSecondary, letterSpacing: 0.5 },
  balanceVal: { fontSize: 32, fontWeight: '900', color: '#18242B', marginTop: 4 },
  balanceStats: { fontSize: 11.5, color: colors.textSecondary, fontWeight: '600', marginTop: 4 },
  pendingWarn: { fontSize: 11.5, color: '#D97706', fontWeight: '800', marginTop: 4 },
  limitNote: { fontSize: 11, color: colors.textMuted, marginTop: 4, marginBottom: 14 },
  withdrawBtn: {
    backgroundColor: colors.delivery,
    borderRadius: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  withdrawBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  summaryGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  summaryTile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  tileLabel: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  tileValGreen: { fontSize: 17, fontWeight: '900', color: '#15803D', marginTop: 3 },
  tileValRed: { fontSize: 17, fontWeight: '900', color: '#DC2626', marginTop: 3 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  filterPill: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  filterPillActive: { backgroundColor: '#18242B', borderColor: '#18242B' },
  filterPillText: { fontSize: 11.5, fontWeight: '800', color: '#64748B' },
  filterPillTextActive: { color: '#FFFFFF' },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary, marginBottom: 10 },
  emptyText: { fontSize: 12, color: colors.textMuted, textAlign: 'center', paddingVertical: 20 },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  txTitle: { fontSize: 13, fontWeight: '800', color: colors.textPrimary },
  txOrderBadge: { fontSize: 11, fontWeight: '900', color: '#B45309', marginTop: 2 },
  txSub: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  txAmount: { fontSize: 12.5, fontWeight: '900' },
  viewProofBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 6,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  viewProofBtnText: { fontSize: 11, fontWeight: '800', color: '#B45309' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', paddingHorizontal: 16 },
  modalCard: { backgroundColor: colors.surface, borderRadius: 24, padding: 20, maxHeight: '88%' },
  modalTitle: { fontSize: 18, fontWeight: '900', color: colors.textPrimary },
  inputLabel: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 11,
    fontSize: 13,
    color: '#111827',
  },
  methodRow: { flexDirection: 'row', gap: 8, marginTop: 2, marginBottom: 4 },
  methodChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  methodChipActive: { backgroundColor: colors.delivery },
  methodChipText: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
  qrUploadBtn: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.delivery,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    marginTop: 4,
    backgroundColor: '#FFF9E6',
  },
});
