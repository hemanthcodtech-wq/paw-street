import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  KeyboardAvoidingView
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { colors } from '../theme/colors';
import { useAuth } from '../context/AuthContext';
import {
  HYDERABAD_HUBS,
  geocodeAddress,
  reverseGeocodeCoords
} from '../services/geocoding';

export default function LocationPinModal({ visible, onClose }) {
  const insets = useSafeAreaInsets();
  const { selectedLocation, updateLocation } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [detecting, setDetecting] = useState(false);
  const [searching, setSearching] = useState(false);
  const [currentDraft, setCurrentDraft] = useState(selectedLocation);
  const [mapsLinkInput, setMapsLinkInput] = useState('');

  useEffect(() => {
    if (visible) {
      setCurrentDraft(selectedLocation);
      const existingUrl =
        selectedLocation?.mapsUrl ||
        (selectedLocation?.lat != null && selectedLocation?.lng != null
          ? `https://www.google.com/maps?q=${selectedLocation.lat},${selectedLocation.lng}`
          : '');
      setMapsLinkInput(existingUrl);
    }
  }, [visible, selectedLocation]);

  const handleUseGPS = async () => {
    setDetecting(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Needed', 'Please allow location permission to detect your current address.');
        setDetecting(false);
        return;
      }

      let pos = await Location.getLastKnownPositionAsync({
        maxAge: 120000,
        requiredAccuracy: 500,
      });
      if (!pos) {
        pos = await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('GPS timeout')), 3500)),
        ]).catch(() => Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Lowest }));
      }
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      const geo = await reverseGeocodeCoords(lat, lng);
      const generatedUrl = `https://www.google.com/maps?q=${lat},${lng}`;
      const newLoc = {
        label: 'Current Location',
        area: geo.area || 'Current Location',
        city: geo.city || 'Hyderabad',
        pincode: geo.pincode || '500034',
        lat,
        lng,
        mapsUrl: generatedUrl,
        formattedAddress: geo.formattedAddress || `${geo.area}, ${geo.city}`
      };
      setCurrentDraft(newLoc);
      setMapsLinkInput(generatedUrl);
      setDetecting(false);
    } catch (err) {
      setDetecting(false);
      Alert.alert('GPS Notice', 'Unable to detect device GPS. Please search your area or paste a Google Maps link.');
    }
  };

  const handleSearchLocation = async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const geo = await geocodeAddress(searchQuery.trim());
      if (geo) {
        const newLoc = {
          label: 'Pinned Area',
          area: geo.area || searchQuery.trim(),
          city: geo.city || 'Hyderabad',
          pincode: geo.pincode || '500034',
          lat: geo.lat,
          lng: geo.lng,
          formattedAddress: geo.formattedAddress || `${geo.area}, ${geo.city}`
        };
        setCurrentDraft(newLoc);
      } else {
        Alert.alert('Area Not Found', 'Could not locate that address. Please select a popular hub below.');
      }
    } catch (e) {
      Alert.alert('Search Error', e.message);
    } finally {
      setSearching(false);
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

    setSearching(true);
    try {
      let coords = extractCoordsFromMapsLink(trimmedLink);
      if (!coords) {
        const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
        const res = await fetch(`${baseUrl}/auth/resolve-maps-link`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: trimmedLink })
        });
        const data = await res.json();
        if (data && data.success && data.lat && data.lng) {
          coords = { lat: data.lat, lng: data.lng };
        }
      }

      if (!coords) {
        setSearching(false);
        Alert.alert('Invalid Link', 'Could not extract coordinates from this Google Maps link. Please try copying the link again.');
        return;
      }

      const geo = await reverseGeocodeCoords(coords.lat, coords.lng);
      const resolvedUrl = `https://www.google.com/maps?q=${coords.lat},${coords.lng}`;
      const newLoc = {
        label: 'Pinned Location',
        area: geo.area || 'Selected Location',
        city: geo.city || 'Hyderabad',
        pincode: geo.pincode || '500034',
        lat: coords.lat,
        lng: coords.lng,
        mapsUrl: resolvedUrl,
        formattedAddress: geo.formattedAddress || `${geo.area}, ${geo.city}`
      };
      setCurrentDraft(newLoc);
      setSearching(false);
      setMapsLinkInput(resolvedUrl);
      Alert.alert('Location Extracted! 🔗', `From Google Maps:\n${geo.formattedAddress || geo.area}\n(${coords.lat}, ${coords.lng})`);
    } catch (e) {
      setSearching(false);
      Alert.alert('Reverse Geocoding Error', e.message || 'Could not get address details for these coordinates.');
    }
  };

  const handleSelectHub = (hub) => {
    const newLoc = {
      label: 'Delivery Hub',
      area: hub.area,
      city: hub.city,
      pincode: hub.pincode,
      lat: hub.lat,
      lng: hub.lng
    };
    setCurrentDraft(newLoc);
  };

  const handleConfirm = async () => {
    if (mapsLinkInput.trim()) {
      const coords = extractCoordsFromMapsLink(mapsLinkInput.trim());
      const matchesDraft =
        coords &&
        currentDraft?.lat != null &&
        Math.abs(coords.lat - currentDraft.lat) < 0.0001 &&
        Math.abs(coords.lng - currentDraft.lng) < 0.0001;
      if (!matchesDraft) {
        await handlePasteMapsLink();
        return;
      }
    }
    if (!currentDraft?.lat && (!currentDraft?.area || currentDraft.area === 'Select Location')) {
      Alert.alert('Select Location', 'Please tap Use Current Device Location or paste a Google Maps link first.');
      return;
    }
    updateLocation(currentDraft);
    if (onClose) onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={handleConfirm}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <View style={[styles.modalBox, { paddingBottom: 20 }]}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerTitleWrap}>
              <View style={styles.pinIconCircle}>
                <Ionicons name="location" size={20} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalHeading}>Pin Delivery Location</Text>
                <Text style={styles.modalSubheading}>
                  Pin your exact delivery address using GPS or a Google Maps link
                </Text>
              </View>
            </View>
          </View>

          <ScrollView style={styles.scrollContent} contentContainerStyle={{ paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
            {/* GPS 1-Tap Auto Detect */}
            <TouchableOpacity
              style={styles.gpsButton}
              onPress={handleUseGPS}
              disabled={detecting}
              activeOpacity={0.85}
            >
              {detecting ? (
                <ActivityIndicator color="#0F172A" size="small" />
              ) : (
                <Ionicons name="navigate" size={18} color="#0F172A" />
              )}
              <View style={styles.gpsTextWrap}>
                <Text style={styles.gpsButtonTitle}>
                  {detecting ? 'Detecting Your GPS Location...' : 'Use Current Device Location'}
                </Text>
                <Text style={styles.gpsButtonSub}>Fastest • Auto-detects street & 15-min stores</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#0F172A" />
            </TouchableOpacity>

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>OR PASTE GOOGLE MAPS LINK</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Google Maps Link Paste Section */}
            <Text style={styles.mapsLinkLabel}>Or Paste Google Maps Link 🔗</Text>
            <View style={styles.mapsLinkContainer}>
              <TextInput
                style={styles.mapsLinkInput}
                placeholder="https://maps.app.goo.gl/xyz or https://goo.gl/maps/abc"
                placeholderTextColor="#94A3B8"
                value={mapsLinkInput}
                onChangeText={setMapsLinkInput}
                autoCapitalize="none"
                multiline
              />
              <TouchableOpacity
                style={styles.mapsLinkBtn}
                onPress={handlePasteMapsLink}
                disabled={searching || !mapsLinkInput.trim()}
              >
                <Ionicons name="link" size={16} color="#FFF" />
                <Text style={styles.mapsLinkBtnText}>Pin</Text>
              </TouchableOpacity>
            </View>

            {/* Currently Pinned Location Card */}
            <View style={styles.currentPinCard}>
              <View style={styles.pinCardHeader}>
                <Ionicons name="pin" size={16} color="#FB8500" />
                <Text style={styles.pinCardLabel}>SELECTED LOCATION PIN</Text>
              </View>
              {currentDraft?.formattedAddress ? (
                <Text style={styles.pinCardAddress}>
                  {currentDraft.formattedAddress}
                </Text>
              ) : currentDraft?.lat ? (
                <>
                  <Text style={styles.pinCardArea}>
                    {currentDraft.area}
                  </Text>
                  <Text style={styles.pinCardCity}>
                    {currentDraft.city}{currentDraft.pincode ? ` - ${currentDraft.pincode}` : ''}
                  </Text>
                </>
              ) : (
                <Text style={styles.pinCardCity}>
                  No location pinned yet. Use GPS or paste a Google Maps link above.
                </Text>
              )}
              {currentDraft?.lat && currentDraft?.lng ? (
                <Text style={styles.pinCardCoords}>
                  📍 Lat: {currentDraft.lat} | Lng: {currentDraft.lng}
                </Text>
              ) : null}
            </View>
          </ScrollView>

          {/* Confirm Button */}
          <TouchableOpacity
            style={styles.confirmBtn}
            onPress={handleConfirm}
            activeOpacity={0.85}
          >
            <Text style={styles.confirmBtnText} numberOfLines={1}>Confirm Location</Text>
            <Ionicons name="arrow-forward" size={18} color="#0F172A" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  modalBox: {
    backgroundColor: '#FAF7F2',
    borderRadius: 24,
    maxHeight: '85%',
    width: '100%',
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 20,
  },
  headerRow: {
    marginBottom: 16,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pinIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFB703',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeading: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  modalSubheading: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  scrollContent: {
    maxHeight: 420,
  },
  gpsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFB703',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 12,
    shadowColor: '#FFB703',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 3,
  },
  gpsTextWrap: {
    flex: 1,
  },
  gpsButtonTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  gpsButtonSub: {
    fontSize: 11,
    color: '#334155',
    marginTop: 1,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 14,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  dividerText: {
    marginHorizontal: 10,
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
  },
  searchBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#D97706',
    paddingHorizontal: 6,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  hubsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  hubChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  hubChipSelected: {
    backgroundColor: '#FFB703',
    borderColor: '#F59E0B',
  },
  hubChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  hubChipTextSelected: {
    fontWeight: '800',
    color: '#0F172A',
  },
  currentPinCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    marginBottom: 12,
  },
  pinCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  pinCardLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#D97706',
    letterSpacing: 0.5,
  },
  pinCardArea: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
  },
  pinCardCity: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  pinCardCoords: {
    fontSize: 11,
    color: '#059669',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontWeight: '700',
    marginTop: 4,
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFB703',
    borderRadius: 16,
    paddingVertical: 14,
    gap: 8,
    marginTop: 10,
    shadowColor: '#FFB703',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 3,
  },
  confirmBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
  },
  mapsLinkLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    marginBottom: 6,
    marginTop: 4,
  },
  mapsLinkContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  mapsLinkInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 11,
    color: '#0F172A',
    borderWidth: 1.5,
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
  pinCardAddress: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 20,
    marginTop: 2,
  },
});

