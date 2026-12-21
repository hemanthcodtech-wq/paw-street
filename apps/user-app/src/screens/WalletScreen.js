import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Modal,
  TextInput,
  Image,
  Alert,
  Platform,
  KeyboardAvoidingView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOrder } from '../context/OrderContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

export default function WalletScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const {
    walletBalance,
    walletTransactions,
    refundOrders,
    refreshWallet,
    refreshRefunds,
    submitWalletWithdraw,
  } = useOrder();
  const [refreshing, setRefreshing] = useState(false);

  const [withdrawVisible, setWithdrawVisible] = useState(false);
  const [userMinWithdraw, setUserMinWithdraw] = useState(10);
  const [amount, setAmount] = useState('');

  useEffect(() => {
    fetch(`${API_BASE_URL}/payouts/limits`, { headers: { 'Cache-Control': 'no-cache' } })
      .then((r) => r.json())
      .then((d) => {
        const minVal = d?.userLimits?.minAmount ?? d?.limits?.userMinAmount;
        if (d?.success && Number.isFinite(Number(minVal))) {
          setUserMinWithdraw(Number(minVal));
        }
      })
      .catch(() => {});
  }, []);
  const [payoutMethod, setPayoutMethod] = useState('upi'); // 'upi' | 'bank' | 'qr'
  const [upiId, setUpiId] = useState('');
  const [qrImage, setQrImage] = useState('');
  const [uploadingQr, setUploadingQr] = useState(false);
  const [accountHolder, setAccountHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [proofModalData, setProofModalData] = useState(null);

  const load = useCallback(async () => {
    try {
      await Promise.all([refreshWallet?.(), refreshRefunds?.()]);
    } finally {
      setRefreshing(false);
    }
  }, [refreshWallet, refreshRefunds]);

  useEffect(() => {
    load();
    const unsub = navigation?.addListener?.('focus', load);
    return unsub;
  }, [navigation, load]);

  const pendingWithdrawals = (refundOrders || []).filter(
    (r) => r.requestType === 'wallet_withdraw' && r.status === 'pending_admin'
  );
  const pendingWithdrawAmount = pendingWithdrawals.reduce(
    (s, r) => s + Number(r.refundAmount || 0),
    0
  );
  const maxWithdrawable = Math.max(0, Number(walletBalance || 0) - pendingWithdrawAmount);

  const handlePickQr = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload your QR code.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.6,
      base64: true,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    setUploadingQr(true);
    try {
      const formData = new FormData();
      formData.append('image', {
        uri: asset.uri,
        name: `user-qr-${Date.now()}.jpg`,
        type: asset.mimeType || 'image/jpeg',
      });
      formData.append('folder', 'pawnear/user-wallet-qr');
      const upRes = await fetch(`${API_BASE_URL}/upload`, {
        method: 'POST',
        body: formData,
      });
      const upData = await upRes.json().catch(() => null);
      if (upData?.success && (upData.url || upData.imageUrl)) {
        setQrImage(upData.url || upData.imageUrl);
        return;
      }
      setQrImage(asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri);
    } catch (_) {
      setQrImage(asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri);
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSubmitWithdraw = async () => {
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount to withdraw.');
      return;
    }
    if (amt < userMinWithdraw) {
      Alert.alert('Minimum Amount', `Minimum withdrawal amount is ₹${userMinWithdraw}.`);
      return;
    }
    if (amt > maxWithdrawable) {
      Alert.alert(
        'Insufficient Balance',
        `Available withdrawable balance is ₹${maxWithdrawable}.`
      );
      return;
    }
    if (payoutMethod === 'upi' && !upiId.trim() && !qrImage) {
      Alert.alert('Required', 'Please enter your UPI ID.');
      return;
    }
    if (payoutMethod === 'qr' && !qrImage) {
      Alert.alert('Required', 'Please upload your QR code screenshot.');
      return;
    }
    if (
      payoutMethod === 'bank' &&
      (!accountHolder.trim() || !bankName.trim() || !accountNumber.trim() || !ifscCode.trim())
    ) {
      Alert.alert('Required', 'Please fill Account Holder, Bank Name, Account Number, and IFSC Code.');
      return;
    }

    setSubmitting(true);
    try {
      await submitWalletWithdraw({
        amount: amt,
        payoutMethod,
        upiId: upiId.trim(),
        qrImage,
        bankDetails: {
          accountHolder: accountHolder.trim(),
          bankName: bankName.trim(),
          accountNumber: accountNumber.trim(),
          ifscCode: ifscCode.trim().toUpperCase(),
        },
      });
      setWithdrawVisible(false);
      setAmount('');
      Alert.alert(
        'Request Sent to Admin',
        'Your withdrawal request has been sent to Admin with your order & account details. Once Admin transfers and uploads payment proof, it will be debited from your Wallet.'
      );
    } catch (e) {
      Alert.alert('Error', e?.message || 'Could not submit withdrawal request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      <HeaderGradient style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.8}>
          <Ionicons name="arrow-back" size={22} color="#18242B" />
        </TouchableOpacity>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>My Wallet</Text>
          <Text style={styles.headerSub} numberOfLines={1}>Use at Checkout or Withdraw to Bank/UPI</Text>
        </View>
        <TouchableOpacity style={styles.refundBtn} onPress={() => navigation.navigate('RefundOrders')} activeOpacity={0.85}>
          <Text style={styles.refundBtnText}>Refund Orders</Text>
        </TouchableOpacity>
      </HeaderGradient>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom + 28, 36) }]}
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
        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>PAWS NEAR WALLET BALANCE</Text>
          <Text style={styles.balanceValue}>₹{Number(walletBalance || 0).toLocaleString('en-IN')}</Text>
          {pendingWithdrawAmount > 0 && (
            <Text style={styles.pendingNote}>
              Pending Admin Transfer: ₹{pendingWithdrawAmount.toLocaleString('en-IN')}
            </Text>
          )}
          <View style={styles.tipPill}>
            <Ionicons name="checkmark-circle" size={14} color="#0F172A" />
            <Text style={styles.tipText}>Use via checkbox on Checkout or Withdraw below</Text>
          </View>

          <TouchableOpacity
            style={[styles.withdrawBtn, maxWithdrawable <= 0 && { opacity: 0.55 }]}
            onPress={() => {
              if (maxWithdrawable <= 0) {
                Alert.alert('No Withdrawable Balance', 'Your wallet balance is currently ₹0 (or already pending withdrawal).');
                return;
              }
              setAmount(String(maxWithdrawable));
              setWithdrawVisible(true);
            }}
            activeOpacity={0.85}
          >
            <Ionicons name="cash-outline" size={18} color="#0F172A" />
            <Text style={styles.withdrawBtnText}>Withdraw to Bank / UPI / QR</Text>
          </TouchableOpacity>
        </View>

        {pendingWithdrawals.length > 0 && (
          <View style={styles.pendingCard}>
            <Text style={styles.pendingCardTitle}>Pending Withdrawal Requests</Text>
            {pendingWithdrawals.map((pw, i) => (
              <View key={pw._id || i} style={styles.pendingRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pendingRowTitle}>
                    ₹{pw.refundAmount} via {String(pw.payoutMethod || 'UPI').toUpperCase()}
                  </Text>
                  <Text style={styles.pendingRowSub}>
                    Waiting for Admin manual transfer &amp; proof approval
                  </Text>
                </View>
                <View style={styles.pendingBadge}>
                  <Text style={styles.pendingBadgeText}>PENDING</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Wallet Transactions</Text>
          {(!walletTransactions || walletTransactions.length === 0) ? (
            <View style={styles.emptyBox}>
              <Ionicons name="wallet-outline" size={38} color="#94A3B8" />
              <Text style={styles.emptyText}>No wallet transactions yet</Text>
            </View>
          ) : (
            walletTransactions.map((tx, idx) => {
              const isCredit = tx.type === 'credit';
              const isRejected = tx.status === 'rejected';
              const isPending = tx.status === 'pending';
              const isProofImg = Boolean(
                tx.proofReceipt &&
                  (String(tx.proofReceipt).startsWith('http') || String(tx.proofReceipt).startsWith('data:'))
              );
              const iconBg = isCredit ? '#DCFCE7' : isRejected ? '#F1F5F9' : isPending ? '#FEF3C7' : '#FEE2E2';
              const iconColor = isCredit ? '#16A34A' : isRejected ? '#64748B' : isPending ? '#D97706' : '#DC2626';
              const iconName = isCredit
                ? 'arrow-down-outline'
                : isRejected
                ? 'close-circle-outline'
                : isPending
                ? 'time-outline'
                : 'arrow-up-outline';
              const amountText = isCredit
                ? `+₹${tx.amount}`
                : isRejected
                ? `₹${tx.amount} Not Debited`
                : isPending
                ? `₹${tx.amount} Pending`
                : `-₹${tx.amount}`;
              return (
                <View key={tx._id || idx} style={styles.txRow}>
                  <View style={[styles.txIconWrap, { backgroundColor: iconBg }]}>
                    <Ionicons name={iconName} size={16} color={iconColor} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.txTitle} numberOfLines={2}>{tx.title}</Text>
                    {!!tx.description && <Text style={styles.txSub} numberOfLines={2}>{tx.description}</Text>}
                    <Text style={styles.txDate}>
                      {tx.createdAt ? new Date(tx.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : ''}
                    </Text>
                    {isProofImg && (
                      <TouchableOpacity
                        style={styles.proofLinkBtn}
                        onPress={() => setProofModalData(tx)}
                        activeOpacity={0.85}
                      >
                        <Ionicons name="receipt-outline" size={13} color="#15803D" />
                        <Text style={styles.proofLinkText}>View Admin Payment Proof</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <Text style={[styles.txAmount, { color: iconColor }]}>{amountText}</Text>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* User Wallet Withdraw Modal */}
      <Modal
        visible={withdrawVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setWithdrawVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Withdraw from Wallet</Text>
              <TouchableOpacity onPress={() => setWithdrawVisible(false)}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ maxHeight: 430 }}>
              <Text style={styles.inputLabel}>Withdrawal Amount (₹) • Min ₹{userMinWithdraw}</Text>
              <TextInput
                style={styles.input}
                placeholder={`Min ₹${userMinWithdraw} • Max ₹${maxWithdrawable}`}
                placeholderTextColor="#64748B"
                keyboardType="numeric"
                value={amount}
                onChangeText={setAmount}
              />

              <Text style={styles.inputLabel}>Receive Payment Via</Text>
              <View style={styles.methodRow}>
                {[
                  { key: 'upi', label: 'UPI ID' },
                  { key: 'bank', label: 'Bank Account' },
                  { key: 'qr', label: 'QR Code' },
                ].map((m) => (
                  <TouchableOpacity
                    key={m.key}
                    style={[styles.methodChip, payoutMethod === m.key && styles.methodChipActive]}
                    onPress={() => setPayoutMethod(m.key)}
                  >
                    <Text style={[styles.methodChipText, payoutMethod === m.key && { color: '#0F172A' }]}>
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {payoutMethod === 'upi' && (
                <>
                  <Text style={styles.inputLabel}>UPI ID *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. yourname@okicici"
                    placeholderTextColor="#64748B"
                    autoCapitalize="none"
                    value={upiId}
                    onChangeText={setUpiId}
                  />
                </>
              )}

              {payoutMethod === 'qr' && (
                <>
                  <Text style={styles.inputLabel}>Upload Payment QR Code *</Text>
                  <TouchableOpacity
                    style={styles.qrUploadBtn}
                    onPress={handlePickQr}
                    disabled={uploadingQr}
                    activeOpacity={0.85}
                  >
                    {uploadingQr ? (
                      <ActivityIndicator size="small" color={colors.primaryDark} />
                    ) : qrImage ? (
                      <View style={{ alignItems: 'center', gap: 6 }}>
                        <Image source={{ uri: qrImage }} style={{ width: 110, height: 110, borderRadius: 12 }} />
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#15803D' }}>
                          QR Code Ready ✓ (Tap to change)
                        </Text>
                      </View>
                    ) : (
                      <View style={{ alignItems: 'center', gap: 4 }}>
                        <Ionicons name="qr-code-outline" size={26} color={colors.primaryDark} />
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>
                          Tap to Upload QR Code
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                </>
              )}

              {payoutMethod === 'bank' && (
                <>
                  <Text style={styles.inputLabel}>Bank Account Details *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Account Holder Name"
                    placeholderTextColor="#64748B"
                    value={accountHolder}
                    onChangeText={setAccountHolder}
                  />
                  <TextInput
                    style={[styles.input, { marginTop: 8 }]}
                    placeholder="Bank Name (e.g. HDFC, SBI)"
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
                    placeholder="IFSC Code"
                    placeholderTextColor="#64748B"
                    autoCapitalize="characters"
                    value={ifscCode}
                    onChangeText={setIfscCode}
                  />
                </>
              )}
            </ScrollView>

            <TouchableOpacity
              style={[styles.submitWithdrawBtn, submitting && { opacity: 0.65 }]}
              onPress={handleSubmitWithdraw}
              disabled={submitting}
            >
              <Text style={styles.submitWithdrawText}>
                {submitting ? 'Submitting...' : 'Submit Withdrawal Request'}
              </Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Admin Payment Proof Viewer Modal */}
      <Modal
        visible={Boolean(proofModalData)}
        transparent
        animationType="fade"
        onRequestClose={() => setProofModalData(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Admin Payment Proof</Text>
              <TouchableOpacity onPress={() => setProofModalData(null)}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            {!!proofModalData && (
              <View style={{ gap: 10 }}>
                <Text style={{ fontSize: 15, fontWeight: '900', color: '#16A34A' }}>
                  Transferred Amount: ₹{proofModalData.amount}
                </Text>
                {!!proofModalData.description && (
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0F172A' }}>
                    {proofModalData.description}
                  </Text>
                )}
                {proofModalData.proofReceipt ? (
                  <Image
                    source={{ uri: proofModalData.proofReceipt }}
                    style={{ width: '100%', height: 280, borderRadius: 14, backgroundColor: '#F8FAFC' }}
                    resizeMode="contain"
                  />
                ) : null}
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTitle: { fontSize: 19, fontWeight: '900', color: colors.headerText },
  headerSub: { fontSize: 11.5, fontWeight: '600', color: '#1F2937', marginTop: 1 },
  refundBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    flexShrink: 0,
  },
  refundBtnText: { fontSize: 11.5, fontWeight: '800', color: '#B45309' },
  scrollContent: { padding: 16, gap: 14 },
  balanceCard: {
    backgroundColor: '#0F172A',
    borderRadius: 22,
    padding: 22,
    alignItems: 'flex-start',
  },
  balanceLabel: { fontSize: 11, fontWeight: '800', color: '#FDE68A', letterSpacing: 0.7 },
  balanceValue: { fontSize: 34, fontWeight: '900', color: '#FFFFFF', marginTop: 6, marginBottom: 8 },
  pendingNote: { fontSize: 11.5, fontWeight: '800', color: '#FCD34D', marginBottom: 8 },
  tipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 14,
  },
  tipText: { fontSize: 11.5, fontWeight: '800', color: '#0F172A' },
  withdrawBtn: {
    width: '100%',
    backgroundColor: '#FFB703',
    borderRadius: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  withdrawBtnText: { fontSize: 13.5, fontWeight: '900', color: '#0F172A' },
  pendingCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 8,
  },
  pendingCardTitle: { fontSize: 13, fontWeight: '900', color: '#92400E' },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pendingRowTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  pendingRowSub: { fontSize: 11, color: '#78350F', marginTop: 2 },
  pendingBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  pendingBadgeText: { fontSize: 10, fontWeight: '900', color: '#B45309' },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A', marginBottom: 12 },
  emptyBox: { alignItems: 'center', paddingVertical: 32, gap: 8 },
  emptyText: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  txIconWrap: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  txTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  txSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  txDate: { fontSize: 10.5, color: '#94A3B8', marginTop: 2 },
  txAmount: { fontSize: 13.5, fontWeight: '900' },
  proofLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 5,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  proofLinkText: { fontSize: 11, fontWeight: '800', color: '#15803D' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.65)', justifyContent: 'center', paddingHorizontal: 16 },
  modalCard: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 20, maxHeight: '88%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: '900', color: '#0F172A' },
  inputLabel: { fontSize: 12, fontWeight: '800', color: '#475569', marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 11,
    fontSize: 13,
    color: '#0F172A',
  },
  methodRow: { flexDirection: 'row', gap: 8, marginTop: 2, marginBottom: 4 },
  methodChip: { flex: 1, paddingVertical: 9, borderRadius: 10, backgroundColor: '#F1F5F9', alignItems: 'center' },
  methodChipActive: { backgroundColor: '#FFB703' },
  methodChipText: { fontSize: 12, fontWeight: '800', color: '#475569' },
  qrUploadBtn: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#FB8500',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    marginTop: 4,
    backgroundColor: '#FFFBEB',
  },
  submitWithdrawBtn: {
    backgroundColor: '#FFB703',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 14,
  },
  submitWithdrawText: { fontSize: 14, fontWeight: '900', color: '#0F172A' },
});
