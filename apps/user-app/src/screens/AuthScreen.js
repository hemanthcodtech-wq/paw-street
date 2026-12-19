import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, Platform, Linking, Image, Modal, KeyboardAvoidingView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';

let lastConsumedAuthUrl = null;

export default function AuthScreen({ navigation }) {
  const { login, register, loginWithTokenAndUser } = useAuth();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [verificationToken, setVerificationToken] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [forgotVisible, setForgotVisible] = useState(false);
  const [forgotStep2, setForgotStep2] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotPass, setShowForgotPass] = useState(false);
  const [showForgotConfirmPass, setShowForgotConfirmPass] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotCooldown, setForgotCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (resendCooldown <= 0 && forgotCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
      setForgotCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown, forgotCooldown]);

  const openForgotModal = () => {
    setForgotEmail(email.trim());
    setForgotStep2(false);
    setForgotOtp('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setShowForgotPass(false);
    setShowForgotConfirmPass(false);
    setForgotCooldown(0);
    setForgotVisible(true);
  };

  const handleSendResetOtp = async () => {
    const trimmed = forgotEmail.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      Alert.alert('Valid Email Required', 'Please enter your registered email address.');
      return;
    }
    setForgotLoading(true);
    try {
      const res = await api.forgotPassword(trimmed);
      setForgotStep2(true);
      setForgotCooldown(60);
      Alert.alert('OTP Sent', res.message || `Password reset OTP sent to ${trimmed}.`);
    } catch (e) {
      Alert.alert('Error', e.message || 'Could not send reset OTP.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetPassword = async () => {
    const trimmedEmail = forgotEmail.trim();
    const trimmedOtp = forgotOtp.trim();
    if (!trimmedOtp || trimmedOtp.length < 4) {
      Alert.alert('OTP Required', 'Please enter the 6-digit OTP sent to your email.');
      return;
    }
    if (!forgotNewPassword || forgotNewPassword.length < 6) {
      Alert.alert('Weak Password', 'New password must be at least 6 characters long.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      Alert.alert('Password Mismatch', 'New Password and Confirm Password do not match.');
      return;
    }
    setForgotLoading(true);
    try {
      await api.resetPassword(trimmedEmail, trimmedOtp, forgotNewPassword);
      setEmail(trimmedEmail);
      setPassword('');
      setForgotVisible(false);
      Alert.alert('Password Updated', 'Your password has been reset! Please log in with your new password.');
    } catch (e) {
      Alert.alert('Reset Failed', e.message || 'Invalid or expired OTP code.');
    } finally {
      setForgotLoading(false);
    }
  };

  const resetEmailVerification = () => {
    setOtpSent(false);
    setEmailVerified(false);
    setEmailOtp('');
    setVerificationToken('');
    setResendCooldown(0);
  };

  const scrollToOffset = (y) => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y, animated: true });
    }, 160);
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
        loginWithTokenAndUser(token, userData);
        navigation.replace('MainTabs');
      } else if (status === 'not_registered') {
        Alert.alert(
          'Account Not Found',
          `No registered account found for ${googleEmail || 'this Google email'}. Please complete sign up to create your account.`
        );
        setIsSignUp(true);
        if (googleEmail) setEmail(googleEmail);
        if (googleName) setName(googleName);
      } else if (status === 'error') {
        Alert.alert('Sign In Error', message || 'Google authentication was cancelled.');
      }
    } catch (err) {
      console.warn('Deep link parse error:', err);
    }
  }, [navigation, loginWithTokenAndUser]);

  // Deep Link listener for Google Auth Bridge fallback
  useEffect(() => {
    const handleUrlEvent = (event) => {
      const url = event?.url || event;
      if (url) handleAuthUrl(url);
    };

    const sub = Linking.addEventListener('url', handleUrlEvent);
    Linking.getInitialURL().then((initUrl) => {
      if (initUrl && lastConsumedAuthUrl !== initUrl) {
        lastConsumedAuthUrl = initUrl;
        handleAuthUrl(initUrl);
      }
    });

    return () => {
      if (sub && typeof sub.remove === 'function') sub.remove();
    };
  }, [handleAuthUrl]);

  const handleCustomerLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Required Fields', 'Please enter your email and password');
      return;
    }
    setLoading(true);
    try {
      await login(email, password);
      navigation.replace('MainTabs');
    } catch (e) {
      Alert.alert('Login Failed', e.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      // Check if device supports Google Play Services
      await GoogleSignin.hasPlayServices();
      await Promise.race([
        GoogleSignin.signOut().catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 400)),
      ]);
      
      // Get user info from Google Sign In
      const userInfo = await GoogleSignin.signIn();
      console.log('Google Sign-In userInfo:', JSON.stringify(userInfo, null, 2));
      
      // Try different ways to get the ID token
      const idToken = userInfo?.data?.idToken || userInfo?.idToken || null;
      
      if (!idToken) {
        console.error('No ID token found in userInfo:', userInfo);
        throw new Error('No ID token received from Google');
      }

      // Send the ID token to your backend for verification
      const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
      const response = await fetch(`${baseUrl}/auth/google/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          idToken: idToken,
          role: 'customer',
        }),
      });

      const data = await response.json();

      if (data.status === 'success' && data.token && data.user) {
        loginWithTokenAndUser(data.token, data.user);
        navigation.replace('MainTabs');
      } else if (data.status === 'not_registered') {
        Alert.alert(
          'Account Not Found',
          `No registered account found for ${data.email || 'this Google email'}. Please complete sign up to create your account.`
        );
        setIsSignUp(true);
        if (data.email) setEmail(data.email);
        if (data.name) setName(data.name);
      } else {
        Alert.alert('Sign In Error', data.message || 'Google authentication failed.');
      }
    } catch (error) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {
        // User cancelled the login flow
        Alert.alert('Cancelled', 'Google sign in was cancelled');
      } else if (error.code === statusCodes.IN_PROGRESS) {
        // Operation is in progress already
        Alert.alert('In Progress', 'Sign in is already in progress');
      } else if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        // Play services not available or outdated
        Alert.alert('Error', 'Google Play Services not available');
      } else {
        console.error('Google Sign-In Error:', error);
        Alert.alert('Google Sign-In Error', error.message || 'Unable to complete Google sign in.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSendSignupOtp = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      Alert.alert('Valid Email Required', 'Please enter a valid email address first.');
      return;
    }
    setSendingOtp(true);
    try {
      const res = await api.sendSignupOtp(trimmedEmail, 'Customer Sign Up');
      setOtpSent(true);
      setEmailVerified(false);
      setEmailOtp('');
      setVerificationToken('');
      setResendCooldown(60);
      Alert.alert('OTP Sent', res.message || `A 6-digit verification code has been sent to ${trimmedEmail}.`);
    } catch (e) {
      Alert.alert('Verification Error', e.message || 'Could not send OTP email.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifySignupOtp = async () => {
    const trimmedEmail = email.trim();
    const trimmedOtp = emailOtp.trim();
    if (!trimmedOtp || trimmedOtp.length < 4) {
      Alert.alert('Enter OTP', 'Please enter the 6-digit OTP sent to your email.');
      return;
    }
    setVerifyingOtp(true);
    try {
      const res = await api.verifySignupOtp(trimmedEmail, trimmedOtp);
      setEmailVerified(true);
      setOtpSent(false);
      setVerificationToken(res.verificationToken || '');
      Alert.alert('Email Verified', 'Your email is verified! Please create and confirm your password to finish signing up.');
    } catch (e) {
      Alert.alert('Invalid OTP', e.message || 'Invalid or expired OTP code.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleCustomerSignUp = async () => {
    if (!name.trim() || !email.trim()) {
      Alert.alert('Required', 'Please enter your full name and email address.');
      return;
    }
    if (!emailVerified || !verificationToken) {
      Alert.alert('Email Verification Required', 'Please verify your email address with OTP before creating your account.');
      return;
    }
    if (!password || password.length < 6) {
      Alert.alert('Weak Password', 'Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Password Mismatch', 'Create Password and Confirm Password do not match.');
      return;
    }
    setLoading(true);
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
        phone: phone.trim(),
        emailVerificationToken: verificationToken
      });
      navigation.replace('MainTabs');
    } catch (e) {
      Alert.alert('Sign Up Failed', e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeScreen backgroundColor="#FFFFFF">
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scroll, { paddingBottom: 64 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
      {/* Logo at the top */}
      <View style={styles.logoContainer}>
        <Image 
          source={require('../../assets/logo-user.png')} 
          style={styles.logo}
          resizeMode="contain"
        />
      </View>

      {/* Main Auth Card */}
      <View style={styles.card}>
        <Text style={styles.cardHeading}>
          {isSignUp ? 'Create Customer Account' : 'Customer Sign In'}
        </Text>
        <Text style={styles.cardSubtitle}>
          {isSignUp
            ? 'Join Paw Street for instant pet food & supplies delivery'
            : 'Welcome back! Sign in to order pet essentials in 15 minutes'}
        </Text>

        {isSignUp ? (
          /* Sign Up Form */
          <>
            <Text style={styles.label}>Your Full Name</Text>
            <View style={styles.inputRow}>
              <Ionicons name="person-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Priya Sharma"
                placeholderTextColor={colors.textMuted}
                value={name}
                onChangeText={setName}
                onFocus={() => scrollToOffset(40)}
              />
            </View>

            <Text style={styles.label}>Email Address *</Text>
            <View style={styles.emailVerifyRow}>
              <View style={[styles.inputRow, { flex: 1, minWidth: 0 }, emailVerified && styles.inputRowVerified]}>
                <Ionicons
                  name={emailVerified ? 'checkmark-circle' : 'mail-outline'}
                  size={18}
                  color={emailVerified ? '#059669' : colors.textSecondary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="Enter email address"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={(val) => {
                    setEmail(val);
                    if (emailVerified || otpSent) {
                      resetEmailVerification();
                    }
                  }}
                  onFocus={() => scrollToOffset(110)}
                />
              </View>
              <TouchableOpacity
                style={[
                  styles.inlineVerifyBtn,
                  emailVerified && styles.inlineVerifyBtnDone,
                  (!email.trim() && !emailVerified) && { opacity: 0.55 },
                ]}
                onPress={handleSendSignupOtp}
                disabled={sendingOtp || emailVerified || !email.trim()}
                activeOpacity={0.85}
              >
                <Text style={[styles.inlineVerifyBtnText, emailVerified && { color: '#059669' }]}>
                  {emailVerified ? 'Verified ✓' : sendingOtp ? 'Sending...' : otpSent ? 'Resend' : 'Verify'}
                </Text>
              </TouchableOpacity>
            </View>

            {otpSent && !emailVerified && (
              <View style={styles.otpBox}>
                <Text style={styles.otpTitle}>
                  Enter 6-digit OTP sent to {email.trim()}
                </Text>
                <View style={styles.otpActionRow}>
                  <TextInput
                    style={styles.otpInput}
                    placeholder="6-digit code"
                    placeholderTextColor="#94A3B8"
                    keyboardType="number-pad"
                    maxLength={6}
                    value={emailOtp}
                    onChangeText={(val) => setEmailOtp(val.replace(/[^0-9]/g, ''))}
                    onFocus={() => scrollToOffset(170)}
                  />
                  <TouchableOpacity
                    style={[styles.otpVerifyBtn, (!emailOtp.trim() || verifyingOtp) && { opacity: 0.6 }]}
                    onPress={handleVerifySignupOtp}
                    disabled={!emailOtp.trim() || verifyingOtp}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.otpVerifyBtnText}>
                      {verifyingOtp ? 'Checking...' : 'Verify OTP'}
                    </Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.otpFooterRow}>
                  <Text style={styles.otpHintText}>Valid for 10 mins</Text>
                  <TouchableOpacity
                    onPress={handleSendSignupOtp}
                    disabled={resendCooldown > 0 || sendingOtp}
                  >
                    <Text style={[styles.otpResendText, resendCooldown > 0 && { color: '#94A3B8' }]}>
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <Text style={styles.label}>Phone Number</Text>
            <View style={styles.inputRow}>
              <Ionicons name="call-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.textInput}
                placeholder="Enter mobile number"
                placeholderTextColor={colors.textMuted}
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
                onFocus={() => scrollToOffset(210)}
              />
            </View>

            {emailVerified ? (
              <>
                <Text style={styles.label}>Create Password *</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Min 6 characters"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showPassword}
                    value={password}
                    onChangeText={setPassword}
                    onFocus={() => scrollToOffset(270)}
                  />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                    <Ionicons name={showPassword ? 'eye-off' : 'eye'} size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                <Text style={styles.label}>Confirm Password *</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="shield-checkmark-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Re-enter password"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showConfirmPassword}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    onFocus={() => scrollToOffset(330)}
                  />
                  <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
                    <Ionicons name={showConfirmPassword ? 'eye-off' : 'eye'} size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                {!!confirmPassword && (
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: '700',
                      marginTop: 6,
                      color: password === confirmPassword ? '#059669' : '#DC2626',
                    }}
                  >
                    {password === confirmPassword ? 'Passwords match ✓' : 'Passwords do not match'}
                  </Text>
                )}

                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={handleCustomerSignUp}
                  disabled={loading}
                >
                  <Text style={styles.primaryBtnText}>
                    {loading ? 'Creating Account...' : 'Sign Up as Pet Parent'}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.verifyRequiredBanner}>
                <Ionicons name="mail-unread-outline" size={18} color="#B45309" />
                <Text style={styles.verifyRequiredText}>
                  Tap Verify next to your email and confirm the OTP to set your password and complete Sign Up.
                </Text>
              </View>
            )}
          </>
        ) : (
          /* Login Form */
          <>
            <Text style={styles.label}>Email Address</Text>
            <View style={styles.inputRow}>
              <Ionicons name="mail-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.textInput}
                placeholder="e.g. priya@example.com"
                placeholderTextColor={colors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
                onFocus={() => scrollToOffset(80)}
              />
            </View>

            <Text style={styles.label}>Password</Text>
            <View style={styles.inputRow}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.textInput}
                placeholder="••••••••"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
                onFocus={() => scrollToOffset(160)}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                <Ionicons name={showPassword ? "eye-off" : "eye"} size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={openForgotModal}
              style={{ alignSelf: 'flex-end', marginTop: 8, marginBottom: 2 }}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#FB8500' }}>
                Forgot Password?
              </Text>
            </TouchableOpacity>

            {/* Customer Login Button */}
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleCustomerLogin}
              disabled={loading}
            >
              <Ionicons name="paw" size={18} color="#FFF" style={{ marginRight: 6 }} />
              <Text style={styles.primaryBtnText}>
                {loading ? 'Signing in...' : 'Customer Login'}
              </Text>
            </TouchableOpacity>

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>OR CONTINUE WITH</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Google Sign In Button */}
            <TouchableOpacity
              style={styles.googleBtn}
              onPress={handleGoogleSignIn}
              disabled={loading}
            >
              <View style={styles.googleIconCircle}>
                <Ionicons name="logo-google" size={18} color="#EA4335" />
              </View>
              <Text style={styles.googleBtnText}>Sign in with Google</Text>
            </TouchableOpacity>
          </>
        )}

        {/* Switch Login / Sign Up */}
        <TouchableOpacity
          style={styles.toggleRow}
          onPress={() => {
            setIsSignUp((prev) => !prev);
            resetEmailVerification();
            setConfirmPassword('');
          }}
        >
          <Text style={styles.toggleTextMuted}>
            {isSignUp ? 'Already have an account?' : "Don't have an account?"}
          </Text>
          <Text style={styles.toggleTextAction}>
            {isSignUp ? ' Customer Login' : ' Sign Up'}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>

    <Modal visible={forgotVisible} transparent animationType="fade" onRequestClose={() => setForgotVisible(false)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
        <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Reset Password</Text>
              <TouchableOpacity onPress={() => setForgotVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSubtitle}>
              {forgotStep2
                ? `Enter the 6-digit OTP sent to ${forgotEmail.trim()} and set your new password.`
                : 'Enter your registered email address to receive a 6-digit password reset OTP.'}
            </Text>

            <Text style={styles.label}>Registered Email *</Text>
            <View style={styles.inputRow}>
              <Ionicons name="mail-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.textInput}
                placeholder="Enter registered email"
                placeholderTextColor={colors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                editable={!forgotStep2}
                value={forgotEmail}
                onChangeText={setForgotEmail}
              />
            </View>

            {!forgotStep2 ? (
              <TouchableOpacity
                style={[styles.primaryBtn, { marginTop: 16 }, forgotLoading && { opacity: 0.7 }]}
                onPress={handleSendResetOtp}
                disabled={forgotLoading}
              >
                <Text style={styles.primaryBtnText}>
                  {forgotLoading ? 'Sending OTP...' : 'Send Reset OTP'}
                </Text>
              </TouchableOpacity>
            ) : (
              <>
                <View style={styles.otpFooterRow}>
                  <Text style={styles.label}>6-Digit OTP *</Text>
                  <TouchableOpacity onPress={handleSendResetOtp} disabled={forgotCooldown > 0 || forgotLoading}>
                    <Text style={[styles.otpResendText, forgotCooldown > 0 && { color: '#94A3B8' }]}>
                      {forgotCooldown > 0 ? `Resend in ${forgotCooldown}s` : 'Resend OTP'}
                    </Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.inputRow}>
                  <Ionicons name="keypad-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.textInput, { fontWeight: '800', letterSpacing: 4 }]}
                    placeholder="Enter 6-digit OTP"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={6}
                    value={forgotOtp}
                    onChangeText={(val) => setForgotOtp(val.replace(/[^0-9]/g, ''))}
                  />
                </View>

                <Text style={styles.label}>New Password *</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Min 6 characters"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showForgotPass}
                    value={forgotNewPassword}
                    onChangeText={setForgotNewPassword}
                  />
                  <TouchableOpacity onPress={() => setShowForgotPass(!showForgotPass)}>
                    <Ionicons name={showForgotPass ? 'eye-off' : 'eye'} size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                <Text style={styles.label}>Confirm New Password *</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="shield-checkmark-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Re-enter new password"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showForgotConfirmPass}
                    value={forgotConfirmPassword}
                    onChangeText={setForgotConfirmPassword}
                  />
                  <TouchableOpacity onPress={() => setShowForgotConfirmPass(!showForgotConfirmPass)}>
                    <Ionicons name={showForgotConfirmPass ? 'eye-off' : 'eye'} size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                {!!forgotConfirmPassword && (
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: '700',
                      marginTop: 6,
                      color: forgotNewPassword === forgotConfirmPassword ? '#059669' : '#DC2626',
                    }}
                  >
                    {forgotNewPassword === forgotConfirmPassword ? 'Passwords match ✓' : 'Passwords do not match'}
                  </Text>
                )}

                <TouchableOpacity
                  style={[styles.primaryBtn, { marginTop: 16 }, forgotLoading && { opacity: 0.7 }]}
                  onPress={handleResetPassword}
                  disabled={forgotLoading}
                >
                  <Text style={styles.primaryBtnText}>
                    {forgotLoading ? 'Resetting...' : 'Reset Password'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setForgotStep2(false);
                    setForgotOtp('');
                  }}
                  style={{ alignItems: 'center', marginTop: 12 }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#64748B' }}>
                    Change Email Address
                  </Text>
                </TouchableOpacity>
              </>
            )}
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
    padding: 20,
    justifyContent: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 12,
  },
  logo: {
    width: 150,
    height: 150,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 16,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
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
    marginBottom: 20,
    lineHeight: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 6,
    marginTop: 8,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  inputIcon: {
    marginRight: 8,
  },
  textInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 13,
    color: '#0F172A',
  },
  emailVerifyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputRowVerified: {
    borderColor: '#10B981',
    backgroundColor: '#F0FDF4',
  },
  inlineVerifyBtn: {
    flexShrink: 0,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#FB8500',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineVerifyBtnDone: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#10B981',
  },
  inlineVerifyBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  otpBox: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  otpTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
    marginBottom: 8,
  },
  otpActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  otpInput: {
    flex: 1,
    minWidth: 0,
    height: 44,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FCD34D',
    paddingHorizontal: 12,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 4,
    textAlign: 'center',
  },
  otpVerifyBtn: {
    flexShrink: 0,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpVerifyBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  otpFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  otpHintText: {
    fontSize: 11,
    color: '#78350F',
    fontWeight: '600',
  },
  otpResendText: {
    fontSize: 11.5,
    color: '#D97706',
    fontWeight: '800',
  },
  verifyRequiredBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 12,
    marginTop: 16,
  },
  verifyRequiredText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
    lineHeight: 17,
  },
  primaryBtn: {
    backgroundColor: '#FB8500',
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
    shadowColor: '#FB8500',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 3,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  dividerText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    marginHorizontal: 10,
    letterSpacing: 0.5,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  googleIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleBtnText: {
    color: '#1E293B',
    fontSize: 14,
    fontWeight: '800',
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
  },
  toggleTextMuted: {
    fontSize: 13,
    color: '#64748B',
  },
  toggleTextAction: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FB8500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalScroll: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
    marginBottom: 12,
  },
});
