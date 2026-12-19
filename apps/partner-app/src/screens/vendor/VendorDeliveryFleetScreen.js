import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePartnerAuth } from '../../context/PartnerAuthContext';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';

const API_URL = 'https://pawsnear.com/api';

export default function VendorDeliveryFleetScreen({ navigation }) {
  const { partnerToken } = usePartnerAuth();
  const [fleet, setFleet] = useState([]);

  const getValidToken = useCallback(async () => {
    if (partnerToken) return partnerToken;
    for (const key of ['partnerToken', 'paw_partner_token', 'paw_vendor_token', 'token']) {
      const stored = await AsyncStorage.getItem(key);
      if (stored) return stored;
    }
    return null;
  }, [partnerToken]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Add Modal
  const [addVisible, setAddVisible] = useState(false);
  const [adding, setAdding] = useState(false);
  const [fleetName, setFleetName] = useState('');
  const [fleetPhone, setFleetPhone] = useState('');
  const [fleetEmail, setFleetEmail] = useState('');
  const [fleetPassword, setFleetPassword] = useState('');
  const [fleetConfirmPassword, setFleetConfirmPassword] = useState('');

  // Edit Modal
  const [editVisible, setEditVisible] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editConfirmPassword, setEditConfirmPassword] = useState('');

  const fetchFleet = useCallback(async () => {
    const tok = await getValidToken();
    if (!tok) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const res = await fetch(`${API_URL}/vendors/delivery-team`, {
        headers: { Authorization: `Bearer ${tok}` },
      });
      const data = await res.json();
      const list = Array.isArray(data?.deliveryBoys)
        ? data.deliveryBoys
        : Array.isArray(data?.deliveryTeam)
          ? data.deliveryTeam
          : Array.isArray(data?.team)
            ? data.team
            : Array.isArray(data?.fleet)
              ? data.fleet
              : [];
      if (data?.success) {
        setFleet(list);
      }
    } catch (_) {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [getValidToken]);

  useEffect(() => {
    fetchFleet();
  }, [fetchFleet]);

  const handleAddFleet = async () => {
    if (adding) return;
    if (!fleetName.trim() || !fleetPhone.trim() || !fleetEmail.trim() || !fleetPassword) {
      Alert.alert('Required', 'Please fill Name, Phone, Email and Password.');
      return;
    }
    if (fleetPassword !== fleetConfirmPassword) {
      Alert.alert('Mismatch', 'Passwords do not match.');
      return;
    }
    setAdding(true);
    try {
      const tok = await getValidToken();
      const res = await fetch(`${API_URL}/vendors/delivery-team`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tok}`,
        },
        body: JSON.stringify({
          name: fleetName.trim(),
          phone: fleetPhone.trim(),
          email: fleetEmail.trim(),
          password: fleetPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        Alert.alert('Error', data?.message || 'Could not add delivery partner.');
      } else {
        setAddVisible(false);
        setFleetName('');
        setFleetPhone('');
        setFleetEmail('');
        setFleetPassword('');
        setFleetConfirmPassword('');
        if (data.deliveryBoy) {
          setFleet((prev) => [data.deliveryBoy, ...prev]);
        }
        await fetchFleet();
        Alert.alert('Added', 'Delivery partner added to your fleet!');
      }
    } catch (e) {
      Alert.alert('Error', e.message || 'Network error');
    } finally {
      setAdding(false);
    }
  };

  const openEdit = (member) => {
    setEditingMember(member);
    setEditName(member.name || '');
    setEditPhone(member.phone || '');
    setEditEmail(member.email || '');
    setEditPassword('');
    setEditConfirmPassword('');
    setEditVisible(true);
  };

  const handleSaveEdit = async () => {
    if (savingEdit || !editingMember) return;
    if (!editName.trim() || !editPhone.trim() || !editEmail.trim()) {
      Alert.alert('Required', 'Please fill Full Name, Mobile Number and Email Address.');
      return;
    }
    if (editPassword || editConfirmPassword) {
      if (editPassword.length < 6) {
        Alert.alert('Invalid Password', 'Password must be at least 6 characters.');
        return;
      }
      if (editPassword !== editConfirmPassword) {
        Alert.alert('Mismatch', 'Passwords do not match.');
        return;
      }
    }
    setSavingEdit(true);
    try {
      const payload = {
        name: editName.trim(),
        phone: editPhone.trim(),
        email: editEmail.trim().toLowerCase(),
      };
      if (editPassword.trim()) payload.password = editPassword.trim();

      const tok = await getValidToken();
      const res = await fetch(`${API_URL}/vendors/delivery-team/${editingMember.id || editingMember._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tok}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        Alert.alert('Error', data?.message || 'Failed to update partner.');
      } else {
        setEditVisible(false);
        await fetchFleet();
        Alert.alert('Updated', 'Delivery partner details updated!');
      }
    } catch (e) {
      Alert.alert('Error', e.message || 'Network error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteFleet = (member) => {
    Alert.alert(
      'Delete Delivery Partner',
      `Are you sure you want to remove ${member.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const tok = await getValidToken();
              const id = member.id || member._id;
              const res = await fetch(`${API_URL}/vendors/delivery-team/${id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${tok}` },
              });
              const data = await res.json();
              if (!res.ok || !data?.success) {
                Alert.alert('Error', data?.message || 'Could not delete partner.');
              } else {
                setFleet((prev) => prev.filter((item) => (item.id || item._id) !== id));
                Alert.alert('Deleted', `${member.name} removed from your store.`);
              }
            } catch (e) {
              Alert.alert('Error', e.message || 'Network error');
            }
          },
        },
      ]
    );
  };

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      <HeaderGradient style={styles.headerRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {navigation?.canGoBack?.() && (
            <TouchableOpacity onPress={() => navigation.goBack()} style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(24,36,43,0.12)', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="arrow-back" size={20} color="#18242B" />
            </TouchableOpacity>
          )}
          <View>
            <Text style={styles.title}>Delivery Fleet</Text>
            <Text style={styles.subtitle}>{fleet.length} partner{fleet.length === 1 ? '' : 's'} in your store</Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => {
            setFleetName('');
            setFleetPhone('');
            setFleetEmail('');
            setFleetPassword('');
            setFleetConfirmPassword('');
            setAddVisible(true);
          }}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={18} color={colors.primary} />
          <Text style={styles.addBtnText}>Add Fleet</Text>
        </TouchableOpacity>
      </HeaderGradient>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchFleet(); }} />}
      >

        {loading ? (
          <ActivityIndicator size="large" color={colors.vendor} style={{ marginTop: 40 }} />
        ) : fleet.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="bicycle-outline" size={44} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No Delivery Partners Yet</Text>
            <Text style={styles.emptySub}>Tap "Add Fleet" above to create a delivery partner account for your store.</Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {fleet.map((member) => (
              <View key={member.id || member._id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.avatar}>
                    <Ionicons name="person" size={18} color={colors.vendor} />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <TouchableOpacity style={styles.editIconBtn} onPress={() => openEdit(member)}>
                      <Ionicons name="create-outline" size={16} color={colors.vendor} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.deleteIconBtn} onPress={() => handleDeleteFleet(member)}>
                      <Ionicons name="trash-outline" size={16} color="#DC2626" />
                    </TouchableOpacity>
                  </View>
                </View>
                <Text style={styles.memberName} numberOfLines={1}>{member.name}</Text>
                <Text style={styles.memberMeta} numberOfLines={1}>{member.phone}</Text>
                {!!member.email && <Text style={styles.memberEmail} numberOfLines={1}>{member.email}</Text>}
                <View style={styles.statusPill}>
                  <Text style={styles.statusText}>{member.status || 'Active'}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Add Delivery Fleet Modal */}
      <Modal visible={addVisible} transparent animationType="fade" onRequestClose={() => setAddVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Delivery Fleet</Text>
            <TextInput style={styles.input} placeholder="Full Name" placeholderTextColor="#4B5563" value={fleetName} onChangeText={setFleetName} />
            <TextInput style={styles.input} placeholder="Mobile Number" placeholderTextColor="#4B5563" keyboardType="phone-pad" value={fleetPhone} onChangeText={setFleetPhone} />
            <TextInput style={styles.input} placeholder="Email Address" placeholderTextColor="#4B5563" keyboardType="email-address" autoCapitalize="none" value={fleetEmail} onChangeText={setFleetEmail} />
            <TextInput style={styles.input} placeholder="Create Password" placeholderTextColor="#4B5563" secureTextEntry value={fleetPassword} onChangeText={setFleetPassword} />
            <TextInput style={styles.input} placeholder="Confirm Password" placeholderTextColor="#4B5563" secureTextEntry value={fleetConfirmPassword} onChangeText={setFleetConfirmPassword} />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  setFleetName('');
                  setFleetPhone('');
                  setFleetEmail('');
                  setFleetPassword('');
                  setFleetConfirmPassword('');
                  setAddVisible(false);
                }}
                disabled={adding}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.saveBtn, adding && { opacity: 0.7 }]} onPress={handleAddFleet} disabled={adding}>
                {adding ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveText}>Create Fleet</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Delivery Partner Modal */}
      <Modal visible={editVisible} transparent animationType="fade" onRequestClose={() => setEditVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit Delivery Partner</Text>
            <TextInput style={styles.input} placeholder="Full Name" placeholderTextColor="#4B5563" value={editName} onChangeText={setEditName} />
            <TextInput style={styles.input} placeholder="Mobile Number" placeholderTextColor="#4B5563" keyboardType="phone-pad" value={editPhone} onChangeText={setEditPhone} />
            <TextInput style={styles.input} placeholder="Email Address" placeholderTextColor="#4B5563" keyboardType="email-address" autoCapitalize="none" value={editEmail} onChangeText={setEditEmail} />
            <TextInput style={styles.input} placeholder="Create Password (leave blank to keep)" placeholderTextColor="#4B5563" secureTextEntry value={editPassword} onChangeText={setEditPassword} />
            <TextInput style={styles.input} placeholder="Confirm Password" placeholderTextColor="#4B5563" secureTextEntry value={editConfirmPassword} onChangeText={setEditConfirmPassword} />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditVisible(false)} disabled={savingEdit}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.saveBtn, savingEdit && { opacity: 0.7 }]} onPress={handleSaveEdit} disabled={savingEdit}>
                {savingEdit ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveText}>Save Changes</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 120 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  title: { fontSize: 21, fontWeight: '900', color: colors.headerText },
  subtitle: { fontSize: 12, fontWeight: '600', color: '#1F2937', marginTop: 2 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#18242B', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12 },
  addBtnText: { color: '#FFF', fontWeight: '800', fontSize: 13 },
  emptyCard: { backgroundColor: colors.surface, borderRadius: 18, padding: 28, alignItems: 'center', borderWidth: 1, borderColor: colors.surfaceBorder, marginTop: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: colors.textPrimary, marginTop: 10 },
  emptySub: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  card: { width: '48%', marginBottom: 12, backgroundColor: colors.surface, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.surfaceBorder },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFF7ED', justifyContent: 'center', alignItems: 'center' },
  editIconBtn: { padding: 6, borderRadius: 8, backgroundColor: '#FFF7ED' },
  deleteIconBtn: { padding: 6, borderRadius: 8, backgroundColor: '#FEF2F2' },
  memberName: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
  memberMeta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  memberEmail: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  statusPill: { alignSelf: 'flex-start', marginTop: 8, backgroundColor: '#ECFDF5', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  statusText: { fontSize: 10, fontWeight: '800', color: '#059669' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: '900', color: colors.textPrimary, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: colors.surfaceBorder, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginTop: 10, fontSize: 14, color: '#111827', backgroundColor: '#FFF' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.surfaceBorder, alignItems: 'center' },
  cancelText: { fontWeight: '700', color: colors.textSecondary },
  saveBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: colors.vendor, alignItems: 'center' },
  saveText: { fontWeight: '800', color: '#FFF' },
});
