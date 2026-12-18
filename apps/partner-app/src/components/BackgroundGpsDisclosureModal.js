import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';

export default function BackgroundGpsDisclosureModal({
  visible,
  onAllow,
  onCancel,
  requesting = false,
}) {
  return (
    <Modal visible={Boolean(visible)} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name="navigate-circle" size={34} color="#059669" />
          </View>

          <Text style={styles.title}>Allow Background GPS Tracking</Text>

          <Text style={styles.disclosureText}>
            Paws Near Partner collects location data to enable live customer order tracking and real-time route updates even when the app is closed or not in use while you are delivering an order or navigating in Google Maps.
          </Text>

          <View style={styles.bulletBox}>
            <View style={styles.bulletRow}>
              <Ionicons name="radio-button-on" size={14} color="#059669" />
              <Text style={styles.bulletText}>
                Shares continuous live GPS coordinates with the customer&apos;s Live Order Tracker.
              </Text>
            </View>
            <View style={styles.bulletRow}>
              <Ionicons name="map-outline" size={14} color="#059669" />
              <Text style={styles.bulletText}>
                Keeps live tracking running smoothly even when the app is minimized or closed during an active delivery.
              </Text>
            </View>
            <View style={styles.bulletRow}>
              <Ionicons name="shield-checkmark-outline" size={14} color="#059669" />
              <Text style={styles.bulletText}>
                Select &ldquo;Allow all the time&rdquo; on the next screen. Tracking automatically stops when your trip is finished.
              </Text>
            </View>
          </View>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.denyBtn} onPress={onCancel} disabled={requesting}>
              <Text style={styles.denyText}>Not Now</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.allowBtn, requesting && { opacity: 0.7 }]}
              onPress={onAllow}
              disabled={requesting}
            >
              <Ionicons name="location" size={16} color="#FFFFFF" />
              <Text style={styles.allowText}>
                {requesting ? 'Opening...' : 'Allow GPS'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 10,
  },
  disclosureText: {
    fontSize: 13,
    lineHeight: 19,
    color: '#1E293B',
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 14,
  },
  bulletBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 9,
    marginBottom: 16,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: '#475569',
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  denyBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  denyText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#64748B',
  },
  allowBtn: {
    flex: 1.4,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.delivery || '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  allowText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#FFFFFF',
  },
});
