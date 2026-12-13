import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SafeScreen from '../../components/SafeScreen';

const API_URL = 'https://pawsnear.com/api';
const CATEGORIES = ['Baths', 'Trims', 'Add-Ons', 'Grooming Packages', 'Body Oiling'];

export default function VendorPetVanScreen({ navigation }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const getToken = async () => {
    for (const k of ['partnerToken', 'paw_partner_token', 'paw_vendor_token', 'token']) {
      const t = await AsyncStorage.getItem(k);
      if (t) return t;
    }
    return null;
  };

  useEffect(() => {
    (async () => {
      try {
        const token = await getToken();
        const res = await fetch(`${API_URL}/van-services/vendor/my-services`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await res.json();
        if (data?.success) {
          const savedMap = new Map(
            (data.vendorServices || []).map((v) => [v.subServiceId || v.name, v])
          );
          const merged = (data.masterSubServices || []).map((m) => {
            const existing = savedMap.get(m._id) || savedMap.get(m.name);
            return {
              subServiceId: m._id,
              name: m.name,
              category: m.category || 'Baths',
              description: m.description || '',
              pricingType: m.pricingType || 'breed_tiers',
              enabled: existing ? existing.enabled !== false : false,
              prices: {
                small: existing && Number(existing?.prices?.small) > 0 ? String(existing.prices.small) : '',
                medium: existing && Number(existing?.prices?.medium) > 0 ? String(existing.prices.medium) : '',
                large: existing && Number(existing?.prices?.large) > 0 ? String(existing.prices.large) : '',
                extraLarge: existing && Number(existing?.prices?.extraLarge) > 0 ? String(existing.prices.extraLarge) : '',
                flat: existing && Number(existing?.prices?.flat) > 0 ? String(existing.prices.flat) : '',
              },
            };
          });
          setRows(merged);
        }
      } catch (_) {}
      setLoading(false);
    })();
  }, []);

  const toggleRow = (idx) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, enabled: !r.enabled } : r)));
  };

  const updatePrice = (idx, key, val) => {
    setRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, prices: { ...r.prices, [key]: val } } : r))
    );
  };

  const handleSave = async () => {
    const activeRows = rows.filter((r) => r.enabled);
    for (const r of activeRows) {
      if (r.pricingType === 'flat') {
        if (!(Number(r.prices.flat) > 0)) {
          Alert.alert('Enter Price', `Please manually enter your price for "${r.name}".`);
          return;
        }
      } else {
        const hasAnyTier = ['small', 'medium', 'large', 'extraLarge'].some(
          (k) => Number(r.prices[k]) > 0
        );
        if (!hasAnyTier) {
          Alert.alert('Enter Prices', `Please manually enter prices for "${r.name}".`);
          return;
        }
      }
    }

    setSaving(true);
    try {
      const token = await getToken();
      const enabledOnly = activeRows
        .map((r) => ({
          ...r,
          prices: {
            small: Number(r.prices.small) || 0,
            medium: Number(r.prices.medium) || 0,
            large: Number(r.prices.large) || 0,
            extraLarge: Number(r.prices.extraLarge) || 0,
            flat: Number(r.prices.flat) || 0,
          },
        }));
      const res = await fetch(`${API_URL}/van-services/vendor/my-services`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ services: enabledOnly }),
      });
      const data = await res.json();
      if (data?.success) {
        Alert.alert('Saved', `${enabledOnly.length} Mobile Pet Van sub-services saved!`);
      } else {
        Alert.alert('Error', data?.message || 'Could not save');
      }
    } catch (e) {
      Alert.alert('Error', e.message || 'Network error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeScreen style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Mobile Pet Van Services</Text>
        <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.saveBtnText}>Save</Text>
          )}
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#F59E0B" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.hint}>
            Enable only the sub-services you provide and enter your own prices.
          </Text>

          {CATEGORIES.map((cat) => {
            const items = rows
              .map((r, index) => ({ ...r, _index: index }))
              .filter((r) => r.category === cat);
            if (items.length === 0) return null;
            return (
              <View key={cat} style={styles.group}>
                <Text style={styles.groupTitle}>{cat}</Text>
                {items.map((item) => (
                  <View
                    key={item.subServiceId}
                    style={[styles.card, item.enabled && styles.cardActive]}
                  >
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={styles.serviceName}>{item.name}</Text>
                        {!!item.description && (
                          <Text style={styles.serviceDesc}>{item.description}</Text>
                        )}
                      </View>
                      <Switch
                        value={item.enabled}
                        onValueChange={() => toggleRow(item._index)}
                        trackColor={{ false: '#E5E7EB', true: '#FCD34D' }}
                        thumbColor={item.enabled ? '#D97706' : '#9CA3AF'}
                      />
                    </View>

                    {item.enabled && (
                      <View style={styles.priceBox}>
                        {item.pricingType === 'flat' ? (
                          <View>
                            <Text style={styles.priceLabel}>Your Price (₹)</Text>
                            <TextInput
                              style={styles.input}
                              keyboardType="numeric"
                              placeholder="Enter ₹"
                              placeholderTextColor="#9CA3AF"
                              value={item.prices.flat}
                              onChangeText={(v) => updatePrice(item._index, 'flat', v)}
                            />
                          </View>
                        ) : (
                          <View style={styles.priceGrid}>
                            {[
                              { k: 'small', l: 'Small (₹)' },
                              { k: 'medium', l: 'Medium (₹)' },
                              { k: 'large', l: 'Large (₹)' },
                              { k: 'extraLarge', l: 'Extra Large (₹)' },
                            ].map((t) => (
                              <View key={t.k} style={styles.priceCell}>
                                <Text style={styles.priceLabel}>{t.l}</Text>
                                <TextInput
                                  style={styles.input}
                                  keyboardType="numeric"
                                  placeholder="Enter ₹"
                                  placeholderTextColor="#9CA3AF"
                                  value={item.prices[t.k]}
                                  onChangeText={(v) => updatePrice(item._index, t.k, v)}
                                />
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    )}
                  </View>
                ))}
              </View>
            );
          })}
        </ScrollView>
      )}
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800', color: '#111827' },
  saveBtn: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  body: { padding: 16, paddingBottom: 44 },
  hint: { fontSize: 12.5, color: '#6B7280', marginBottom: 14, fontWeight: '600' },
  group: { marginBottom: 18 },
  groupTitle: { fontSize: 15, fontWeight: '900', color: '#111827', marginBottom: 10 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 13,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  cardActive: { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  serviceName: { fontSize: 14, fontWeight: '800', color: '#111827' },
  serviceDesc: { fontSize: 11.5, color: '#6B7280', marginTop: 2 },
  priceBox: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#FDE68A' },
  priceGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  priceCell: { width: '48%', marginBottom: 8 },
  priceLabel: { fontSize: 11, fontWeight: '700', color: '#4B5563', marginBottom: 4 },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
});
