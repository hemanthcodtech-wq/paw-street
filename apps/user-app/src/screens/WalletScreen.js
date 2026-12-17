import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOrder } from '../context/OrderContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';

export default function WalletScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { walletBalance, walletTransactions, refreshWallet } = useOrder();
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      await refreshWallet?.();
    } finally {
      setRefreshing(false);
    }
  }, [refreshWallet]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <SafeScreen backgroundColor={colors.background}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.8}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>My Wallet</Text>
          <Text style={styles.headerSub} numberOfLines={1}>Instant refund credits &amp; checkout savings</Text>
        </View>
        <TouchableOpacity style={styles.refundBtn} onPress={() => navigation.navigate('RefundOrders')} activeOpacity={0.85}>
          <Text style={styles.refundBtnText}>Refund Orders</Text>
        </TouchableOpacity>
      </View>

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
          <View style={styles.tipPill}>
            <Ionicons name="checkmark-circle" size={14} color="#0F172A" />
            <Text style={styles.tipText}>Use wallet balance via checkbox on Checkout</Text>
          </View>
        </View>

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
              return (
                <View key={tx._id || idx} style={styles.txRow}>
                  <View style={[styles.txIconWrap, { backgroundColor: isCredit ? '#DCFCE7' : '#FEE2E2' }]}>
                    <Ionicons
                      name={isCredit ? 'arrow-down-outline' : 'arrow-up-outline'}
                      size={16}
                      color={isCredit ? '#16A34A' : '#DC2626'}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.txTitle} numberOfLines={2}>{tx.title}</Text>
                    {!!tx.description && <Text style={styles.txSub} numberOfLines={2}>{tx.description}</Text>}
                    <Text style={styles.txDate}>
                      {tx.createdAt ? new Date(tx.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : ''}
                    </Text>
                  </View>
                  <Text style={[styles.txAmount, { color: isCredit ? '#16A34A' : '#DC2626' }]}>
                    {isCredit ? `+₹${tx.amount}` : `-₹${tx.amount}`}
                  </Text>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: '#0F172A',
  },
  headerSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  refundBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    flexShrink: 0,
  },
  refundBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#B45309',
  },
  scrollContent: {
    padding: 16,
    gap: 14,
  },
  balanceCard: {
    backgroundColor: '#0F172A',
    borderRadius: 22,
    padding: 22,
    alignItems: 'flex-start',
  },
  balanceLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FDE68A',
    letterSpacing: 0.7,
  },
  balanceValue: {
    fontSize: 34,
    fontWeight: '900',
    color: '#FFFFFF',
    marginTop: 6,
    marginBottom: 12,
  },
  tipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFB703',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  tipText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
    marginBottom: 10,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  txIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 2,
  },
  txTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  txSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  txDate: {
    fontSize: 10.5,
    color: '#94A3B8',
    marginTop: 3,
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '900',
    flexShrink: 0,
  },
});
