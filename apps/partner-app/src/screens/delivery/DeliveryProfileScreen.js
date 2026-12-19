import React, { useState } from 'react';
import { CommonActions } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePartnerAuth } from '../../context/PartnerAuthContext';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

export default function DeliveryProfileScreen({ navigation }) {
  const { partnerUser, partnerToken, logoutPartner, loginPartnerWithTokenAndUser } = usePartnerAuth();

  const [avatar, setAvatar] = useState(partnerUser?.avatar || '');
  const [uploading, setUploading] = useState(false);
  const [tipBalance, setTipBalance] = useState(null);

  React.useEffect(() => {
    if (partnerUser?.avatar) setAvatar(partnerUser.avatar);
  }, [partnerUser?.avatar]);

  const fetchTipWalletPreview = React.useCallback(async () => {
    try {
      let tok = partnerToken;
      if (!tok) {
        for (const k of ['partnerToken', 'paw_partner_token', 'token']) {
          tok = await AsyncStorage.getItem(k);
          if (tok) break;
        }
      }
      if (!tok) return;
      const res = await fetch(`${API_URL}/wallets/delivery`, {
        headers: { Authorization: `Bearer ${tok}` },
      });
      const data = await res.json().catch(() => null);
      if (data?.success) {
        setTipBalance(Number(data.availableBalance || 0));
      }
    } catch (_) {}
  }, [partnerToken]);

  React.useEffect(() => {
    fetchTipWalletPreview();
    const unsub = navigation?.addListener?.('focus', fetchTipWalletPreview);
    return unsub;
  }, [navigation, fetchTipWalletPreview]);

  const handleUploadAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload your profile photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
      base64: true,
    });
    if (result.canceled || !result.assets?.[0]?.base64) return;

    const dataUri = `data:image/jpeg;base64,${result.assets[0].base64}`;
    setAvatar(dataUri);
    setUploading(true);
    try {
      let tok = partnerToken;
      if (!tok) {
        for (const k of ['partnerToken', 'paw_partner_token', 'token']) {
          tok = await AsyncStorage.getItem(k);
          if (tok) break;
        }
      }
      if (tok) {
        const res = await fetch(`${API_URL}/auth/profile`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tok}`,
          },
          body: JSON.stringify({ avatar: dataUri }),
        });
        const data = await res.json();
        if (data?.success && data?.user && typeof loginPartnerWithTokenAndUser === 'function') {
          await loginPartnerWithTokenAndUser(tok, { ...partnerUser, ...data.user }, 'delivery');
        }
      }
      Alert.alert('Updated', 'Profile photo saved!');
    } catch (_) {
      Alert.alert('Error', 'Could not save profile photo.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <SafeScreen style={styles.container} backgroundColor="#FFFFFF" rawTop>
      <HeaderGradient style={styles.topHeaderBand}>
        <Text style={styles.topHeaderTitle}>Captain Profile</Text>
        <Text style={styles.topHeaderSubtitle}>Account details, store &amp; tip wallet</Text>
      </HeaderGradient>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Profile Header with Photo Upload */}
        <View style={styles.profileCard}>
          <TouchableOpacity
            style={styles.avatarWrap}
            onPress={handleUploadAvatar}
            disabled={uploading}
            activeOpacity={0.8}
          >
            {avatar ? (
              <Image source={{ uri: avatar }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatarFallback}>
                <Ionicons name="person" size={30} color="#FFFFFF" />
              </View>
            )}
            <View style={styles.cameraBadge}>
              {uploading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="camera" size={13} color="#FFFFFF" />
              )}
            </View>
          </TouchableOpacity>
          <View style={styles.profileText}>
            <Text style={styles.name}>{partnerUser?.name || 'Delivery Captain'}</Text>
            <Text style={styles.role}>Delivery Captain</Text>
            <Text style={styles.tapHint}>Tap photo to upload profile image</Text>
          </View>
        </View>

        {/* Vendor-Added Captain Details Only */}
        <View style={styles.detailsCard}>
          <Text style={styles.sectionTitle}>Account Details</Text>

          {!!partnerUser?.storeName && (
            <View style={styles.detailRow}>
              <Ionicons name="storefront-outline" size={18} color={colors.delivery} />
              <View style={styles.detailTextBox}>
                <Text style={styles.detailLabel}>Assigned Vendor Store</Text>
                <Text style={[styles.detailValue, { color: '#B45309' }]}>{partnerUser.storeName}</Text>
              </View>
            </View>
          )}

          <View style={styles.detailRow}>
            <Ionicons name="person-outline" size={18} color="#475569" />
            <View style={styles.detailTextBox}>
              <Text style={styles.detailLabel}>Full Name</Text>
              <Text style={styles.detailValue}>{partnerUser?.name || '-'}</Text>
            </View>
          </View>

          {!!partnerUser?.phone && (
            <View style={styles.detailRow}>
              <Ionicons name="call-outline" size={18} color="#475569" />
              <View style={styles.detailTextBox}>
                <Text style={styles.detailLabel}>Mobile Number</Text>
                <Text style={styles.detailValue}>{partnerUser.phone}</Text>
              </View>
            </View>
          )}

          {!!partnerUser?.email && (
            <View style={styles.detailRow}>
              <Ionicons name="mail-outline" size={18} color="#475569" />
              <View style={styles.detailTextBox}>
                <Text style={styles.detailLabel}>Email Address</Text>
                <Text style={styles.detailValue}>{partnerUser.email}</Text>
              </View>
            </View>
          )}

          {!!partnerUser?.vehicleNumber && (
            <View style={[styles.detailRow, { borderBottomWidth: 0 }]}>
              <Ionicons name="bicycle-outline" size={18} color="#475569" />
              <View style={styles.detailTextBox}>
                <Text style={styles.detailLabel}>Vehicle Number</Text>
                <Text style={styles.detailValue}>{partnerUser.vehicleNumber}</Text>
              </View>
            </View>
          )}
        </View>

        {/* My Tip Wallet & Payouts Entry */}
        <TouchableOpacity
          style={styles.walletEntryCard}
          onPress={() => navigation.navigate('DeliveryWallet')}
          activeOpacity={0.85}
        >
          <View style={styles.walletIconBox}>
            <Ionicons name="wallet" size={22} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.walletTitle}>My Tip Wallet &amp; Payouts</Text>
            <Text style={styles.walletSub}>
              {tipBalance !== null
                ? `Available Tip Balance: ₹${tipBalance.toLocaleString('en-IN')} • Tap to withdraw`
                : 'View tip credits by Order ID, withdraw & check proof'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.delivery} />
        </TouchableOpacity>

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
          <Ionicons name="log-out-outline" size={18} color="#DC2626" />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  topHeaderBand: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  topHeaderTitle: { fontSize: 22, fontWeight: '900', color: colors.headerText },
  topHeaderSubtitle: { fontSize: 12, fontWeight: '600', color: '#1F2937', marginTop: 2 },
  scrollContent: { padding: 16, paddingBottom: 110 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 14,
    gap: 14,
  },
  avatarWrap: { position: 'relative' },
  avatarFallback: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.delivery || '#FB8500',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: 64, height: 64, borderRadius: 32, resizeMode: 'cover' },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  profileText: { flex: 1 },
  name: { fontSize: 18, fontWeight: '900', color: '#0F172A' },
  role: { fontSize: 13, fontWeight: '700', color: colors.delivery, marginTop: 2 },
  tapHint: { fontSize: 11, color: '#64748B', marginTop: 3 },
  detailsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 18,
  },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: '#64748B', marginBottom: 10, textTransform: 'uppercase' },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 12,
  },
  detailTextBox: { flex: 1 },
  detailLabel: { fontSize: 11.5, fontWeight: '600', color: '#64748B' },
  detailValue: { fontSize: 14.5, fontWeight: '800', color: '#0F172A', marginTop: 2 },
  walletEntryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFF9E6',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 18,
    padding: 14,
    marginBottom: 16,
  },
  walletIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#18242B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletTitle: { fontSize: 14.5, fontWeight: '900', color: '#18242B' },
  walletSub: { fontSize: 11.5, fontWeight: '600', color: '#92400E', marginTop: 2 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 16,
    paddingVertical: 14,
  },
  logoutText: { color: '#DC2626', fontSize: 14.5, fontWeight: '800' },
});
