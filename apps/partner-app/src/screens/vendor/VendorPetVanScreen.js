import React, { useCallback, useEffect, useState } from 'react';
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
  Modal,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';

const API_URL = 'https://pawsnear.com/api';
const DEFAULT_CATEGORIES = ['Baths', 'Trims', 'Add-Ons', 'Grooming Packages', 'Body Oiling'];

export default function VendorPetVanScreen({ navigation }) {
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [rows, setRows] = useState([]);
  const [customRequests, setCustomRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customModalVisible, setCustomModalVisible] = useState(false);
  const [submittingCustom, setSubmittingCustom] = useState(false);
  const [customForm, setCustomForm] = useState({
    name: '',
    category: 'Baths',
    description: '',
    pricingType: 'breed_tiers',
    small: '',
    medium: '',
    large: '',
    extraLarge: '',
    flat: '',
  });

  const getToken = async () => {
    for (const k of ['partnerToken', 'paw_partner_token', 'paw_vendor_token', 'token']) {
      const t = await AsyncStorage.getItem(k);
      if (t) return t;
    }
    return null;
  };

  const loadMyServices = useCallback(async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/van-services/vendor/my-services`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      if (data?.success) {
        if (Array.isArray(data.categories) && data.categories.length > 0) {
          setCategories(data.categories);
        }
        const savedMap = new Map(
          (data.vendorServices || []).map((v) => [v.subServiceId || v.name, v])
        );
        const masterIds = new Set();
        const merged = (data.masterSubServices || []).map((m) => {
          masterIds.add(String(m._id));
          masterIds.add(String(m.name || '').toLowerCase());
          const existing = savedMap.get(m._id) || savedMap.get(m.name);
          return {
            subServiceId: m._id,
            name: m.name,
            category: m.category || 'Baths',
            description: m.description || '',
            pricingType: m.pricingType || 'breed_tiers',
            isCustom: false,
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

        // Also keep vendor's approved custom services
        (data.vendorServices || []).forEach((v) => {
          const isInMaster =
            masterIds.has(String(v.subServiceId || '')) ||
            masterIds.has(String(v.name || '').toLowerCase());
          if (!isInMaster) {
            const pType =
              v.pricingType ||
              (Number(v?.prices?.flat) > 0 && !Number(v?.prices?.small) && !Number(v?.prices?.medium)
                ? 'flat'
                : 'breed_tiers');
            merged.push({
              subServiceId: v.subServiceId || `custom-${v.name}`,
              name: v.name,
              category: v.category || 'Baths',
              description: v.description || '',
              pricingType: pType,
              isCustom: true,
              enabled: v.enabled !== false,
              prices: {
                small: Number(v?.prices?.small) > 0 ? String(v.prices.small) : '',
                medium: Number(v?.prices?.medium) > 0 ? String(v.prices.medium) : '',
                large: Number(v?.prices?.large) > 0 ? String(v.prices.large) : '',
                extraLarge: Number(v?.prices?.extraLarge) > 0 ? String(v.prices.extraLarge) : '',
                flat: Number(v?.prices?.flat) > 0 ? String(v.prices.flat) : '',
              },
            });
          }
        });

        setRows(merged);
        setCustomRequests(Array.isArray(data.customRequests) ? data.customRequests : []);
      }
    } catch (_) {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadMyServices();
    const unsub = navigation?.addListener?.('focus', loadMyServices);
    return unsub;
  }, [navigation, loadMyServices]);

  const handleSubmitCustomRequest = async () => {
    const cleanName = customForm.name.trim();
    if (!cleanName) {
      Alert.alert('Service Name Required', 'Please enter your custom Mobile Pet Van service name.');
      return;
    }
    const mode = customForm.pricingType;
    const cleanPrices = {
      small: Number(customForm.small) || 0,
      medium: Number(customForm.medium) || 0,
      large: Number(customForm.large) || 0,
      extraLarge: Number(customForm.extraLarge) || 0,
      flat: Number(customForm.flat) || 0,
    };
    const hasPrice =
      mode === 'flat'
        ? cleanPrices.flat > 0
        : cleanPrices.small > 0 || cleanPrices.medium > 0 || cleanPrices.large > 0 || cleanPrices.extraLarge > 0;
    if (!hasPrice) {
      Alert.alert('Enter Price', 'Please enter at least one price (₹) for this custom service.');
      return;
    }

    setSubmittingCustom(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/van-services/vendor/custom-request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: cleanName,
          category: customForm.category,
          description: customForm.description.trim(),
          pricingType: mode,
          prices: cleanPrices,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setCustomRequests(Array.isArray(data.customRequests) ? data.customRequests : []);
        setCustomModalVisible(false);
        setCustomForm({
          name: '',
          category: 'Baths',
          description: '',
          pricingType: 'breed_tiers',
          small: '',
          medium: '',
          large: '',
          extraLarge: '',
          flat: '',
        });
        Alert.alert('Request Sent! ⏳', data.message || 'Waiting for Admin approval.');
      } else {
        Alert.alert('Request Error', data?.message || 'Could not submit custom request.');
      }
    } catch (e) {
      Alert.alert('Error', e.message || 'Network error');
    } finally {
      setSubmittingCustom(false);
    }
  };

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
    <SafeScreen style={styles.container} backgroundColor="#FFFFFF" rawTop edges={['bottom']}>
      <HeaderGradient style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#18242B" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Mobile Pet Van Services</Text>
        <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.saveBtnText}>Save</Text>
          )}
        </TouchableOpacity>
      </HeaderGradient>

      {loading ? (
        <ActivityIndicator size="large" color="#F59E0B" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.body}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadMyServices();
              }}
              tintColor="#F59E0B"
            />
          }
        >
          <View style={styles.topActionCard}>
            <Text style={[styles.hint, { marginBottom: 8 }]}>
              Enable services provided by Admin &amp; set your prices, or request a custom service for Admin approval.
            </Text>
            <TouchableOpacity
              style={styles.addCustomBtn}
              onPress={() => {
                setCustomForm((prev) => ({
                  ...prev,
                  category: categories.includes(prev.category) ? prev.category : (categories[0] || 'Baths'),
                }));
                setCustomModalVisible(true);
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="add-circle" size={17} color="#0F172A" />
              <Text style={styles.addCustomBtnText}>Add Custom Service (Approval Request)</Text>
            </TouchableOpacity>
          </View>

          {customRequests.length > 0 && (
            <View style={styles.group}>
              <Text style={styles.groupTitle}>My Custom Service Requests ({customRequests.length})</Text>
              {customRequests.map((reqItem, rIdx) => {
                const st = String(reqItem.status || 'pending').toLowerCase();
                const badgeStyle =
                  st === 'approved'
                    ? { bg: '#DCFCE7', text: '#15803D', label: 'Approved' }
                    : st === 'rejected'
                    ? { bg: '#FEE2E2', text: '#DC2626', label: 'Declined' }
                    : { bg: '#FEF3C7', text: '#B45309', label: 'Waiting for Admin Approval' };
                return (
                  <View key={reqItem._id || rIdx} style={styles.reqCard}>
                    <View style={styles.reqTopRow}>
                      <Text style={styles.serviceName}>{reqItem.name}</Text>
                      <View style={[styles.reqBadge, { backgroundColor: badgeStyle.bg }]}>
                        <Text style={[styles.reqBadgeText, { color: badgeStyle.text }]}>{badgeStyle.label}</Text>
                      </View>
                    </View>
                    <Text style={styles.reqMeta}>{reqItem.category} • {reqItem.pricingType === 'flat' ? `₹${reqItem.requestedPrices?.flat || 0}` : `S ₹${reqItem.requestedPrices?.small || 0} / M ₹${reqItem.requestedPrices?.medium || 0} / L ₹${reqItem.requestedPrices?.large || 0}`}</Text>
                    {!!reqItem.rejectionReason && (
                      <Text style={{ fontSize: 11.5, color: '#DC2626', marginTop: 4 }}>Reason: {reqItem.rejectionReason}</Text>
                    )}
                  </View>
                );
              })}
            </View>
          )}

          {[...new Set([...categories, ...rows.map((r) => r.category || 'Baths')])].map((cat) => {
            const items = rows
              .map((r, index) => ({ ...r, _index: index }))
              .filter((r) => (r.category || 'Baths') === cat);
            if (items.length === 0) {
              return (
                <View key={cat} style={styles.group}>
                  <Text style={styles.groupTitle}>{cat}</Text>
                  <View style={styles.card}>
                    <Text style={styles.serviceDesc}>
                      No admin sub-services added under "{cat}" yet.
                    </Text>
                    <TouchableOpacity
                      style={[styles.addCustomBtn, { marginTop: 10, paddingVertical: 8 }]}
                      onPress={() => {
                        setCustomForm((prev) => ({ ...prev, category: cat }));
                        setCustomModalVisible(true);
                      }}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="add-circle" size={15} color="#0F172A" />
                      <Text style={[styles.addCustomBtnText, { fontSize: 12 }]}>
                        Request Service in {cat}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            }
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
                        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                          <Text style={styles.serviceName}>{item.name}</Text>
                          {item.isCustom && (
                            <View style={styles.customPill}>
                              <Text style={styles.customPillText}>CUSTOM</Text>
                            </View>
                          )}
                        </View>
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

      {/* Add Custom Service Request Modal */}
      <Modal
        visible={customModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCustomModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Custom Pet Van Service</Text>
              <TouchableOpacity onPress={() => setCustomModalVisible(false)}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 430 }} showsVerticalScrollIndicator={false}>
              <Text style={styles.priceLabel}>Service Name *</Text>
              <TextInput
                style={[styles.input, { marginBottom: 10 }]}
                placeholder="e.g. Aroma Spa & Paw Massage"
                value={customForm.name}
                onChangeText={(v) => setCustomForm((prev) => ({ ...prev, name: v }))}
              />

              <Text style={styles.priceLabel}>Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {[...new Set([...categories, ...rows.map((r) => r.category || 'Baths')])].map((cat) => {
                    const active = customForm.category === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        style={[styles.catChip, active && styles.catChipActive]}
                        onPress={() => setCustomForm((prev) => ({ ...prev, category: cat }))}
                      >
                        <Text style={[styles.catChipText, active && { color: '#FFFFFF' }]}>{cat}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>

              <Text style={styles.priceLabel}>Description</Text>
              <TextInput
                style={[styles.input, { marginBottom: 10, minHeight: 56 }]}
                placeholder="What is included in this service?"
                multiline
                value={customForm.description}
                onChangeText={(v) => setCustomForm((prev) => ({ ...prev, description: v }))}
              />

              <Text style={styles.priceLabel}>Pricing Structure</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                {[
                  { id: 'breed_tiers', label: 'Breed Tiers (S/M/L/XL)' },
                  { id: 'flat', label: 'Single Flat Price' },
                ].map((opt) => {
                  const active = customForm.pricingType === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.catChip, { flex: 1, alignItems: 'center' }, active && styles.catChipActive]}
                      onPress={() => setCustomForm((prev) => ({ ...prev, pricingType: opt.id }))}
                    >
                      <Text style={[styles.catChipText, active && { color: '#FFFFFF' }]}>{opt.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {customForm.pricingType === 'flat' ? (
                <View style={{ marginBottom: 10 }}>
                  <Text style={styles.priceLabel}>Flat Price (₹) *</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    placeholder="Enter ₹"
                    value={customForm.flat}
                    onChangeText={(v) => setCustomForm((prev) => ({ ...prev, flat: v }))}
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
                        value={customForm[t.k]}
                        onChangeText={(v) => setCustomForm((prev) => ({ ...prev, [t.k]: v }))}
                      />
                    </View>
                  ))}
                </View>
              )}

              <Text style={{ fontSize: 11.5, color: '#B45309', marginTop: 4, marginBottom: 10, fontWeight: '600' }}>
                This custom service will go to Admin for approval. Once approved, it becomes active in your Mobile Pet Van store.
              </Text>
            </ScrollView>

            <TouchableOpacity
              style={styles.submitCustomBtn}
              onPress={handleSubmitCustomRequest}
              disabled={submittingCustom}
              activeOpacity={0.85}
            >
              {submittingCustom ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitCustomBtnText}>Send for Admin Approval</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '900', color: '#18242B' },
  saveBtn: {
    backgroundColor: '#18242B',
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
  topActionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 13,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  addCustomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFB703',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  addCustomBtnText: { fontSize: 13, fontWeight: '900', color: '#0F172A' },
  reqCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  reqTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  reqBadge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  reqBadgeText: { fontSize: 10.5, fontWeight: '800' },
  reqMeta: { fontSize: 11.5, color: '#64748B', marginTop: 4, fontWeight: '600' },
  customPill: { backgroundColor: '#E0E7FF', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  customPillText: { fontSize: 9.5, fontWeight: '900', color: '#3730A3' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', padding: 16 },
  modalCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 18 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  modalTitle: { fontSize: 16, fontWeight: '900', color: '#0F172A' },
  catChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  catChipActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  catChipText: { fontSize: 11.5, fontWeight: '800', color: '#334155' },
  submitCustomBtn: {
    marginTop: 10,
    backgroundColor: '#D97706',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  submitCustomBtnText: { fontSize: 13.5, fontWeight: '900', color: '#FFFFFF' },
});
