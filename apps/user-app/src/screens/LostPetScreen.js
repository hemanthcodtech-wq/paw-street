import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  TextInput,
  Alert,
  ActivityIndicator,
  Linking,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';
import SafeScreen from '../components/SafeScreen';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
const PET_TYPES = ['Dog', 'Cat', 'Bird', 'Rabbit', 'Other'];

export default function LostPetScreen({ navigation }) {
  const { user, token, selectedLocation } = useAuth();

  const [mode, setMode] = useState('browse');
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userCoords, setUserCoords] = useState({
    lat: selectedLocation?.lat || null,
    lng: selectedLocation?.lng || null,
  });

  const [petImage, setPetImage] = useState('');
  const [petType, setPetType] = useState('Dog');
  const [breed, setBreed] = useState('');
  const [rewardPrice, setRewardPrice] = useState('');
  const [lastSeenAddress, setLastSeenAddress] = useState('');
  const [mapsLink, setMapsLink] = useState('');
  const [pinningLink, setPinningLink] = useState(false);
  const [lostCoords, setLostCoords] = useState({ lat: null, lng: null });
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [description, setDescription] = useState('');
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [myAlertIds, setMyAlertIds] = useState([]);

  useEffect(() => {
    AsyncStorage.getItem('paw_my_lost_pet_ids')
      .then((v) => {
        if (v) setMyAlertIds(JSON.parse(v));
      })
      .catch(() => {});
  }, []);

  const handlePinMapsLink = async () => {
    const trimmed = mapsLink.trim();
    if (!trimmed) return;
    setPinningLink(true);
    try {
      const res = await fetch(`${API_URL}/auth/resolve-maps-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await res.json();
      if (!data?.success || !data.lat || !data.lng) {
        Alert.alert('Invalid Link', data?.message || 'Could not extract location from this Google Maps link.');
        return;
      }
      setLostCoords({ lat: Number(data.lat), lng: Number(data.lng) });
      setUserCoords({ lat: Number(data.lat), lng: Number(data.lng) });
      if (data.formattedAddress) {
        setLastSeenAddress(data.formattedAddress);
      } else {
        try {
          const geo = await Location.reverseGeocodeAsync({ latitude: Number(data.lat), longitude: Number(data.lng) });
          if (geo?.[0]) {
            const g = geo[0];
            const parts = [g.name, g.street, g.district || g.subregion, g.city, g.region, g.postalCode].filter(Boolean);
            setLastSeenAddress(parts.length > 0 ? parts.join(', ') : `${data.lat}, ${data.lng}`);
          }
        } catch (_) {
          setLastSeenAddress(`${data.lat}, ${data.lng}`);
        }
      }
      Alert.alert('Pinned!', 'Location extracted from Google Maps link.');
    } catch (_) {
      Alert.alert('Error', 'Could not resolve Google Maps link.');
    } finally {
      setPinningLink(false);
    }
  };

  const handleMarkFound = (pet) => {
    Alert.alert(
      'Mark Pet as Found?',
      'This will close the alert and remove it for all nearby users.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Pet Found!',
          onPress: async () => {
            try {
              const id = pet._id || pet.id;
              const res = await fetch(`${API_URL}/lost-pets/${id}/reunite`, {
                method: 'PATCH',
                headers: token ? { Authorization: `Bearer ${token}` } : {},
              });
              const data = await res.json();
              if (data?.success) {
                setAlerts((prev) => prev.filter((a) => (a._id || a.id) !== id));
                Alert.alert('🎉 Pet Found!', 'Alert closed and removed for all users.');
              } else {
                Alert.alert('Error', data?.message || 'Could not close alert.');
              }
            } catch (_) {
              Alert.alert('Error', 'Network error while closing alert.');
            }
          },
        },
      ]
    );
  };

  const showBreedField = petType === 'Dog' || petType === 'Cat';

  const fetchNearbyAlerts = useCallback(async (latOverride, lngOverride) => {
    setLoading(true);
    try {
      let lat = latOverride ?? userCoords.lat ?? selectedLocation?.lat;
      let lng = lngOverride ?? userCoords.lng ?? selectedLocation?.lng;

      if (!lat || !lng) {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.granted) {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
          if (pos?.coords) {
            lat = pos.coords.latitude;
            lng = pos.coords.longitude;
            setUserCoords({ lat, lng });
          }
        }
      }

      const qs = lat && lng ? `?lat=${lat}&lng=${lng}&radius=10` : '?radius=10';
      const res = await fetch(`${API_URL}/lost-pets/nearby${qs}`);
      const data = await res.json();
      setAlerts(data?.success && Array.isArray(data.alerts) ? data.alerts : []);
    } catch (_) {
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }, [userCoords.lat, userCoords.lng, selectedLocation?.lat, selectedLocation?.lng]);

  useEffect(() => {
    fetchNearbyAlerts();
  }, [fetchNearbyAlerts]);

  const handlePickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow photo library access.');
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
        Alert.alert('Location Required', 'Please allow GPS access to auto-fill current location.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = pos.coords;
      setLostCoords({ lat: latitude, lng: longitude });
      setUserCoords({ lat: latitude, lng: longitude });
      let formatted = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      try {
        const geo = await Location.reverseGeocodeAsync({ latitude, longitude });
        if (geo?.[0]) {
          const g = geo[0];
          const parts = [g.name, g.street, g.district || g.subregion, g.city, g.region, g.postalCode].filter(Boolean);
          if (parts.length > 0) formatted = parts.join(', ');
        }
      } catch (_) {}
      setLastSeenAddress(formatted);
    } catch (err) {
      Alert.alert('Location Error', err.message || 'Could not detect GPS location.');
    } finally {
      setLocating(false);
    }
  };

  const handleReportSubmit = async () => {
    if (submitting) return;
    if (!lastSeenAddress.trim() || !contactPhone.trim()) {
      Alert.alert('Required', 'Please enter Lost Location and Contact Phone.');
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
        Alert.alert('Error', data?.message || 'Could not submit alert.');
        return;
      }
      const createdId = data?.alert?._id || data?.pet?._id;
      if (createdId) {
        const nextIds = [...new Set([...myAlertIds, String(createdId)])];
        setMyAlertIds(nextIds);
        AsyncStorage.setItem('paw_my_lost_pet_ids', JSON.stringify(nextIds)).catch(() => {});
      }
      setPetImage('');
      setBreed('');
      setRewardPrice('');
      setLastSeenAddress('');
      setMapsLink('');
      setDescription('');
      setMode('browse');
      await fetchNearbyAlerts(lat, lng);
      Alert.alert('🚨 Alert Broadcasted!', 'All nearby users within 10 km have been notified!');
    } catch (err) {
      Alert.alert('Error', err.message || 'Network error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeScreen style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>🚨 Lost Pet Alert</Text>
          <Text style={styles.headerSub}>Live alerts strictly within 10 km radius</Text>
        </View>
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, mode === 'browse' && styles.tabBtnActive]}
          onPress={() => setMode('browse')}
        >
          <Text style={[styles.tabText, mode === 'browse' && { color: '#FFFFFF' }]}>
            Lost Near You ({alerts.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, mode === 'report' && styles.tabBtnAlert]}
          onPress={() => setMode('report')}
        >
          <Text style={[styles.tabText, mode === 'report' && { color: '#FFFFFF' }]}>
            + Report Lost Pet
          </Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'android' ? 80 : 0}
      >
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {mode === 'browse' ? (
          loading ? (
            <ActivityIndicator size="large" color="#DC2626" style={{ marginTop: 40 }} />
          ) : alerts.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="paw-outline" size={44} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No Lost Pets Within 10 km</Text>
              <Text style={styles.emptySub}>
                Any lost pet reported within 10 km of your location will show up here instantly.
              </Text>
            </View>
          ) : (
            alerts.map((pet) => (
              <View key={pet._id || pet.id} style={styles.card}>
                {pet.photos?.[0] ? (
                  <Image source={{ uri: pet.photos[0] }} style={styles.petImg} />
                ) : (
                  <View style={[styles.petImg, styles.petImgEmpty]}>
                    <Ionicons name="paw" size={34} color="#CBD5E1" />
                  </View>
                )}
                <View style={styles.cardBody}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.petTitle}>
                      {pet.petType}{pet.breed ? ` • ${pet.breed}` : ''}
                    </Text>
                    {pet.rewardAmount > 0 && (
                      <View style={styles.rewardBadge}>
                        <Text style={styles.rewardText}>₹{pet.rewardAmount} Reward</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.distText}>📍 {pet.distanceText || 'Within 10 km'}</Text>
                  <Text style={styles.locText}>{pet.lastSeenAddress}</Text>
                  {!!pet.specialMarksOrNotes && <Text style={styles.notesText}>{pet.specialMarksOrNotes}</Text>}
                  {!!pet.contactPhone && (
                    <TouchableOpacity
                      style={styles.callBtn}
                      onPress={() => Linking.openURL(`tel:${pet.contactPhone}`)}
                    >
                      <Ionicons name="call" size={14} color="#FFFFFF" />
                      <Text style={styles.callText}>Call Parent ({pet.contactPhone})</Text>
                    </TouchableOpacity>
                  )}
                  {(myAlertIds.includes(String(pet._id || pet.id)) ||
                    (user?.id && pet.reporter && String(pet.reporter) === String(user.id)) ||
                    (user?.phone && pet.contactPhone && pet.contactPhone.replace(/\D/g, '') === user.phone.replace(/\D/g, ''))) && (
                    <TouchableOpacity
                      style={[styles.callBtn, { backgroundColor: '#0F172A', marginTop: 8 }]}
                      onPress={() => handleMarkFound(pet)}
                    >
                      <Ionicons name="checkmark-circle" size={16} color="#10B981" />
                      <Text style={styles.callText}>✅ Mark as Found (Close Alert)</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))
          )
        ) : (
          <View>
            <Text style={styles.label}>Pet Image</Text>
            <TouchableOpacity style={styles.uploadBox} onPress={handlePickImage}>
              {petImage ? (
                <Image source={{ uri: petImage }} style={styles.previewImg} />
              ) : (
                <View style={{ alignItems: 'center', gap: 6 }}>
                  <Ionicons name="camera-outline" size={28} color="#D97706" />
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#B45309' }}>Tap to upload Pet Photo</Text>
                </View>
              )}
            </TouchableOpacity>

            <Text style={styles.label}>Pet Type *</Text>
            <View style={styles.typeRow}>
              {PET_TYPES.map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.typeChip, petType === t && styles.typeChipActive]}
                  onPress={() => {
                    setPetType(t);
                    if (t !== 'Dog' && t !== 'Cat') setBreed('');
                  }}
                >
                  <Text style={[styles.typeText, petType === t && { color: '#B45309' }]}>{t}</Text>
                </TouchableOpacity>
              ))}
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

            <View style={styles.locHeader}>
              <Text style={styles.label}>Lost Location *</Text>
              <TouchableOpacity style={styles.locateBtn} onPress={handleLocateMe} disabled={locating}>
                {locating ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="locate" size={14} color="#FFFFFF" />
                    <Text style={styles.locateText}>Locate Me</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Paste Google Maps link (short or long)"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                value={mapsLink}
                onChangeText={setMapsLink}
              />
              <TouchableOpacity
                style={[styles.locateBtn, { paddingHorizontal: 14, justifyContent: 'center' }]}
                onPress={handlePinMapsLink}
                disabled={pinningLink}
              >
                {pinningLink ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.locateText}>Pin</Text>
                )}
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.input, { minHeight: 56 }]}
              placeholder="Tap 'Locate Me' or paste Maps link above"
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
              style={[styles.input, { minHeight: 84 }]}
              placeholder="Color, collar details, marks, last seen time..."
              placeholderTextColor="#94A3B8"
              multiline
              textAlignVertical="top"
              value={description}
              onChangeText={setDescription}
            />

            <TouchableOpacity style={styles.submitBtn} onPress={handleReportSubmit} disabled={submitting}>
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>🚨 Broadcast 10 km Lost Pet Alert</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFDF7' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  backBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '900', color: '#0F172A' },
  headerSub: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  tabRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  tabBtn: { flex: 1, paddingVertical: 11, borderRadius: 12, backgroundColor: '#F1F5F9', alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#0F172A' },
  tabBtnAlert: { backgroundColor: '#DC2626' },
  tabText: { fontSize: 13, fontWeight: '800', color: '#475569' },
  body: { padding: 16, paddingBottom: 140 },
  emptyBox: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginTop: 10 },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', marginTop: 4 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden', marginBottom: 14 },
  petImg: { width: '100%', height: 180, resizeMode: 'cover' },
  petImgEmpty: { backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' },
  cardBody: { padding: 14 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  petTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A', flex: 1 },
  rewardBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  rewardText: { fontSize: 11, fontWeight: '800', color: '#B45309' },
  distText: { fontSize: 12, fontWeight: '800', color: '#DC2626', marginTop: 4 },
  locText: { fontSize: 12.5, color: '#334155', marginTop: 3, fontWeight: '600' },
  notesText: { fontSize: 12, color: '#64748B', marginTop: 5, lineHeight: 17 },
  callBtn: { marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#059669', borderRadius: 10, paddingVertical: 10 },
  callText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  label: { fontSize: 12.5, fontWeight: '800', color: '#334155', marginBottom: 6, marginTop: 12 },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 13.5, color: '#0F172A' },
  uploadBox: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#FCD34D', backgroundColor: '#FFFBEB', borderRadius: 14, height: 135, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  previewImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  typeChipActive: { backgroundColor: '#FFFBEB', borderColor: '#F59E0B' },
  typeText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
  locHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, marginBottom: 6 },
  locateBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F59E0B', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  locateText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  submitBtn: { marginTop: 20, backgroundColor: '#DC2626', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  submitText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
});
