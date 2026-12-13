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
import * as Location from 'expo-location';
import { useVendor } from '../../context/VendorContext';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import { reverseGeocodeCoords } from '../../services/geocoding';

const CATEGORIES = [
  'Pet Food & Nutrition',
  'Collars, Leashes & Beds',
  'Shampoo, Wipes & Grooming',
  'Medicine & Healthcare',
  'Chew Toys & Scratchers',
  'Pets for Sale',
];

const PET_TYPES = ['Dog', 'Cat', 'Puppy / Kitten', 'Bird', 'Rabbit', 'All Pets'];

const SERVICE_CATEGORIES = [
  'Pet Grooming',
  'Veterinary Clinic',
  'Pet Boarding',
];

const SERVICE_PET_TYPES = ['Dogs & Cats', 'Dogs Only', 'Cats Only', 'All Pets'];

const DELIVERY_CHANNELS = [
  { id: 'home', label: 'At-Home\nDoorstep', sub: 'Staff travels to home', icon: 'home-outline' },
  { id: 'clinic', label: 'In-Clinic\nVisit', sub: 'Customer visits center', icon: 'business-outline' },
  { id: 'both', label: 'Both\nOptions', sub: 'Customer chooses', icon: 'options-outline' },
];

export default function VendorAddProductScreen({ navigation, route }) {
  const editingProduct = route?.params?.product || null;
  const paramMode = route?.params?.mode;
  const { addProduct, updateProduct, deleteProduct } = useVendor();

  const inferMode = () => {
    if (editingProduct) {
      const cat = (editingProduct?.category || '').toLowerCase();
      if (cat === 'pet-sale' || cat.includes('pets for sale') || cat.includes('pet-sale')) return 'pets';
      if (editingProduct?.type === 'service' || cat.includes('service')) return 'services';
      return 'retail';
    }
    if (paramMode === 'pets' || paramMode === 'services' || paramMode === 'retail') return paramMode;
    return 'retail';
  };
  const mode = inferMode();

  // Retail Product state
  const [name, setName] = useState(editingProduct?.name || '');
  const [brand, setBrand] = useState(editingProduct?.brand || '');
  const [adminCategories, setAdminCategories] = useState([
    'Food',
    'Treats',
    'Grooming',
    'Toys',
    'Beds',
    'Medicine',
  ]);
  const initialRetailCategory = (() => {
    const raw = editingProduct?.category || 'Food';
    if (/pet.?sale|pets\s*for\s*sale/i.test(raw)) return 'Pets for Sale';
    return raw;
  })();
  const [category, setCategory] = useState(initialRetailCategory);
  const [customCategory, setCustomCategory] = useState('');
  const isPetSaleSubcategory =
    mode === 'pets' || (mode === 'retail' && /pet.?sale|pets\s*for\s*sale/i.test(String(category || '')));

  const [platformServiceCategories, setPlatformServiceCategories] = useState(SERVICE_CATEGORIES);

  React.useEffect(() => {
    const base = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
    fetch(`${base}/cms`)
      .then((r) => r.json())
      .then((res) => {
        const list = res?.data?.foodCategories || res?.cms?.foodCategories || res?.foodCategories;
        if (Array.isArray(list) && list.length > 0) {
          const filtered = list.filter((c) => c && c.toLowerCase() !== 'all');
          if (!filtered.some((c) => c.toLowerCase() === 'medicine')) filtered.push('Medicine');
          if (filtered.length > 0) {
            setAdminCategories(filtered);
            if (!editingProduct?.category && !isPetSaleSubcategory) setCategory(filtered[0]);
          }
        }
      })
      .catch(() => {});

    fetch(`${base}/platform/services`)
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.services)) {
          const extra = d.services.filter(
            (s) =>
              s &&
              !['pet store', 'retail'].some((k) => s.toLowerCase().includes(k)) &&
              !SERVICE_CATEGORIES.some((sc) => sc.toLowerCase() === s.toLowerCase())
          );
          if (extra.length > 0) {
            setPlatformServiceCategories([...SERVICE_CATEGORIES, ...extra]);
          }
        }
      })
      .catch(() => {});
  }, []);
  const [price, setPrice] = useState(editingProduct?.price ? String(editingProduct.price) : '');
  const [mrp, setMrp] = useState(editingProduct?.mrp ? String(editingProduct.mrp) : '');
  const [stock, setStock] = useState(
    editingProduct?.stock !== undefined && editingProduct?.stock !== null
      ? String(editingProduct.stock)
      : mode === 'pets'
        ? '1'
        : '25'
  );
  const [petType, setPetType] = useState(editingProduct?.petType || PET_TYPES[0]);
  const [weight, setWeight] = useState(editingProduct?.weight || '');
  const [description, setDescription] = useState(editingProduct?.description || '');
  const [variants, setVariants] = useState(
    Array.isArray(editingProduct?.variants)
      ? editingProduct.variants.map((v) => ({
          label: v.label || '',
          price: v.price ? String(v.price) : '',
          mrp: v.mrp ? String(v.mrp) : '',
        }))
      : []
  );
  const [image, setImage] = useState(editingProduct?.image || '');

  // Pet for Sale state
  const [breed, setBreed] = useState(editingProduct?.breed || '');
  const [ageYears, setAgeYears] = useState(
    editingProduct?.ageYears !== undefined && editingProduct?.ageYears !== null && editingProduct?.ageYears !== ''
      ? String(editingProduct.ageYears)
      : editingProduct?.age
        ? String(editingProduct.age)
        : ''
  );

  // Service state
  const defaultServiceCat = route?.params?.defaultServiceCategory;
  const inferredEditingSvcCat =
    editingProduct?.serviceCategory ||
    (editingProduct?.category && /^service\s*-\s*/i.test(editingProduct.category)
      ? editingProduct.category.replace(/^service\s*-\s*/i, '').trim()
      : '');
  const initialServiceCat = inferredEditingSvcCat || defaultServiceCat || SERVICE_CATEGORIES[0];
  const isCategoryLockedFromTab = Boolean(defaultServiceCat || editingProduct);

  const [deliveryChannel, setDeliveryChannel] = useState(
    editingProduct?.deliveryChannel || (/board/i.test(initialServiceCat) ? 'clinic' : 'home')
  );
  const [serviceCategory, setServiceCategory] = useState(initialServiceCat);
  const [customServiceCategory, setCustomServiceCategory] = useState('');
  const [supportedPetType, setSupportedPetType] = useState(
    editingProduct?.petType || SERVICE_PET_TYPES[0]
  );
  const [visitingFee, setVisitingFee] = useState(
    editingProduct?.visitingFee ? String(editingProduct.visitingFee) : '99'
  );
  const isChannelEligibleService = /vet|clinic|groom|spa|vaccin/i.test(String(serviceCategory || ''));
  const isVetService = /vet|clinic/i.test(String(serviceCategory || ''));
  const isBoardingService = /board|hostel|daycare/i.test(String(serviceCategory || ''));

  // Veterinary Clinic slot booking state
  const [vetClinicName, setVetClinicName] = useState(
    editingProduct?.vetConfig?.clinicName || editingProduct?.name || ''
  );
  const [vetDoctorName, setVetDoctorName] = useState(
    editingProduct?.vetConfig?.doctorName || ''
  );
  const [vetPhone, setVetPhone] = useState(editingProduct?.vetConfig?.phone || '');
  const [vetEmail, setVetEmail] = useState(editingProduct?.vetConfig?.email || '');
  const [vetSlotFee, setVetSlotFee] = useState(
    editingProduct?.vetConfig?.slotFee
      ? String(editingProduct.vetConfig.slotFee)
      : editingProduct?.price
        ? String(editingProduct.price)
        : ''
  );
  const [vetSlots, setVetSlots] = useState(
    Array.isArray(editingProduct?.vetConfig?.slots) ? editingProduct.vetConfig.slots : []
  );
  const [newVetFromTime, setNewVetFromTime] = useState('');
  const [newVetToTime, setNewVetToTime] = useState('');

  // Pet Boarding AC / Non-AC rates & room slots state
  const [acHourly, setAcHourly] = useState(
    editingProduct?.boardingConfig?.acRates?.hourly ? String(editingProduct.boardingConfig.acRates.hourly) : ''
  );
  const [acDaily, setAcDaily] = useState(
    editingProduct?.boardingConfig?.acRates?.daily ? String(editingProduct.boardingConfig.acRates.daily) : ''
  );
  const [acMonthly, setAcMonthly] = useState(
    editingProduct?.boardingConfig?.acRates?.monthly ? String(editingProduct.boardingConfig.acRates.monthly) : ''
  );
  const [nonAcHourly, setNonAcHourly] = useState(
    editingProduct?.boardingConfig?.nonAcRates?.hourly ? String(editingProduct.boardingConfig.nonAcRates.hourly) : ''
  );
  const [nonAcDaily, setNonAcDaily] = useState(
    editingProduct?.boardingConfig?.nonAcRates?.daily ? String(editingProduct.boardingConfig.nonAcRates.daily) : ''
  );
  const [nonAcMonthly, setNonAcMonthly] = useState(
    editingProduct?.boardingConfig?.nonAcRates?.monthly ? String(editingProduct.boardingConfig.nonAcRates.monthly) : ''
  );
  const [boardingSlots, setBoardingSlots] = useState(
    Array.isArray(editingProduct?.boardingConfig?.slots) ? editingProduct.boardingConfig.slots : []
  );
  const [newBoardingSlotName, setNewBoardingSlotName] = useState('');
  const [newBoardingRoomType, setNewBoardingRoomType] = useState('AC');

  // Separate Service Location Capture (for Veterinary Clinic & Pet Boarding Hostel)
  const [svcLocAddress, setSvcLocAddress] = useState(editingProduct?.serviceLocation?.address || '');
  const [svcLocCity, setSvcLocCity] = useState(editingProduct?.serviceLocation?.city || '');
  const [svcLocLat, setSvcLocLat] = useState(
    editingProduct?.serviceLocation?.lat != null ? String(editingProduct.serviceLocation.lat) : ''
  );
  const [svcLocLng, setSvcLocLng] = useState(
    editingProduct?.serviceLocation?.lng != null ? String(editingProduct.serviceLocation.lng) : ''
  );
  const [svcLocMapsUrl, setSvcLocMapsUrl] = useState(editingProduct?.serviceLocation?.googleMapsUrl || '');
  const [svcMapsLinkInput, setSvcMapsLinkInput] = useState('');
  const [detectingSvcGps, setDetectingSvcGps] = useState(false);

  const handleDetectServiceGPS = async () => {
    setDetectingSvcGps(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Needed', 'Please allow location access to pin clinic/boarding location.');
        setDetectingSvcGps(false);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      const geo = await reverseGeocodeCoords(lat, lng).catch(() => ({}));
      setSvcLocLat(String(lat));
      setSvcLocLng(String(lng));
      setSvcLocAddress(geo?.formattedAddress || geo?.area || svcLocAddress);
      setSvcLocCity(geo?.city || svcLocCity);
      setSvcLocMapsUrl(`https://www.google.com/maps?q=${lat},${lng}`);
      Alert.alert('Location Pinned! 📍', `${geo?.formattedAddress || `${lat}, ${lng}`}`);
    } catch (e) {
      Alert.alert('Location Error', e.message || 'Could not detect GPS coordinates.');
    } finally {
      setDetectingSvcGps(false);
    }
  };

  const handleExtractServiceMapsLink = async () => {
    const trimmed = svcMapsLinkInput.trim();
    if (!trimmed) {
      Alert.alert('No Link', 'Please paste a Google Maps link first.');
      return;
    }
    setDetectingSvcGps(true);
    try {
      let coords = null;
      const atM = trimmed.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
      const qM = trimmed.match(/[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/);
      if (atM) coords = { lat: parseFloat(atM[1]), lng: parseFloat(atM[2]) };
      else if (qM) coords = { lat: parseFloat(qM[1]), lng: parseFloat(qM[2]) };

      if (!coords) {
        const base = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
        const res = await fetch(`${base}/auth/resolve-maps-link`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: trimmed }),
        });
        const data = await res.json();
        if (data?.success && data.lat && data.lng) {
          coords = { lat: Number(data.lat), lng: Number(data.lng) };
        }
      }
      if (!coords) {
        Alert.alert('Invalid Link', 'Could not extract coordinates from this Google Maps link.');
        setDetectingSvcGps(false);
        return;
      }
      const geo = await reverseGeocodeCoords(coords.lat, coords.lng).catch(() => ({}));
      setSvcLocLat(String(coords.lat));
      setSvcLocLng(String(coords.lng));
      setSvcLocAddress(geo?.formattedAddress || geo?.area || svcLocAddress);
      setSvcLocCity(geo?.city || svcLocCity);
      setSvcLocMapsUrl(trimmed);
      setSvcMapsLinkInput('');
      Alert.alert('Location Extracted! 🔗', `${geo?.formattedAddress || `${coords.lat}, ${coords.lng}`}`);
    } catch (e) {
      Alert.alert('Error', e.message || 'Could not resolve maps link.');
    } finally {
      setDetectingSvcGps(false);
    }
  };
  const [featuresText, setFeaturesText] = useState(
    Array.isArray(editingProduct?.features)
      ? editingProduct.features.join('\n')
      : editingProduct?.description || ''
  );

  const [catDropdownOpen, setCatDropdownOpen] = useState(false);
  const [petDropdownOpen, setPetDropdownOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const handlePickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload an image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.45,
      base64: true,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const fallbackDataUri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
    setImage(fallbackDataUri);

    // Upload to Cloudinary for instant fast-loading URL
    try {
      const formData = new FormData();
      formData.append('image', {
        uri: asset.uri,
        type: asset.mimeType || 'image/jpeg',
        name: `upload_${Date.now()}.jpg`,
      });
      const res = await fetch('https://pawsnear.com/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      const cloudUrl = data?.url || data?.imageUrl || data?.secure_url;
      if (cloudUrl) setImage(cloudUrl);
    } catch (_) {}
  };

  const handleDelete = () => {
    if (!editingProduct?.id || typeof deleteProduct !== 'function') return;
    Alert.alert(
      'Delete Item',
      `Are you sure you want to delete "${editingProduct.name || 'this item'}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setSaving(true);
              await deleteProduct(editingProduct.id);
              Alert.alert('Deleted', 'Removed from your store.');
              navigation.goBack();
            } catch (e) {
              Alert.alert('Error', e.message || 'Could not delete item.');
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  };

  const handleSubmit = async () => {
    if (saving) return;

    let payload = null;

    if (mode === 'pets' || isPetSaleSubcategory) {
      if (!price.trim() || !breed.trim() || !ageYears.trim()) {
        Alert.alert('Required', 'Please enter Amount, Breed, and Age (years).');
        return;
      }
      payload = {
        name: `${breed.trim()} (${petType})`,
        type: 'product',
        category: 'pet-sale',
        subCategory: 'Pets for Sale',
        price: Number(price),
        mrp: Number(price),
        stock: stock === '' ? 0 : Math.max(0, Number(stock)),
        petType,
        breed: breed.trim(),
        age: ageYears.trim(),
        ageYears: Number(ageYears) || 0,
        description: description.trim(),
        image: image || '',
      };
    } else if (mode === 'services') {
      if (isVetService) {
        if (!vetClinicName.trim() || !vetPhone.trim() || !vetEmail.trim() || !vetSlotFee.trim()) {
          Alert.alert('Required', 'Please enter Clinic/Doctor Name, Phone Number, Email ID, and Slot Booking Amount.');
          return;
        }
        if (vetSlots.length === 0) {
          Alert.alert('Slots Needed', 'Please add at least one Available Slot (From Time -> To Time).');
          return;
        }
      } else if (isBoardingService) {
        const allRates = [acHourly, acDaily, acMonthly, nonAcHourly, nonAcDaily, nonAcMonthly]
          .map((x) => Number(x) || 0)
          .filter((x) => x > 0);
        if (!name.trim() || allRates.length === 0) {
          Alert.alert('Required', 'Please enter Boarding Hostel Name and at least one AC or Non-AC rate.');
          return;
        }
        if (boardingSlots.length === 0) {
          Alert.alert('Slots Needed', 'Please add at least one AC or Non-AC Boarding Slot.');
          return;
        }
      } else if (!name.trim() || !price.trim()) {
        Alert.alert('Required', 'Please enter Service Package Title and Base Price.');
        return;
      }
      if (serviceCategory === '__custom__' && !customServiceCategory.trim()) {
        Alert.alert('Required', 'Please enter your Custom Service Category.');
        return;
      }
      const isCustomSvc = serviceCategory === '__custom__';
      const resolvedSvcCat = isCustomSvc ? customServiceCategory.trim() : serviceCategory;
      const featuresList = featuresText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      let resolvedPrice = Number(price) || 0;
      if (isVetService) {
        resolvedPrice = Number(vetSlotFee) || 0;
      } else if (isBoardingService) {
        const positiveRates = [nonAcDaily, acDaily, nonAcHourly, acHourly, nonAcMonthly, acMonthly]
          .map((x) => Number(x) || 0)
          .filter((x) => x > 0);
        resolvedPrice = positiveRates.length > 0 ? Math.min(...positiveRates) : 0;
      }

      payload = {
        name: isVetService ? (name.trim() || vetClinicName.trim()) : name.trim(),
        type: 'service',
        category: `Service - ${resolvedSvcCat}`,
        serviceCategory: resolvedSvcCat,
        isCustomCategory: isCustomSvc,
        deliveryChannel: isChannelEligibleService ? deliveryChannel : 'clinic',
        petType: supportedPetType,
        price: resolvedPrice,
        mrp: mrp ? Number(mrp) : resolvedPrice,
        visitingFee: isChannelEligibleService && visitingFee ? Number(visitingFee) : 0,
        stock: 99,
        features: featuresList,
        description: description.trim() || featuresList.join(' • '),
        image: image || '',
        ...((isVetService || isBoardingService) && (svcLocAddress.trim() || svcLocLat)
          ? {
              serviceLocation: {
                address: svcLocAddress.trim(),
                city: svcLocCity.trim(),
                lat: svcLocLat ? Number(svcLocLat) : null,
                lng: svcLocLng ? Number(svcLocLng) : null,
                googleMapsUrl: svcLocMapsUrl.trim(),
              },
            }
          : {}),
        ...(isVetService
          ? {
              vetConfig: {
                clinicName: vetClinicName.trim(),
                doctorName: vetDoctorName.trim(),
                phone: vetPhone.trim(),
                email: vetEmail.trim(),
                slotFee: Number(vetSlotFee) || 0,
                slots: vetSlots,
              },
            }
          : {}),
        ...(isBoardingService
          ? {
              boardingConfig: {
                acRates: {
                  hourly: Number(acHourly) || 0,
                  daily: Number(acDaily) || 0,
                  monthly: Number(acMonthly) || 0,
                },
                nonAcRates: {
                  hourly: Number(nonAcHourly) || 0,
                  daily: Number(nonAcDaily) || 0,
                  monthly: Number(nonAcMonthly) || 0,
                },
                slots: boardingSlots,
              },
            }
          : {}),
      };
    } else {
      if (!name.trim() || !price.trim()) {
        Alert.alert('Required', 'Please enter Product Full Title and Selling Price.');
        return;
      }
      if (category === '__custom__' && !customCategory.trim()) {
        Alert.alert('Required', 'Please enter your Custom Category Name.');
        return;
      }
      const isCustom = category === '__custom__';
      const cleanedVariants = variants
        .filter((v) => v.label.trim() && Number(v.price) > 0)
        .map((v) => ({
          label: v.label.trim(),
          price: Number(v.price),
          mrp: Number(v.mrp) || Number(v.price),
        }));
      payload = {
        name: name.trim(),
        brand: brand.trim(),
        category: isCustom ? customCategory.trim() : category,
        isCustomCategory: isCustom,
        price: Number(price),
        mrp: mrp ? Number(mrp) : Number(price),
        stock: stock === '' ? 0 : Math.max(0, Number(stock)),
        petType,
        weight: weight.trim(),
        description: description.trim(),
        variants: cleanedVariants,
        image: image || '',
      };
    }

    setSaving(true);
    try {
      if (editingProduct?.id && typeof updateProduct === 'function') {
        await updateProduct(editingProduct.id, payload);
        Alert.alert('Updated', 'Updated in your store!');
      } else {
        await addProduct(payload);
        Alert.alert('Success', mode === 'services' ? 'Service published to booking!' : 'Posted to your store!');
      }
      navigation.goBack();
    } catch (e) {
      Alert.alert('Error', e.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  const shortServiceTitle = /vet|clinic/i.test(serviceCategory)
    ? 'Veterinary'
    : /groom|spa/i.test(serviceCategory)
      ? 'Grooming'
      : /board/i.test(serviceCategory)
        ? 'Pet Boarding'
        : serviceCategory;

  const headerTitle =
    mode === 'pets'
      ? editingProduct
        ? 'Edit Pet for Sale'
        : 'Add Pet for Sale'
      : mode === 'services'
        ? editingProduct
          ? `Edit ${shortServiceTitle}`
          : `Add ${shortServiceTitle}`
        : editingProduct
          ? 'Edit Product'
          : 'Add New Product';

  const submitLabel = editingProduct
    ? 'Save Changes'
    : mode === 'services'
      ? 'Publish Service to Booking'
      : 'Post Product to Store';

  return (
    <SafeScreen style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {headerTitle}
        </Text>
        {editingProduct?.id ? (
          <TouchableOpacity style={styles.deleteIconBtn} onPress={handleDelete} disabled={saving}>
            <Ionicons name="trash-outline" size={20} color="#DC2626" />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'android' ? 80 : 0}
      >
        <ScrollView contentContainerStyle={styles.scrollBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {mode === 'pets' && (
            <>
              <View style={styles.row}>
                <View style={[styles.col, { marginRight: 10 }]}>
                  <Text style={styles.label}>Amount (₹) *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="849"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="numeric"
                    value={price}
                    onChangeText={setPrice}
                  />
                </View>
                <View style={styles.col}>
                  <Text style={styles.label}>Stock Quantity *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="1"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="numeric"
                    value={stock}
                    onChangeText={setStock}
                  />
                </View>
              </View>

              <Text style={styles.label}>Pet Type *</Text>
              <TouchableOpacity style={styles.selectBox} onPress={() => setPetDropdownOpen(true)}>
                <Text style={styles.selectText}>{petType}</Text>
                <Ionicons name="chevron-down" size={18} color="#6B7280" />
              </TouchableOpacity>

              <View style={styles.petHighlightBox}>
                <View style={styles.row}>
                  <View style={[styles.col, { marginRight: 10 }]}>
                    <Text style={styles.label}>Breed *</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                      placeholder="e.g. Golden Retriever"
                      placeholderTextColor="#9CA3AF"
                      value={breed}
                      onChangeText={setBreed}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Age (years) *</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                      placeholder="e.g. 1.5"
                      placeholderTextColor="#9CA3AF"
                      keyboardType="decimal-pad"
                      value={ageYears}
                      onChangeText={setAgeYears}
                    />
                  </View>
                </View>
              </View>

              <Text style={styles.label}>Pet Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Vaccination status, temperament, diet, health notes..."
                placeholderTextColor="#9CA3AF"
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                value={description}
                onChangeText={setDescription}
              />
            </>
          )}

          {mode === 'services' && (
            <>
              <View style={{ backgroundColor: '#FFFBEB', borderColor: '#FDE68A', borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                <Ionicons name="sparkles" size={15} color="#D97706" style={{ marginRight: 6 }} />
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#92400E', flex: 1 }}>
                  {serviceCategory === '__custom__' ? 'Custom Service' : serviceCategory}
                </Text>
              </View>

              {isChannelEligibleService && (
                <>
                  <Text style={styles.label}>Service Delivery Channel *</Text>
                  <View style={styles.channelRow}>
                    {DELIVERY_CHANNELS.map((ch) => {
                      const active = deliveryChannel === ch.id;
                      return (
                        <TouchableOpacity
                          key={ch.id}
                          style={[styles.channelCard, active && styles.channelCardActive]}
                          onPress={() => setDeliveryChannel(ch.id)}
                        >
                          <Ionicons
                            name={ch.icon}
                            size={18}
                            color={active ? '#D97706' : '#6B7280'}
                            style={{ marginBottom: 4 }}
                          />
                          <Text style={[styles.channelTitle, active && { color: '#111827' }]}>
                            {ch.label}
                          </Text>
                          <Text style={styles.channelSub}>{ch.sub}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              {isVetService ? (
                <>
                  <Text style={styles.label}>Clinic / Doctor Name *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Dr. Ramesh Vet Care Clinic"
                    placeholderTextColor="#9CA3AF"
                    value={vetClinicName}
                    onChangeText={(txt) => {
                      setVetClinicName(txt);
                      if (!name.trim() || name === vetClinicName) setName(txt);
                    }}
                  />

                  <View style={styles.row}>
                    <View style={[styles.col, { marginRight: 8 }]}>
                      <Text style={styles.label}>Doctor / Clinic Phone *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="+91 9876543210"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="phone-pad"
                        value={vetPhone}
                        onChangeText={setVetPhone}
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Doctor Email ID *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="clinic@example.com"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        value={vetEmail}
                        onChangeText={setVetEmail}
                      />
                    </View>
                  </View>

                  <View style={styles.row}>
                    <View style={[styles.col, { marginRight: 8 }]}>
                      <Text style={styles.label}>Slot Booking Fee (₹) *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="e.g. 500"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="numeric"
                        value={vetSlotFee}
                        onChangeText={setVetSlotFee}
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Home Visiting Fee (₹)</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="99"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="numeric"
                        value={visitingFee}
                        onChangeText={setVisitingFee}
                      />
                    </View>
                  </View>

                  <View style={styles.variantsSection}>
                    <Text style={styles.variantsTitle}>Available Consultation Slots *</Text>
                    <Text style={styles.variantsSub}>
                      Add From Time to To Time slots (editable anytime). Customers pick a slot when booking.
                    </Text>
                    <View style={[styles.row, { marginTop: 8, alignItems: 'center' }]}>
                      <TextInput
                        style={[styles.input, { flex: 1, marginRight: 6 }]}
                        placeholder="From (e.g. 09:00 AM)"
                        placeholderTextColor="#9CA3AF"
                        value={newVetFromTime}
                        onChangeText={setNewVetFromTime}
                      />
                      <TextInput
                        style={[styles.input, { flex: 1, marginRight: 6 }]}
                        placeholder="To (e.g. 10:00 AM)"
                        placeholderTextColor="#9CA3AF"
                        value={newVetToTime}
                        onChangeText={setNewVetToTime}
                      />
                      <TouchableOpacity
                        style={styles.addVariantBtn}
                        onPress={() => {
                          if (!newVetFromTime.trim() || !newVetToTime.trim()) {
                            Alert.alert('Enter Time', 'Please enter both From Time and To Time.');
                            return;
                          }
                          const label = `${newVetFromTime.trim()} - ${newVetToTime.trim()}`;
                          setVetSlots((prev) => [
                            ...prev,
                            {
                              id: `vs-${Date.now()}-${prev.length}`,
                              fromTime: newVetFromTime.trim(),
                              toTime: newVetToTime.trim(),
                              label,
                              isAvailable: true,
                            },
                          ]);
                          setNewVetFromTime('');
                          setNewVetToTime('');
                        }}
                      >
                        <Text style={styles.addVariantText}>+ Add</Text>
                      </TouchableOpacity>
                    </View>
                    {vetSlots.map((sl, idx) => (
                      <View
                        key={sl.id || idx}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          backgroundColor: '#FFFFFF',
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: '#E5E7EB',
                          paddingHorizontal: 10,
                          paddingVertical: 8,
                          marginTop: 8,
                        }}
                      >
                        <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#111827' }}>
                          🕐 {sl.fromTime} → {sl.toTime}
                        </Text>
                        <TouchableOpacity
                          onPress={() => setVetSlots((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Ionicons name="close-circle" size={18} color="#DC2626" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>

                  <Text style={styles.label}>Supported Pet Type *</Text>
                  <TouchableOpacity style={styles.selectBox} onPress={() => setPetDropdownOpen(true)}>
                    <Text style={styles.selectText}>{supportedPetType}</Text>
                    <Ionicons name="chevron-down" size={18} color="#6B7280" />
                  </TouchableOpacity>
                </>
              ) : isBoardingService ? (
                <>
                  <Text style={styles.label}>Boarding Hostel / Center Title *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. PawStay Cozy AC & Non-AC Hostel"
                    placeholderTextColor="#9CA3AF"
                    value={name}
                    onChangeText={setName}
                  />

                  <Text style={styles.label}>Supported Pet Type *</Text>
                  <TouchableOpacity style={styles.selectBox} onPress={() => setPetDropdownOpen(true)}>
                    <Text style={styles.selectText}>{supportedPetType}</Text>
                    <Ionicons name="chevron-down" size={18} color="#6B7280" />
                  </TouchableOpacity>

                  <View style={[styles.variantsSection, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                    <Text style={[styles.variantsTitle, { color: '#1E3A8A' }]}>AC Boarding Rates (₹)</Text>
                    <View style={[styles.row, { marginTop: 6 }]}>
                      <View style={[styles.col, { marginRight: 6 }]}>
                        <Text style={styles.label}>1 Hour (₹)</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                          placeholder="150"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={acHourly}
                          onChangeText={setAcHourly}
                        />
                      </View>
                      <View style={[styles.col, { marginRight: 6 }]}>
                        <Text style={styles.label}>1 Day (₹)</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                          placeholder="800"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={acDaily}
                          onChangeText={setAcDaily}
                        />
                      </View>
                      <View style={styles.col}>
                        <Text style={styles.label}>1 Month (₹)</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                          placeholder="18000"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={acMonthly}
                          onChangeText={setAcMonthly}
                        />
                      </View>
                    </View>
                  </View>

                  <View style={[styles.variantsSection, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
                    <Text style={[styles.variantsTitle, { color: '#14532D' }]}>Non-AC Boarding Rates (₹)</Text>
                    <View style={[styles.row, { marginTop: 6 }]}>
                      <View style={[styles.col, { marginRight: 6 }]}>
                        <Text style={styles.label}>1 Hour (₹)</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                          placeholder="100"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={nonAcHourly}
                          onChangeText={setNonAcHourly}
                        />
                      </View>
                      <View style={[styles.col, { marginRight: 6 }]}>
                        <Text style={styles.label}>1 Day (₹)</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                          placeholder="500"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={nonAcDaily}
                          onChangeText={setNonAcDaily}
                        />
                      </View>
                      <View style={styles.col}>
                        <Text style={styles.label}>1 Month (₹)</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                          placeholder="12000"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={nonAcMonthly}
                          onChangeText={setNonAcMonthly}
                        />
                      </View>
                    </View>
                  </View>

                  <View style={styles.variantsSection}>
                    <Text style={styles.variantsTitle}>Boarding Rooms / Slots (AC & Non-AC) *</Text>
                    <Text style={styles.variantsSub}>
                      Add hostel rooms/slots. Customers occupy a slot on booking and you can free it after Check-Out.
                    </Text>
                    <View style={[styles.row, { marginTop: 8 }]}>
                      {['AC', 'Non-AC'].map((rt) => (
                        <TouchableOpacity
                          key={rt}
                          onPress={() => setNewBoardingRoomType(rt)}
                          style={{
                            flex: 1,
                            marginRight: rt === 'AC' ? 8 : 0,
                            paddingVertical: 8,
                            borderRadius: 10,
                            borderWidth: 1,
                            alignItems: 'center',
                            borderColor: newBoardingRoomType === rt ? '#D97706' : '#E5E7EB',
                            backgroundColor: newBoardingRoomType === rt ? '#FEF3C7' : '#FFFFFF',
                          }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '800', color: '#111827' }}>{rt} Room</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <View style={[styles.row, { marginTop: 8, alignItems: 'center' }]}>
                      <TextInput
                        style={[styles.input, { flex: 1, marginRight: 8 }]}
                        placeholder={`Slot Name (e.g. ${newBoardingRoomType} Kennel ${boardingSlots.length + 1})`}
                        placeholderTextColor="#9CA3AF"
                        value={newBoardingSlotName}
                        onChangeText={setNewBoardingSlotName}
                      />
                      <TouchableOpacity
                        style={styles.addVariantBtn}
                        onPress={() => {
                          const sName = newBoardingSlotName.trim() || `${newBoardingRoomType} Kennel ${boardingSlots.length + 1}`;
                          setBoardingSlots((prev) => [
                            ...prev,
                            {
                              id: `bs-${Date.now()}-${prev.length}`,
                              name: sName,
                              roomType: newBoardingRoomType,
                              status: 'available',
                              currentOrderId: '',
                              occupiedByPet: '',
                            },
                          ]);
                          setNewBoardingSlotName('');
                        }}
                      >
                        <Text style={styles.addVariantText}>+ Add Slot</Text>
                      </TouchableOpacity>
                    </View>
                    {boardingSlots.map((sl, idx) => (
                      <View
                        key={sl.id || idx}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          backgroundColor: sl.status === 'occupied' ? '#FEF2F2' : '#FFFFFF',
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: sl.status === 'occupied' ? '#FECACA' : '#E5E7EB',
                          paddingHorizontal: 10,
                          paddingVertical: 8,
                          marginTop: 8,
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#111827' }}>
                            {sl.name} ({sl.roomType})
                          </Text>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: sl.status === 'occupied' ? '#DC2626' : '#059669' }}>
                            {sl.status === 'occupied'
                              ? `Occupied${sl.occupiedByPet ? ` (${sl.occupiedByPet})` : ''}`
                              : 'Available / Free'}
                          </Text>
                        </View>
                        {sl.status === 'occupied' && (
                          <TouchableOpacity
                            onPress={() =>
                              setBoardingSlots((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, status: 'available', currentOrderId: '', occupiedByPet: '' } : it
                                )
                              )
                            }
                            style={{ backgroundColor: '#10B981', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, marginRight: 8 }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFFFFF' }}>Check Out</Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity onPress={() => setBoardingSlots((prev) => prev.filter((_, i) => i !== idx))}>
                          <Ionicons name="trash-outline" size={16} color="#DC2626" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                </>
              ) : (
                <>
                  <Text style={styles.label}>Service Package Title *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder={
                      /groom|spa/i.test(serviceCategory)
                        ? 'e.g. Full Bath, Haircut & Nail Styling'
                        : `e.g. ${serviceCategory} Package`
                    }
                    placeholderTextColor="#9CA3AF"
                    value={name}
                    onChangeText={setName}
                  />

                  {!isCategoryLockedFromTab && (
                    <>
                      <Text style={styles.label}>Service Category *</Text>
                      <TouchableOpacity style={styles.selectBox} onPress={() => setCatDropdownOpen(true)}>
                        <Text style={styles.selectText}>
                          {serviceCategory === '__custom__' ? '+ Custom Category (Admin Approval)' : serviceCategory}
                        </Text>
                        <Ionicons name="chevron-down" size={18} color="#6B7280" />
                      </TouchableOpacity>
                    </>
                  )}
                  {serviceCategory === '__custom__' && (
                    <View style={{ marginTop: 8 }}>
                      <TextInput
                        style={[styles.input, { backgroundColor: '#FFFBEB', borderColor: '#F59E0B' }]}
                        placeholder="Enter custom service category"
                        placeholderTextColor="#9CA3AF"
                        value={customServiceCategory}
                        onChangeText={setCustomServiceCategory}
                      />
                      <Text style={{ fontSize: 11, color: '#B45309', fontWeight: '600', marginTop: 4 }}>
                        Service will stay in Pending status until Admin approves this custom category.
                      </Text>
                    </View>
                  )}

                  <Text style={styles.label}>Supported Pet Type *</Text>
                  <TouchableOpacity style={styles.selectBox} onPress={() => setPetDropdownOpen(true)}>
                    <Text style={styles.selectText}>{supportedPetType}</Text>
                    <Ionicons name="chevron-down" size={18} color="#6B7280" />
                  </TouchableOpacity>

                  <View style={styles.row}>
                    <View style={[styles.col, { marginRight: 8 }]}>
                      <Text style={styles.label}>Base Price (₹) *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="999"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="numeric"
                        value={price}
                        onChangeText={setPrice}
                      />
                    </View>
                    <View style={[styles.col, isChannelEligibleService ? { marginRight: 8 } : null]}>
                      <Text style={styles.label}>Strike MRP (₹)</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="1299"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="numeric"
                        value={mrp}
                        onChangeText={setMrp}
                      />
                    </View>
                    {isChannelEligibleService && (
                      <View style={styles.col}>
                        <Text style={styles.label}>Visiting Fee (₹)</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="99"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={visitingFee}
                          onChangeText={setVisitingFee}
                        />
                      </View>
                    )}
                  </View>
                </>
              )}

              {(isVetService || isBoardingService) && (
                <View style={[styles.variantsSection, { backgroundColor: '#F8FAFC', borderColor: '#CBD5E1' }]}>
                  <Text style={styles.variantsTitle}>
                    {isVetService ? 'Veterinary Clinic Location *' : 'Pet Boarding Hostel Location *'}
                  </Text>
                  <Text style={styles.variantsSub}>
                    Pin the exact Clinic / Hostel address if different from your main Pet Store (editable anytime).
                  </Text>
                  <TouchableOpacity
                    style={[styles.addVariantBtn, { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 14, paddingVertical: 8 }]}
                    onPress={handleDetectServiceGPS}
                    disabled={detectingSvcGps}
                  >
                    <Ionicons name="locate" size={15} color="#FFFFFF" />
                    <Text style={styles.addVariantText}>
                      {detectingSvcGps ? 'Detecting GPS...' : 'Locate Me (Current GPS)'}
                    </Text>
                  </TouchableOpacity>

                  <View style={[styles.row, { marginTop: 8, alignItems: 'center' }]}>
                    <TextInput
                      style={[styles.input, { flex: 1, marginRight: 8 }]}
                      placeholder="Paste Google Maps link (short or long)..."
                      placeholderTextColor="#9CA3AF"
                      value={svcMapsLinkInput}
                      onChangeText={setSvcMapsLinkInput}
                    />
                    <TouchableOpacity
                      style={[styles.addVariantBtn, { backgroundColor: '#0F172A' }]}
                      onPress={handleExtractServiceMapsLink}
                      disabled={detectingSvcGps}
                    >
                      <Text style={styles.addVariantText}>Extract</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.label}>Full Clinic / Hostel Address</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                    placeholder="Street, Landmark, Area, City"
                    placeholderTextColor="#9CA3AF"
                    value={svcLocAddress}
                    onChangeText={setSvcLocAddress}
                  />
                  {!!(svcLocLat && svcLocLng) && (
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#059669', marginTop: 6 }}>
                      📍 Pinned: {svcLocLat}, {svcLocLng}
                    </Text>
                  )}
                </View>
              )}
            </>
          )}

          {mode === 'retail' && (
            <>
              <Text style={styles.label}>Category / Subcategory *</Text>
              <TouchableOpacity style={styles.selectBox} onPress={() => setCatDropdownOpen(true)}>
                <Text style={styles.selectText}>
                  {category === '__custom__' ? '+ Custom Category (Admin Approval)' : category}
                </Text>
                <Ionicons name="chevron-down" size={18} color="#6B7280" />
              </TouchableOpacity>
              {category === '__custom__' && (
                <View style={{ marginTop: 8 }}>
                  <TextInput
                    style={[styles.input, { backgroundColor: '#FFFBEB', borderColor: '#F59E0B' }]}
                    placeholder="Enter custom category name"
                    placeholderTextColor="#9CA3AF"
                    value={customCategory}
                    onChangeText={setCustomCategory}
                  />
                  <Text style={{ fontSize: 11, color: '#B45309', fontWeight: '600', marginTop: 4 }}>
                    Product will stay in Pending status until Admin approves this category.
                  </Text>
                </View>
              )}

              {isPetSaleSubcategory ? (
                <>
                  <View style={styles.row}>
                    <View style={[styles.col, { marginRight: 10 }]}>
                      <Text style={styles.label}>Amount (₹) *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="8499"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="numeric"
                        value={price}
                        onChangeText={setPrice}
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Stock Quantity *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="1"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="numeric"
                        value={stock}
                        onChangeText={setStock}
                      />
                    </View>
                  </View>

                  <Text style={styles.label}>Pet Type *</Text>
                  <TouchableOpacity style={styles.selectBox} onPress={() => setPetDropdownOpen(true)}>
                    <Text style={styles.selectText}>{petType}</Text>
                    <Ionicons name="chevron-down" size={18} color="#6B7280" />
                  </TouchableOpacity>

                  <View style={styles.petHighlightBox}>
                    <View style={styles.row}>
                      <View style={[styles.col, { marginRight: 10 }]}>
                        <Text style={styles.label}>Breed *</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                          placeholder="e.g. Golden Retriever"
                          placeholderTextColor="#9CA3AF"
                          value={breed}
                          onChangeText={setBreed}
                        />
                      </View>
                      <View style={styles.col}>
                        <Text style={styles.label}>Age (years) *</Text>
                        <TextInput
                          style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                          placeholder="e.g. 1.5"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="decimal-pad"
                          value={ageYears}
                          onChangeText={setAgeYears}
                        />
                      </View>
                    </View>
                  </View>

                  <Text style={styles.label}>Pet Description</Text>
                  <TextInput
                    style={[styles.input, styles.textArea]}
                    placeholder="Vaccination status, temperament, diet, health notes..."
                    placeholderTextColor="#9CA3AF"
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    value={description}
                    onChangeText={setDescription}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.label}>Product Full Title *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Royal Canin Maxi Adult Dry Dog Food 4kg"
                    placeholderTextColor="#9CA3AF"
                    value={name}
                    onChangeText={setName}
                  />

                  <Text style={styles.label}>Brand Name</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Royal Canin"
                    placeholderTextColor="#9CA3AF"
                    value={brand}
                    onChangeText={setBrand}
                  />

                  <View style={styles.row}>
                    <View style={[styles.col, { marginRight: 10 }]}>
                      <Text style={styles.label}>Selling Price (₹) *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="849"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="numeric"
                        value={price}
                        onChangeText={setPrice}
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>MRP (₹)</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="999"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="numeric"
                        value={mrp}
                        onChangeText={setMrp}
                      />
                    </View>
                  </View>

                  <Text style={styles.label}>Stock Quantity</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="25"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="numeric"
                    value={stock}
                    onChangeText={setStock}
                  />

                  <Text style={styles.label}>Pet Type</Text>
                  <TouchableOpacity style={styles.selectBox} onPress={() => setPetDropdownOpen(true)}>
                    <Text style={styles.selectText}>{petType}</Text>
                    <Ionicons name="chevron-down" size={18} color="#6B7280" />
                  </TouchableOpacity>

                  <View style={styles.variantsSection}>
                    <View style={styles.variantsHeader}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.variantsTitle}>Pack Sizes / Quantities (Optional)</Text>
                        <Text style={styles.variantsSub}>
                          e.g. 1 kg, 2 kg, 200 ml, 1 Piece. Leave empty if not needed.
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.addVariantBtn}
                        onPress={() => setVariants((prev) => [...prev, { label: '', price: '', mrp: '' }])}
                      >
                        <Ionicons name="add" size={15} color="#FFFFFF" />
                        <Text style={styles.addVariantText}>Add Size</Text>
                      </TouchableOpacity>
                    </View>

                    {variants.map((v, idx) => (
                      <View key={idx} style={styles.variantCard}>
                        <View style={styles.variantTopRow}>
                          <TextInput
                            style={[styles.input, { flex: 1, marginRight: 8 }]}
                            placeholder="Size / Qty (e.g. 1 kg, 200 ml, 1 Piece)"
                            placeholderTextColor="#9CA3AF"
                            value={v.label}
                            onChangeText={(txt) =>
                              setVariants((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, label: txt } : item))
                              )
                            }
                          />
                          <TouchableOpacity
                            style={styles.removeVariantBtn}
                            onPress={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                          >
                            <Ionicons name="trash-outline" size={18} color="#DC2626" />
                          </TouchableOpacity>
                        </View>
                        <View style={[styles.row, { marginTop: 8 }]}>
                          <View style={[styles.col, { marginRight: 8 }]}>
                            <TextInput
                              style={styles.input}
                              placeholder="Selling Price (₹)"
                              placeholderTextColor="#9CA3AF"
                              keyboardType="numeric"
                              value={v.price}
                              onChangeText={(txt) =>
                                setVariants((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, price: txt } : item))
                                )
                              }
                            />
                          </View>
                          <View style={styles.col}>
                            <TextInput
                              style={styles.input}
                              placeholder="MRP (₹)"
                              placeholderTextColor="#9CA3AF"
                              keyboardType="numeric"
                              value={v.mrp}
                              onChangeText={(txt) =>
                                setVariants((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, mrp: txt } : item))
                                )
                              }
                            />
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>

                  <Text style={styles.label}>Product Description</Text>
                  <TextInput
                    style={[styles.input, styles.textArea]}
                    placeholder="Enter product details, ingredients, feeding guide, benefits..."
                    placeholderTextColor="#9CA3AF"
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                    value={description}
                    onChangeText={setDescription}
                  />
                </>
              )}
            </>
          )}

          <Text style={styles.label}>
            {mode === 'services' ? 'Service Image *' : 'Product Image *'}
          </Text>
          <TouchableOpacity style={styles.uploadBox} onPress={handlePickImage}>
            {image ? (
              <Image source={{ uri: image }} style={styles.previewImg} />
            ) : (
              <View style={styles.uploadEmpty}>
                <View style={styles.uploadIconCircle}>
                  <Ionicons name="image-outline" size={24} color="#D97706" />
                </View>
                <Text style={styles.uploadTitle}>Tap to upload from gallery</Text>
                <Text style={styles.uploadSub}>JPG, PNG · Saved to Cloudinary</Text>
              </View>
            )}
          </TouchableOpacity>

          {mode === 'services' && (
            <>
              <Text style={styles.label}>Service Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Describe this service package, process, products used..."
                placeholderTextColor="#9CA3AF"
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                value={description}
                onChangeText={setDescription}
              />

              <Text style={styles.label}>Features & Inclusions (One per line)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder={'Warm Hydrobath with Herbal Shampoo\nBlow Dry & Coat Brush\nNail Trim & Ear Cleansing'}
                placeholderTextColor="#9CA3AF"
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                value={featuresText}
                onChangeText={setFeaturesText}
              />
            </>
          )}

          <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={saving}>
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitBtnText}>{submitLabel}</Text>
            )}
          </TouchableOpacity>

          {editingProduct?.id && (
            <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete} disabled={saving}>
              <Ionicons name="trash-outline" size={18} color="#DC2626" style={{ marginRight: 6 }} />
              <Text style={styles.deleteBtnText}>Delete</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={catDropdownOpen} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setCatDropdownOpen(false)}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {mode === 'services' ? 'Select Service Category' : 'Select Category'}
            </Text>
            {(mode === 'services'
              ? [...platformServiceCategories, '__custom__']
              : [...new Set([...adminCategories, 'Pets for Sale', '__custom__'])]
            ).map((item) => (
              <TouchableOpacity
                key={item}
                style={styles.modalOption}
                onPress={() => {
                  if (mode === 'services') setServiceCategory(item);
                  else setCategory(item);
                  setCatDropdownOpen(false);
                }}
              >
                <Text style={styles.modalOptionText}>
                  {item === '__custom__' ? '+ Custom Category (Admin Approval)' : item}
                </Text>
                {(mode === 'services' ? serviceCategory : category) === item && (
                  <Ionicons name="checkmark" size={20} color="#F59E0B" />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal visible={petDropdownOpen} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setPetDropdownOpen(false)}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {mode === 'services' ? 'Select Supported Pet Type' : 'Select Pet Type'}
            </Text>
            {(mode === 'services' ? SERVICE_PET_TYPES : PET_TYPES).map((item) => (
              <TouchableOpacity
                key={item}
                style={styles.modalOption}
                onPress={() => {
                  if (mode === 'services') setSupportedPetType(item);
                  else setPetType(item);
                  setPetDropdownOpen(false);
                }}
              >
                <Text style={styles.modalOptionText}>{item}</Text>
                {(mode === 'services' ? supportedPetType : petType) === item && (
                  <Ionicons name="checkmark" size={20} color="#F59E0B" />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800', color: '#111827', marginHorizontal: 8 },
  scrollBody: { padding: 18, paddingBottom: 140 },
  label: { fontSize: 13, fontWeight: '700', color: '#374151', marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#111827',
  },
  textArea: { minHeight: 96, paddingTop: 12 },
  petHighlightBox: {
    backgroundColor: '#F7FEE7',
    borderRadius: 14,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#ECFCCB',
  },
  channelRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  channelCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  channelCardActive: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  channelTitle: { fontSize: 12, fontWeight: '800', color: '#374151', textAlign: 'center' },
  channelSub: { fontSize: 10, color: '#6B7280', textAlign: 'center', marginTop: 2 },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  selectText: { fontSize: 14, color: '#111827', fontWeight: '600' },
  row: { flexDirection: 'row' },
  col: { flex: 1 },
  variantsSection: {
    marginTop: 14,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 12,
  },
  variantsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  variantsTitle: { fontSize: 13, fontWeight: '800', color: '#111827' },
  variantsSub: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  addVariantBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F59E0B',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  addVariantText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  variantCard: {
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 10,
  },
  variantTopRow: { flexDirection: 'row', alignItems: 'center' },
  removeVariantBtn: {
    width: 40,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadBox: {
    marginTop: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#D1D5DB',
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    minHeight: 130,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  uploadEmpty: { alignItems: 'center', padding: 18 },
  uploadIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  uploadTitle: { fontSize: 13, fontWeight: '700', color: '#111827' },
  uploadSub: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  previewImg: { width: '100%', height: 170, resizeMode: 'cover' },
  submitBtn: {
    backgroundColor: '#F59E0B',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 24,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 14,
    paddingVertical: 13,
    marginTop: 12,
  },
  deleteBtnText: { color: '#DC2626', fontSize: 14, fontWeight: '700' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 18 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 12 },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  modalOptionText: { fontSize: 14, fontWeight: '600', color: '#374151' },
});
