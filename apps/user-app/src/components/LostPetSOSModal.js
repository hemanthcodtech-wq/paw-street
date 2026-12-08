import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  TextInput,
  Alert,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const PET_TYPES = ['Dog', 'Cat', 'Bird', 'Rabbit', 'Other'];

export default function LostPetSOSModal({ visible, onClose, selectedLocation }) {
  const insets = useSafeAreaInsets();
  const { user, token } = useAuth();

  const [mode, setMode] = useState('browse'); // 'browse' | 'report'
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(false);

  // User GPS coords
  const [userCoords, setUserCoords] = useState({
    lat: selectedLocation?.lat || null,
    lng: selectedLocation?.lng || null,
  });

  // Report Form State
  const [petImage, setPetImage] = useState('');
  const [petType, setPetType] = useState('Dog');
  const [breed, setBreed] = useState('');
  const [rewardPrice, setRewardPrice] = useState('');
  const [lastSeenAddress, setLastSeenAddress] = useState('');
  const [lostCoords, setLostCoords] = useState({ lat: null, lng: null });
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [description, setDescription] = useState('');
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const showBreedField = petType === 'Dog' || petType === 'Cat';

  const fetchNearbyAlerts = useCallback(async (latOverride, lngOverride) => {
    setLoading(true);
    try {
      let lat = latOverride ?? userCoords.lat ?? selectedLocation?.lat;
      let lng = lngOverride ?? userCoords.lng ?? selectedLocation?.lng;

      if (!lat || !lng) {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.granted) {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          lat = pos.coords.latitude;
          lng = pos.coords.longitude;
          setUserCoords({ lat, lng });
          // Sync user's latest lat/lng to backend for 10 km push targeting
          if (token) {
            fetch(`${API_URL}/auth/profile`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({ lat, lng }),
            }).catch(() => {});
          }
        }
      }

      const qs = lat && lng ? `?lat=${lat}&lng=${lng}&radius=10` : '?radius=10';
      const res = await fetch(`${API_URL}/lost-pets/nearby${qs}`);
      const data = await res.json();
      if (data?.success && Array.isArray(data.alerts)) {
        setAlerts(data.alerts);
      } else {
        setAlerts([]);
      }
    } catch (_) {
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }, [userCoords.lat, userCoords.lng, selectedLocation?.lat, selectedLocation?.lng, token]);

  useEffect(() => {
    if (visible) {
      fetchNearbyAlerts();
    }
  }, [visible, fetchNearbyAlerts]);

  const handlePickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload your pet photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.6,
      base64: true,
    });
    if (!result.canceled && result.assets?.[0]?.base64) {
      setPetImage(`data:image/jpeg;base64,${result.assets[0].base64}`);
    }
  };

  const handleLocateMe = async () => {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Location Required', 'Please enable GPS permission to auto-fill your current location.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = pos.coords;
      setLostCoords({ lat: latitude, lng: longitude });
      setUserCoords({ lat: latitude, lng: longitude });

      let formatted = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      try {
        const geo = await Location.reverseGeocodeAsync({ latitude, longitude });
        if (geo && geo[0]) {
          const g = geo[0];
          const parts = [g.name, g.street, g.district || g.subregion, g.city, g.region, g.postalCode].filter(Boolean);
          if (parts.length > 0) formatted = parts.join(', ');
        }
      } catch (_) {}
      setLastSeenAddress(formatted);
    } catch (err) {
      Alert.alert('Location Error', err.message || 'Could not fetch current GPS location.');
    } finally {
      setLocating(false);
    }
  };

  const handleReportSubmit = async () => {
    if (submitting) return;
    if (!lastSeenAddress.trim()) {
      Alert.alert('Location Required', 'Please tap "Locate Me" or enter the last seen location.');
      return;
    }
    if (!contactPhone.trim()) {
      Alert.alert('Contact Required', 'Please enter a phone number so finders can call you.');
      return;
    }

    setSubmitting(true);
    try {
      const lat = lostCoords.lat || userCoords.lat || selectedLocation?.lat || 17.4156;
      const lng = lostCoords.lng || userCoords.lng || selectedLocation?.lng || 78.4350;

      const res = await fetch(`${API_URL}/lost-pets/report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          petName: showBreedField && breed.trim() ? `${breed.trim()} (${petType})` : `Lost ${petType}`,
          petType,
          breed: showBreedField ? breed.trim() : '',
          rewardAmount: Number(rewardPrice) || 0,
          lastSeenAddress: lastSeenAddress.trim(),
          lat,
          lng,
          contactName: user?.name || 'Pet Parent',
          contactPhone: contactPhone.trim(),
          specialMarksOrNotes: description.trim(),
          photos: petImage ? [petImage] : [],
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        Alert.alert('Error', data?.message || 'Could not post Lost Pet Alert.');
        return;
      }

      // Reset form and switch to Lost Near You
      setPetImage('');
      setBreed('');
      setRewardPrice('');
      setLastSeenAddress('');
      setDescription('');
      setMode('browse');
      await fetchNearbyAlerts(lat, lng);

      Alert.alert(
        '🚨 Lost Pet Alert Sent!',
        'Alert posted! Nearby users within 10 km are being notified immediately.'
      );
    } catch (err) {
      Alert.alert('Network Error', err.message || 'Could not submit alert.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.modalBox, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <View style={styles.sosIconCircle}>
                <Ionicons name="warning" size={20} color="#FFF" />
              </View>
              <View>
                <Text style={styles.modalTitle}>🚨 Lost Pet Alert</Text>
                <Text style={styles.modalSubtitle}>Live 10 km radius community alerts</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Tabs */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tabBtn, mode === 'browse' && styles.tabBtnActive]}
              onPress={() => setMode('browse')}
            >
              <Text style={[styles.tabBtnText, mode === 'browse' && styles.tabBtnTextActive]}>
                Lost Near You ({alerts.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, mode === 'report' && styles.tabBtnActiveAlert]}
              onPress={() => setMode('report')}
            >
              <Text style={[styles.tabBtnText, mode === 'report' && styles.tabBtnTextAlertActive]}>
                + Report Lost Pet
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
            {mode === 'browse' ? (
              <>
                <View style={styles.infoBanner}>
                  <Ionicons name="radio" size={16} color="#DC2626" />
                  <Text style={styles.infoBannerText}>
                    Showing live lost pet alerts strictly within <Text style={{ fontWeight: '800' }}>10 km</Text> of your current location.
                  </Text>
                </View>

                {loading ? (
                  <ActivityIndicator size="large" color="#F59E0B" style={{ marginTop: 32 }} />
                ) : alerts.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Ionicons name="paw-outline" size={40} color="#94A3B8" />
                    <Text style={styles.emptyTitle}>No Lost Pets Within 10 km</Text>
                    <Text style={styles.emptySub}>
                      All pets near your area are safe! Tap "+ Report Lost Pet" if you need to broadcast an alert.
                    </Text>
                  </View>
                ) : (
                  alerts.map((pet) => {
                    const photo = pet.photos?.[0];
                    return (
                      <View key={pet._id || pet.id} style={styles.petCard}>
                        {photo ? (
                          <Image source={{ uri: photo }} style={styles.petImg} />
                        ) : (
                          <View style={[styles.petImg, styles.petImgFallback]}>
                            <Ionicons name="paw" size={32} color="#CBD5E1" />
                          </View>
                        )}
                        <View style={styles.petDetails}>
                          <View style={styles.petHeaderRow}>
                            <Text style={styles.petTitle} numberOfLines={1}>
                              {pet.petType}{pet.breed ? ` • ${pet.breed}` : ''}
                            </Text>
                            {pet.rewardAmount > 0 && (
                              <View style={styles.rewardBadge}>
                                <Text style={styles.rewardText}>₹{pet.rewardAmount} Reward</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.distanceText}>
                            📍 {pet.distanceText || 'Within 10 km'}
                          </Text>
                          <Text style={styles.locationText}>{pet.lastSeenAddress}</Text>
                          {!!pet.specialMarksOrNotes && (
                            <Text style={styles.notesText}>{pet.specialMarksOrNotes}</Text>
                          )}
                          {!!pet.contactPhone && (
                            <TouchableOpacity
                              style={styles.callBtn}
                              onPress={() => Linking.openURL(`tel:${pet.contactPhone}`)}
                            >
                              <Ionicons name="call" size={14} color="#FFFFFF" />
                              <Text style={styles.callBtnText}>Call Parent ({pet.contactPhone})</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    );
                  })
                )}
              </>
            ) : (
              <View style={styles.formBox}>
                <Text style={styles.label}>Pet Photo</Text>
                <TouchableOpacity style={styles.uploadBox} onPress={handlePickImage}>
                  {petImage ? (
                    <Image source={{ uri: petImage }} style={styles.previewImg} />
                  ) : (
                    <View style={styles.uploadEmpty}>
                      <Ionicons name="camera-outline" size={28} color="#D97706" />
                      <Text style={styles.uploadText}>Tap to upload Pet Image</Text>
                    </View>
                  )}
                </TouchableOpacity>

                <Text style={styles.label}>Pet Type *</Text>
                <View style={styles.typeRow}>
                  {PET_TYPES.map((t) => {
                    const active = petType === t;
                    return (
                      <TouchableOpacity
                        key={t}
                        style={[styles.typeChip, active && styles.typeChipActive]}
                        onPress={() => {
                          setPetType(t);
                          if (t !== 'Dog' && t !== 'Cat') setBreed('');
                        }}
                      >
                        <Text style={[styles.typeChipText, active && styles.typeChipTextActive]}>{t}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {showBreedField && (
                  <>
                    <Text style={styles.label}>Breed ({petType})</Text>
                    <TextInput
                      style={styles.input}
                      placeholder={petType === 'Dog' ? 'e.g. Golden Retriever, Beagle' : 'e.g. Persian, Indie Cat'}
                      placeholderTextColor="#94A3B8"
                      value={breed}
                      onChangeText={setBreed}
                    />
                  </>
                )}

                <Text style={styles.label}>Reward Price (₹) (Optional)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 2000"
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                  value={rewardPrice}
                  onChangeText={setRewardPrice}
                />

                <View style={styles.locLabelRow}>
                  <Text style={styles.label}>Lost Location *</Text>
                  <TouchableOpacity style={styles.locateBtn} onPress={handleLocateMe} disabled={locating}>
                    {locating ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="locate" size={14} color="#FFFFFF" />
                        <Text style={styles.locateBtnText}>Locate Me</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
                <TextInput
                  style={[styles.input, { minHeight: 54 }]}
                  placeholder="Tap 'Locate Me' to paste current location or enter address"
                  placeholderTextColor="#94A3B8"
                  multiline
                  value={lastSeenAddress}
                  onChangeText={setLastSeenAddress}
                />

                <Text style={styles.label}>Contact Phone *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 9876543210"
                  placeholderTextColor="#94A3B8"
                  keyboardType="phone-pad"
                  value={contactPhone}
                  onChangeText={setContactPhone}
                />

                <Text style={styles.label}>Description</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="Color, collar details, identifying marks, last seen time..."
                  placeholderTextColor="#94A3B8"
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  value={description}
                  onChangeText={setDescription}
                />

                <TouchableOpacity
                  style={styles.submitBtn}
                  onPress={handleReportSubmit}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.submitBtnText}>🚨 Broadcast 10 km Lost Pet Alert</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 26, borderTopRightRadius: 26, maxHeight: '92%', paddingHorizontal: 16, paddingTop: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sosIconCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center' },
  modalTitle: { fontSize: 17, fontWeight: '900', color: '#0F172A' },
  modalSubtitle: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  closeBtn: { padding: 6, backgroundColor: '#F1F5F9', borderRadius: 12 },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: '#F1F5F9', alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#0F172A' },
  tabBtnActiveAlert: { backgroundColor: '#DC2626' },
  tabBtnText: { fontSize: 12.5, fontWeight: '800', color: '#475569' },
  tabBtnTextActive: { color: '#FFFFFF' },
  tabBtnTextAlertActive: { color: '#FFFFFF' },
  scroll: { maxHeight: '78%' },
  infoBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 12, padding: 10, marginBottom: 12 },
  infoBannerText: { flex: 1, fontSize: 12, color: '#991B1B', lineHeight: 17 },
  emptyBox: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 16 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginTop: 10 },
  emptySub: { fontSize: 12.5, color: '#64748B', textAlign: 'center', marginTop: 4 },
  petCard: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden', marginBottom: 14 },
  petImg: { width: '100%', height: 170, resizeMode: 'cover' },
  petImgFallback: { backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' },
  petDetails: { padding: 13 },
  petHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  petTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A', flex: 1 },
  rewardBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  rewardText: { fontSize: 11, fontWeight: '800', color: '#B45309' },
  distanceText: { fontSize: 12, fontWeight: '800', color: '#DC2626', marginTop: 4 },
  locationText: { fontSize: 12.5, color: '#334155', marginTop: 3, fontWeight: '600' },
  notesText: { fontSize: 12, color: '#64748B', marginTop: 5, lineHeight: 17 },
  callBtn: { marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#059669', borderRadius: 10, paddingVertical: 10 },
  callBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  formBox: { paddingTop: 4 },
  label: { fontSize: 12.5, fontWeight: '800', color: '#334155', marginBottom: 6, marginTop: 10 },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 13.5, color: '#0F172A' },
  textArea: { minHeight: 84 },
  uploadBox: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#FCD34D', backgroundColor: '#FFFBEB', borderRadius: 14, height: 130, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  uploadEmpty: { alignItems: 'center', gap: 6 },
  uploadText: { fontSize: 13, fontWeight: '700', color: '#B45309' },
  previewImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0' },
  typeChipActive: { backgroundColor: '#FFFBEB', borderColor: '#F59E0B' },
  typeChipText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
  typeChipTextActive: { color: '#B45309', fontWeight: '800' },
  locLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 6 },
  locateBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F59E0B', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  locateBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  submitBtn: { marginTop: 18, backgroundColor: '#DC2626', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
});
