import React, { useState, useEffect } from 'react';
import { CommonActions } from '@react-navigation/native';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, TextInput, Modal, Alert, Platform, KeyboardAvoidingView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../context/AuthContext';
import { useOrder } from '../context/OrderContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';

export default function AccountScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user, isLoggedIn, logout, pets, addPet, updateUserProfile } = useAuth();
  const { orders, refreshOrders } = useOrder();

  useEffect(() => {
    refreshOrders?.();
    const unsub = navigation?.addListener?.('focus', () => {
      refreshOrders?.();
    });
    return unsub;
  }, [navigation, refreshOrders]);

  const [modalVisible, setModalVisible] = useState(false);
  const [petName, setPetName] = useState('');
  const [species, setSpecies] = useState('Dog');
  const [breed, setBreed] = useState('');
  const [age, setAge] = useState('');

  // Edit Profile state
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editName, setEditName] = useState(user?.name || '');
  const [editEmail, setEditEmail] = useState(user?.email || '');
  const [editPhone, setEditPhone] = useState(user?.phone || '');
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);

  // Legal Modal state (Terms & Conditions / Privacy Policy)
  const [legalModalVisible, setLegalModalVisible] = useState(false);
  const [legalType, setLegalType] = useState('terms');
  const [legalPoints, setLegalPoints] = useState([]);
  const [legalLoading, setLegalLoading] = useState(false);

  const handlePickAvatar = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Needed', 'Please allow photo library access to upload a profile picture.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        const permanentUri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
        if (updateUserProfile) {
          await updateUserProfile({ avatar: permanentUri });
          setSaveSuccessNotice(true);
          setTimeout(() => setSaveSuccessNotice(false), 2500);
        }
      }
    } catch (err) {
      Alert.alert('Upload Error', 'Could not select image.');
    }
  };

  const openLegalModal = async (type) => {
    setLegalType(type);
    setLegalModalVisible(true);
    setLegalLoading(true);
    try {
      const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
      const res = await fetch(`${baseUrl}/legal/${type}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.points)) {
        setLegalPoints(data.points);
      }
    } catch (e) {
      console.warn('Legal fetch error:', e);
    } finally {
      setLegalLoading(false);
    }
  };

  const openEditProfile = () => {
    setEditName(user?.name || 'Pet Parent');
    setEditEmail(user?.email || '');
    setEditPhone(user?.phone || '');
    setEditModalVisible(true);
  };

  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      return;
    }
    if (updateUserProfile) {
      await updateUserProfile({
        name: editName.trim(),
        email: editEmail.trim(),
        phone: editPhone.trim()
      });
    }
    setEditModalVisible(false);
    setSaveSuccessNotice(true);
    setTimeout(() => setSaveSuccessNotice(false), 2500);
  };

  const handleSavePet = () => {
    if (!petName.trim()) {
      return;
    }
    addPet({
      name: petName,
      species,
      breed: breed || 'Companion',
      age: age || '1 Year',
      gender: 'Male',
      weight: '12 kg'
    });
    setPetName('');
    setBreed('');
    setAge('');
    setModalVisible(false);
  };

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      <HeaderGradient style={styles.topHeaderBand}>
        <Text style={styles.topHeaderTitle}>My Account</Text>
        <Text style={styles.topHeaderSubtitle}>Profile, delivery PIN &amp; pet companions</Text>
      </HeaderGradient>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
      {/* Profile Header */}
      <View style={styles.profileHeader}>
        <TouchableOpacity onPress={handlePickAvatar} activeOpacity={0.8} style={{ position: 'relative' }}>
          {user?.avatar ? (
            <Image source={{ uri: user.avatar }} style={styles.avatarImg} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarInitials}>
                {(user?.name || 'Pet Parent').split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2)}
              </Text>
            </View>
          )}
          <View style={styles.cameraBadge}>
            <Ionicons name="camera" size={12} color="#FFF" />
          </View>
        </TouchableOpacity>
        <View style={styles.profileInfo}>
          <Text style={styles.userName}>{user?.name || 'Pet Parent'}</Text>
          {!!user?.email && <Text style={styles.userEmail}>{user.email}</Text>}
          {!!user?.phone && <Text style={styles.userPhone}>{user.phone}</Text>}
          {!!user?.deliveryOtp && (
            <View style={styles.deliveryPinPill}>
              <Ionicons name="shield-checkmark" size={12} color="#B45309" />
              <Text style={styles.deliveryPinText}>Fixed Delivery OTP: {user.deliveryOtp}</Text>
            </View>
          )}
          {saveSuccessNotice && (
            <View style={styles.savedPill}>
              <Ionicons name="checkmark-circle" size={12} color="#15803D" />
              <Text style={styles.savedPillText}>Profile updated!</Text>
            </View>
          )}
        </View>
        <TouchableOpacity
          style={styles.editBtn}
          onPress={openEditProfile}
          activeOpacity={0.8}
        >
          <Ionicons name="pencil" size={16} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      {/* Track Your Order */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Track Your Order</Text>
        </View>
        {orders && orders.length > 0 ? (
          orders.map(ord => (
            <TouchableOpacity
              key={ord.id}
              style={styles.orderTile}
              onPress={() => navigation.navigate('OrderTracking', { order: ord })}
            >
              <View style={styles.orderLeft}>
                <Text style={styles.orderId}>{ord.id}</Text>
                <Text style={styles.orderDate}>{ord.date} • ₹{ord.total}</Text>
                <Text style={styles.orderStatusText}>Status: {ord.status}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.emptyOrdersBox}>
            <Text style={styles.emptyOrdersText}>No orders yet</Text>
            <TouchableOpacity
              style={styles.orderNowBtn}
              onPress={() => navigation.navigate('CatalogTab')}
              activeOpacity={0.85}
            >
              <Text style={styles.orderNowBtnText}>Order Now →</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Account Settings / Links */}
      <View style={styles.menuCard}>
        <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('Wallet')}>
          <Ionicons name="wallet-outline" size={20} color={colors.primaryDark} />
          <Text style={styles.menuText}>My Wallet &amp; Transactions</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('RefundOrders')}>
          <Ionicons name="cash-outline" size={20} color="#16A34A" />
          <Text style={styles.menuText}>Refund Orders</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('ChatBot')}>
          <Ionicons name="help-buoy-outline" size={20} color={colors.textPrimary} />
          <Text style={styles.menuText}>Help & Pet Care Support</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('Legal', { type: 'terms' })}>
          <Ionicons name="document-text-outline" size={20} color={colors.textPrimary} />
          <Text style={styles.menuText}>Terms & Conditions</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('Legal', { type: 'privacy' })}>
          <Ionicons name="shield-checkmark-outline" size={20} color={colors.textPrimary} />
          <Text style={styles.menuText}>Privacy Policy</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={[styles.menuItem, { borderBottomWidth: 0 }]} onPress={() => navigation.navigate('Legal', { type: 'refund' })}>
          <Ionicons name="refresh-circle-outline" size={20} color={colors.textPrimary} />
          <Text style={styles.menuText}>Refund Policy</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      {/* Sign Out Button */}
      <TouchableOpacity
        style={styles.logoutBtn}
        onPress={async () => {
          try {
            await logout();
          } finally {
            navigation.dispatch(
              CommonActions.reset({
                index: 0,
                routes: [{ name: 'Auth' }],
              })
            );
          }
        }}
      >
        <Ionicons name="log-out-outline" size={18} color={colors.danger} />
        <Text style={styles.logoutBtnText}>Sign Out</Text>
      </TouchableOpacity>

      {/* Add Pet Modal */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add Furry Family Member 🐶</Text>

            <Text style={styles.inputLabel}>Pet Name</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Bella"
              value={petName}
              onChangeText={setPetName}
            />

            <Text style={styles.inputLabel}>Pet Type</Text>
            <View style={styles.typeRow}>
              {['Dog', 'Cat', 'Bird', 'Fish'].map(type => (
                <TouchableOpacity
                  key={type}
                  style={[styles.typeBtn, species === type && styles.typeBtnActive]}
                  onPress={() => setSpecies(type)}
                >
                  <Text style={[styles.typeText, species === type && styles.typeTextActive]}>{type}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>Breed</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Golden Retriever / Persian"
              value={breed}
              onChangeText={setBreed}
            />

            <Text style={styles.inputLabel}>Age</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 2 Years"
              value={age}
              onChangeText={setAge}
            />

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalSave}
                onPress={handleSavePet}
              >
                <Text style={styles.modalSaveText}>Save Pet</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Profile Modal (Centered Popup with KeyboardAvoidingView) */}
      <Modal visible={editModalVisible} transparent animationType="fade" onRequestClose={() => setEditModalVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.centerModalOverlay}
        >
          <View style={styles.centerModalContent}>
            <View style={styles.editModalHeaderRow}>
              <View style={styles.editModalIconCircle}>
                <Ionicons name="person" size={20} color="#0F172A" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Edit Profile ✏️</Text>
                <Text style={styles.modalSubtitle}>Update your personal details for orders & bookings</Text>
              </View>
              <TouchableOpacity onPress={() => setEditModalVisible(false)} style={styles.closeModalBtn}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ maxHeight: 360 }}>
              <Text style={styles.inputLabel}>Full Name</Text>
              <TextInput
                style={styles.input}
                placeholder="Your full name"
                placeholderTextColor={colors.textMuted}
                value={editName}
                onChangeText={setEditName}
              />

              <Text style={styles.inputLabel}>Email Address</Text>
              <TextInput
                style={styles.input}
                placeholder="email@example.com"
                placeholderTextColor={colors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                value={editEmail}
                onChangeText={setEditEmail}
              />

              <Text style={styles.inputLabel}>Phone Number</Text>
              <TextInput
                style={styles.input}
                placeholder="+91 98450 11223"
                placeholderTextColor={colors.textMuted}
                keyboardType="phone-pad"
                value={editPhone}
                onChangeText={setEditPhone}
              />
            </ScrollView>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => setEditModalVisible(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalSave}
                onPress={handleSaveProfile}
                activeOpacity={0.85}
              >
                <Text style={styles.modalSaveText}>Save Profile</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Terms & Privacy Policy Modal */}
      <Modal visible={legalModalVisible} transparent animationType="slide" onRequestClose={() => setLegalModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '85%', paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
            <View style={styles.editModalHeaderRow}>
              <View style={styles.editModalIconCircle}>
                <Ionicons name={legalType === 'terms' ? 'document-text' : 'shield-checkmark'} size={20} color="#0F172A" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>
                  {legalType === 'terms' ? 'Terms & Conditions' : 'Privacy Policy'}
                </Text>
                <Text style={styles.modalSubtitle}>PAWS NEAR Pet Care Platform</Text>
              </View>
              <TouchableOpacity onPress={() => setLegalModalVisible(false)} style={styles.closeModalBtn}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {legalLoading ? (
              <ActivityIndicator size="large" color={colors.primaryDark} style={{ marginVertical: 40 }} />
            ) : (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
                {legalPoints.map((pt, idx) => (
                  <View key={pt._id || idx} style={styles.legalPointCard}>
                    <Text style={styles.legalPointTitle}>{pt.title}</Text>
                    <Text style={styles.legalPointDesc}>{pt.description}</Text>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <View style={{ height: 40 }} />
    </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: 16,
  },
  topHeaderBand: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  topHeaderTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.headerText,
  },
  topHeaderSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 2,
  },
  profileHeader: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 14,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  avatarPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFB703',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
  },
  profileInfo: {
    flex: 1,
    marginLeft: 14,
  },
  userName: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  userEmail: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  userPhone: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  deliveryPinPill: {
    marginTop: 6,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  deliveryPinText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400E',
    letterSpacing: 0.4,
  },
  editBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  addPetBtn: {
    backgroundColor: colors.primaryDark,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 4,
  },
  addPetBtnText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
  },
  petsList: {
    gap: 10,
  },
  petCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  petAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  petAvatarPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFF8E7',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  petName: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  petSub: {
    fontSize: 10,
    color: colors.textSecondary,
  },
  badgeShield: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 3,
  },
  badgeShieldText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#15803D',
  },
  orderTile: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  orderLeft: {
    flex: 1,
  },
  orderId: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  orderDate: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  orderStatusText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.accent,
    marginTop: 2,
  },
  menuCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 14,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    gap: 12,
  },
  menuText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  logoutBtn: {
    backgroundColor: '#FEE2E2',
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  logoutBtnText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.textPrimary,
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 4,
    marginTop: 8,
  },
  input: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 10,
    padding: 10,
    fontSize: 13,
    color: colors.textPrimary,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  typeBtn: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  typeBtnActive: {
    backgroundColor: colors.primaryDark,
  },
  typeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  typeTextActive: {
    color: '#FFF',
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  modalCancel: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  modalSave: {
    flex: 2,
    backgroundColor: colors.primaryDark,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalSaveText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFF',
  },
  savedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  savedPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#15803D',
  },
  editModalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  editModalIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  closeModalBtn: {
    padding: 6,
  },
  avatarImg: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFF',
  },
  centerModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  centerModalContent: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 20,
    maxHeight: '85%',
    width: '100%',
  },
  legalPointCard: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  legalPointTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  legalPointDesc: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  emptyOrdersBox: {
    alignItems: 'center',
    paddingVertical: 16,
    gap: 10,
  },
  emptyOrdersText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  orderNowBtn: {
    backgroundColor: colors.primaryDark,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  orderNowBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
  },
});

