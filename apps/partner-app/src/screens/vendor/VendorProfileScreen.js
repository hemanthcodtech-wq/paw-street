import React, { useState, useEffect } from 'react';
import { CommonActions } from '@react-navigation/native';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Image, TextInput, Modal, Platform, KeyboardAvoidingView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePartnerAuth } from '../../context/PartnerAuthContext';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';
import { reverseGeocodeCoords, resolveGoogleMapsLink } from '../../services/geocoding';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

const resolveProfilePhoto = (val) => {
  if (!val || typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed.startsWith('/images/')) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }
  return `https://pawsnear.com${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
};

const pickUserImage = (u, v = null) =>
  resolveProfilePhoto(
    v?.photos?.profilePic ||
      v?.photos?.logo ||
      v?.photos?.storeFront ||
      u?.photos?.profilePic ||
      u?.photos?.logo ||
      u?.storeImage ||
      u?.avatar ||
      u?.logo ||
      u?.photos?.storeFront ||
      ''
  );

export default function VendorProfileScreen({ navigation }) {
  const { partnerUser, logoutPartner, loginPartnerWithTokenAndUser } = usePartnerAuth();

  const [vendorDoc, setVendorDoc] = useState(null);
  const [isStoreOpen, setIsStoreOpen] = useState(true);
  const [togglingStoreOpen, setTogglingStoreOpen] = useState(false);
  const [storeImage, setStoreImage] = useState(() => pickUserImage(partnerUser));
  const [operatingHours, setOperatingHours] = useState(partnerUser?.operatingHours || '9:00 AM - 9:00 PM');
  const [storeAddress, setStoreAddress] = useState(partnerUser?.address || partnerUser?.city || '');
  const [storeCity, setStoreCity] = useState(partnerUser?.city || '');
  const [storeLat, setStoreLat] = useState(partnerUser?.lat || null);
  const [storeLng, setStoreLng] = useState(partnerUser?.lng || null);
  const [deliveryChargeVal, setDeliveryChargeVal] = useState(0);
  const [gstRateVal, setGstRateVal] = useState(0);
  const [deliveryChargeInput, setDeliveryChargeInput] = useState('0');
  const [gstRateInput, setGstRateInput] = useState('0');
  const [billingModalVisible, setBillingModalVisible] = useState(false);
  const [savingBilling, setSavingBilling] = useState(false);

  useEffect(() => {
    const imgFromUser = pickUserImage(partnerUser, vendorDoc);
    if (imgFromUser) setStoreImage(imgFromUser);
    if (partnerUser?.address || partnerUser?.city) {
      setStoreAddress(partnerUser.address || partnerUser.city);
    }
    if (partnerUser?.operatingHours) {
      setOperatingHours(partnerUser.operatingHours);
    }
  }, [partnerUser, vendorDoc]);

  useEffect(() => {
    (async () => {
      try {
        const token = await AsyncStorage.getItem('paw_partner_token');
        if (!token) return;
        const res = await fetch(`${API_BASE_URL}/vendors/profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => null);
        if (data?.success && data.vendor) {
          const v = data.vendor;
          setVendorDoc(v);
          const resolved = pickUserImage(partnerUser, v);
          if (resolved) setStoreImage(resolved);
          const addr = v.location?.address || v.location?.city;
          if (addr) setStoreAddress(addr);
          if (v.operatingHours) setOperatingHours(v.operatingHours);
          if (v.location?.lat) setStoreLat(v.location.lat);
          if (v.location?.lng) setStoreLng(v.location.lng);
          const dFee = Math.max(0, Number(v.billingSettings?.deliveryCharge) || 0);
          const gRate = Math.max(0, Number(v.billingSettings?.gstRate) || 0);
          setDeliveryChargeVal(dFee);
          setGstRateVal(gRate);
          setDeliveryChargeInput(String(dFee));
          setGstRateInput(String(gRate));
          if (typeof v.isStoreOpen === 'boolean') setIsStoreOpen(v.isStoreOpen);
        }
      } catch (_) {}
    })();
  }, [partnerUser?.email]);
  const [hoursModalVisible, setHoursModalVisible] = useState(false);
  const [addressModalVisible, setAddressModalVisible] = useState(false);
  const [mapsLink, setMapsLink] = useState('');

  // Delivery Fleet Modal
  const [fleetModalVisible, setFleetModalVisible] = useState(false);
  const [fleetName, setFleetName] = useState('');
  const [fleetPhone, setFleetPhone] = useState('');
  const [fleetEmail, setFleetEmail] = useState('');
  const [fleetPassword, setFleetPassword] = useState('');
  const [fleetConfirmPassword, setFleetConfirmPassword] = useState('');
  const [savingFleet, setSavingFleet] = useState(false);

  const persistProfile = async (fields) => {
    try {
      const token = await AsyncStorage.getItem('paw_partner_token');
      const updated = { ...(partnerUser || {}), ...fields };
      await AsyncStorage.setItem('paw_partner_user', JSON.stringify(updated));
      if (loginPartnerWithTokenAndUser && token) {
        loginPartnerWithTokenAndUser(token, updated, 'vendor');
      }
      if (token) {
        await fetch(`${API_BASE_URL}/auth/profile`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(fields)
        });
      }
    } catch (e) {}
  };

  const handlePickStoreImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload your store image.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true
    });
    if (!res.canceled && res.assets?.[0]) {
      const asset = res.assets[0];
      let finalUrl = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
      setStoreImage(finalUrl);
      try {
        const fd = new FormData();
        fd.append('image', {
          uri: asset.uri,
          type: asset.mimeType || 'image/jpeg',
          name: `vendor_profile_${Date.now()}.jpg`,
        });
        const up = await fetch(`${API_BASE_URL}/upload`, { method: 'POST', body: fd });
        const upData = await up.json().catch(() => null);
        const uploadedUrl = upData?.url || upData?.imageUrl || upData?.secure_url;
        if (uploadedUrl) {
          finalUrl = resolveProfilePhoto(uploadedUrl) || uploadedUrl;
          setStoreImage(finalUrl);
        }
      } catch (_) {}
      await persistProfile({ avatar: finalUrl, logo: finalUrl, storeImage: finalUrl });
      Alert.alert('Updated', 'Profile & Store image saved permanently!');
    }
  };

  const handleDetectGps = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Needed', 'Please allow location permission.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      setStoreLat(lat);
      setStoreLng(lng);
      const geo = await reverseGeocodeCoords(lat, lng);
      const addr = geo.formattedAddress || geo.area || `${lat}, ${lng}`;
      setStoreAddress(addr);
      if (geo?.city) setStoreCity(geo.city);
      setMapsLink(`https://www.google.com/maps?q=${lat},${lng}`);
    } catch (e) {
      Alert.alert('GPS Error', 'Could not detect GPS.');
    }
  };

  const isRawCoordsString = (val) => {
    const s = String(val || '').trim();
    if (!s) return true;
    if (/^-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+$/.test(s)) return true;
    if (/\d+°\d+'[\d.]+"[NS]\s+\d+°\d+'[\d.]+"[EW]/i.test(s)) return true;
    return false;
  };

  const handlePinMapsLink = async () => {
    const trimmed = mapsLink.trim();
    if (!trimmed) return;
    try {
      const resolved = await resolveGoogleMapsLink(trimmed);
      if (!resolved) {
        Alert.alert('Invalid Link', 'Could not extract coordinates from this Google Maps link.');
        return;
      }
      const pLat = Number(resolved.lat);
      const pLng = Number(resolved.lng);
      setStoreLat(pLat);
      setStoreLng(pLng);
      const finalAddr = !isRawCoordsString(resolved.formattedAddress) ? resolved.formattedAddress : `${pLat}, ${pLng}`;
      const finalCity = resolved.city || '';
      setStoreAddress(finalAddr);
      if (finalCity) setStoreCity(finalCity);
      Alert.alert(
        'Pinned!',
        `${finalAddr ? finalAddr + '\n' : ''}(${pLat}, ${pLng})\n\nTap "Save Address" to save.`
      );
    } catch (e) {
      Alert.alert('Error', 'Could not resolve link.');
    }
  };

  const handleSaveBillingSettings = async () => {
    const nextDelivery = Math.max(0, Number(deliveryChargeInput) || 0);
    const nextGst = Math.max(0, Math.min(100, Number(gstRateInput) || 0));
    setSavingBilling(true);
    try {
      const token = await AsyncStorage.getItem('paw_partner_token');
      const res = await fetch(`${API_BASE_URL}/vendors/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          billingSettings: {
            deliveryCharge: nextDelivery,
            gstRate: nextGst,
          },
        }),
      });
      const data = await res.json().catch(() => null);
      if (data?.success) {
        setDeliveryChargeVal(nextDelivery);
        setGstRateVal(nextGst);
        setVendorDoc(data.vendor || vendorDoc);
        setBillingModalVisible(false);
        Alert.alert('Saved', 'Delivery Amount & GST settings updated for Checkout!');
      } else {
        Alert.alert('Error', data?.message || 'Could not update billing settings.');
      }
    } catch (e) {
      Alert.alert('Error', 'Network error while saving settings.');
    } finally {
      setSavingBilling(false);
    }
  };

  const handleCreateFleet = async () => {
    if (!fleetName.trim() || !fleetPhone.trim() || !fleetEmail.trim() || !fleetPassword) {
      Alert.alert('Required', 'Please fill all fields.');
      return;
    }
    if (fleetPassword !== fleetConfirmPassword) {
      Alert.alert('Password Mismatch', 'Create password and confirm password must match.');
      return;
    }
    setSavingFleet(true);
    try {
      const token = await AsyncStorage.getItem('paw_partner_token');
      const res = await fetch(`${API_BASE_URL}/auth/vendor-fleet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: fleetName.trim(),
          phone: fleetPhone.trim(),
          email: fleetEmail.trim(),
          password: fleetPassword
        })
      });
      const data = await res.json();
      if (data.success) {
        setFleetModalVisible(false);
        setFleetName('');
        setFleetPhone('');
        setFleetEmail('');
        setFleetPassword('');
        setFleetConfirmPassword('');
        Alert.alert('Delivery Fleet Added!', `${data.rider.name} can now log in to the Delivery Partner app.`);
      } else {
        Alert.alert('Error', data.message || 'Could not create delivery partner.');
      }
    } catch (e) {
      Alert.alert('Error', 'Network error.');
    } finally {
      setSavingFleet(false);
    }
  };

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      <HeaderGradient style={styles.topHeaderBand}>
        <Text style={styles.topHeaderTitle}>Store Profile</Text>
        <Text style={styles.topHeaderSubtitle}>{partnerUser?.storeName || 'Manage store details, billing & fleet'}</Text>
      </HeaderGradient>
      <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        {/* Store Header */}
        <View style={styles.headerCard}>
          <TouchableOpacity onPress={handlePickStoreImage} activeOpacity={0.8} style={{ position: 'relative' }}>
            {storeImage ? (
              <Image source={{ uri: storeImage }} style={styles.storeImg} />
            ) : (
              <View style={styles.storeIconBox}>
                <Ionicons name="storefront" size={32} color={colors.white} />
              </View>
            )}
            <View style={styles.cameraBadge}>
              <Ionicons name="camera" size={12} color="#FFF" />
            </View>
          </TouchableOpacity>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={styles.storeName}>{partnerUser?.storeName || partnerUser?.name || 'My Pet Store'}</Text>
            <Text style={styles.ownerText}>{partnerUser?.email || ''}</Text>
            <Text style={styles.ownerText}>{partnerUser?.phone || ''}</Text>
            <TouchableOpacity
              disabled={togglingStoreOpen}
              activeOpacity={0.85}
              onPress={async () => {
                const nextState = !isStoreOpen;
                setIsStoreOpen(nextState);
                setTogglingStoreOpen(true);
                try {
                  const token = await AsyncStorage.getItem('paw_partner_token');
                  await fetch(`${API_BASE_URL}/vendors/profile`, {
                    method: 'PUT',
                    headers: {
                      'Content-Type': 'application/json',
                      ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    },
                    body: JSON.stringify({ isStoreOpen: nextState }),
                  });
                } catch (_) {
                  setIsStoreOpen(!nextState);
                } finally {
                  setTogglingStoreOpen(false);
                }
              }}
              style={{
                marginTop: 10,
                alignSelf: 'flex-start',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 7,
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 10,
                backgroundColor: isStoreOpen ? '#10B981' : '#E2E8F0',
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: isStoreOpen ? '#FFFFFF' : '#64748B',
                }}
              />
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: '800',
                  color: isStoreOpen ? '#FFFFFF' : '#334155',
                }}
              >
                {isStoreOpen ? 'Store is Accepting Orders' : 'Store is Closed'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Store Details */}
        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={18} color={colors.textSecondary} />
            <Text style={[styles.infoText, { flex: 1 }]}>{storeAddress || 'Tap Edit to add Store Address'}</Text>
            <TouchableOpacity onPress={() => setAddressModalVisible(true)}>
              <Text style={styles.editLink}>Edit</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.infoRow}>
            <Ionicons name="time-outline" size={18} color={colors.textSecondary} />
            <Text style={[styles.infoText, { flex: 1 }]}>Hours: {operatingHours}</Text>
            <TouchableOpacity onPress={() => setHoursModalVisible(true)}>
              <Text style={styles.editLink}>Edit</Text>
            </TouchableOpacity>
          </View>
          {partnerUser?.gstin ? (
            <View style={styles.infoRow}>
              <Ionicons name="document-text-outline" size={18} color={colors.textSecondary} />
              <Text style={styles.infoText}>GSTIN: {partnerUser.gstin}</Text>
            </View>
          ) : null}
        </View>

        {/* Store Delivery Amount & GST Settings */}
        <View style={styles.infoCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>Checkout Billing Settings</Text>
              <Text style={styles.sectionSub}>
                Set Delivery Amount &amp; Product GST (%). Set 0 to hide on Checkout.
              </Text>
            </View>
            <TouchableOpacity
              style={styles.addFleetBtn}
              onPress={() => {
                setDeliveryChargeInput(String(deliveryChargeVal));
                setGstRateInput(String(gstRateVal));
                setBillingModalVisible(true);
              }}
            >
              <Ionicons name="create-outline" size={14} color="#FFF" />
              <Text style={styles.addFleetText}>Edit</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.billingPreviewRow}>
            <View style={styles.billingStatBox}>
              <Text style={styles.billingStatLabel}>Delivery Amount</Text>
              <Text style={styles.billingStatValue}>
                {deliveryChargeVal > 0 ? `₹${deliveryChargeVal}` : '₹0 (Hidden)'}
              </Text>
            </View>
            <View style={styles.billingStatBox}>
              <Text style={styles.billingStatLabel}>Product GST (%)</Text>
              <Text style={styles.billingStatValue}>
                {gstRateVal > 0 ? `${gstRateVal}%` : '0% (Hidden)'}
              </Text>
            </View>
          </View>
          <Text style={{ fontSize: 11, color: colors.textSecondary }}>
            Note: GST is calculated on Product Amount only, never on Delivery Amount.
          </Text>
        </View>

        {/* Legal & Policies */}
        <View style={styles.infoCard}>
          {/* Verification Documents & Licences */}
          <View style={{ backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: colors.surfaceBorder }}>
            <Text style={{ fontSize: 14, fontWeight: '900', color: colors.textPrimary, marginBottom: 10 }}>
              Verification Documents & Licences
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
              <Text style={{ fontSize: 12, color: colors.textSecondary }}>Trade Licence</Text>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>{vendorDoc?.storeLicenceNumber || partnerUser?.tradeLicense || partnerUser?.licenseNumber || 'Submitted'}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
              <Text style={{ fontSize: 12, color: colors.textSecondary }}>PAN Card</Text>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>{vendorDoc?.panNumber || partnerUser?.panNumber || 'Verified'}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
              <Text style={{ fontSize: 12, color: colors.textSecondary }}>Aadhaar</Text>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>{(vendorDoc?.aadhaarNumber || partnerUser?.aadhaarNumber) ? `XXXX-${String(vendorDoc?.aadhaarNumber || partnerUser?.aadhaarNumber).slice(-4)}` : 'UIDAI Linked'}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
              <Text style={{ fontSize: 12, color: colors.textSecondary }}>GSTIN</Text>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>{vendorDoc?.gstin || partnerUser?.gstin || 'GST Compliant'}</Text>
            </View>
          </View>

          {/* Settlement & Payout Banking Account */}
          <View style={{ backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: colors.surfaceBorder }}>
            <Text style={{ fontSize: 14, fontWeight: '900', color: colors.textPrimary, marginBottom: 10 }}>
              Settlement & Payout Banking Account
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
              <Text style={{ fontSize: 12, color: colors.textSecondary }}>Account Holder</Text>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>{partnerUser?.accountHolderName || partnerUser?.name || 'Store Owner'}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
              <Text style={{ fontSize: 12, color: colors.textSecondary }}>Bank & Account</Text>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>
                {partnerUser?.bankName || 'Registered Bank'} • {partnerUser?.accountNumber ? `••••${String(partnerUser.accountNumber).slice(-4)}` : 'Verified'}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
              <Text style={{ fontSize: 12, color: colors.textSecondary }}>IFSC & UPI VPA</Text>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>
                {partnerUser?.ifscCode || 'IFSC'} • {partnerUser?.upiId || 'Registered UPI'}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.infoRow}
            onPress={() => navigation.navigate('VendorDeliveryFleet')}
          >
            <Ionicons name="bicycle-outline" size={18} color={colors.vendor} />
            <Text style={[styles.infoText, { flex: 1, fontWeight: '700' }]}>Delivery Fleet</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </TouchableOpacity>
          <View style={styles.divider} />
          <TouchableOpacity
            style={styles.infoRow}
            onPress={() => navigation.navigate('VendorSubscriptions')}
          >
            <Ionicons name="card-outline" size={18} color={colors.vendor} />
            <Text style={[styles.infoText, { flex: 1, fontWeight: '700' }]}>My Subscriptions</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </TouchableOpacity>
          <View style={styles.divider} />
          <TouchableOpacity
            style={styles.infoRow}
            onPress={() => navigation.navigate('VendorLegal', { type: 'vendor_terms' })}
          >
            <Ionicons name="document-text-outline" size={18} color={colors.textPrimary} />
            <Text style={[styles.infoText, { flex: 1 }]}>Vendor Terms & Conditions</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.infoRow}
            onPress={() => navigation.navigate('VendorLegal', { type: 'vendor_privacy' })}
          >
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.textPrimary} />
            <Text style={[styles.infoText, { flex: 1 }]}>Vendor Privacy Policy</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Sign Out */}
        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={async () => {
            try {
              await logoutPartner();
            } finally {
              navigation.dispatch(
                CommonActions.reset({
                  index: 0,
                  routes: [{ name: 'PartnerWelcome' }],
                })
              );
            }
          }}
        >
          <Ionicons name="log-out-outline" size={18} color="#EF4444" />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>

        {/* Edit Checkout Billing Settings Modal */}
        <Modal visible={billingModalVisible} transparent animationType="fade" onRequestClose={() => setBillingModalVisible(false)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Checkout Billing Settings</Text>
              <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 6 }}>
                Set 0 if you do not want Delivery Amount or GST shown on the customer checkout page.
              </Text>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary, marginTop: 8 }}>
                Delivery Amount (₹)
              </Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={deliveryChargeInput}
                onChangeText={setDeliveryChargeInput}
                placeholder="e.g. 0 or 40"
                placeholderTextColor="#4B5563"
              />
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary, marginTop: 12 }}>
                GST Percentage on Product Amount (%)
              </Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={gstRateInput}
                onChangeText={setGstRateInput}
                placeholder="e.g. 0, 5, 12 or 18"
                placeholderTextColor="#4B5563"
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setBillingModalVisible(false)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.saveBtn} onPress={handleSaveBillingSettings} disabled={savingBilling}>
                  <Text style={styles.saveText}>{savingBilling ? 'Saving...' : 'Save Settings'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Edit Hours Modal */}
        <Modal visible={hoursModalVisible} transparent animationType="fade" onRequestClose={() => setHoursModalVisible(false)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Edit Operating Hours</Text>
              <TextInput
                style={styles.input}
                value={operatingHours}
                onChangeText={setOperatingHours}
                placeholder="e.g. 9:00 AM - 9:00 PM"
                placeholderTextColor="#4B5563"
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setHoursModalVisible(false)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.saveBtn}
                  onPress={async () => {
                    await persistProfile({ operatingHours });
                    setHoursModalVisible(false);
                  }}
                >
                  <Text style={styles.saveText}>Save</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Edit Address Modal (GPS + Paste Link) */}
        <Modal visible={addressModalVisible} transparent animationType="fade" onRequestClose={() => setAddressModalVisible(false)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Update Store Address</Text>
              <TouchableOpacity style={styles.gpsBtn} onPress={handleDetectGps}>
                <Ionicons name="navigate" size={16} color="#0F172A" />
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#0F172A' }}>Use Current GPS Location</Text>
              </TouchableOpacity>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <TextInput
                  style={[styles.input, { flex: 1, marginTop: 0 }]}
                  placeholder="Paste Google Maps link"
                  placeholderTextColor="#4B5563"
                  value={mapsLink}
                  onChangeText={setMapsLink}
                  autoCapitalize="none"
                />
                <TouchableOpacity style={styles.pinBtn} onPress={handlePinMapsLink}>
                  <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>Pin</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={[styles.input, { height: 70, textAlignVertical: 'top' }]}
                multiline
                value={storeAddress}
                onChangeText={setStoreAddress}
                placeholder="Fill address"
                placeholderTextColor="#4B5563"
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setAddressModalVisible(false)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.saveBtn}
                  onPress={async () => {
                    const payload = { address: storeAddress };
                    if (storeCity) payload.city = storeCity;
                    if (storeLat && storeLng) {
                      payload.lat = storeLat;
                      payload.lng = storeLng;
                    }
                    await persistProfile(payload);
                    setAddressModalVisible(false);
                    Alert.alert('Saved', 'Store address & exact GPS pin saved!');
                  }}
                >
                  <Text style={styles.saveText}>Save Address</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Add Delivery Fleet Modal */}
        <Modal visible={fleetModalVisible} transparent animationType="fade" onRequestClose={() => setFleetModalVisible(false)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Add Delivery Fleet</Text>
              <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 360 }}>
                <TextInput style={styles.input} placeholder="Full Name" placeholderTextColor="#4B5563" value={fleetName} onChangeText={setFleetName} />
                <TextInput style={styles.input} placeholder="Mobile Number" placeholderTextColor="#4B5563" keyboardType="phone-pad" value={fleetPhone} onChangeText={setFleetPhone} />
                <TextInput style={styles.input} placeholder="Email Address" placeholderTextColor="#4B5563" keyboardType="email-address" autoCapitalize="none" value={fleetEmail} onChangeText={setFleetEmail} />
                <TextInput style={styles.input} placeholder="Create Password" placeholderTextColor="#4B5563" secureTextEntry value={fleetPassword} onChangeText={setFleetPassword} />
                <TextInput style={styles.input} placeholder="Confirm Password" placeholderTextColor="#4B5563" secureTextEntry value={fleetConfirmPassword} onChangeText={setFleetConfirmPassword} />
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setFleetModalVisible(false)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.saveBtn} onPress={handleCreateFleet} disabled={savingFleet}>
                  <Text style={styles.saveText}>{savingFleet ? 'Creating...' : 'Create Fleet'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topHeaderBand: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  topHeaderTitle: { fontSize: 22, fontWeight: '900', color: colors.headerText },
  topHeaderSubtitle: { fontSize: 12, fontWeight: '600', color: '#1F2937', marginTop: 2 },
  headerCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.surfaceBorder, marginBottom: 14 },
  storeImg: { width: 64, height: 64, borderRadius: 18 },
  storeIconBox: { width: 64, height: 64, borderRadius: 18, backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center' },
  cameraBadge: { position: 'absolute', bottom: -2, right: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFF' },
  storeName: { fontSize: 17, fontWeight: '900', color: colors.textPrimary },
  ownerText: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  infoCard: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, gap: 12, borderWidth: 1, borderColor: colors.surfaceBorder, marginBottom: 14 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  infoText: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  editLink: { fontSize: 12, fontWeight: '800', color: colors.primaryDark },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  sectionSub: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  addFleetBtn: { backgroundColor: colors.primaryDark, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 4 },
  addFleetText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  logoutBtn: { backgroundColor: '#FEE2E2', borderRadius: 14, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 6 },
  logoutText: { color: '#DC2626', fontSize: 14, fontWeight: '800' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', paddingHorizontal: 16 },
  modalCard: { backgroundColor: colors.surface, borderRadius: 22, padding: 20 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: colors.textPrimary, marginBottom: 10 },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, padding: 11, fontSize: 13, color: colors.textPrimary, marginTop: 10 },
  gpsBtn: { backgroundColor: '#FFB703', borderRadius: 10, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  pinBtn: { backgroundColor: '#0284C7', borderRadius: 10, paddingHorizontal: 16, justifyContent: 'center' },
  cancelBtn: { flex: 1, backgroundColor: colors.surfaceSecondary, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  cancelText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  saveBtn: { flex: 1, backgroundColor: colors.primaryDark, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  saveText: { fontSize: 13, fontWeight: '800', color: '#FFF' },
  billingPreviewRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  billingStatBox: { flex: 1, backgroundColor: '#F8FAFC', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  billingStatLabel: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  billingStatValue: { fontSize: 15, fontWeight: '900', color: colors.textPrimary, marginTop: 4 }
});
