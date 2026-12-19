import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, Linking, Platform, KeyboardAvoidingView, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { usePartnerAuth } from '../../context/PartnerAuthContext';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';

export default function DeliveryAuthScreen({ navigation }) {
  const { switchRole, loginPartner, loginPartnerWithTokenAndUser } = usePartnerAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [forgotVisible, setForgotVisible] = useState(false);
  const [forgotStep2, setForgotStep2] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const handleSendResetOtp = async () => {
    if (!forgotEmail.trim()) {
      Alert.alert('Required', 'Please enter your registered email.');
      return;
    }
    try {
      const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
      const res = await fetch(`${baseUrl}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim() })
      });
      const data = await res.json();
      if (data.success) {
        setOtpSent(true);
        setForgotStep2(true);
        Alert.alert('OTP Sent', `Password reset OTP sent to ${forgotEmail.trim()}`);
      } else {
        Alert.alert('Error', data.message || 'Could not send OTP.');
      }
    } catch (e) {
      Alert.alert('Error', 'Network error.');
    }
  };

  const handleResetPassword = async () => {
    if (!forgotOtp.trim() || !newPassword.trim()) {
      Alert.alert('Required', 'Please enter OTP and new password.');
      return;
    }
    try {
      const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
      const res = await fetch(`${baseUrl}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim(), otp: forgotOtp.trim(), newPassword })
      });
      const data = await res.json();
      if (data.success) {
        setForgotVisible(false);
        setOtpSent(false);
        setForgotOtp('');
        setNewPassword('');
        Alert.alert('Success', 'Password updated! You can now sign in.');
      } else {
        Alert.alert('Error', data.message || 'Invalid OTP.');
      }
    } catch (e) {
      Alert.alert('Error', 'Network error.');
    }
  };

  const handleAuthUrl = useCallback((url) => {
    if (!url) return;

    try {
      const parsed = new URL(url);
      const status = parsed.searchParams.get('status');
      const token = parsed.searchParams.get('token');
      const userJson = parsed.searchParams.get('user');
      const googleEmail = parsed.searchParams.get('email');
      const googleName = parsed.searchParams.get('name');
      const message = parsed.searchParams.get('message');

      if (status === 'success' && token && userJson) {
        const userData = JSON.parse(decodeURIComponent(userJson));
        loginPartnerWithTokenAndUser(token, userData, 'delivery');
        navigation.replace('MainTabs');
      } else if (status === 'not_registered') {
        Alert.alert(
          'Rider Account Not Found',
          `No registered delivery account found for ${googleEmail || 'this email'}. Please contact your store owner.`
        );
      } else if (status === 'error') {
        Alert.alert('Sign In Error', message || 'Google sign-in was cancelled.');
      }
    } catch (err) {
      console.warn('Deep link parse error:', err);
    }
  }, [navigation, loginPartnerWithTokenAndUser]);

  // Deep Link listener for Google Auth Bridge fallback
  useEffect(() => {
    const handleUrlEvent = (event) => {
      const url = event?.url || event;
      if (url) handleAuthUrl(url);
    };

    const sub = Linking.addEventListener('url', handleUrlEvent);
    Linking.getInitialURL().then((initUrl) => {
      if (initUrl && globalThis.__pawLastRiderInitUrl !== initUrl) {
        globalThis.__pawLastRiderInitUrl = initUrl;
        handleAuthUrl(initUrl);
      }
    });

    return () => {
      if (sub && typeof sub.remove === 'function') sub.remove();
    };
  }, [handleAuthUrl]);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      await GoogleSignin.hasPlayServices();
      await GoogleSignin.signOut().catch(() => {});
      const userInfo = await GoogleSignin.signIn();
      console.log('Google Sign-In userInfo:', JSON.stringify(userInfo, null, 2));
      
      // Try different ways to get the ID token
      const idToken = userInfo?.data?.idToken || userInfo?.idToken || null;
      
      if (!idToken) {
        console.error('No ID token found in userInfo:', userInfo);
        throw new Error('No ID token received from Google');
      }

      const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
      const response = await fetch(`${baseUrl}/auth/google/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: idToken, role: 'delivery' }),
      });

      const data = await response.json();

      if (data.status === 'success' && data.token && data.user) {
        await loginPartnerWithTokenAndUser(data.token, data.user, 'delivery');
        navigation.replace('MainTabs');
      } else if (data.status === 'not_registered') {
        Alert.alert(
          'Account Not Registered',
          'This email has not been registered by a vendor. Please contact your store owner.'
        );
      } else {
        Alert.alert('Sign In Error', data.message || 'Google authentication failed.');
      }
    } catch (error) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {
        Alert.alert('Cancelled', 'Google sign in was cancelled');
      } else if (error.code === statusCodes.IN_PROGRESS) {
        Alert.alert('In Progress', 'Sign in is already in progress');
      } else if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        Alert.alert('Error', 'Google Play Services not available');
      } else {
        console.error('Google Sign-In Error:', error);
        Alert.alert('Google Sign-In Error', error.message || 'Unable to complete Google sign in.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRiderLogin = async () => {
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();

    if (!trimmedEmail || !trimmedPassword) {
      Alert.alert('Required Fields', 'Please enter your registered rider email and password.');
      return;
    }
    setLoading(true);
    try {
      await switchRole('delivery');
      await loginPartner(trimmedEmail, trimmedPassword, 'delivery');
      navigation.replace('MainTabs');
    } catch (e) {
      Alert.alert('Login Error', e.message || 'Unable to sign in as rider.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeScreen backgroundColor="#FFFFFF">
      <KeyboardAvoidingView enabled={Platform.OS === 'ios'} style={{ flex: 1 }} behavior="padding">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scroll, { paddingBottom: 48 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
      {/* Top Header with Back Navigation */}
      <View style={styles.topNavRow}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.navigate('PartnerWelcome')}
        >
          <Ionicons name="arrow-back" size={20} color="#0F172A" />
          <Text style={styles.backBtnText}>Choose Role</Text>
        </TouchableOpacity>
        <View style={styles.roleBadgeDelivery}>
          <Ionicons name="bicycle" size={14} color="#059669" />
          <Text style={styles.roleBadgeText}>DELIVERY FLEET</Text>
        </View>
      </View>

      {/* Main Sign In Card */}
      <View style={styles.card}>
        <Text style={styles.cardHeading}>Delivery Captain Sign In</Text>
        <Text style={styles.cardSubtitle}>
          Sign in to access your duty toggle, live trips pool & wallet
        </Text>

        <View style={styles.formSection}>
          <Text style={styles.label}>Registered Rider Email</Text>
          <View style={styles.inputBox}>
            <Ionicons name="mail-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
            <TextInput
              style={styles.input}
              placeholder="delivery@pawstreet.com"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
          </View>

          <Text style={styles.label}>Password</Text>
          <View style={styles.inputBox}>
            <Ionicons name="lock-closed-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
            <TextInput
              style={styles.input}
              placeholder="••••••••"
              placeholderTextColor="#94A3B8"
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={setPassword}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
              <Ionicons name={showPassword ? "eye-off" : "eye"} size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Forgot Password */}
          <TouchableOpacity
            style={{ alignSelf: 'flex-end', marginTop: 8, marginBottom: 16 }}
            onPress={() => {
              setForgotEmail(email || '');
              setForgotVisible(true);
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#059669' }}>
              Forgot Password?
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.submitBtnDelivery}
            onPress={handleRiderLogin}
            disabled={loading}
          >
            <Text style={styles.submitBtnText}>
              {loading ? 'Accessing Hub...' : 'Sign In as Delivery Captain'}
            </Text>
          </TouchableOpacity>

          {/* Google Sign In Option */}
          <View style={styles.orDividerRow}>
            <View style={styles.orDividerLine} />
            <Text style={styles.orDividerText}>OR</Text>
            <View style={styles.orDividerLine} />
          </View>

          <TouchableOpacity
            style={styles.googleBtn}
            onPress={handleGoogleSignIn}
            disabled={loading}
          >
            <Ionicons name="logo-google" size={18} color="#EA4335" style={{ marginRight: 8 }} />
            <Text style={styles.googleBtnText}>Continue with Google</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={forgotVisible} transparent animationType="fade" onRequestClose={() => setForgotVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 20 }}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
            <View style={{ backgroundColor: '#FFF', borderRadius: 20, padding: 20 }}>
              <Text style={{ fontSize: 18, fontWeight: '900', color: '#0F172A', marginBottom: 10 }}>Reset Password</Text>
              <TextInput
                style={{ borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 12, marginBottom: 10, color: '#111827' }}
                placeholder="Registered Email"
                placeholderTextColor="#4B5563"
                autoCapitalize="none"
                keyboardType="email-address"
                value={forgotEmail}
                onChangeText={setForgotEmail}
              />
              {!forgotStep2 ? (
                <TouchableOpacity
                  style={{ backgroundColor: '#059669', paddingVertical: 12, borderRadius: 12, alignItems: 'center', marginBottom: 10 }}
                  onPress={handleSendResetOtp}
                  disabled={forgotLoading}
                >
                  <Text style={{ color: '#FFF', fontWeight: '800' }}>{forgotLoading ? 'Sending...' : 'Send Reset OTP'}</Text>
                </TouchableOpacity>
              ) : (
                <>
                  <TextInput
                    style={{ borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 12, marginBottom: 10, color: '#111827' }}
                    placeholder="Enter OTP"
                    placeholderTextColor="#4B5563"
                    keyboardType="number-pad"
                    value={forgotOtp}
                    onChangeText={setForgotOtp}
                  />
                  <TextInput
                    style={{ borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 12, marginBottom: 10, color: '#111827' }}
                    placeholder="New Password"
                    placeholderTextColor="#4B5563"
                    secureTextEntry
                    value={newPassword}
                    onChangeText={setNewPassword}
                  />
                  <TouchableOpacity
                    style={{ backgroundColor: '#059669', paddingVertical: 12, borderRadius: 12, alignItems: 'center', marginBottom: 10 }}
                    onPress={handleResetPassword}
                    disabled={forgotLoading}
                  >
                    <Text style={{ color: '#FFF', fontWeight: '800' }}>{forgotLoading ? 'Resetting...' : 'Reset Password'}</Text>
                  </TouchableOpacity>
                </>
              )}
              <TouchableOpacity onPress={() => setForgotVisible(false)} style={{ alignItems: 'center', paddingVertical: 8 }}>
                <Text style={{ color: '#64748B', fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
    padding: 18,
    justifyContent: 'center',
  },
  topNavRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  roleBadgeDelivery: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    gap: 4,
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#059669',
    letterSpacing: 0.5,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  },
  cardHeading: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 4,
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 16,
  },
  subModeRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 3,
    marginBottom: 16,
  },
  subModeTab: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },
  subModeTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  subModeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  subModeTextActive: {
    color: '#0F172A',
    fontWeight: '800',
  },
  formSection: {
    marginTop: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 5,
    marginTop: 8,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  input: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 13,
    color: '#0F172A',
  },
  inputSimple: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 13,
    color: '#0F172A',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  submitBtnDelivery: {
    backgroundColor: '#059669',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 3,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  switchModeFooter: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 14,
  },
  switchModeMuted: {
    fontSize: 12,
    color: '#64748B',
  },
  switchModeAction: {
    fontSize: 12,
    fontWeight: '800',
  },
  sectionBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  sectionBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#15803D',
    letterSpacing: 0.5,
  },
  typeSelectorRow: {
    flexDirection: 'row',
    gap: 6,
    marginVertical: 4,
  },
  typeChip: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  typeChipActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  typeChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  typeChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  orDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 14,
  },
  orDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  orDividerText: {
    marginHorizontal: 10,
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingVertical: 12,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  googleBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
});

