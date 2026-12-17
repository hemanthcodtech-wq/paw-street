import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { getNativeWebView, openInAppRazorpay } from '../components/RazorpayModalHost';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

async function getUserToken() {
  return (
    (await AsyncStorage.getItem('paw_user_token')) ||
    (await AsyncStorage.getItem('paw_token')) ||
    (await AsyncStorage.getItem('token'))
  );
}

/**
 * Opens Razorpay Live Standard Checkout inside the app (via In-App WebView modal)
 * and verifies HMAC SHA256 payment completion via backend PaymentSession before returning.
 */
export async function collectRazorpayPayment({
  amount,
  description = 'PAWS NEAR Order Payment',
  customerName = 'Pet Parent',
  customerEmail = '',
  customerPhone = '',
}) {
  const numericAmount = Number(amount) || 0;
  if (numericAmount <= 0) {
    return {
      razorpayOrderId: `order_free_${Date.now()}`,
      razorpayPaymentId: `pay_free_${Date.now()}`,
      razorpaySignature: 'free',
    };
  }

  const token = await getUserToken();
  if (!token) {
    throw new Error('Please log in to complete online payment.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  let orderData;
  try {
    const orderRes = await fetch(`${API_URL}/payments/razorpay/create-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        amount: numericAmount,
        receipt: `app_rcpt_${Date.now()}`,
      }),
      signal: controller.signal,
    });
    orderData = await orderRes.json();
    if (!orderRes.ok || !orderData?.success || !orderData?.order?.id) {
      throw new Error(orderData?.message || 'Unable to create Razorpay order.');
    }
  } finally {
    clearTimeout(timer);
  }

  const returnUrl = 'pawnearuser://payment-done';
  const params = new URLSearchParams({
    orderId: orderData.order.id,
    keyId: orderData.keyId || orderData.key || '',
    amount: String(orderData.order.amount || Math.round(numericAmount * 100)),
    description,
    name: customerName || 'Pet Parent',
    email: customerEmail || '',
    phone: customerPhone || '',
    returnUrl,
  });

  const checkoutUrl = `${API_URL}/payments/razorpay/checkout-page?${params.toString()}`;

  if (getNativeWebView()) {
    const modalResult = await openInAppRazorpay({
      checkoutUrl,
      description: `${description} • ₹${numericAmount}`,
      amount: numericAmount,
    });
    if (modalResult?.status === 'paid' && modalResult.razorpayPaymentId) {
      return {
        razorpayOrderId: modalResult.razorpayOrderId || orderData.order.id,
        razorpayPaymentId: modalResult.razorpayPaymentId,
        razorpaySignature: modalResult.razorpaySignature || '',
      };
    }
  } else {
    try {
      await WebBrowser.openAuthSessionAsync(checkoutUrl, returnUrl);
    } catch (_) {
      await WebBrowser.openBrowserAsync(checkoutUrl);
    }
  }

  const statusRes = await fetch(
    `${API_URL}/payments/razorpay/session-status/${encodeURIComponent(orderData.order.id)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'Cache-Control': 'no-cache',
      },
    }
  );
  const statusData = await statusRes.json().catch(() => null);

  if (!statusRes.ok || !statusData?.success || statusData.status !== 'paid' || !statusData.razorpayPaymentId) {
    throw new Error('Payment was cancelled or not completed. Your order was not placed.');
  }

  return {
    razorpayOrderId: statusData.razorpayOrderId || orderData.order.id,
    razorpayPaymentId: statusData.razorpayPaymentId,
    razorpaySignature: statusData.razorpaySignature || '',
  };
}
