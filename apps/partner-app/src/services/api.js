import AsyncStorage from '@react-native-async-storage/async-storage';

const DEFAULT_API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

class PartnerApiService {
  constructor() {
    this.baseUrl = DEFAULT_API_BASE_URL;
  }

  setBaseUrl(url) {
    this.baseUrl = url;
  }

  async getToken() {
    try {
      return await AsyncStorage.getItem('paw_partner_token');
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

  async sendSignupOtp(email, purpose = 'Vendor Onboarding Verification') {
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

  async partnerRegister(formData, role = 'vendor') {
    const res = await this.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        ...formData,
        name: formData.fullName || formData.name || formData.storeName || 'Partner',
        email: formData.email,
        password: formData.password,
        phone: formData.phone || '',
        role
      })
    });
    if (res && res.success && res.pendingApproval) {
      return {
        success: true,
        pendingApproval: true,
        message: res.message || 'Application submitted! Waiting for admin approval.',
        user: res.user
      };
    }
    if (res && res.success && res.token) {
      await AsyncStorage.setItem('paw_partner_token', res.token);
      return { success: true, token: res.token, user: res.user };
    }
    throw new Error(res?.message || 'Partner registration failed. Please check your internet connection.');
  }

  async partnerLogin(email, password, role = 'vendor') {
    const res = await this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, role })
    });

    if (res && res.success && res.token) {
      await AsyncStorage.setItem('paw_partner_token', res.token);
      return { success: true, user: res.user };
    }

    throw new Error(res?.message || 'Invalid credentials or account pending admin approval.');
  }

  async getVendorOrders() {
    const res = await this.request('/vendors/orders');
    if (res && res.success && Array.isArray(res.orders)) {
      return res.orders;
    }
    return [];
  }

  async getDeliveryDutyProfile() {
    const res = await this.request('/delivery/profile');
    if (res && res.success && res.rider) {
      return res.rider;
    }
    return null;
  }
}

export const partnerApi = new PartnerApiService();
export default partnerApi;

