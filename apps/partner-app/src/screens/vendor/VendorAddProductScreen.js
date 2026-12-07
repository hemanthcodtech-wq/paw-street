import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Image,
  Alert,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useVendor } from '../../context/VendorContext';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';

const CATEGORIES = [
  'Pet Food & Nutrition',
  'Collars, Leashes & Beds',
  'Shampoo, Wipes & Grooming',
  'Pharmacy & Healthcare',
  'Chew Toys & Scratchers',
  'Pets for Sale',
];

const PET_TYPES = ['Dog', 'Cat', 'Puppy / Kitten', 'All Pets'];

export default function VendorAddProductScreen({ navigation, route }) {
  const editingProduct = route?.params?.product || null;
  const { addProduct, updateProduct } = useVendor();

  const [name, setName] = useState(editingProduct?.name || '');
  const [brand, setBrand] = useState(editingProduct?.brand || '');
  const [category, setCategory] = useState(editingProduct?.category || CATEGORIES[0]);
  const [price, setPrice] = useState(editingProduct?.price ? String(editingProduct.price) : '');
  const [mrp, setMrp] = useState(editingProduct?.mrp ? String(editingProduct.mrp) : '');
  const [stock, setStock] = useState(editingProduct?.stock ? String(editingProduct.stock) : '25');
  const [petType, setPetType] = useState(editingProduct?.petType || PET_TYPES[0]);
  const [weight, setWeight] = useState(editingProduct?.weight || '');
  const [image, setImage] = useState(editingProduct?.image || '');

  const [catDropdownOpen, setCatDropdownOpen] = useState(false);
  const [petDropdownOpen, setPetDropdownOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const handlePickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload a product image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
      base64: true,
    });
    if (!result.canceled && result.assets?.[0]?.base64) {
      setImage(`data:image/jpeg;base64,${result.assets[0].base64}`);
    }
  };

  const handleSubmit = async () => {
    if (saving) return;
    if (!name.trim() || !price.trim()) {
      Alert.alert('Required', 'Please enter Product Full Title and Selling Price.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        brand: brand.trim(),
        category,
        price: Number(price),
        mrp: mrp ? Number(mrp) : Number(price),
        stock: Number(stock) || 25,
        petType,
        weight: weight.trim(),
        image:
          image ||
          'https://images.unsplash.com/photo-1589924691995-400dc9ecc119?auto=format&fit=crop&w=600&q=80',
      };

      if (editingProduct?.id && typeof updateProduct === 'function') {
        await updateProduct(editingProduct.id, payload);
        Alert.alert('Updated', 'Product updated in your store!');
      } else {
        await addProduct(payload);
        Alert.alert('Success', 'Product posted to your store!');
      }
      navigation.goBack();
    } catch (e) {
      Alert.alert('Error', e.message || 'Could not save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeScreen backgroundColor={colors.background}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.headerTitle}>{editingProduct ? 'Edit Product' : 'Add New Product to Store'}</Text>
            <Text style={styles.headerSub}>Post pet supplies with live pricing & stock</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>Product Full Title *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Royal Canin Medium Adult Dog Food 4kg"
            placeholderTextColor="#4B5563"
            value={name}
            onChangeText={setName}
          />

          <Text style={styles.label}>Brand Name</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Royal Canin / Pedigree"
            placeholderTextColor="#4B5563"
            value={brand}
            onChangeText={setBrand}
          />

          <Text style={styles.label}>Category *</Text>
          <TouchableOpacity style={styles.dropdown} onPress={() => setCatDropdownOpen(true)}>
            <Text style={styles.dropdownText}>{category}</Text>
            <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
          </TouchableOpacity>

          <View style={styles.row3}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Selling Price (₹) *</Text>
              <TextInput
                style={styles.input}
                placeholder="849"
                placeholderTextColor="#4B5563"
                keyboardType="numeric"
                value={price}
                onChangeText={setPrice}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>MRP / Strike</Text>
              <TextInput
                style={styles.input}
                placeholder="999"
                placeholderTextColor="#4B5563"
                keyboardType="numeric"
                value={mrp}
                onChangeText={setMrp}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Initial Stock *</Text>
              <TextInput
                style={styles.input}
                placeholder="25"
                placeholderTextColor="#4B5563"
                keyboardType="numeric"
                value={stock}
                onChangeText={setStock}
              />
            </View>
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Pet Type *</Text>
              <TouchableOpacity style={styles.dropdown} onPress={() => setPetDropdownOpen(true)}>
                <Text style={styles.dropdownText}>{petType}</Text>
                <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Package Size / Weight</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 3 kg or Medium"
                placeholderTextColor="#4B5563"
                value={weight}
                onChangeText={setWeight}
              />
            </View>
          </View>

          <Text style={styles.label}>Product Image *</Text>
          <TouchableOpacity style={styles.imageBox} onPress={handlePickImage} activeOpacity={0.8}>
            {image ? (
              <Image source={{ uri: image }} style={styles.previewImg} />
            ) : (
              <View style={{ alignItems: 'center' }}>
                <View style={styles.uploadIconBox}>
                  <Ionicons name="image-outline" size={26} color={colors.vendor} />
                </View>
                <Text style={styles.uploadTitle}>Tap to upload product image</Text>
                <Text style={styles.uploadSub}>JPG, PNG • Saved to Store</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.submitBtn, saving && { opacity: 0.7 }]}
            onPress={handleSubmit}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.submitText}>{editingProduct ? 'Save Product Changes' : 'Post Product to Store'}</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Category Dropdown Modal */}
      <Modal visible={catDropdownOpen} transparent animationType="fade" onRequestClose={() => setCatDropdownOpen(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setCatDropdownOpen(false)}>
          <View style={styles.dropdownSheet}>
            <Text style={styles.sheetTitle}>Select Category</Text>
            {CATEGORIES.map((c) => (
              <TouchableOpacity
                key={c}
                style={[styles.sheetOption, category === c && styles.sheetOptionActive]}
                onPress={() => {
                  setCategory(c);
                  setCatDropdownOpen(false);
                }}
              >
                <Text style={[styles.sheetOptionText, category === c && styles.sheetOptionTextActive]}>{c}</Text>
                {category === c && <Ionicons name="checkmark" size={18} color={colors.vendor} />}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Pet Type Dropdown Modal */}
      <Modal visible={petDropdownOpen} transparent animationType="fade" onRequestClose={() => setPetDropdownOpen(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setPetDropdownOpen(false)}>
          <View style={styles.dropdownSheet}>
            <Text style={styles.sheetTitle}>Select Pet Type</Text>
            {PET_TYPES.map((p) => (
              <TouchableOpacity
                key={p}
                style={[styles.sheetOption, petType === p && styles.sheetOptionActive]}
                onPress={() => {
                  setPetType(p);
                  setPetDropdownOpen(false);
                }}
              >
                <Text style={[styles.sheetOptionText, petType === p && styles.sheetOptionTextActive]}>{p}</Text>
                {petType === p && <Ionicons name="checkmark" size={18} color={colors.vendor} />}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.surfaceBorder },
  backBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '900', color: colors.textPrimary },
  headerSub: { fontSize: 12, color: colors.textSecondary },
  form: { padding: 16, paddingBottom: 60 },
  label: { fontSize: 13, fontWeight: '800', color: colors.textPrimary, marginTop: 12, marginBottom: 6 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.surfaceBorder, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: '#111827' },
  dropdown: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.surfaceBorder, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12 },
  dropdownText: { fontSize: 14, color: '#111827', fontWeight: '600' },
  row3: { flexDirection: 'row', gap: 8 },
  row2: { flexDirection: 'row', gap: 10 },
  imageBox: { height: 150, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.surfaceBorder, backgroundColor: colors.surface, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  previewImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  uploadIconBox: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#FFF7ED', justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  uploadTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  uploadSub: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  submitBtn: { backgroundColor: colors.vendor, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 22 },
  submitText: { color: '#FFF', fontWeight: '900', fontSize: 15 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', padding: 24 },
  dropdownSheet: { backgroundColor: colors.surface, borderRadius: 18, padding: 16 },
  sheetTitle: { fontSize: 16, fontWeight: '900', color: colors.textPrimary, marginBottom: 10 },
  sheetOption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 10, borderRadius: 10 },
  sheetOptionActive: { backgroundColor: '#FFF7ED' },
  sheetOptionText: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  sheetOptionTextActive: { fontWeight: '800', color: colors.vendor },
});
