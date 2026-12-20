import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, Linking, Platform, KeyboardAvoidingView, Image, Modal, AppState } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { usePartnerAuth } from '../../context/PartnerAuthContext';
import { partnerApi } from '../../services/api';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import { reverseGeocodeCoords, resolveGoogleMapsLink } from '../../services/geocoding';

export default function VendorAuthScreen({ navigation }) {
  const { switchRole, loginPartner, registerPartner, loginPartnerWithTokenAndUser } = usePartnerAuth();

  // Mode: 'signin' | 'signup' | 'pending'
  const [mode, setMode] = useState('signin');
  const [pendingInfo, setPendingInfo] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Vendor Onboarding Form State (from website VendorOnboardingPage.jsx)
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    storeName: '',
    businessTypes: [], // Changed to array for multiple selection
    atHomeService: false,
    inClinicService: true,
    homeVisitCharge: '',
    maxServiceRadiusKm: '',
    ownerPhoto: '',
    exteriorPhoto: '',
    interiorPhoto: '',
    logoPhoto: '',
    declarationAccepted: false,
    tradeLicenceNumber: '',
    gstin: '',
    panNumber: '',
    aadhaarNumber: '',
    tradeLicenceUrl: '',
    panCardUrl: '',
    aadhaarUrl: '',
    bankName: '',
    accountHolderName: '',
    accountNumber: '',
    ifscCode: '',
    upiId: '',
    address: '',
    city: '',
    pincode: '',
    lat: '',
    lng: '',
    landmark: '',
    gpsCaptured: false,
    customOnboardingFields: {}
  });
  const [onboardingConfig, setOnboardingConfig] = useState(null);
  const [detectingGps, setDetectingGps] = useState(false);
  const [mapsLinkInput, setMapsLinkInput] = useState('');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [emailOtp, setEmailOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailVerificationToken, setEmailVerificationToken] = useState('');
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
      Alert.alert('Valid Email Required', 'Please enter your registered vendor email address.');
      return;
    }
    setForgotLoading(true);
    try {
      const res = await partnerApi.forgotPassword(trimmed);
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
      await partnerApi.resetPassword(trimmedEmail, trimmedOtp, forgotNewPassword);
      setEmail(trimmedEmail);
      setPassword('');
      setForgotVisible(false);
      Alert.alert('Password Updated', 'Your password has been reset! Please sign in with your new password.');
    } catch (e) {
      Alert.alert('Reset Failed', e.message || 'Invalid or expired OTP code.');
    } finally {
      setForgotLoading(false);
    }
  };

  const resetVendorEmailVerification = () => {
    setOtpSent(false);
    setEmailVerified(false);
    setEmailOtp('');
    setEmailVerificationToken('');
    setResendCooldown(0);
  };

  const pickOnboardingPhoto = async (field) => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Please allow photo library access.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.45,
        base64: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const fallback = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
      setFormData((prev) => ({ ...prev, [field]: fallback }));
      try {
        const fd = new FormData();
        fd.append('image', {
          uri: asset.uri,
          type: asset.mimeType || 'image/jpeg',
          name: `vendor_${field}_${Date.now()}.jpg`,
        });
        const up = await fetch('https://pawsnear.com/api/upload', { method: 'POST', body: fd });
        const data = await up.json();
        const url = data?.url || data?.imageUrl || data?.secure_url;
        if (url) setFormData((prev) => ({ ...prev, [field]: url }));
      } catch (_) {}
    } catch (_) {}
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
        loginPartnerWithTokenAndUser(token, userData, 'vendor');
        navigation.replace('MainTabs');
      } else if (status === 'not_registered') {
        Alert.alert(
          'Vendor Account Not Found',
          `No registered vendor account found for ${googleEmail || 'this email'}. Please complete store onboarding below.`
        );
        setMode('signup');
        setFormData((prev) => ({
          ...prev,
          email: googleEmail || prev.email,
          fullName: googleName || prev.fullName,
        }));
      } else if (status === 'suspended') {
        Alert.alert('Account Suspended', message || 'Your account has been suspended. Please contact administrator.');
      } else if (status === 'rejected') {
        Alert.alert('Application Rejected', message || 'Your store application was rejected by admin.');
      } else if (status === 'pending_approval') {
        setPendingInfo({
          storeName: '',
          email: googleEmail || '',
          message: message || 'Your store application is pending admin verification & approval.'
        });
        setMode('pending');
      } else if (status === 'error') {
        Alert.alert('Sign In Error', message || 'Google sign-in was cancelled.');
      }
    } catch (err) {
      console.warn('Deep link parse error:', err);
    }
  }, [navigation, loginPartnerWithTokenAndUser]);

  // Deep link listener for Google Auth Bridge
  useEffect(() => {
    const handleUrlEvent = (event) => {
      const url = event?.url || event;
      if (url) handleAuthUrl(url);
    };

    const sub = Linking.addEventListener('url', handleUrlEvent);
    Linking.getInitialURL().then((initUrl) => {
      if (initUrl && globalThis.__pawLastVendorInitUrl !== initUrl) {
        globalThis.__pawLastVendorInitUrl = initUrl;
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
        body: JSON.stringify({ idToken: idToken, role: 'vendor' }),
      });

      const data = await response.json();

      if (data.status === 'success' && data.token && data.user) {
        loginPartnerWithTokenAndUser(data.token, data.user, 'vendor');
        navigation.replace('MainTabs');
      } else if (data.status === 'not_registered') {
        Alert.alert(
          'Vendor Account Not Found',
          `No registered vendor account found for ${data.email || 'this email'}. Please complete store onboarding below.`
        );
        setMode('signup');
        setFormData((prev) => ({
          ...prev,
          email: data.email || prev.email,
          fullName: data.name || prev.fullName,
        }));
      } else if (data.status === 'suspended') {
        Alert.alert(
          'Account Suspended',
          data.message || 'Your account has been suspended. Please contact administrator.'
        );
      } else if (data.status === 'rejected') {
        Alert.alert(
          'Application Rejected',
          data.message || 'Your store application was rejected by admin. Please contact support.'
        );
      } else if (data.status === 'pending_approval') {
        setPendingInfo({
          storeName: '',
          email: data.email || '',
          message: data.message || 'Your store application is pending admin verification & approval.'
        });
        setMode('pending');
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

  const [businessTypes, setBusinessTypes] = useState([
    { id: 'Pet Store', name: 'Pet Store', description: 'Food, Accessories & Medicine', supportsDeliveryChannels: false },
    { id: 'Veterinary Clinic', name: 'Veterinary Clinic', description: 'Doctor & Medical Check', supportsDeliveryChannels: true },
    { id: 'Pet Grooming', name: 'Pet Grooming', description: 'Wash, Cut & Spa', supportsDeliveryChannels: true },
    { id: 'Pet Boarding', name: 'Pet Boarding', description: 'Hostel & Sitting', supportsDeliveryChannels: false },
    { id: 'Mobile Pet Van Services', name: 'Mobile Pet Van Services', description: 'Doorstep Grooming Van', supportsDeliveryChannels: false }
  ]);

  const fetchOnboardingConfig = useCallback(() => {
    fetch(`https://pawsnear.com/api/platform/onboarding-config?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && d.config) {
          setOnboardingConfig(d.config);
          if (Array.isArray(d.config.services) && d.config.services.length > 0) {
            setBusinessTypes(d.config.services.filter((s) => s.enabled !== false));
          }
        }
      })
      .catch(() => {
        fetch(`https://pawsnear.com/api/platform/services?t=${Date.now()}`)
          .then((r) => r.json())
          .then((d) => {
            if (d?.success && Array.isArray(d.services) && d.services.length > 0) {
              setBusinessTypes(
                d.services.map((s) => ({
                  id: s,
                  name: s,
                  description: '',
                  supportsDeliveryChannels: /vet|groom/i.test(s)
                }))
              );
            }
          })
          .catch(() => {});
      });
  }, []);

  useEffect(() => {
    fetchOnboardingConfig();
  }, [fetchOnboardingConfig]);

  useEffect(() => {
    if (mode !== 'signup') return undefined;
    fetchOnboardingConfig();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        fetchOnboardingConfig();
      }
    });
    return () => {
      if (sub && typeof sub.remove === 'function') sub.remove();
    };
  }, [mode, fetchOnboardingConfig]);

  const fieldMeta = (key, fallbackLabel, fallbackPlaceholder = '', fallbackRequired = false) => {
    const deletedFields = Array.isArray(onboardingConfig?.deletedFields) ? onboardingConfig.deletedFields : [];
    if (deletedFields.includes(key)) {
      return { enabled: false, required: false, label: fallbackLabel, placeholder: fallbackPlaceholder };
    }
    const f = (onboardingConfig?.fields || []).find((x) => x.key === key);
    if (!f) {
      if (Array.isArray(onboardingConfig?.fields) && onboardingConfig.fields.length > 0) {
        return { enabled: false, required: false, label: fallbackLabel, placeholder: fallbackPlaceholder };
      }
      return { enabled: true, required: fallbackRequired, label: fallbackLabel, placeholder: fallbackPlaceholder };
    }
    return {
      enabled: f.enabled !== false,
      required: Boolean(f.required),
      label: f.label || fallbackLabel,
      placeholder: f.placeholder !== undefined ? f.placeholder : fallbackPlaceholder
    };
  };

  const sectionMeta = (secKey, fallbackTitle, fallbackSubtitle = '') => {
    const deletedSecs = Array.isArray(onboardingConfig?.deletedSections) ? onboardingConfig.deletedSections : [];
    if (deletedSecs.includes(secKey)) return { enabled: false, title: fallbackTitle, subtitle: fallbackSubtitle };
    const s = onboardingConfig?.sections?.[secKey];
    if (!s) {
      if (onboardingConfig?.sections && Object.keys(onboardingConfig.sections).length > 0) {
        return { enabled: false, title: fallbackTitle, subtitle: fallbackSubtitle };
      }
      return { enabled: true, title: fallbackTitle, subtitle: fallbackSubtitle };
    }
    return {
      enabled: s.enabled !== false,
      title: s.title || fallbackTitle,
      subtitle: s.subtitle !== undefined ? s.subtitle : fallbackSubtitle
    };
  };

  const pickCustomOnboardingPhoto = async (cfId) => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Please allow photo library access.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.45,
        base64: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const fallback = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
      setFormData((prev) => ({
        ...prev,
        customOnboardingFields: { ...(prev.customOnboardingFields || {}), [cfId]: fallback }
      }));
      try {
        const fd = new FormData();
        fd.append('image', {
          uri: asset.uri,
          type: asset.mimeType || 'image/jpeg',
          name: `vendor_cf_${cfId}_${Date.now()}.jpg`,
        });
        const up = await fetch('https://pawsnear.com/api/upload', { method: 'POST', body: fd });
        const data = await up.json();
        const url = data?.url || data?.imageUrl || data?.secure_url;
        if (url) {
          setFormData((prev) => ({
            ...prev,
            customOnboardingFields: { ...(prev.customOnboardingFields || {}), [cfId]: url }
          }));
        }
      } catch (_) {}
    } catch (_) {}
  };

  const renderMobileCustomFields = (secKey) => {
    const list = (onboardingConfig?.customFields || []).filter(
      (cf) => cf.section === secKey && cf.enabled !== false
    );
    if (list.length === 0) return null;
    return list.map((cf) => {
      const val = formData.customOnboardingFields?.[cf.id] || '';
      const setVal = (v) =>
        setFormData((prev) => ({
          ...prev,
          customOnboardingFields: { ...(prev.customOnboardingFields || {}), [cf.id]: v }
        }));
      return (
        <View key={cf.id} style={{ marginBottom: 10 }}>
          <Text style={styles.label}>
            {cf.label}{cf.required ? ' *' : ''}
          </Text>
          {cf.fieldType === 'select' ? (
            <View style={styles.typeSelectorRow}>
              {(cf.options || []).map((opt) => {
                const active = val === opt;
                return (
                  <TouchableOpacity
                    key={opt}
                    style={[styles.typeChip, active && styles.typeChipActive]}
                    onPress={() => setVal(opt)}
                  >
                    <Text style={[styles.typeChipText, active && styles.typeChipTextActive]}>
                      {opt}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : cf.fieldType === 'image' ? (
            <TouchableOpacity
              onPress={() => pickCustomOnboardingPhoto(cf.id)}
              style={{
                borderWidth: 1.5,
                borderStyle: 'dashed',
                borderColor: val ? '#10B981' : '#CBD5E1',
                backgroundColor: '#F8FAFC',
                borderRadius: 12,
                padding: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <Ionicons name={val ? 'checkmark-circle' : 'cloud-upload-outline'} size={20} color={val ? '#059669' : '#D97706'} />
              <Text style={{ fontSize: 12, fontWeight: '700', color: val ? '#059669' : '#475569' }}>
                {val ? 'Uploaded ✓ (Tap to change)' : (cf.placeholder || 'Tap to upload proof / photo')}
              </Text>
            </TouchableOpacity>
          ) : (
            <TextInput
              autoComplete="off"
              importantForAutofill="no"
              style={[styles.inputSimple, cf.fieldType === 'textarea' && styles.addressTextArea]}
              placeholder={cf.placeholder || ''}
              placeholderTextColor="#64748B"
              keyboardType={cf.fieldType === 'number' ? 'numeric' : 'default'}
              multiline={cf.fieldType === 'textarea'}
              numberOfLines={cf.fieldType === 'textarea' ? 3 : 1}
              value={String(val)}
              onChangeText={setVal}
            />
          )}
        </View>
      );
    });
  };

  const toggleBusinessType = (bType) => {
    setFormData(prev => {
      const isSelected = prev.businessTypes.includes(bType);
      if (isSelected) {
        // Remove if already selected
        return { ...prev, businessTypes: prev.businessTypes.filter(t => t !== bType) };
      } else {
        // Add if not selected
        return { ...prev, businessTypes: [...prev.businessTypes, bType] };
      }
    });
  };

  const handleVendorLogin = async () => {
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();

    if (!trimmedEmail || !trimmedPassword) {
      Alert.alert('Required Fields', 'Please enter your registered vendor email and password.');
      return;
    }
    setLoading(true);
    try {
      await switchRole('vendor');
      await loginPartner(trimmedEmail, trimmedPassword, 'vendor');
      navigation.replace('MainTabs');
    } catch (e) {
      const msg = e.message || 'Unable to sign in.';
      const lowerMsg = msg.toLowerCase();
      if (lowerMsg.includes('suspended')) {
        Alert.alert('Account Suspended', msg);
      } else if (lowerMsg.includes('rejected')) {
        Alert.alert('Application Rejected', msg);
      } else if (lowerMsg.includes('pending')) {
        setPendingInfo({
          storeName: '',
          email: trimmedEmail,
          message: msg
        });
        setMode('pending');
      } else {
        Alert.alert('Login Error', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDetectStoreGPS = async () => {
    setDetectingGps(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Needed', 'Please allow location permission to detect your store GPS.');
        setDetectingGps(false);
        return;
      }

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      const geo = await reverseGeocodeCoords(lat, lng);
      setFormData(prev => ({
        ...prev,
        lat: String(lat),
        lng: String(lng),
        address: geo.formattedAddress || geo.area || prev.address,
        city: geo.city || prev.city,
        pincode: geo.pincode || prev.pincode,
        gpsCaptured: true
      }));
      setMapsLinkInput(`https://www.google.com/maps?q=${lat},${lng}`);
      setDetectingGps(false);
      Alert.alert('Store GPS Pinned! 📍', `Location captured:\n${geo.formattedAddress || geo.area}\n(${lat}, ${lng})`);
    } catch (e) {
      setDetectingGps(false);
      Alert.alert('Location Error', e.message || 'Could not fetch device GPS.');
    }
  };

  // Parse Google Maps URL and extract coordinates
  const extractCoordsFromMapsLink = (url) => {
    try {
      // Pattern 1: https://maps.app.goo.gl/... or https://goo.gl/maps/...
      // Pattern 2: https://www.google.com/maps/place/.../@17.1234,78.5678
      // Pattern 3: https://www.google.com/maps?q=17.1234,78.5678
      // Pattern 4: https://maps.google.com/?q=17.1234,78.5678
      
      // Check for @lat,lng pattern
      const atPattern = /@(-?\d+\.\d+),(-?\d+\.\d+)/;
      const atMatch = url.match(atPattern);
      if (atMatch) {
        return { lat: parseFloat(atMatch[1]), lng: parseFloat(atMatch[2]) };
      }

      // Check for q=lat,lng pattern
      const qPattern = /[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/;
      const qMatch = url.match(qPattern);
      if (qMatch) {
        return { lat: parseFloat(qMatch[1]), lng: parseFloat(qMatch[2]) };
      }

      // Check for /place/name/@lat,lng pattern
      const placePattern = /place\/[^@]+@(-?\d+\.\d+),(-?\d+\.\d+)/;
      const placeMatch = url.match(placePattern);
      if (placeMatch) {
        return { lat: parseFloat(placeMatch[1]), lng: parseFloat(placeMatch[2]) };
      }

      return null;
    } catch (err) {
      console.warn('Maps URL parse error:', err);
      return null;
    }
  };

  const handlePasteMapsLink = async () => {
    const trimmedLink = mapsLinkInput.trim();
    if (!trimmedLink) {
      Alert.alert('No Link', 'Please paste a Google Maps link first.');
      return;
    }

    setDetectingGps(true);
    try {
      const resolved = await resolveGoogleMapsLink(trimmedLink);
      if (!resolved) {
        setDetectingGps(false);
        Alert.alert('Invalid Link', 'Could not extract coordinates from this Google Maps link. Please try copying the link again.');
        return;
      }

      setFormData(prev => ({
        ...prev,
        lat: String(resolved.lat),
        lng: String(resolved.lng),
        address: resolved.formattedAddress || resolved.area || prev.address,
        city: resolved.city || prev.city,
        pincode: resolved.pincode || prev.pincode,
        gpsCaptured: true
      }));
      setMapsLinkInput(trimmedLink);
      setDetectingGps(false);
      Alert.alert('Location Extracted! 🔗', `From Google Maps link:\n${resolved.formattedAddress || resolved.area}\n(${resolved.lat}, ${resolved.lng})`);
    } catch (e) {
      setDetectingGps(false);
      Alert.alert('Reverse Geocoding Error', e.message || 'Could not get address details for these coordinates.');
    }
  };

  const handleSendVendorEmailOtp = async () => {
    const trimmedEmail = formData.email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      Alert.alert('Valid Email Required', 'Please enter a valid owner email address first.');
      return;
    }
    setSendingOtp(true);
    try {
      const res = await partnerApi.sendSignupOtp(trimmedEmail, 'Vendor Onboarding');
      setOtpSent(true);
      setEmailVerified(false);
      setEmailOtp('');
      setEmailVerificationToken('');
      setResendCooldown(60);
      Alert.alert('OTP Sent', res.message || `A 6-digit verification code has been sent to ${trimmedEmail}.`);
    } catch (e) {
      Alert.alert('Verification Error', e.message || 'Could not send OTP email.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyVendorEmailOtp = async () => {
    const trimmedEmail = formData.email.trim();
    const trimmedOtp = emailOtp.trim();
    if (!trimmedOtp || trimmedOtp.length < 4) {
      Alert.alert('Enter OTP', 'Please enter the 6-digit OTP sent to your email.');
      return;
    }
    setVerifyingOtp(true);
    try {
      const res = await partnerApi.verifySignupOtp(trimmedEmail, trimmedOtp);
      setEmailVerified(true);
      setOtpSent(false);
      setEmailVerificationToken(res.verificationToken || '');
      Alert.alert('Email Verified', 'Your owner email is verified! You can now complete onboarding.');
    } catch (e) {
      Alert.alert('Invalid OTP', e.message || 'Invalid or expired OTP code.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleOnboardingSubmit = async () => {
    const reqCheck = (key, fb, secKey = null) => {
      if (secKey && !sectionMeta(secKey, '').enabled) return false;
      const m = fieldMeta(key, '', '', fb);
      return m.enabled && m.required;
    };
    if (
      (reqCheck('fullName', true, 'basic') && !formData.fullName?.trim()) ||
      (reqCheck('email', true, 'basic') && !formData.email?.trim()) ||
      (reqCheck('phone', true, 'basic') && !formData.phone?.trim()) ||
      (reqCheck('storeName', true, 'basic') && !formData.storeName?.trim()) ||
      (reqCheck('password', true, 'basic') && !formData.password)
    ) {
      Alert.alert('Required Fields', 'Please fill all required store & owner account fields.');
      return;
    }
    if (fieldMeta('email', '', '', true).enabled && sectionMeta('basic', '').enabled && (!emailVerified || !emailVerificationToken)) {
      Alert.alert('Email Verification Required', 'Please verify your Owner Email Address with OTP before submitting.');
      return;
    }
    if (formData.password && formData.password.length < 6) {
      Alert.alert('Weak Password', 'Password must be at least 6 characters long.');
      return;
    }
    if (reqCheck('businessTypes', true, 'basic') && formData.businessTypes.length === 0) {
      Alert.alert('Business Type Required', 'Please select at least one business service type.');
      return;
    }
    if (
      (reqCheck('storeLicenceNumber', true, 'kyc') && !formData.tradeLicenceNumber?.trim()) ||
      (reqCheck('gstin', false, 'kyc') && !formData.gstin?.trim()) ||
      (reqCheck('panNumber', true, 'kyc') && !formData.panNumber?.trim()) ||
      (reqCheck('aadhaarNumber', true, 'kyc') && !formData.aadhaarNumber?.trim()) ||
      (reqCheck('kycDocs.tradeLicenceUrl', true, 'kyc') && !formData.tradeLicenceUrl) ||
      (reqCheck('kycDocs.panCardUrl', true, 'kyc') && !formData.panCardUrl) ||
      (reqCheck('kycDocs.aadhaarUrl', true, 'kyc') && !formData.aadhaarUrl)
    ) {
      Alert.alert('Required KYC Details', 'Please complete all required KYC fields and document uploads.');
      return;
    }
    if (
      (reqCheck('bankDetails.accountHolderName', true, 'bank') && !(formData.accountHolderName || formData.fullName)?.trim()) ||
      (reqCheck('bankDetails.bankName', true, 'bank') && !formData.bankName?.trim()) ||
      (reqCheck('bankDetails.accountNumber', true, 'bank') && !formData.accountNumber?.trim()) ||
      (reqCheck('bankDetails.ifscCode', true, 'bank') && !formData.ifscCode?.trim()) ||
      (reqCheck('bankDetails.upiId', false, 'bank') && !formData.upiId?.trim())
    ) {
      Alert.alert('Required Bank Details', 'Please fill all required banking & settlement details.');
      return;
    }
    if (
      (reqCheck('location.address', true, 'location') && !formData.address?.trim()) ||
      (reqCheck('location.city', true, 'location') && !formData.city?.trim()) ||
      (reqCheck('location.pincode', true, 'location') && !formData.pincode?.trim()) ||
      (reqCheck('location.landmark', false, 'location') && !formData.landmark?.trim())
    ) {
      Alert.alert('Required Store Location', 'Please complete all required store location fields.');
      return;
    }
    if (
      (reqCheck('photos.storeFront', true, 'photos') && !formData.exteriorPhoto) ||
      (reqCheck('photos.interior', true, 'photos') && !formData.interiorPhoto) ||
      (reqCheck('photos.logo', false, 'photos') && !formData.logoPhoto)
    ) {
      Alert.alert('Required Store Photos', 'Please upload all required store photos.');
      return;
    }
    for (const cf of (onboardingConfig?.customFields || [])) {
      if (cf.enabled !== false && cf.required && sectionMeta(cf.section, '').enabled && !formData.customOnboardingFields?.[cf.id]) {
        Alert.alert('Required Field', `Please fill "${cf.label}".`);
        return;
      }
    }
    setLoading(true);
    try {
      const regRes = await registerPartner(
        {
          name: formData.fullName,
          fullName: formData.fullName,
          email: formData.email.trim(),
          emailVerificationToken,
          password: formData.password,
          phone: formData.phone,
          storeName: formData.storeName,
          businessTypes: formData.businessTypes,
          city: formData.city,
          storeLicenceNumber: formData.tradeLicenceNumber || '',
          gstin: formData.gstin || '',
          panNumber: formData.panNumber || '',
          aadhaarNumber: formData.aadhaarNumber || '',
          customOnboardingFields: formData.customOnboardingFields || {},
          onboardingFeeAmount: onboardingConfig?.onboardingFeeAmount ?? 2499,
          kycDocs: {
            tradeLicenceUrl: formData.tradeLicenceUrl || '',
            panCardUrl: formData.panCardUrl || '',
            aadhaarUrl: formData.aadhaarUrl || ''
          },
          photos: {
            profilePic: formData.ownerPhoto || '',
            storeFront: formData.exteriorPhoto || '',
            interior: formData.interiorPhoto || '',
            logo: formData.logoPhoto || formData.ownerPhoto || ''
          },
          serviceDeliveryModes: {
            clinicVisitEnabled: formData.inClinicService ?? true,
            homeServiceEnabled: formData.atHomeService ?? false,
            homeServiceFee: Number(formData.homeVisitCharge) || 0,
            homeServiceRadiusKm: Number(formData.maxServiceRadiusKm) || 0
          },
          bankDetails: {
            accountHolderName: formData.accountHolderName || formData.fullName || '',
            bankName: formData.bankName || '',
            accountNumber: formData.accountNumber || '',
            ifscCode: formData.ifscCode || '',
            upiId: formData.upiId || ''
          },
          location: {
            address: formData.address || '',
            city: formData.city || '',
            pincode: formData.pincode || '',
            landmark: formData.landmark || '',
            lat: formData.lat ? Number(formData.lat) : null,
            lng: formData.lng ? Number(formData.lng) : null
          }
        },
        'vendor'
      );

      setEmail(formData.email.trim());
      setPassword('');
      setPendingInfo({
        storeName: formData.storeName,
        email: formData.email.trim(),
        message: onboardingConfig?.pendingMessage || regRes?.message || `Your store application for "${formData.storeName}" has been submitted for admin verification.`
      });
      setMode('pending');
    } catch (e) {
      Alert.alert('Submission Error', e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeScreen backgroundColor="#FFFFFF">
      <KeyboardAvoidingView 
        enabled={Platform.OS === 'ios'}
        behavior="padding"
        style={{ flex: 1 }}
      >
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
        <View style={styles.roleBadgeVendor}>
          <Ionicons name="storefront" size={14} color="#FB8500" />
          <Text style={styles.roleBadgeText}>STORE VENDOR</Text>
        </View>
      </View>

      {/* Card */}
      {mode === 'pending' ? (
        <View style={[styles.card, { alignItems: 'center', paddingVertical: 28 }]}>
          <View style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            backgroundColor: '#FEF3C7',
            borderWidth: 2,
            borderColor: '#FDE68A',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 16
          }}>
            <Ionicons name="hourglass-outline" size={34} color="#D97706" />
          </View>

          <View style={{
            backgroundColor: '#FFFBEB',
            borderColor: '#FDE68A',
            borderWidth: 1,
            paddingHorizontal: 12,
            paddingVertical: 5,
            borderRadius: 20,
            marginBottom: 12
          }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#B45309', letterSpacing: 0.4 }}>
              PENDING ADMIN APPROVAL
            </Text>
          </View>

          <Text style={[styles.cardHeading, { textAlign: 'center', marginBottom: 8 }]}>
            Application Under Review
          </Text>
          <Text style={[styles.cardSubtitle, { textAlign: 'center', lineHeight: 20, marginBottom: 18 }]}>
            {pendingInfo?.message || 'Your store application has been submitted! Please wait until an administrator verifies and approves your account.'}
          </Text>

          <View style={{
            width: '100%',
            backgroundColor: '#F8FAFC',
            borderRadius: 16,
            padding: 14,
            borderWidth: 1,
            borderColor: '#E2E8F0',
            gap: 10,
            marginBottom: 20
          }}>
            {!!pendingInfo?.storeName && (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 12, color: '#64748B', fontWeight: '600' }}>Store Name</Text>
                <Text style={{ fontSize: 12, color: '#0F172A', fontWeight: '800' }}>{pendingInfo.storeName}</Text>
              </View>
            )}
            {!!pendingInfo?.email && (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 12, color: '#64748B', fontWeight: '600' }}>Email</Text>
                <Text style={{ fontSize: 12, color: '#0F172A', fontWeight: '700' }}>{pendingInfo.email}</Text>
              </View>
            )}
            <View style={{ height: 1, backgroundColor: '#E2E8F0', marginVertical: 2 }} />
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#0F172A' }}>What happens next?</Text>
            {[
              '1. Admin reviews your KYC docs, store photos & GPS location',
              '2. Once approved, your store goes live in Paws Near',
              '3. Return here and Sign In with your email & password'
            ].map((step, idx) => (
              <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="checkmark-circle" size={15} color="#10B981" />
                <Text style={{ flex: 1, fontSize: 12, color: '#475569', lineHeight: 17 }}>{step}</Text>
              </View>
            ))}
          </View>

          <TouchableOpacity
            style={[styles.submitBtnVendor, { width: '100%', marginTop: 0 }]}
            onPress={() => setMode('signin')}
          >
            <Text style={styles.submitBtnText}>Back to Store Sign In</Text>
          </TouchableOpacity>
        </View>
      ) : (
      <View style={styles.card}>
        <Text style={styles.cardHeading}>
          {mode === 'signin'
            ? 'Store Vendor Sign In'
            : onboardingConfig?.heroTitle || 'Vendor Onboarding Form'}
        </Text>
        <Text style={styles.cardSubtitle}>
          {mode === 'signin'
            ? 'Access your pet store catalog, stock manager & orders hub'
            : onboardingConfig?.heroSubtitle || 'Register your pet shop, clinic, spa or boarding with verified KYC'}
        </Text>

        {/* -------------------- 1. VENDOR SIGN IN -------------------- */}
        {mode === 'signin' && (
          <View style={styles.formSection}>
            <Text style={styles.label}>Registered Vendor Email</Text>
            <View style={styles.inputBox}>
              <Ionicons name="mail-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
              <TextInput
              autoComplete="off"
              importantForAutofill="no"
                style={styles.input}
                placeholder="vendor@pawstreet.com"
                placeholderTextColor="#4B5563"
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
              autoComplete="off"
              importantForAutofill="no"
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor="#4B5563"
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                <Ionicons name={showPassword ? "eye-off" : "eye"} size={18} color="#64748B" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={openForgotModal}
              style={{ alignSelf: 'flex-end', marginTop: 8 }}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#FB8500' }}>
                Forgot Password?
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.submitBtnVendor}
              onPress={handleVendorLogin}
              disabled={loading}
            >
              <Text style={styles.submitBtnText}>
                {loading ? 'Signing in...' : 'Sign In to Vendor Hub'}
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


            <TouchableOpacity
              style={styles.switchModeFooter}
              onPress={() => setMode('signup')}
            >
              <Text style={styles.switchModeMuted}>New Pet Store Owner? </Text>
              <Text style={styles.switchModeAction}>Apply for Onboarding</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* -------------------- 2. DYNAMIC VENDOR ONBOARDING (MATCHES ADMIN CONFIG) -------------------- */}
        {mode === 'signup' && (
          <View style={styles.formSection}>
            {(() => {
              const secKeys =
                Array.isArray(onboardingConfig?.sectionOrder) && onboardingConfig.sectionOrder.length > 0
                  ? onboardingConfig.sectionOrder
                  : ['basic', 'kyc', 'bank', 'location', 'photos'];

              return secKeys.map((secKey) => {
                if (secKey === 'basic') {
                  const sec = sectionMeta('basic', 'Step 1: Store & Owner Information');
                  if (!sec.enabled) return null;
                  const mProfile = fieldMeta('profilePic', 'Vendor Profile Picture', 'Upload store owner photo', false);
                  const mFullName = fieldMeta('fullName', 'Owner Full Legal Name', '', true);
                  const mEmail = fieldMeta('email', 'Official Email Address', '', true);
                  const mPhone = fieldMeta('phone', 'Primary Phone Number', '', true);
                  const mPassword = fieldMeta('password', 'Account Password', '', true);
                  const mStore = fieldMeta('storeName', 'Registered Store / Clinic Name', '', true);
                  const mBiz = fieldMeta('businessTypes', 'Business Services (Select all that apply)', '', true);

                  return (
                    <View key="basic">
                      <View style={styles.sectionBadge}>
                        <Text style={styles.sectionBadgeText}>{String(sec.title).toUpperCase()}</Text>
                      </View>
                      {!!sec.subtitle && (
                        <Text style={{ fontSize: 11.5, color: '#64748B', marginBottom: 10 }}>{sec.subtitle}</Text>
                      )}

                      {mProfile.enabled && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                          <TouchableOpacity
                            onPress={() => pickOnboardingPhoto('ownerPhoto')}
                            style={{
                              width: 64,
                              height: 64,
                              borderRadius: 32,
                              backgroundColor: '#FFFBEB',
                              borderWidth: 1.5,
                              borderStyle: 'dashed',
                              borderColor: '#F59E0B',
                              alignItems: 'center',
                              justifyContent: 'center',
                              overflow: 'hidden',
                            }}
                          >
                            {formData.ownerPhoto ? (
                              <Image source={{ uri: formData.ownerPhoto }} style={{ width: '100%', height: '100%' }} />
                            ) : (
                              <Ionicons name="camera-outline" size={24} color="#D97706" />
                            )}
                          </TouchableOpacity>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 13, fontWeight: '800', color: '#0F172A' }}>
                              {mProfile.label}{mProfile.required ? ' *' : ''}
                            </Text>
                            <Text style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                              {mProfile.placeholder || 'Tap to upload a clear photo of store owner or storefront'}
                            </Text>
                          </View>
                        </View>
                      )}

                      {mFullName.enabled && (
                        <>
                          <Text style={styles.label}>
                            {mFullName.label}{mFullName.required ? ' *' : ''}
                          </Text>
                          <TextInput
                            autoComplete="off"
                            importantForAutofill="no"
                            style={styles.inputSimple}
                            placeholder={mFullName.placeholder || ''}
                            placeholderTextColor="#64748B"
                            value={formData.fullName}
                            onChangeText={(val) => setFormData({ ...formData, fullName: val })}
                          />
                        </>
                      )}

                      {mEmail.enabled && (
                        <>
                          <Text style={styles.label}>
                            {mEmail.label}{mEmail.required ? ' *' : ''}
                          </Text>
                          <View style={styles.emailVerifyRow}>
                            <TextInput
                              autoComplete="off"
                              importantForAutofill="no"
                              style={[
                                styles.inputSimple,
                                { flex: 1, minWidth: 0 },
                                emailVerified && styles.inputVerifiedBorder,
                              ]}
                              placeholder={mEmail.placeholder || ''}
                              placeholderTextColor="#64748B"
                              keyboardType="email-address"
                              autoCapitalize="none"
                              value={formData.email}
                              onChangeText={(val) => {
                                setFormData({ ...formData, email: val });
                                if (emailVerified || otpSent) {
                                  resetVendorEmailVerification();
                                }
                              }}
                            />
                            <TouchableOpacity
                              onPress={handleSendVendorEmailOtp}
                              disabled={sendingOtp || emailVerified || !formData.email.trim()}
                              activeOpacity={0.85}
                              style={[
                                styles.inlineVerifyBtn,
                                emailVerified && styles.inlineVerifyBtnDone,
                                (!formData.email.trim() && !emailVerified) && { opacity: 0.55 },
                              ]}
                            >
                              <Text
                                numberOfLines={1}
                                style={[styles.inlineVerifyBtnText, emailVerified && { color: '#059669' }]}
                              >
                                {emailVerified ? 'Verified ✓' : sendingOtp ? 'Sending...' : otpSent ? 'Resend' : 'Verify'}
                              </Text>
                            </TouchableOpacity>
                          </View>

                          {otpSent && !emailVerified && (
                            <View style={styles.otpBox}>
                              <Text style={styles.otpTitle}>
                                Enter 6-digit OTP sent to {formData.email.trim()}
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
                                />
                                <TouchableOpacity
                                  onPress={handleVerifyVendorEmailOtp}
                                  disabled={!emailOtp.trim() || verifyingOtp}
                                  activeOpacity={0.85}
                                  style={[styles.otpVerifyBtn, (!emailOtp.trim() || verifyingOtp) && { opacity: 0.6 }]}
                                >
                                  <Text numberOfLines={1} style={styles.otpVerifyBtnText}>
                                    {verifyingOtp ? 'Checking...' : 'Verify OTP'}
                                  </Text>
                                </TouchableOpacity>
                              </View>
                              <View style={styles.otpFooterRow}>
                                <Text style={styles.otpHintText}>Valid for 10 mins</Text>
                                <TouchableOpacity
                                  onPress={handleSendVendorEmailOtp}
                                  disabled={resendCooldown > 0 || sendingOtp}
                                >
                                  <Text style={[styles.otpResendText, resendCooldown > 0 && { color: '#94A3B8' }]}>
                                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          )}
                        </>
                      )}

                      {mPhone.enabled && (
                        <>
                          <Text style={styles.label}>
                            {mPhone.label}{mPhone.required ? ' *' : ''}
                          </Text>
                          <TextInput
                            autoComplete="off"
                            importantForAutofill="no"
                            style={styles.inputSimple}
                            placeholder={mPhone.placeholder || ''}
                            placeholderTextColor="#64748B"
                            keyboardType="phone-pad"
                            value={formData.phone}
                            onChangeText={(val) => setFormData({ ...formData, phone: val })}
                          />
                        </>
                      )}

                      {mPassword.enabled && (
                        <>
                          <Text style={styles.label}>
                            {mPassword.label}{mPassword.required ? ' *' : ''}
                          </Text>
                          <View style={styles.inputBox}>
                            <TextInput
                              autoComplete="off"
                              importantForAutofill="no"
                              style={styles.input}
                              placeholder={mPassword.placeholder || ''}
                              placeholderTextColor="#64748B"
                              secureTextEntry={!showSignupPassword}
                              value={formData.password}
                              onChangeText={(val) => setFormData({ ...formData, password: val })}
                            />
                            <TouchableOpacity
                              onPress={() => setShowSignupPassword((prev) => !prev)}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            >
                              <Ionicons name={showSignupPassword ? 'eye-off' : 'eye'} size={18} color="#64748B" />
                            </TouchableOpacity>
                          </View>
                        </>
                      )}

                      {mStore.enabled && (
                        <>
                          <Text style={styles.label}>
                            {mStore.label}{mStore.required ? ' *' : ''}
                          </Text>
                          <TextInput
                            autoComplete="off"
                            importantForAutofill="no"
                            style={styles.inputSimple}
                            placeholder={mStore.placeholder || ''}
                            placeholderTextColor="#64748B"
                            value={formData.storeName}
                            onChangeText={(val) => setFormData({ ...formData, storeName: val })}
                          />
                        </>
                      )}

                      {mBiz.enabled && (
                        <>
                          <Text style={styles.label}>
                            {mBiz.label}{mBiz.required ? ' *' : ''}
                          </Text>
                          <View style={styles.typeSelectorRow}>
                            {businessTypes.map((btObj) => {
                              const btId = typeof btObj === 'string' ? btObj : (btObj.id || btObj.name);
                              const btLabel = typeof btObj === 'string' ? btObj : (btObj.name || btObj.id);
                              const isSelected = formData.businessTypes.includes(btId);
                              return (
                                <TouchableOpacity
                                  key={btId}
                                  style={[styles.typeChip, isSelected && styles.typeChipActive]}
                                  onPress={() => toggleBusinessType(btId)}
                                >
                                  <Ionicons
                                    name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                                    size={14}
                                    color={isSelected ? '#FFFFFF' : '#64748B'}
                                    style={{ marginRight: 4 }}
                                  />
                                  <Text style={[styles.typeChipText, isSelected && styles.typeChipTextActive]}>
                                    {btLabel}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </>
                      )}

                      {renderMobileCustomFields('basic')}
                    </View>
                  );
                }

                if (secKey === 'kyc') {
                  const sec = sectionMeta('kyc', 'Step 2: KYC, GST & Licence');
                  if (!sec.enabled) return null;
                  const mLic = fieldMeta('storeLicenceNumber', 'Store Licence / Trade Certificate No.', '', true);
                  const mGstin = fieldMeta('gstin', 'GSTIN (Goods & Services Tax ID)', '', false);
                  const mPan = fieldMeta('panNumber', 'Individual / Business PAN Number', '', true);
                  const mAadhaar = fieldMeta('aadhaarNumber', 'Owner Aadhaar Number', '', true);
                  const docSlots = [
                    { key: 'tradeLicenceUrl', cfgKey: 'kycDocs.tradeLicenceUrl', fb: 'Trade Licence' },
                    { key: 'panCardUrl', cfgKey: 'kycDocs.panCardUrl', fb: 'PAN Card' },
                    { key: 'aadhaarUrl', cfgKey: 'kycDocs.aadhaarUrl', fb: 'Aadhaar Card' },
                  ]
                    .map((d) => ({ ...d, meta: fieldMeta(d.cfgKey, d.fb, '', true) }))
                    .filter((d) => d.meta.enabled);

                  return (
                    <View key="kyc">
                      <View style={styles.sectionBadge}>
                        <Text style={styles.sectionBadgeText}>{String(sec.title).toUpperCase()}</Text>
                      </View>
                      {!!sec.subtitle && (
                        <Text style={{ fontSize: 11.5, color: '#64748B', marginBottom: 10 }}>{sec.subtitle}</Text>
                      )}

                      {mLic.enabled && (
                        <>
                          <Text style={styles.label}>
                            {mLic.label}{mLic.required ? ' *' : ''}
                          </Text>
                          <TextInput
                            autoComplete="off"
                            importantForAutofill="no"
                            style={styles.inputSimple}
                            placeholder={mLic.placeholder || ''}
                            placeholderTextColor="#64748B"
                            value={formData.tradeLicenceNumber}
                            onChangeText={(val) => setFormData({ ...formData, tradeLicenceNumber: val })}
                          />
                        </>
                      )}

                      {mGstin.enabled && (
                        <>
                          <Text style={styles.label}>
                            {mGstin.label}{mGstin.required ? ' *' : ''}
                          </Text>
                          <TextInput
                            autoComplete="off"
                            importantForAutofill="no"
                            style={styles.inputSimple}
                            placeholder={mGstin.placeholder || ''}
                            placeholderTextColor="#64748B"
                            autoCapitalize="characters"
                            value={formData.gstin}
                            onChangeText={(val) => setFormData({ ...formData, gstin: val })}
                          />
                        </>
                      )}

                      {(mPan.enabled || mAadhaar.enabled) && (
                        <View style={styles.twoCol}>
                          {mPan.enabled && (
                            <View style={{ flex: 1, marginRight: mAadhaar.enabled ? 6 : 0 }}>
                              <Text style={styles.label}>
                                {mPan.label}{mPan.required ? ' *' : ''}
                              </Text>
                              <TextInput
                                autoComplete="off"
                                importantForAutofill="no"
                                style={styles.inputSimple}
                                placeholder={mPan.placeholder || ''}
                                placeholderTextColor="#64748B"
                                autoCapitalize="characters"
                                value={formData.panNumber}
                                onChangeText={(val) => setFormData({ ...formData, panNumber: val })}
                              />
                            </View>
                          )}
                          {mAadhaar.enabled && (
                            <View style={{ flex: 1, marginLeft: mPan.enabled ? 6 : 0 }}>
                              <Text style={styles.label}>
                                {mAadhaar.label}{mAadhaar.required ? ' *' : ''}
                              </Text>
                              <TextInput
                                autoComplete="off"
                                importantForAutofill="no"
                                style={styles.inputSimple}
                                placeholder={mAadhaar.placeholder || ''}
                                placeholderTextColor="#64748B"
                                keyboardType="numeric"
                                value={formData.aadhaarNumber}
                                onChangeText={(val) => setFormData({ ...formData, aadhaarNumber: val })}
                              />
                            </View>
                          )}
                        </View>
                      )}

                      {docSlots.length > 0 && (
                        <>
                          <Text style={[styles.label, { marginTop: 8 }]}>
                            Upload KYC Documents ({docSlots.map((d) => d.meta.label).join(', ')})
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
                            {docSlots.map((doc) => (
                              <TouchableOpacity
                                key={doc.key}
                                onPress={() => pickOnboardingPhoto(doc.key)}
                                style={{
                                  flex: 1,
                                  borderRadius: 12,
                                  borderWidth: 1.5,
                                  borderStyle: 'dashed',
                                  borderColor: formData[doc.key] ? '#10B981' : '#CBD5E1',
                                  backgroundColor: formData[doc.key] ? '#ECFDF5' : '#F8FAFC',
                                  padding: 8,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  minHeight: 88,
                                  overflow: 'hidden',
                                }}
                              >
                                {formData[doc.key] ? (
                                  <>
                                    <Image
                                      source={{ uri: formData[doc.key] }}
                                      style={{ width: '100%', height: 52, borderRadius: 8, marginBottom: 4 }}
                                      resizeMode="cover"
                                    />
                                    <Text style={{ fontSize: 10, fontWeight: '700', color: '#059669' }} numberOfLines={1}>
                                      ✓ {doc.meta.label}
                                    </Text>
                                  </>
                                ) : (
                                  <>
                                    <Ionicons name="cloud-upload-outline" size={20} color="#64748B" />
                                    <Text style={{ fontSize: 10, fontWeight: '700', color: '#475569', textAlign: 'center', marginTop: 4 }}>
                                      {doc.meta.label}{doc.meta.required ? ' *' : ''}
                                    </Text>
                                  </>
                                )}
                              </TouchableOpacity>
                            ))}
                          </View>
                        </>
                      )}

                      {renderMobileCustomFields('kyc')}
                    </View>
                  );
                }

                if (secKey === 'bank') {
                  const sec = sectionMeta('bank', 'Step 3: Banking & Settlements');
                  if (!sec.enabled) return null;
                  const mHolder = fieldMeta('bankDetails.accountHolderName', 'Account Holder Name', '', true);
                  const mBank = fieldMeta('bankDetails.bankName', 'Bank Name', '', true);
                  const mAcct = fieldMeta('bankDetails.accountNumber', 'Bank Account Number', '', true);
                  const mIfsc = fieldMeta('bankDetails.ifscCode', 'Bank IFSC Code', '', true);
                  const mUpi = fieldMeta('bankDetails.upiId', 'UPI VPA ID (Instant Payouts)', '', false);

                  return (
                    <View key="bank">
                      <View style={styles.sectionBadge}>
                        <Text style={styles.sectionBadgeText}>{String(sec.title).toUpperCase()}</Text>
                      </View>
                      {!!sec.subtitle && (
                        <Text style={{ fontSize: 11.5, color: '#64748B', marginBottom: 10 }}>{sec.subtitle}</Text>
                      )}

                      {mHolder.enabled && (
                        <>
                          <Text style={styles.label}>
                            {mHolder.label}{mHolder.required ? ' *' : ''}
                          </Text>
                          <TextInput
                            autoComplete="off"
                            importantForAutofill="no"
                            style={styles.inputSimple}
                            placeholder={mHolder.placeholder || ''}
                            placeholderTextColor="#64748B"
                            value={formData.accountHolderName}
                            onChangeText={(val) => setFormData({ ...formData, accountHolderName: val })}
                          />
                        </>
                      )}

                      {mBank.enabled && (
                        <>
                          <Text style={styles.label}>
                            {mBank.label}{mBank.required ? ' *' : ''}
                          </Text>
                          <TextInput
                            autoComplete="off"
                            importantForAutofill="no"
                            style={styles.inputSimple}
                            placeholder={mBank.placeholder || ''}
                            placeholderTextColor="#64748B"
                            value={formData.bankName}
                            onChangeText={(val) => setFormData({ ...formData, bankName: val })}
                          />
                        </>
                      )}

                      {(mAcct.enabled || mIfsc.enabled) && (
                        <View style={styles.twoCol}>
                          {mAcct.enabled && (
                            <View style={{ flex: 1, marginRight: mIfsc.enabled ? 6 : 0 }}>
                              <Text style={styles.label}>
                                {mAcct.label}{mAcct.required ? ' *' : ''}
                              </Text>
                              <TextInput
                                autoComplete="off"
                                importantForAutofill="no"
                                style={styles.inputSimple}
                                placeholder={mAcct.placeholder || ''}
                                placeholderTextColor="#64748B"
                                keyboardType="numeric"
                                value={formData.accountNumber}
                                onChangeText={(val) => setFormData({ ...formData, accountNumber: val })}
                              />
                            </View>
                          )}
                          {mIfsc.enabled && (
                            <View style={{ flex: 1, marginLeft: mAcct.enabled ? 6 : 0 }}>
                              <Text style={styles.label}>
                                {mIfsc.label}{mIfsc.required ? ' *' : ''}
                              </Text>
                              <TextInput
                                autoComplete="off"
                                importantForAutofill="no"
                                style={styles.inputSimple}
                                placeholder={mIfsc.placeholder || ''}
                                placeholderTextColor="#64748B"
                                autoCapitalize="characters"
                                value={formData.ifscCode}
                                onChangeText={(val) => setFormData({ ...formData, ifscCode: val })}
                              />
                            </View>
                          )}
                        </View>
                      )}

                      {mUpi.enabled && (
                        <>
                          <Text style={styles.label}>
                            {mUpi.label}{mUpi.required ? ' *' : ''}
                          </Text>
                          <TextInput
                            autoComplete="off"
                            importantForAutofill="no"
                            style={styles.inputSimple}
                            placeholder={mUpi.placeholder || ''}
                            placeholderTextColor="#64748B"
                            autoCapitalize="none"
                            value={formData.upiId}
                            onChangeText={(val) => setFormData({ ...formData, upiId: val })}
                          />
                        </>
                      )}

                      {renderMobileCustomFields('bank')}
                    </View>
                  );
                }

                if (secKey === 'location') {
                  const sec = sectionMeta('location', 'Step 4: Store Location & GPS Pin');
                  if (!sec.enabled) return null;
                  const mAddress = fieldMeta('location.address', 'Full Street Address', '', true);
                  const mLandmark = fieldMeta('location.landmark', 'Nearby Landmark', '', false);
                  const mCity = fieldMeta('location.city', 'City', '', true);
                  const mPin = fieldMeta('location.pincode', 'Pincode', '', true);

                  return (
                    <View key="location">
                      <View style={styles.sectionBadge}>
                        <Text style={styles.sectionBadgeText}>{String(sec.title).toUpperCase()}</Text>
                      </View>
                      {!!sec.subtitle && (
                        <Text style={{ fontSize: 11.5, color: '#64748B', marginBottom: 10 }}>{sec.subtitle}</Text>
                      )}

                      <TouchableOpacity
                        style={styles.gpsDetectBtn}
                        onPress={handleDetectStoreGPS}
                        disabled={detectingGps}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="location" size={18} color="#FFF" />
                        <Text style={styles.gpsDetectBtnText}>
                          {detectingGps ? 'Detecting Store GPS...' : '📍 Detect Current Store GPS Location'}
                        </Text>
                      </TouchableOpacity>

                      <Text style={styles.label}>Or Paste Google Maps Link 🔗</Text>
                      <View style={styles.mapsLinkContainer}>
                        <TextInput
                          autoComplete="off"
                          importantForAutofill="no"
                          style={styles.mapsLinkInput}
                          placeholder=""
                          placeholderTextColor="#64748B"
                          value={mapsLinkInput}
                          onChangeText={setMapsLinkInput}
                          autoCapitalize="none"
                          multiline
                        />
                        <TouchableOpacity
                          style={styles.mapsLinkBtn}
                          onPress={handlePasteMapsLink}
                          disabled={detectingGps || !mapsLinkInput.trim()}
                        >
                          <Ionicons name="link" size={16} color="#FFF" />
                          <Text style={styles.mapsLinkBtnText}>Extract</Text>
                        </TouchableOpacity>
                      </View>

                      {mAddress.enabled && (
                        <>
                          <Text style={styles.label}>
                            {mAddress.label}{mAddress.required ? ' *' : ''}
                          </Text>
                          <TextInput
                            autoComplete="off"
                            importantForAutofill="no"
                            style={[styles.inputSimple, styles.addressTextArea]}
                            placeholder={mAddress.placeholder || ''}
                            placeholderTextColor="#64748B"
                            value={formData.address}
                            onChangeText={(val) => setFormData({ ...formData, address: val })}
                            multiline
                            numberOfLines={3}
                          />
                        </>
                      )}

                      {mLandmark.enabled && (
                        <>
                          <Text style={styles.label}>
                            {mLandmark.label}{mLandmark.required ? ' *' : ''}
                          </Text>
                          <TextInput
                            autoComplete="off"
                            importantForAutofill="no"
                            style={styles.inputSimple}
                            placeholder={mLandmark.placeholder || ''}
                            placeholderTextColor="#64748B"
                            value={formData.landmark}
                            onChangeText={(val) => setFormData({ ...formData, landmark: val })}
                          />
                        </>
                      )}

                      {(mCity.enabled || mPin.enabled) && (
                        <View style={styles.twoCol}>
                          {mCity.enabled && (
                            <View style={{ flex: 1, marginRight: mPin.enabled ? 6 : 0 }}>
                              <Text style={styles.label}>
                                {mCity.label}{mCity.required ? ' *' : ''}
                              </Text>
                              <TextInput
                                autoComplete="off"
                                importantForAutofill="no"
                                style={styles.inputSimple}
                                placeholder={mCity.placeholder || ''}
                                placeholderTextColor="#64748B"
                                value={formData.city}
                                onChangeText={(val) => setFormData({ ...formData, city: val })}
                              />
                            </View>
                          )}
                          {mPin.enabled && (
                            <View style={{ flex: 1, marginLeft: mCity.enabled ? 6 : 0 }}>
                              <Text style={styles.label}>
                                {mPin.label}{mPin.required ? ' *' : ''}
                              </Text>
                              <TextInput
                                autoComplete="off"
                                importantForAutofill="no"
                                style={styles.inputSimple}
                                placeholder={mPin.placeholder || ''}
                                placeholderTextColor="#64748B"
                                keyboardType="numeric"
                                value={formData.pincode}
                                onChangeText={(val) => setFormData({ ...formData, pincode: val })}
                              />
                            </View>
                          )}
                        </View>
                      )}

                      <View style={styles.twoCol}>
                        <View style={{ flex: 1, marginRight: 6 }}>
                          <Text style={styles.label}>GPS Latitude</Text>
                          <TextInput
                            autoComplete="off"
                            importantForAutofill="no"
                            style={[styles.inputSimple, styles.monoInput]}
                            value={formData.lat}
                            onChangeText={(val) => setFormData({ ...formData, lat: val })}
                            placeholder=""
                            keyboardType="numeric"
                          />
                        </View>
                        <View style={{ flex: 1, marginLeft: 6 }}>
                          <Text style={styles.label}>GPS Longitude</Text>
                          <TextInput
                            autoComplete="off"
                            importantForAutofill="no"
                            style={[styles.inputSimple, styles.monoInput]}
                            value={formData.lng}
                            onChangeText={(val) => setFormData({ ...formData, lng: val })}
                            placeholder=""
                            keyboardType="numeric"
                          />
                        </View>
                      </View>

                      {renderMobileCustomFields('location')}
                    </View>
                  );
                }

                if (secKey === 'photos') {
                  const sec = sectionMeta('photos', 'Step 5: Store Photographs & Branding');
                  if (!sec.enabled) return null;
                  const slots = [
                    { key: 'exteriorPhoto', cfgKey: 'photos.storeFront', fb: 'Storefront Exterior (Signboard)', reqFb: true },
                    { key: 'interiorPhoto', cfgKey: 'photos.interior', fb: 'Store Interior & Shelves', reqFb: true },
                    { key: 'logoPhoto', cfgKey: 'photos.logo', fb: 'Store Brand Logo Icon', reqFb: false },
                  ]
                    .map((s) => ({ ...s, meta: fieldMeta(s.cfgKey, s.fb, 'Tap to upload image', s.reqFb) }))
                    .filter((s) => s.meta.enabled);

                  return (
                    <View key="photos">
                      <View style={[styles.sectionBadge, { marginTop: 18 }]}>
                        <Text style={styles.sectionBadgeText}>{String(sec.title).toUpperCase()}</Text>
                      </View>
                      {!!sec.subtitle && (
                        <Text style={{ fontSize: 11.5, color: '#64748B', marginBottom: 10 }}>
                          {sec.subtitle}
                        </Text>
                      )}
                      {slots.length > 0 && (
                        <View style={{ gap: 10, marginBottom: 16 }}>
                          {slots.map((slot) => (
                            <TouchableOpacity
                              key={slot.key}
                              onPress={() => pickOnboardingPhoto(slot.key)}
                              style={{
                                borderWidth: 1.5,
                                borderStyle: 'dashed',
                                borderColor: formData[slot.key] ? '#10B981' : '#CBD5E1',
                                backgroundColor: '#F8FAFC',
                                borderRadius: 14,
                                padding: 12,
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 12,
                              }}
                            >
                              {formData[slot.key] ? (
                                <Image
                                  source={{ uri: formData[slot.key] }}
                                  style={{ width: 52, height: 52, borderRadius: 10 }}
                                />
                              ) : (
                                <View
                                  style={{
                                    width: 52,
                                    height: 52,
                                    borderRadius: 10,
                                    backgroundColor: '#FFFBEB',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <Ionicons name="cloud-upload-outline" size={22} color="#D97706" />
                                </View>
                              )}
                              <View style={{ flex: 1 }}>
                                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F172A' }}>
                                  {slot.meta.label}{slot.meta.required ? ' *' : ''}
                                </Text>
                                <Text style={{ fontSize: 11, color: formData[slot.key] ? '#059669' : '#64748B', marginTop: 2 }}>
                                  {formData[slot.key] ? 'Uploaded ✓ (Tap to change)' : (slot.meta.placeholder || 'Tap to upload image')}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                      {renderMobileCustomFields('photos')}
                    </View>
                  );
                }

                // Custom Admin-Added Section in exact sectionOrder
                const customSec = onboardingConfig?.sections?.[secKey];
                if (!customSec || customSec.enabled === false) return null;
                return (
                  <View key={secKey}>
                    <View style={[styles.sectionBadge, { marginTop: 14 }]}>
                      <Text style={styles.sectionBadgeText}>{String(customSec.title || 'Additional Details').toUpperCase()}</Text>
                    </View>
                    {!!customSec.subtitle && (
                      <Text style={{ fontSize: 11.5, color: '#64748B', marginBottom: 10 }}>{customSec.subtitle}</Text>
                    )}
                    {renderMobileCustomFields(secKey)}
                  </View>
                );
              });
            })()}

            {/* Section 7: Final Review & Submission */}
            <View style={styles.sectionBadge}>
              <Text style={styles.sectionBadgeText}>SECTION 7: FINAL REVIEW & SUBMISSION</Text>
            </View>

            <TouchableOpacity
              onPress={() => setReviewOpen((prev) => !prev)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: '#FFFBEB',
                borderWidth: 1,
                borderColor: '#FDE68A',
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingVertical: 12,
                marginBottom: 12,
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '800', color: '#92400E' }}>
                {reviewOpen ? 'Hide Application Summary' : 'Review Application Summary →'}
              </Text>
              <Ionicons name={reviewOpen ? 'chevron-up' : 'chevron-down'} size={18} color="#B45309" />
            </TouchableOpacity>

            {reviewOpen && (
              <View
                style={{
                  backgroundColor: '#F8FAFC',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                  borderRadius: 16,
                  padding: 14,
                  marginBottom: 14,
                  gap: 8,
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '900', color: '#0F172A' }}>
                  {formData.storeName || 'Unnamed Store'}
                </Text>
                <Text style={{ fontSize: 12, color: '#475569' }}>
                  Owner: {formData.fullName || 'N/A'} • {formData.phone || 'N/A'} • {formData.email || 'N/A'}
                </Text>
                <Text style={{ fontSize: 12, color: '#475569' }}>
                  Services: {(formData.businessTypes || []).join(', ') || 'None selected'}
                </Text>
                <Text style={{ fontSize: 12, color: '#475569' }}>
                  Address: {formData.address || 'N/A'}, {formData.city || ''} {formData.pincode || ''}
                </Text>
                <Text style={{ fontSize: 12, color: '#475569' }}>
                  KYC: Licence {formData.tradeLicenceNumber || 'N/A'} • PAN {formData.panNumber || 'N/A'}
                </Text>
                <Text style={{ fontSize: 12, color: '#475569' }}>
                  Bank: {formData.bankName || 'N/A'} • A/C {formData.accountNumber ? `••••${formData.accountNumber.slice(-4)}` : 'N/A'} • UPI {formData.upiId || 'N/A'}
                </Text>
                <Text style={{ fontSize: 12, color: '#059669', fontWeight: '700' }}>
                  Photos Uploaded: {[formData.ownerPhoto, formData.exteriorPhoto, formData.interiorPhoto, formData.logoPhoto].filter(Boolean).length} / 4
                </Text>
              </View>
            )}

            <TouchableOpacity
              onPress={() => setFormData((p) => ({ ...p, declarationAccepted: !p.declarationAccepted }))}
              style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}
            >
              <Ionicons
                name={formData.declarationAccepted ? 'checkbox' : 'square-outline'}
                size={20}
                color={formData.declarationAccepted ? '#F59E0B' : '#94A3B8'}
              />
              <Text style={{ flex: 1, fontSize: 11.5, color: '#475569', lineHeight: 17 }}>
                {onboardingConfig?.declarationText || 'I declare that the store details, licences, bank account, KYC and location provided above are genuine and ready for Paws Near Partner Admin Approval.'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitBtnVendor, !formData.declarationAccepted && { opacity: 0.55 }]}
              onPress={() => {
                if (!formData.declarationAccepted) {
                  Alert.alert('Declaration Required', 'Please accept the declaration before submitting.');
                  return;
                }
                handleOnboardingSubmit();
              }}
              disabled={loading}
            >
              <Text style={styles.submitBtnText}>
                {loading ? 'Submitting for Admin Approval...' : 'Submit for Admin Approval'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.switchModeFooter}
              onPress={() => setMode('signin')}
            >
              <Text style={styles.switchModeMuted}>Already registered as a vendor? </Text>
              <Text style={styles.switchModeAction}>Vendor Sign In</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
      )}

      <View style={{ height: 40 }} />
    </ScrollView>
    </KeyboardAvoidingView>

    <Modal visible={forgotVisible} transparent animationType="fade" onRequestClose={() => setForgotVisible(false)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
        <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Reset Vendor Password</Text>
              <TouchableOpacity onPress={() => setForgotVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSubtitle}>
              {forgotStep2
                ? `Enter the 6-digit OTP sent to ${forgotEmail.trim()} and set your new password.`
                : 'Enter your registered vendor email address to receive a 6-digit password reset OTP.'}
            </Text>

            <Text style={styles.label}>Registered Vendor Email *</Text>
            <View style={styles.inputBox}>
              <Ionicons name="mail-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
              <TextInput
                style={styles.input}
                placeholder="Enter registered email"
                placeholderTextColor="#94A3B8"
                keyboardType="email-address"
                autoCapitalize="none"
                editable={!forgotStep2}
                value={forgotEmail}
                onChangeText={setForgotEmail}
              />
            </View>

            {!forgotStep2 ? (
              <TouchableOpacity
                style={[styles.submitBtnVendor, { marginTop: 16 }, forgotLoading && { opacity: 0.7 }]}
                onPress={handleSendResetOtp}
                disabled={forgotLoading}
              >
                <Text style={styles.submitBtnText}>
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
                <View style={styles.inputBox}>
                  <Ionicons name="keypad-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
                  <TextInput
                    style={[styles.input, { fontWeight: '800', letterSpacing: 4 }]}
                    placeholder="Enter 6-digit OTP"
                    placeholderTextColor="#94A3B8"
                    keyboardType="number-pad"
                    maxLength={6}
                    value={forgotOtp}
                    onChangeText={(val) => setForgotOtp(val.replace(/[^0-9]/g, ''))}
                  />
                </View>

                <Text style={styles.label}>New Password *</Text>
                <View style={styles.inputBox}>
                  <Ionicons name="lock-closed-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
                  <TextInput
                    style={styles.input}
                    placeholder="Min 6 characters"
                    placeholderTextColor="#94A3B8"
                    secureTextEntry={!showForgotPass}
                    value={forgotNewPassword}
                    onChangeText={setForgotNewPassword}
                  />
                  <TouchableOpacity onPress={() => setShowForgotPass(!showForgotPass)}>
                    <Ionicons name={showForgotPass ? 'eye-off' : 'eye'} size={18} color="#64748B" />
                  </TouchableOpacity>
                </View>

                <Text style={styles.label}>Confirm New Password *</Text>
                <View style={styles.inputBox}>
                  <Ionicons name="shield-checkmark-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
                  <TextInput
                    style={styles.input}
                    placeholder="Re-enter new password"
                    placeholderTextColor="#94A3B8"
                    secureTextEntry={!showForgotConfirmPass}
                    value={forgotConfirmPassword}
                    onChangeText={setForgotConfirmPassword}
                  />
                  <TouchableOpacity onPress={() => setShowForgotConfirmPass(!showForgotConfirmPass)}>
                    <Ionicons name={showForgotConfirmPass ? 'eye-off' : 'eye'} size={18} color="#64748B" />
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
                  style={[styles.submitBtnVendor, { marginTop: 16 }, forgotLoading && { opacity: 0.7 }]}
                  onPress={handleResetPassword}
                  disabled={forgotLoading}
                >
                  <Text style={styles.submitBtnText}>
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
  roleBadgeVendor: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF8E7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FED7AA',
    gap: 4,
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FB8500',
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
    shadowColor: '#FB8500',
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
  submitBtnVendor: {
    backgroundColor: '#FB8500',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    shadowColor: '#FB8500',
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
    color: '#FB8500',
  },
  sectionBadge: {
    backgroundColor: '#FFF8E7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  sectionBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#B45309',
    letterSpacing: 0.5,
  },
  twoCol: {
    flexDirection: 'row',
  },
  typeSelectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginVertical: 4,
  },
  typeChip: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  typeChipActive: {
    backgroundColor: '#FB8500',
    borderColor: '#FB8500',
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
  gpsDetectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FB8500',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    marginBottom: 12,
    shadowColor: '#FB8500',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  gpsDetectBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  monoInput: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    color: '#0F172A',
    fontWeight: '700',
  },
  mapsLinkContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  mapsLinkInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 12,
    color: '#0F172A',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    minHeight: 44,
  },
  mapsLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#3B82F6',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    minHeight: 44,
  },
  mapsLinkBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  addressTextArea: {
    minHeight: 70,
    textAlignVertical: 'top',
    paddingTop: 12,
  },
  emailVerifyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputVerifiedBorder: {
    borderColor: '#10B981',
    backgroundColor: '#F0FDF4',
  },
  inlineVerifyBtn: {
    flexShrink: 0,
    minHeight: 44,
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
    marginTop: 8,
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
    height: 42,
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
    height: 42,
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

