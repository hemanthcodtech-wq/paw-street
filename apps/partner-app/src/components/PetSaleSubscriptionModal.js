import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { getNativeWebView, openInAppRazorpay } from './RazorpayModalHost';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

const getPartnerToken = async () => {
  for (const key of ['paw_partner_token', 'partnerToken', 'paw_vendor_token', 'token']) {
    const t = await AsyncStorage.getItem(key);
    if (t) return t;
  }
  return null;
};

export const formatSubDate = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const fetchPetSaleSubscriptionStatus = async () => {
  const token = await getPartnerToken();
  if (!token) return null;
  const res = await fetch(`${API_BASE_URL}/subscriptions/my-status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => null);
  return data?.success ? data : null;
};

/**
 * Executes subscription order creation + In-App Razorpay WebView checkout (with WebBrowser fallback
 * only on older native APKs lacking RNCWebView) and returns the refreshed subscription status.
 */
export const payAndActivateSubscriptionPlan = async ({ plan, partnerUser }) => {
  const token = await getPartnerToken();
  if (!token) {
    throw new Error('Please log in again as vendor.');
  }

  const orderRes = await fetch(`${API_BASE_URL}/subscriptions/create-order`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ planId: plan._id }),
  });
  const orderData = await orderRes.json();
  if (!orderRes.ok || !orderData?.success) {
    throw new Error(orderData?.message || 'Could not start subscription payment.');
  }

  if (orderData.isFreePlan || orderData.isSimulated) {
    const verRes = await fetch(`${API_BASE_URL}/subscriptions/verify-and-activate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        planId: plan._id,
        razorpayOrderId: orderData.order.id,
        razorpayPaymentId: `pay_partner_${Date.now()}`,
        razorpaySignature: 'verified',
      }),
    });
    const verData = await verRes.json();
    if (!verRes.ok || !verData?.success) {
      throw new Error(verData?.message || 'Could not activate subscription.');
    }
    const refreshed = await fetchPetSaleSubscriptionStatus();
    return {
      activated: true,
      message: verData.message || 'Subscription activated! You can now add & display Pets for Sale.',
      statusData: refreshed || { hasActiveSubscription: true, subscription: verData.subscription },
    };
  }

  const returnUrl = 'pawnearpartner://subscription-done';
  const params = new URLSearchParams({
    orderId: orderData.order.id,
    keyId: orderData.keyId || orderData.key || '',
    amount: String(orderData.order.amount || 0),
    planId: plan._id,
    planName: plan.name,
    token,
    storeName: partnerUser?.storeName || partnerUser?.name || 'Partner',
    email: partnerUser?.email || '',
    phone: partnerUser?.phone || '',
    returnUrl,
  });
  const checkoutUrl = `${API_BASE_URL}/subscriptions/checkout-page?${params.toString()}`;

  let modalResult = null;
  if (getNativeWebView()) {
    modalResult = await openInAppRazorpay({
      checkoutUrl,
      description: `${plan.name} • ₹${plan.price}`,
      amount: plan.price,
    });
  } else {
    try {
      await WebBrowser.openAuthSessionAsync(checkoutUrl, returnUrl);
    } catch (_) {
      await WebBrowser.openBrowserAsync(checkoutUrl);
    }
  }

  const refreshed = await fetchPetSaleSubscriptionStatus();
  const isActivated = Boolean(refreshed?.hasActiveSubscription || modalResult?.status === 'paid');
  return {
    activated: isActivated,
    dismissed: modalResult?.status === 'dismissed' && !isActivated,
    message: isActivated
      ? `Valid until ${formatSubDate(refreshed?.subscription?.endDate || modalResult?.subscription?.endDate)}`
      : 'Payment was not completed yet. Tap Subscribe & Pay to retry.',
    statusData: refreshed,
  };
};

export default function PetSaleSubscriptionModal({
  visible,
  onClose,
  onActivated,
  partnerUser,
  initialStatus,
}) {
  const [loading, setLoading] = useState(false);
  const [payingPlanId, setPayingPlanId] = useState(null);
  const [statusData, setStatusData] = useState(initialStatus || null);

  useEffect(() => {
    if (initialStatus) setStatusData(initialStatus);
  }, [initialStatus]);

  useEffect(() => {
    if (!visible) return;
    let mounted = true;
    setLoading(true);
    fetchPetSaleSubscriptionStatus()
      .then((d) => {
        if (mounted && d) setStatusData(d);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [visible]);

  const plans = Array.isArray(statusData?.plans) ? statusData.plans : [];
  const latest = statusData?.latestSubscription;

  const activateWithPlan = async (plan) => {
    if (payingPlanId) return;
    setPayingPlanId(plan._id);
    try {
      const result = await payAndActivateSubscriptionPlan({ plan, partnerUser });
      if (result.statusData) setStatusData(result.statusData);
      if (result.activated) {
        Alert.alert('Subscription Activated!', result.message);
        onActivated?.(result.statusData || { hasActiveSubscription: true, plans });
      } else if (!result.dismissed) {
        Alert.alert('Payment Pending', result.message);
      }
    } catch (err) {
      Alert.alert('Payment Error', err.message || 'Could not process subscription payment.');
    } finally {
      setPayingPlanId(null);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Pet-for-Sale Subscription</Text>
              <Text style={styles.subtitle}>
                Active subscription is mandatory to add or display Pets for Sale
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#0F172A" />
            </TouchableOpacity>
          </View>

          <View style={styles.alertBox}>
            <Ionicons name="alert-circle" size={18} color="#B91C1C" />
            <Text style={styles.alertText}>
              {latest
                ? `Your previous plan "${latest.planName}" expired on ${formatSubDate(latest.endDate)}. Recharge below to add or restore your Pets for Sale.`
                : 'No active Pet-for-Sale plan found. Choose a plan below to start selling pets on Paws Near Partner.'}
            </Text>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color="#F59E0B" style={{ marginVertical: 28 }} />
          ) : plans.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                Admin has not configured any subscription plans yet. Please contact Admin.
              </Text>
            </View>
          ) : (
            <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 10 }}>
              {plans.map((pl) => {
                const isBusy = payingPlanId === pl._id;
                const valNum = Math.max(1, Number(pl.durationValue) || 1);
                const validityText =
                  pl.durationUnit === 'days'
                    ? `Valid for ${valNum} ${valNum === 1 ? 'Day' : 'Days'}`
                    : `Valid for ${valNum} ${valNum === 1 ? 'Month' : 'Months'} (${valNum * 30} Days)`;
                return (
                  <View key={pl._id} style={styles.planCard}>
                    <View style={styles.planTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.planName}>{pl.name}</Text>
                        <Text style={styles.planValidity}>🕒 {validityText}</Text>
                      </View>
                      <Text style={styles.planPrice}>₹{pl.price}</Text>
                    </View>
                    {!!pl.description && <Text style={styles.planDesc}>{pl.description}</Text>}
                    <TouchableOpacity
                      style={styles.payBtn}
                      disabled={Boolean(payingPlanId)}
                      onPress={() => activateWithPlan(pl)}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color="#0F172A" />
                      ) : (
                        <Text style={styles.payBtnText}>Subscribe & Pay ₹{pl.price}</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
  },
  alertText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#991B1B',
    lineHeight: 17,
  },
  emptyBox: {
    padding: 20,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
    textAlign: 'center',
  },
  planCard: {
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    padding: 14,
  },
  planTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  planName: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
  },
  planValidity: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B45309',
    marginTop: 2,
  },
  planPrice: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
  },
  planDesc: {
    fontSize: 12,
    color: '#475569',
    marginTop: 6,
  },
  payBtn: {
    marginTop: 10,
    backgroundColor: '#F59E0B',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  payBtnText: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#0F172A',
  },
});
