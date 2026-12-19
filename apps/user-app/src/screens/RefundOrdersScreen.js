import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Modal,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOrder } from '../context/OrderContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';

const STATUS_META = {
  refunded_to_wallet: { label: 'REFUNDED TO WALLET', bg: '#DCFCE7', text: '#166534' },
  approved_refunded: { label: 'REFUNDED TO ACCOUNT', bg: '#DCFCE7', text: '#166534' },
  pending_admin: { label: 'PENDING ADMIN APPROVAL', bg: '#FEF3C7', text: '#92400E' },
  rejected: { label: 'REJECTED', bg: '#FEE2E2', text: '#991B1B' },
};

export default function RefundOrdersScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { refundOrders, walletBalance, refreshRefunds, refreshWallet } = useOrder();
  const [refreshing, setRefreshing] = useState(false);
  const [proofModal, setProofModal] = useState(null);

  const load = useCallback(async () => {
    try {
      await Promise.all([refreshRefunds?.(), refreshWallet?.()]);
    } finally {
      setRefreshing(false);
    }
  }, [refreshRefunds, refreshWallet]);

  useEffect(() => {
    load();
  }, [load]);

  const totalRefunded = (refundOrders || [])
    .filter((r) => r.status === 'refunded_to_wallet' || r.status === 'approved_refunded')
    .reduce((sum, r) => sum + Number(r.refundAmount || 0), 0);

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      <HeaderGradient style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.8}>
          <Ionicons name="arrow-back" size={22} color="#18242B" />
        </TouchableOpacity>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>Refund Orders</Text>
          <Text style={styles.headerSub} numberOfLines={1}>Cancelled orders &amp; refunded amounts</Text>
        </View>
        <TouchableOpacity style={styles.walletBtn} onPress={() => navigation.navigate('Wallet')} activeOpacity={0.85}>
          <Ionicons name="wallet" size={14} color="#0F172A" />
          <Text style={styles.walletBtnText}>₹{Number(walletBalance || 0).toLocaleString('en-IN')}</Text>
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
        <View style={styles.summaryRow}>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>TOTAL REFUNDED</Text>
            <Text style={styles.summaryValue}>₹{totalRefunded.toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>WALLET BALANCE</Text>
            <Text style={[styles.summaryValue, { color: '#D97706' }]}>₹{Number(walletBalance || 0).toLocaleString('en-IN')}</Text>
          </View>
        </View>

        {(!refundOrders || refundOrders.length === 0) ? (
          <View style={styles.emptyBox}>
            <Ionicons name="refresh-circle-outline" size={44} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Refund Orders Yet</Text>
            <Text style={styles.emptySub}>
              When you cancel a prepaid order and request a refund to Wallet or Bank/UPI/QR, full details appear here.
            </Text>
          </View>
        ) : (
          refundOrders.map((r, idx) => {
            const meta = STATUS_META[r.status] || STATUS_META.pending_admin;
            return (
              <View key={r._id || idx} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                    <Text style={styles.orderCode}>#{r.orderCode}</Text>
                    <Text style={styles.dateText}>
                      {r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : ''}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                    <Text style={[styles.statusText, { color: meta.text }]}>{meta.label}</Text>
                  </View>
                </View>

                <View style={styles.amountBanner}>
                  <Text style={styles.amountLabel}>Refunded / Requested Amount</Text>
                  <Text style={styles.amountValue}>₹{Number(r.refundAmount || 0).toLocaleString('en-IN')}</Text>
                </View>

                {Array.isArray(r.itemsSummary) && r.itemsSummary.length > 0 && (
                  <View style={styles.itemsBox}>
                    {r.itemsSummary.map((it, iIdx) => (
                      <View key={iIdx} style={styles.itemRow}>
                        <Text style={styles.itemName} numberOfLines={1}>• {it.quantity}x {it.title}</Text>
                        <Text style={styles.itemPrice}>₹{Number(it.price || 0) * Number(it.quantity || 1)}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <Text style={styles.metaLine}>
                  Refund Mode: <Text style={styles.metaBold}>{r.refundMode === 'wallet' ? 'Paws Near Wallet (Instant)' : `Bank / Account (${String(r.payoutMethod || '').toUpperCase()})`}</Text>
                </Text>
                {!!r.upiId && (
                  <Text style={styles.metaLine}>UPI ID: <Text style={styles.metaBold}>{r.upiId}</Text></Text>
                )}
                {!!r.bankDetails?.accountNumber && (
                  <Text style={styles.metaLine}>
                    Account: <Text style={styles.metaBold}>{r.bankDetails.bankName} (••{String(r.bankDetails.accountNumber).slice(-4)})</Text>
                  </Text>
                )}
                {!!r.adminRefundProof && (
                  String(r.adminRefundProof).startsWith('http') || String(r.adminRefundProof).startsWith('data:') ? (
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#BBF7D0', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5, marginTop: 4 }}
                      onPress={() => setProofModal(r)}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="receipt-outline" size={13} color="#15803D" />
                      <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#15803D' }}>View Admin Payment Proof</Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.metaLine}>Ref / Proof: <Text style={styles.metaBold}>{r.adminRefundProof}</Text></Text>
                  )
                )}
                {!!r.adminNote && (
                  <Text style={styles.noteLine}>{r.adminNote}</Text>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      <Modal visible={Boolean(proofModal)} transparent animationType="fade" onRequestClose={() => setProofModal(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.65)', justifyContent: 'center', paddingHorizontal: 16 }}>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 22, padding: 20, gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 17, fontWeight: '900', color: '#0F172A' }}>Admin Refund Proof</Text>
              <TouchableOpacity onPress={() => setProofModal(null)}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            {!!proofModal && (
              <>
                <Text style={{ fontSize: 14, fontWeight: '900', color: '#16A34A' }}>
                  Amount: ₹{Number(proofModal.refundAmount || 0).toLocaleString('en-IN')}
                </Text>
                {!!proofModal.adminNote && (
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0F172A' }}>{proofModal.adminNote}</Text>
                )}
                <Image
                  source={{ uri: proofModal.adminRefundProof }}
                  style={{ width: '100%', height: 280, borderRadius: 14, backgroundColor: '#F8FAFC' }}
                  resizeMode="contain"
                />
              </>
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
  headerTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: colors.headerText,
  },
  headerSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 1,
  },
  walletBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#FFB703',
    flexShrink: 0,
  },
  walletBtnText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#0F172A',
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  summaryBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: '900',
    color: '#16A34A',
    marginTop: 4,
  },
  emptyBox: {
    marginTop: 28,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 28,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 15,
    gap: 8,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  orderCode: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
  },
  dateText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 0,
  },
  statusText: {
    fontSize: 9.5,
    fontWeight: '900',
  },
  amountBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
  },
  amountLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  amountValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0F172A',
  },
  itemsBox: {
    gap: 4,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  itemName: {
    fontSize: 12,
    color: '#334155',
    flex: 1,
    paddingRight: 8,
  },
  itemPrice: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  metaLine: {
    fontSize: 11.5,
    color: '#475569',
  },
  metaBold: {
    fontWeight: '800',
    color: '#0F172A',
  },
  noteLine: {
    fontSize: 11.5,
    color: '#15803D',
    fontWeight: '700',
    backgroundColor: '#F0FDF4',
    padding: 8,
    borderRadius: 8,
  },
});
