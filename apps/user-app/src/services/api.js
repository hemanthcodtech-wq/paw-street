import AsyncStorage from '@react-native-async-storage/async-storage';

const DEFAULT_API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

class ApiService {
  constructor() {
    this.baseUrl = DEFAULT_API_BASE_URL;
  }

  setBaseUrl(url) {
    this.baseUrl = url;
  }

  async getToken() {
    try {
      return await AsyncStorage.getItem('paw_user_token');
    } catch (e) {
      return null;
    }
  }

  async request(endpoint, options = {}) {
    const token = await this.getToken();
    const { timeoutMs = 15000, ...fetchOptions } = options;
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...fetchOptions.headers
    };

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        ...fetchOptions,
        headers,
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      const data = await response.json();
      return data;
    } catch (error) {
      const isAbort =
        error?.name === 'AbortError' ||
        String(error?.message || '').toLowerCase().includes('cancel');
      return {
        success: false,
        isOffline: true,
        message: isAbort
          ? 'Request timed out while contacting server. Please try again.'
          : error.message
      };
    }
  }

  async getProducts() {
    const res = await this.request('/products');
    if (res && res.success && Array.isArray(res.products)) {
      return res.products.map(p => {
        const hasVarStock =
          Array.isArray(p.variants) &&
          p.variants.length > 0 &&
          p.variants.some((v) => v && v.stock !== undefined && v.stock !== null && v.stock !== '');
        const effectiveStock = hasVarStock
          ? p.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
          : (typeof p.stock === 'number' ? p.stock : (Number(p.stockCount ?? 0) || 0));
        const isService = p.type === 'service';
        return {
          ...p,
          id: p._id || p.id,
          name: p.title || p.name,
          image: p.primaryImage || p.image || p.images?.[0] || 'https://images.unsplash.com/photo-1589924691995-400dc9ecc119?auto=format&fit=crop&w=600&q=80',
          storeName: p.vendorName || p.storeName || 'Paw Street Store',
          rating: p.rating || 4.8,
          reviewsCount: p.reviewsCount || 0,
          stock: effectiveStock,
          stockCount: effectiveStock,
          inStock: isService
            ? (!p.isPaused && (typeof p.stock !== 'number' || p.stock > 0))
            : (effectiveStock > 0 && p.inStock !== false)
        };
      });
    }
    return [];
  }

  async getStores() {
    const res = await this.request('/platform/stores');
    if (res && res.success && Array.isArray(res.stores)) {
      return res.stores;
    }
    return [];
  }

  async getServices() {
    const res = await this.request('/services');
    if (res && res.success && Array.isArray(res.services)) {
      return res.services;
    }
    return [];
  }

  async sendSignupOtp(email, purpose = 'Account Verification') {
    const res = await this.request('/auth/send-signup-otp', {
      method: 'POST',
      timeoutMs: 25000,
      body: JSON.stringify({ email, purpose })
    });
    if (res && res.success) {
      return res;
    }
    throw new Error(res?.message || 'Unable to send verification OTP right now.');
  }

  async verifySignupOtp(email, otp) {
    const res = await this.request('/auth/verify-signup-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp })
    });
    if (res && res.success && res.verified) {
      return res;
    }
    throw new Error(res?.message || 'Invalid or expired OTP code.');
  }

  async forgotPassword(email) {
    const res = await this.request('/auth/forgot-password', {
      method: 'POST',
      timeoutMs: 25000,
      body: JSON.stringify({ email })
    });
    if (res && res.success) {
      return res;
    }
    throw new Error(res?.message || 'Could not send password reset OTP.');
  }

  async resetPassword(email, otp, newPassword) {
    const res = await this.request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, otp, newPassword })
    });
    if (res && res.success) {
      return res;
    }
    throw new Error(res?.message || 'Could not reset password.');
  }

  async register(userData) {
    const res = await this.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: userData.name,
        email: userData.email,
        password: userData.password,
        phone: userData.phone || '',
        emailVerificationToken: userData.emailVerificationToken || '',
        role: 'customer'
      })
    });
    if (res && res.success && res.token) {
      await AsyncStorage.setItem('paw_user_token', res.token);
      return { success: true, token: res.token, user: res.user };
    }
    throw new Error(res?.message || 'Registration failed. Please check your internet connection.');
  }

  async login(emailOrPhone, password) {
    const res = await this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: emailOrPhone, password })
    });
    if (res && res.success && res.token && res.user) {
      await AsyncStorage.setItem('paw_user_token', res.token);
      return { success: true, token: res.token, user: res.user };
    }
    throw new Error(res?.message || 'Invalid email or password');
  }

  async createOrder(orderPayload) {
    const res = await this.request('/orders', {
      method: 'POST',
      body: JSON.stringify(orderPayload)
    });
    if (res && res.success && res.order) {
      return res;
    }
    throw new Error(res?.message || 'Unable to place order right now. Please try again.');
  }

  async getMyOrders() {
    const res = await this.request('/orders');
    if (res && res.success && Array.isArray(res.orders)) {
      return res.orders;
    }
    return [];
  }

  async getOrderById(orderId) {
    if (!orderId) return null;
    const res = await this.request(`/orders/${orderId}`);
    if (res && res.success && res.order) {
      return res.order;
    }
    return null;
  }

  async cancelOrder(orderId, reason = '') {
    if (!orderId) throw new Error('Order ID is required');
    const res = await this.request(`/orders/${orderId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    if (res && res.success) {
      return res;
    }
    throw new Error(res?.message || 'Unable to cancel order right now.');
  }

  async getWallet() {
    const res = await this.request('/wallets/user');
    if (res && res.success) {
      return {
        walletBalance: Number(res.walletBalance || 0),
        transactions: Array.isArray(res.transactions) ? res.transactions : [],
      };
    }
    return { walletBalance: 0, transactions: [] };
  }

  async requestRefund(payload) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    try {
      const token = await this.getToken();
      const response = await fetch(`${this.baseUrl}/refunds/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const data = await response.json();
      if (data && data.success) return data;
      throw new Error(data?.message || 'Could not submit refund request.');
    } catch (e) {
      clearTimeout(timeoutId);
      throw new Error(e.message || 'Network error while submitting refund request.');
    }
  }

  async getMyRefunds() {
    const res = await this.request('/refunds/my');
    if (res && res.success && Array.isArray(res.refunds)) {
      return res.refunds;
    }
    return [];
  }

  async requestWalletWithdraw(payload) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    try {
      const token = await this.getToken();
      const response = await fetch(`${this.baseUrl}/refunds/wallet-withdraw`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const data = await response.json();
      if (data && data.success) return data;
      throw new Error(data?.message || 'Could not submit withdrawal request.');
    } catch (e) {
      clearTimeout(timeoutId);
      throw new Error(e.message || 'Network error while submitting withdrawal request.');
    }
  }
}

export const api = new ApiService();
export default api;

