import React, { useState, useEffect } from 'react';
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
import { usePartnerAuth } from '../../context/PartnerAuthContext';
import { reverseGeocodeCoords, resolveGoogleMapsLink } from '../../services/geocoding';
import { colors } from '../../theme/colors';
import SafeScreen from '../../components/SafeScreen';
import HeaderGradient from '../../components/HeaderGradient';
import {
  fetchPetSaleSubscriptionStatus,
  formatSubDate,
} from '../../components/PetSaleSubscriptionModal';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

const CATEGORIES = [
  'Pet Food & Nutrition',
  'Collars, Leashes & Beds',
  'Shampoo, Wipes & Grooming',
  'Pharmacy & Healthcare',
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
  const { partnerUser } = usePartnerAuth();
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
    'Accessories',
  ]);
  const [category, setCategory] = useState(() => {
    const c = (editingProduct?.category || '').toLowerCase();
    if (c === 'pet-sale' || c.includes('pets for sale') || c.includes('pet-sale') || paramMode === 'pets') {
      return 'Pets for Sale';
    }
    return editingProduct?.category || 'Food';
  });
  const [customCategory, setCustomCategory] = useState('');
  const [subCategory, setSubCategory] = useState(editingProduct?.subCategory || '');
  const [suitableBreeds, setSuitableBreeds] = useState(
    Array.isArray(editingProduct?.suitableBreeds) ? editingProduct.suitableBreeds : []
  );
  const [adminBreeds, setAdminBreeds] = useState([]);
  const [adminSubCategoriesMap, setAdminSubCategoriesMap] = useState({});
  const isPetSaleSelected =
    mode === 'pets' ||
    String(category || '').toLowerCase() === 'pets for sale' ||
    String(category || '').toLowerCase() === 'pet-sale';

  const [platformServiceCategories, setPlatformServiceCategories] = useState(SERVICE_CATEGORIES);

  React.useEffect(() => {
    const base = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
    const fetchAdminCats = () => {
      fetch(`${base}/platform/app-categories?t=${Date.now()}`, { cache: 'no-store' })
        .then((r) => r.json())
        .then((res) => {
          const list = res?.productCategories;
          if (Array.isArray(list) && list.length > 0) {
            const filtered = list.filter((c) => {
              const lc = String(c || '').trim().toLowerCase();
              return c && lc !== 'all' && !lc.includes('pets for sale');
            });
            if (!filtered.some((c) => String(c).toLowerCase().includes('accessor'))) {
              filtered.push('Accessories');
            }
            if (filtered.length > 0) {
              setAdminCategories(filtered);
              if (!editingProduct?.category && paramMode !== 'pets') {
                setCategory((prev) =>
                  filtered.some((c) => c.toLowerCase() === String(prev || '').toLowerCase()) ? prev : filtered[0]
                );
              }
            }
          }
          if (Array.isArray(res?.shopByBreeds)) {
            setAdminBreeds(res.shopByBreeds.filter((b) => b && b.isActive !== false));
          }
          if (res?.productSubCategories && typeof res.productSubCategories === 'object') {
            setAdminSubCategoriesMap(res.productSubCategories);
          }
        })
        .catch(() => {});
    };

    fetchAdminCats();
    const unsub = navigation?.addListener?.('focus', fetchAdminCats);
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [navigation, editingProduct?.category, paramMode]);

  React.useEffect(() => {
    const base = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';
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
      : editingProduct?.stockCount !== undefined && editingProduct?.stockCount !== null
        ? String(editingProduct.stockCount)
        : mode === 'pets'
          ? '1'
          : '25'
  );
  const [petType, setPetType] = useState(editingProduct?.petType || PET_TYPES[0]);
  const [weight, setWeight] = useState(editingProduct?.weight || '');
  const [isPopularEssential, setIsPopularEssential] = useState(Boolean(editingProduct?.isPopularEssential));
  const [description, setDescription] = useState(editingProduct?.description || '');
  const [descSelection, setDescSelection] = useState({ start: 0, end: 0 });

  const normalizePastedMobileDesc = (txt = '') =>
    String(txt)
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/^[\t ]*[▪◦●]\s*/gm, '• ')
      .replace(/^[\t ]*o\s+(?=[A-Za-z0-9])/gm, '• ');

  const handleDescriptionChange = (nextRaw) => {
    const normalized = normalizePastedMobileDesc(nextRaw);
    // Auto-continue bullet or numbered list when user hits Enter
    if (normalized.length === description.length + 1) {
      let diffIdx = -1;
      for (let i = 0; i < normalized.length; i++) {
        if (normalized[i] !== description[i]) {
          diffIdx = i;
          break;
        }
      }
      if (diffIdx >= 0 && normalized[diffIdx] === '\n') {
        const lineStart = normalized.lastIndexOf('\n', Math.max(0, diffIdx - 1)) + 1;
        const prevLine = normalized.slice(lineStart, diffIdx);
        const numMatch = /^(\d+)([.)])\s+(.*)$/.exec(prevLine);
        const bulletMatch = /^([•\-*])\s+(.*)$/.exec(prevLine);
        if (numMatch || bulletMatch) {
          const body = numMatch ? numMatch[3] : bulletMatch[2];
          if (!body.trim()) {
            // Double Enter on empty list marker -> exit list cleanly
            setDescription(normalized.slice(0, lineStart) + '\n' + normalized.slice(diffIdx + 1));
            return;
          }
          const nextPrefix = numMatch ? `${Number(numMatch[1]) + 1}. ` : '• ';
          setDescription(normalized.slice(0, diffIdx + 1) + nextPrefix + normalized.slice(diffIdx + 1));
          return;
        }
      }
    }
    setDescription(normalized);
  };

  const applyDescFormat = (formatMode) => {
    const cur = description || '';
    const stripPrefix = (line) => line.replace(/^\s*(?:\d+[.)]\s*|[•●▪◦\-*]\s+)/, '');

    if (!cur.trim()) {
      setDescription(formatMode === 'numbered' ? '1. ' : formatMode === 'bullet' ? '• ' : '');
      return;
    }

    const start = descSelection?.start ?? 0;
    const end = descSelection?.end ?? cur.length;
    const hasSel = end > start;
    const rangeStart = hasSel ? cur.lastIndexOf('\n', Math.max(0, start - 1)) + 1 : 0;
    const nextNl = hasSel ? cur.indexOf('\n', end) : -1;
    const rangeEnd = hasSel ? (nextNl === -1 ? cur.length : nextNl) : cur.length;

    const slice = cur.slice(rangeStart, rangeEnd);
    let numCounter = 1;
    const transformed = slice
      .split('\n')
      .map((line) => {
        if (!line.trim()) return '';
        const clean = stripPrefix(line).trim();
        if (formatMode === 'numbered') return `${numCounter++}. ${clean}`;
        if (formatMode === 'bullet') return `• ${clean}`;
        return clean;
      })
      .join('\n');

    setDescription(cur.slice(0, rangeStart) + transformed + cur.slice(rangeEnd));
  };

  const renderDescriptionEditor = (labelText, placeholderText, numberOfLines = 4) => (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 14, marginBottom: 6 }}>
        <Text style={[styles.label, { marginTop: 0, marginBottom: 0 }]}>{labelText}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          <TouchableOpacity
            onPress={() => applyDescFormat('numbered')}
            style={{ paddingHorizontal: 7, paddingVertical: 3.5, borderRadius: 6, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A' }}
          >
            <Text style={{ fontSize: 10, fontWeight: '800', color: '#92400E' }}>1. Numbered</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => applyDescFormat('bullet')}
            style={{ paddingHorizontal: 7, paddingVertical: 3.5, borderRadius: 6, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#CBD5E1' }}
          >
            <Text style={{ fontSize: 10, fontWeight: '800', color: '#1E293B' }}>• Bullets</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => applyDescFormat('paragraph')}
            style={{ paddingHorizontal: 7, paddingVertical: 3.5, borderRadius: 6, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#CBD5E1' }}
          >
            <Text style={{ fontSize: 10, fontWeight: '800', color: '#475569' }}>¶ Para</Text>
          </TouchableOpacity>
        </View>
      </View>
      <TextInput
        style={[styles.input, styles.textArea, { minHeight: numberOfLines >= 4 ? 110 : 92 }]}
        placeholder={placeholderText}
        placeholderTextColor="#9CA3AF"
        multiline
        numberOfLines={numberOfLines}
        textAlignVertical="top"
        value={description}
        onChangeText={handleDescriptionChange}
        onSelectionChange={(e) => setDescSelection(e.nativeEvent.selection)}
      />
    </>
  );
  const [variants, setVariants] = useState(
    Array.isArray(editingProduct?.variants)
      ? editingProduct.variants.map((v) => ({
          label: v.label || '',
          price: v.price ? String(v.price) : '',
          mrp: v.mrp ? String(v.mrp) : '',
          stock:
            v.stock !== undefined && v.stock !== null && v.stock !== ''
              ? String(v.stock)
              : editingProduct?.stock !== undefined && editingProduct?.stock !== null
                ? String(editingProduct.stock)
                : '0',
        }))
      : []
  );
  const [pricingMode, setPricingMode] = useState(() => {
    if (editingProduct) {
      return Array.isArray(editingProduct?.variants) && editingProduct.variants.length > 0
        ? 'sizes'
        : 'manual';
    }
    return null;
  });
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
  const [petSubStatus, setPetSubStatus] = useState(null);

  useEffect(() => {
    if (!isPetSaleSelected || mode === 'services') return undefined;
    const syncSub = () => {
      fetchPetSaleSubscriptionStatus()
        .then((s) => { if (s) setPetSubStatus(s); })
        .catch(() => {});
    };
    syncSub();
    const unsub = navigation.addListener('focus', syncSub);
    return unsub;
  }, [navigation, isPetSaleSelected, mode]);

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
    editingProduct?.petType || (/board|hostel|daycare|van/i.test(String(initialServiceCat || '')) ? SERVICE_PET_TYPES[0] : '')
  );
  const [visitingFee, setVisitingFee] = useState(
    editingProduct?.visitingFee ? String(editingProduct.visitingFee) : ''
  );
  const isChannelEligibleService = /vet|clinic|groom|spa|vaccin/i.test(String(serviceCategory || ''));
  const isVetService = mode === 'services' && /vet|clinic|vaccin/i.test(String(serviceCategory || ''));
  const isBoardingService = mode === 'services' && /board|hostel|daycare/i.test(String(serviceCategory || ''));
  const isGroomingService = mode === 'services' && /groom|spa/i.test(String(serviceCategory || ''));
  const needsServiceLocation = isVetService || isBoardingService || isGroomingService;
  const [groomingVariants, setGroomingVariants] = useState(() => {
    if (editingProduct && Array.isArray(editingProduct.variants) && editingProduct.variants.length > 0) {
      return editingProduct.variants.map((v) => ({
        label: v.label || '',
        price: v.price ? String(v.price) : '',
      }));
    }
    return [{ label: '', price: '' }];
  });

  // Veterinary Clinic Consultancy Contact & Slots (never auto-fill store owner details)
  const [vetName, setVetName] = useState(
    editingProduct?.consultationContact?.name || editingProduct?.name || ''
  );
  const [vetPhone, setVetPhone] = useState(
    editingProduct?.consultationContact?.phone || ''
  );
  const [vetEmail, setVetEmail] = useState(
    editingProduct?.consultationContact?.email || ''
  );
  const [availableSlots, setAvailableSlots] = useState(
    Array.isArray(editingProduct?.availableSlots) && editingProduct.availableSlots.length > 0
      ? editingProduct.availableSlots
      : [
          { id: 'slot-1', fromTime: '09:00 AM', toTime: '10:00 AM', label: '09:00 AM - 10:00 AM' },
          { id: 'slot-2', fromTime: '11:00 AM', toTime: '12:00 PM', label: '11:00 AM - 12:00 PM' },
          { id: 'slot-3', fromTime: '04:00 PM', toTime: '05:00 PM', label: '04:00 PM - 05:00 PM' },
        ]
  );
  const [slotFromTime, setSlotFromTime] = useState('');
  const [slotToTime, setSlotToTime] = useState('');

  // Pet Boarding AC / Non-AC Pricing & Capacity Slots
  const [boardingPricing, setBoardingPricing] = useState({
    nonAc: {
      hour: editingProduct?.boardingConfig?.pricing?.nonAc?.hour ? String(editingProduct.boardingConfig.pricing.nonAc.hour) : '',
      day: editingProduct?.boardingConfig?.pricing?.nonAc?.day ? String(editingProduct.boardingConfig.pricing.nonAc.day) : '',
      month: editingProduct?.boardingConfig?.pricing?.nonAc?.month ? String(editingProduct.boardingConfig.pricing.nonAc.month) : '',
    },
    ac: {
      hour: editingProduct?.boardingConfig?.pricing?.ac?.hour ? String(editingProduct.boardingConfig.pricing.ac.hour) : '',
      day: editingProduct?.boardingConfig?.pricing?.ac?.day ? String(editingProduct.boardingConfig.pricing.ac.day) : '',
      month: editingProduct?.boardingConfig?.pricing?.ac?.month ? String(editingProduct.boardingConfig.pricing.ac.month) : '',
    },
  });
  const [nonAcSlotsCount, setNonAcSlotsCount] = useState(() => {
    const cap = editingProduct?.boardingConfig?.capacity?.nonAc;
    if (cap !== undefined && cap !== null) return Number(cap) > 0 ? String(Number(cap)) : '';
    const legacy = Array.isArray(editingProduct?.boardingConfig?.slots)
      ? editingProduct.boardingConfig.slots.filter((s) => s.roomType !== 'AC').length
      : 0;
    return legacy > 0 ? String(legacy) : '';
  });
  const [acSlotsCount, setAcSlotsCount] = useState(() => {
    const cap = editingProduct?.boardingConfig?.capacity?.ac;
    if (cap !== undefined && cap !== null) return Number(cap) > 0 ? String(Number(cap)) : '';
    const legacy = Array.isArray(editingProduct?.boardingConfig?.slots)
      ? editingProduct.boardingConfig.slots.filter((s) => s.roomType === 'AC').length
      : 0;
    return legacy > 0 ? String(legacy) : '';
  });
  const [nonAcOccupied, setNonAcOccupied] = useState(() => {
    const occ = editingProduct?.boardingConfig?.occupied?.nonAc;
    if (occ !== undefined && occ !== null) return Math.max(0, Number(occ) || 0);
    return Array.isArray(editingProduct?.boardingConfig?.slots)
      ? editingProduct.boardingConfig.slots.filter((s) => s.roomType !== 'AC' && s.isOccupied).length
      : 0;
  });
  const [acOccupied, setAcOccupied] = useState(() => {
    const occ = editingProduct?.boardingConfig?.occupied?.ac;
    if (occ !== undefined && occ !== null) return Math.max(0, Number(occ) || 0);
    return Array.isArray(editingProduct?.boardingConfig?.slots)
      ? editingProduct.boardingConfig.slots.filter((s) => s.roomType === 'AC' && s.isOccupied).length
      : 0;
  });

  // Separate Location for Veterinary Clinic & Pet Boarding Hostel
  const [serviceLocAddress, setServiceLocAddress] = useState(
    editingProduct?.serviceLocation?.address || ''
  );
  const [serviceLocCity, setServiceLocCity] = useState(
    editingProduct?.serviceLocation?.city || ''
  );
  const [serviceLocLat, setServiceLocLat] = useState(
    editingProduct?.serviceLocation?.lat ?? null
  );
  const [serviceLocLng, setServiceLocLng] = useState(
    editingProduct?.serviceLocation?.lng ?? null
  );
  const [serviceMapsLink, setServiceMapsLink] = useState(
    editingProduct?.serviceLocation?.mapLink || ''
  );
  const [serviceStoreImage, setServiceStoreImage] = useState(
    editingProduct?.serviceLocation?.storeImage || ''
  );
  const [petImages, setPetImages] = useState(() => {
    const arr = Array.isArray(editingProduct?.images)
      ? editingProduct.images.filter((u) => typeof u === 'string' && u.trim())
      : [];
    if (arr.length === 0 && editingProduct?.image) arr.push(editingProduct.image);
    return arr.slice(0, 3);
  });
  const [locatingGps, setLocatingGps] = useState(false);

  const handleLocateServiceGPS = async () => {
    setLocatingGps(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Needed', 'Please allow location permission.');
        setLocatingGps(false);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      setServiceLocLat(lat);
      setServiceLocLng(lng);
      setServiceMapsLink(`https://www.google.com/maps?q=${lat},${lng}`);
      const geo = await reverseGeocodeCoords(lat, lng);
      setServiceLocAddress(geo?.formattedAddress || geo?.area || `${lat}, ${lng}`);
      if (geo?.city) setServiceLocCity(geo.city);
      Alert.alert('Location Pinned', 'GPS coordinates captured successfully!');
    } catch (e) {
      Alert.alert('GPS Error', 'Could not detect GPS location.');
    } finally {
      setLocatingGps(false);
    }
  };

  const handlePinServiceMapsLink = async () => {
    const trimmed = serviceMapsLink.trim();
    if (!trimmed) {
      Alert.alert('Required', 'Paste a Google Maps link first.');
      return;
    }
    setLocatingGps(true);
    try {
      const resolved = await resolveGoogleMapsLink(trimmed);
      if (!resolved) {
        Alert.alert('Invalid Link', 'Could not extract coordinates from this Google Maps link.');
        setLocatingGps(false);
        return;
      }
      setServiceLocLat(Number(resolved.lat));
      setServiceLocLng(Number(resolved.lng));
      setServiceLocAddress(resolved.formattedAddress || `${resolved.lat}, ${resolved.lng}`);
      if (resolved.city) setServiceLocCity(resolved.city);
      Alert.alert('Pinned!', 'Location extracted from Google Maps link.');
    } catch (_) {
      Alert.alert('Error', 'Could not resolve Google Maps link.');
    } finally {
      setLocatingGps(false);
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

  const handlePickStoreImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload a store/salon image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [16, 10],
      quality: 0.5,
      base64: true,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const fallbackDataUri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
    setServiceStoreImage(fallbackDataUri);

    try {
      const formData = new FormData();
      formData.append('image', {
        uri: asset.uri,
        type: asset.mimeType || 'image/jpeg',
        name: `store_${Date.now()}.jpg`,
      });
      const res = await fetch('https://pawsnear.com/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      const cloudUrl = data?.url || data?.imageUrl || data?.secure_url;
      if (cloudUrl) setServiceStoreImage(cloudUrl);
    } catch (_) {}
  };

  const handlePickPetImage = async (slotIdx) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload pet photos.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.5,
      base64: true,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const fallbackDataUri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;

    setPetImages((prev) => {
      const next = [...prev];
      next[slotIdx] = fallbackDataUri;
      const cleaned = next.filter(Boolean).slice(0, 3);
      if (cleaned[0]) setImage(cleaned[0]);
      return cleaned;
    });

    try {
      const formData = new FormData();
      formData.append('image', {
        uri: asset.uri,
        type: asset.mimeType || 'image/jpeg',
        name: `pet_${slotIdx}_${Date.now()}.jpg`,
      });
      const res = await fetch('https://pawsnear.com/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      const cloudUrl = data?.url || data?.imageUrl || data?.secure_url;
      if (cloudUrl) {
        setPetImages((prev) => {
          const next = [...prev];
          next[slotIdx] = cloudUrl;
          const cleaned = next.filter(Boolean).slice(0, 3);
          if (cleaned[0]) setImage(cleaned[0]);
          return cleaned;
        });
      }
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

    if (isPetSaleSelected) {
      const freshSub = await fetchPetSaleSubscriptionStatus().catch(() => petSubStatus);
      if (freshSub) setPetSubStatus(freshSub);
      if (!freshSub?.hasActiveSubscription) {
        navigation.navigate('PetSaleSubscription', {
          nextAction: 'back',
          initialStatus: freshSub || petSubStatus,
        });
        return;
      }
      if (!price.trim() || !breed.trim() || !ageYears.trim()) {
        Alert.alert('Required', 'Please enter Amount, Breed, and Age (years).');
        return;
      }
      const cleanedPetImages = petImages.filter((u) => typeof u === 'string' && u.trim()).slice(0, 3);
      const mainPetImg = cleanedPetImages[0] || image || '';
      payload = {
        name: `${breed.trim()} (${petType})`,
        type: 'product',
        category: 'pet-sale',
        price: Number(price),
        mrp: Number(price),
        stock: stock === '' ? 0 : Math.max(0, Number(stock)),
        petType,
        breed: breed.trim(),
        age: ageYears.trim(),
        ageYears: Number(ageYears) || 0,
        description: description.trim(),
        image: mainPetImg,
        primaryImage: mainPetImg,
        images: cleanedPetImages.length > 0 ? cleanedPetImages : (mainPetImg ? [mainPetImg] : []),
        consultationContact: {
          name: vetName.trim(),
          phone: vetPhone.trim(),
          email: vetEmail.trim(),
        },
        serviceLocation: {
          address: serviceLocAddress.trim(),
          city: serviceLocCity.trim(),
          lat: serviceLocLat !== null && serviceLocLat !== '' ? Number(serviceLocLat) : null,
          lng: serviceLocLng !== null && serviceLocLng !== '' ? Number(serviceLocLng) : null,
          mapLink: serviceMapsLink.trim(),
          storeImage: serviceStoreImage || '',
        },
      };
    } else if (mode === 'services') {
      const isCustomSvc = serviceCategory === '__custom__';
      if (isCustomSvc && !customServiceCategory.trim()) {
        Alert.alert('Required', 'Please enter your Custom Service Category.');
        return;
      }
      const resolvedSvcCat = isCustomSvc ? customServiceCategory.trim() : serviceCategory;

      if (isVetService) {
        if (!vetName.trim() || !vetPhone.trim() || !vetEmail.trim() || !price.trim()) {
          Alert.alert('Required', 'Please enter Clinic/Doctor Name, Phone, Email & Slot Booking Fee.');
          return;
        }
        if (availableSlots.length === 0) {
          Alert.alert('Required', 'Please add at least one available From–To consultation slot.');
          return;
        }
      } else if (isBoardingService) {
        if (!name.trim()) {
          Alert.alert('Required', 'Please enter Pet Boarding Hostel Name.');
          return;
        }
        const ratesList = [
          Number(boardingPricing.nonAc.hour),
          Number(boardingPricing.nonAc.day),
          Number(boardingPricing.nonAc.month),
          Number(boardingPricing.ac.hour),
          Number(boardingPricing.ac.day),
          Number(boardingPricing.ac.month),
        ].filter((n) => n > 0);
        if (ratesList.length === 0) {
          Alert.alert('Required', 'Please enter at least one AC or Non-AC hourly/daily/monthly rate.');
          return;
        }
        const nonAcCapNum = Math.max(0, Math.floor(Number(nonAcSlotsCount) || 0));
        const acCapNum = Math.max(0, Math.floor(Number(acSlotsCount) || 0));
        if (nonAcCapNum + acCapNum <= 0) {
          Alert.alert('Required', 'Please enter Non-AC or AC total slots (e.g. 20).');
          return;
        }
      } else if (isGroomingService) {
        if (!name.trim()) {
          Alert.alert('Required', 'Please enter Service Package Title.');
          return;
        }
        if (!supportedPetType.trim()) {
          Alert.alert('Required', 'Please enter Supported Pet Type.');
          return;
        }
        const validGroom = groomingVariants.filter((v) => v.label.trim() && Number(v.price) > 0);
        if (validGroom.length === 0) {
          Alert.alert('Required', 'Please add at least one Breed / Size package with an Amount (₹).');
          return;
        }
      } else if (!name.trim() || !price.trim()) {
        Alert.alert('Required', 'Please enter Service Package Title and Base Price.');
        return;
      } else if (!supportedPetType.trim()) {
        Alert.alert('Required', 'Please enter Supported Pet Type.');
        return;
      }

      const cleanedGroomVariants = isGroomingService
        ? groomingVariants
            .filter((v) => v.label.trim() && Number(v.price) > 0)
            .map((v) => ({
              label: v.label.trim(),
              price: Number(v.price),
              mrp: Number(v.price),
              stock: 99,
            }))
        : [];
      const groomMinPrice = cleanedGroomVariants.length > 0
        ? Math.min(...cleanedGroomVariants.map((v) => v.price))
        : 0;

      const boardingMinPrice = isBoardingService
        ? Math.min(
            ...[
              Number(boardingPricing.nonAc.day),
              Number(boardingPricing.ac.day),
              Number(boardingPricing.nonAc.hour),
              Number(boardingPricing.ac.hour),
              Number(boardingPricing.nonAc.month),
              Number(boardingPricing.ac.month),
            ].filter((n) => n > 0)
          )
        : 0;

      const resolvedServicePrice = isBoardingService
        ? (Number.isFinite(boardingMinPrice) ? boardingMinPrice : 0)
        : isGroomingService
          ? groomMinPrice
          : Number(price);

      payload = {
        name: isVetService ? (name.trim() || vetName.trim()) : name.trim(),
        type: 'service',
        category: `Service - ${resolvedSvcCat}`,
        serviceCategory: resolvedSvcCat,
        isCustomCategory: isCustomSvc,
        deliveryChannel: isChannelEligibleService ? deliveryChannel : 'clinic',
        petType: supportedPetType.trim() || 'Dogs & Cats',
        price: resolvedServicePrice,
        mrp: isBoardingService || isGroomingService
          ? resolvedServicePrice
          : mrp
            ? Number(mrp)
            : resolvedServicePrice,
        visitingFee: isChannelEligibleService && deliveryChannel !== 'clinic' && visitingFee ? Number(visitingFee) : 0,
        stock: 99,
        ...(isGroomingService ? { variants: cleanedGroomVariants } : {}),
        features: [],
        description: description.trim(),
        image: image || '',
        ...(isVetService || isGroomingService
          ? {
              consultationContact: {
                name: vetName.trim() || name.trim(),
                phone: vetPhone.trim(),
                email: vetEmail.trim(),
              },
            }
          : {}),
        ...(isVetService ? { availableSlots } : {}),
        ...(isBoardingService
          ? {
              boardingConfig: {
                pricing: {
                  nonAc: {
                    hour: Number(boardingPricing.nonAc.hour) || 0,
                    day: Number(boardingPricing.nonAc.day) || 0,
                    month: Number(boardingPricing.nonAc.month) || 0,
                  },
                  ac: {
                    hour: Number(boardingPricing.ac.hour) || 0,
                    day: Number(boardingPricing.ac.day) || 0,
                    month: Number(boardingPricing.ac.month) || 0,
                  },
                },
                capacity: {
                  nonAc: Math.max(0, Math.floor(Number(nonAcSlotsCount) || 0)),
                  ac: Math.max(0, Math.floor(Number(acSlotsCount) || 0)),
                },
                occupied: {
                  nonAc: Math.max(0, Math.floor(Number(nonAcOccupied) || 0)),
                  ac: Math.max(0, Math.floor(Number(acOccupied) || 0)),
                },
                slots: [],
              },
            }
          : {}),
        ...(needsServiceLocation
          ? {
              serviceLocation: {
                address: serviceLocAddress.trim(),
                city: serviceLocCity.trim(),
                lat: serviceLocLat !== null && serviceLocLat !== '' ? Number(serviceLocLat) : null,
                lng: serviceLocLng !== null && serviceLocLng !== '' ? Number(serviceLocLng) : null,
                mapLink: serviceMapsLink.trim(),
                storeImage: serviceStoreImage || '',
              },
            }
          : {}),
      };
    } else {
      if (!name.trim()) {
        Alert.alert('Required', 'Please enter Product Full Title.');
        return;
      }
      if (category === '__custom__' && !customCategory.trim()) {
        Alert.alert('Required', 'Please enter your Custom Category Name.');
        return;
      }
      if (!pricingMode) {
        Alert.alert('Required', 'Please select either Manual Price or Pack Sizes / Quantities.');
        return;
      }
      const isSizesMode = pricingMode === 'sizes';
      if (isSizesMode) {
        if (variants.length === 0) {
          Alert.alert('Required', 'Please add at least one Pack Size with Selling Price and Stock.');
          return;
        }
        const hasInvalidVariant = variants.some(
          (v) =>
            !v.label.trim() ||
            !(Number(v.price) > 0) ||
            String(v.stock ?? '').trim() === '' ||
            Number(v.stock) < 0 ||
            Number.isNaN(Number(v.stock))
        );
        if (hasInvalidVariant) {
          Alert.alert('Required', 'Please enter Size / Qty, Selling Price, and Stock quantity for all added pack sizes.');
          return;
        }
      } else if (!price.trim() || !(Number(price) > 0)) {
        Alert.alert('Required', 'Please enter Selling Price.');
        return;
      }
      const isCustom = category === '__custom__';
      const cleanedVariants = isSizesMode
        ? variants
            .filter((v) => v.label.trim() && Number(v.price) > 0)
            .map((v) => ({
              label: v.label.trim(),
              price: Number(v.price),
              mrp: Number(v.mrp) || Number(v.price),
              stock: Math.max(0, Number(v.stock) || 0),
            }))
        : [];
      const baseVariant = cleanedVariants.length > 0
        ? cleanedVariants.reduce((min, v) => (v.price < min.price ? v : min), cleanedVariants[0])
        : null;
      const resolvedTotalStock = isSizesMode
        ? cleanedVariants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
        : (stock === '' ? 0 : Math.max(0, Number(stock)));
      payload = {
        name: name.trim(),
        brand: brand.trim(),
        category: isCustom ? customCategory.trim() : category,
        subCategory: String(subCategory || '').trim(),
        suitableBreeds: Array.isArray(suitableBreeds) ? suitableBreeds : [],
        isCustomCategory: isCustom,
        price: baseVariant ? baseVariant.price : Number(price),
        mrp: baseVariant ? baseVariant.mrp : (mrp ? Number(mrp) : Number(price)),
        stock: resolvedTotalStock,
        petType: editingProduct?.petType || 'All Pets',
        weight: weight.trim(),
        isPopularEssential: Boolean(isPopularEssential),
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
      if (/subscription/i.test(e?.message || '')) {
        navigation.navigate('PetSaleSubscription', {
          nextAction: 'back',
          initialStatus: petSubStatus,
        });
      } else {
        Alert.alert('Error', e.message || 'Could not save.');
      }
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
    isPetSaleSelected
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
      : isPetSaleSelected
        ? 'Post Pet for Sale'
        : 'Post Product to Store';

  return (
    <SafeScreen style={styles.container} backgroundColor="#FFFFFF" rawTop edges={['bottom']}>
      <HeaderGradient style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color="#18242B" />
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
      </HeaderGradient>

      <KeyboardAvoidingView
        enabled={Platform.OS === 'ios'}
        style={{ flex: 1 }}
        behavior="padding"
      >
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {mode !== 'services' && mode !== 'pets' && !isPetSaleSelected && (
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

              {/* Optional Sub-Category (None by default) */}
              {(() => {
                const matchKey = Object.keys(adminSubCategoriesMap || {}).find(
                  (k) => k.toLowerCase() === String(category || '').toLowerCase()
                );
                const opts = matchKey && Array.isArray(adminSubCategoriesMap[matchKey]) ? adminSubCategoriesMap[matchKey] : [];
                if (opts.length === 0) return null;
                return (
                  <View style={{ marginTop: 12 }}>
                    <Text style={styles.label}>Sub-Category (Optional — leave as None if not needed)</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
                      <TouchableOpacity
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          borderRadius: 999,
                          borderWidth: 1,
                          borderColor: !subCategory ? '#023047' : '#E2E8F0',
                          backgroundColor: !subCategory ? '#023047' : '#FFFFFF',
                        }}
                        onPress={() => setSubCategory('')}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '800', color: !subCategory ? '#FFFFFF' : '#475569' }}>
                          None
                        </Text>
                      </TouchableOpacity>
                      {opts.map((sc) => {
                        const active = String(subCategory || '').toLowerCase() === String(sc).toLowerCase();
                        return (
                          <TouchableOpacity
                            key={sc}
                            style={{
                              paddingHorizontal: 12,
                              paddingVertical: 7,
                              borderRadius: 999,
                              borderWidth: 1,
                              borderColor: active ? '#F59E0B' : '#E2E8F0',
                              backgroundColor: active ? '#FFFBEB' : '#FFFFFF',
                            }}
                            onPress={() => setSubCategory(active ? '' : sc)}
                          >
                            <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#B45309' : '#475569' }}>
                              {sc}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                );
              })()}

              {/* Optional Suitable Breeds Multi-Select (defaults to All Breeds) */}
              {adminBreeds.length > 0 && (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.label}>Suitable Breeds (Optional — leave empty for All Breeds)</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
                    <TouchableOpacity
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: suitableBreeds.length === 0 ? '#023047' : '#E2E8F0',
                        backgroundColor: suitableBreeds.length === 0 ? '#023047' : '#FFFFFF',
                      }}
                      onPress={() => setSuitableBreeds([])}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '800', color: suitableBreeds.length === 0 ? '#FFFFFF' : '#475569' }}>
                        All Breeds
                      </Text>
                    </TouchableOpacity>
                    {adminBreeds.map((b) => {
                      const bName = String(b.name || '').trim();
                      const active = suitableBreeds.some((x) => String(x).toLowerCase() === bName.toLowerCase());
                      return (
                        <TouchableOpacity
                          key={b._id || bName}
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 7,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: active ? '#F59E0B' : '#E2E8F0',
                            backgroundColor: active ? '#FFFBEB' : '#FFFFFF',
                          }}
                          onPress={() => {
                            setSuitableBreeds((prev) =>
                              prev.some((x) => String(x).toLowerCase() === bName.toLowerCase())
                                ? prev.filter((x) => String(x).toLowerCase() !== bName.toLowerCase())
                                : [...prev, bName]
                            );
                          }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#B45309' : '#475569' }}>
                            {bName}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}
            </>
          )}

          {mode !== 'services' && isPetSaleSelected && (
            <>
              {petSubStatus && !petSubStatus.hasActiveSubscription && (
                <TouchableOpacity
                  onPress={() =>
                    navigation.navigate('PetSaleSubscription', {
                      nextAction: 'back',
                      initialStatus: petSubStatus,
                    })
                  }
                  style={{
                    backgroundColor: '#FEF2F2',
                    borderWidth: 1,
                    borderColor: '#FECACA',
                    borderRadius: 12,
                    padding: 12,
                    marginTop: 10,
                    marginBottom: 4,
                  }}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '900', color: '#991B1B' }}>
                    Active Pet-for-Sale Subscription Required — Tap to Subscribe
                  </Text>
                </TouchableOpacity>
              )}
              {petSubStatus?.hasActiveSubscription && (
                <View style={{ backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', borderRadius: 12, padding: 10, marginTop: 10, marginBottom: 4 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#065F46' }}>
                    Plan Active: {petSubStatus.subscription?.planName} · Valid till {formatSubDate(petSubStatus.subscription?.endDate)}
                  </Text>
                </View>
              )}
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

              {renderDescriptionEditor(
                'Pet Description',
                'Paste or type vaccination, temperament, diet — use 1. Numbered, • Bullets, or ¶ Para...',
                4
              )}

              {/* Up to 3 Pet Photos */}
              <View style={[styles.variantsSection, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
                <Text style={styles.variantsTitle}>📸 Pet Photos (Up to 3 Photos)</Text>
                <Text style={styles.variantsSub}>
                  Photo 1 appears on Home/Shop cards. Photos 2 &amp; 3 appear in the scrollable gallery inside the Pet Details page.
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  {[0, 1, 2].map((slotIdx) => {
                    const uri = petImages[slotIdx];
                    return (
                      <View key={`pet-slot-${slotIdx}`} style={{ flex: 1 }}>
                        <TouchableOpacity
                          style={{
                            height: 92,
                            borderRadius: 12,
                            borderWidth: 1.5,
                            borderStyle: uri ? 'solid' : 'dashed',
                            borderColor: uri ? '#F59E0B' : '#CBD5E1',
                            backgroundColor: '#FFFFFF',
                            alignItems: 'center',
                            justifyContent: 'center',
                            overflow: 'hidden',
                          }}
                          onPress={() => handlePickPetImage(slotIdx)}
                        >
                          {uri ? (
                            <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                          ) : (
                            <View style={{ alignItems: 'center', gap: 2 }}>
                              <Ionicons name="camera-outline" size={20} color="#D97706" />
                              <Text style={{ fontSize: 10, fontWeight: '700', color: '#64748B' }}>
                                {slotIdx === 0 ? 'Main Photo' : `Photo ${slotIdx + 1}`}
                              </Text>
                            </View>
                          )}
                        </TouchableOpacity>
                        {!!uri && (
                          <TouchableOpacity
                            onPress={() =>
                              setPetImages((prev) => {
                                const next = prev.filter((_, i) => i !== slotIdx);
                                setImage(next[0] || '');
                                return next;
                              })
                            }
                            style={{ alignItems: 'center', marginTop: 3 }}
                          >
                            <Text style={{ fontSize: 10, fontWeight: '700', color: '#DC2626' }}>Remove</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* Seller Contact Details (for direct Call button) */}
              <View style={[styles.variantsSection, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
                <Text style={styles.variantsTitle}>📞 Seller Contact (Call Button)</Text>
                <Text style={styles.variantsSub}>
                  Buyers will call this number directly (no online payment for Pets for Sale).
                </Text>
                <View style={[styles.row, { marginTop: 8 }]}>
                  <View style={[styles.col, { marginRight: 8 }]}>
                    <Text style={[styles.label, { marginTop: 2, fontSize: 11 }]}>Store / Seller Name</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                      placeholder="e.g. Kiran Pet Store"
                      placeholderTextColor="#9CA3AF"
                      value={vetName}
                      onChangeText={setVetName}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.label, { marginTop: 2, fontSize: 11 }]}>Phone Number *</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                      placeholder="+91 9876543210"
                      placeholderTextColor="#9CA3AF"
                      keyboardType="phone-pad"
                      value={vetPhone}
                      onChangeText={setVetPhone}
                    />
                  </View>
                </View>

                <Text style={[styles.variantsTitle, { marginTop: 14 }]}>📍 Pet Store / Pickup Location</Text>
                <TouchableOpacity
                  style={[styles.addVariantBtn, { marginTop: 8, justifyContent: 'center', paddingVertical: 10 }]}
                  onPress={handleLocateServiceGPS}
                  disabled={locatingGps}
                >
                  {locatingGps ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="locate" size={16} color="#FFFFFF" />
                      <Text style={styles.addVariantText}>Locate Me (Current GPS)</Text>
                    </>
                  )}
                </TouchableOpacity>

                <View style={[styles.row, { marginTop: 8, alignItems: 'center' }]}>
                  <TextInput
                    style={[styles.input, { flex: 1, marginRight: 8, backgroundColor: '#FFFFFF' }]}
                    placeholder="Paste Google Maps Link"
                    placeholderTextColor="#9CA3AF"
                    value={serviceMapsLink}
                    onChangeText={setServiceMapsLink}
                  />
                  <TouchableOpacity style={styles.addVariantBtn} onPress={handleResolveServiceMapsLink}>
                    <Text style={styles.addVariantText}>Pin</Text>
                  </TouchableOpacity>
                </View>

                <Text style={[styles.label, { marginTop: 8, fontSize: 11 }]}>Full Address</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                  placeholder="Street, Area, Landmark"
                  placeholderTextColor="#9CA3AF"
                  value={serviceLocAddress}
                  onChangeText={setServiceLocAddress}
                />

                <View style={[styles.row, { marginTop: 6, gap: 8 }]}>
                  <View style={styles.col}>
                    <Text style={[styles.label, { marginTop: 2, fontSize: 11 }]}>City</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                      placeholder="Hyderabad"
                      placeholderTextColor="#9CA3AF"
                      value={serviceLocCity}
                      onChangeText={setServiceLocCity}
                    />
                  </View>
                  {serviceLocLat !== null && serviceLocLng !== null && (
                    <View style={[styles.col, { justifyContent: 'flex-end', paddingBottom: 10 }]}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D' }}>
                        GPS: {Number(serviceLocLat).toFixed(4)}, {Number(serviceLocLng).toFixed(4)}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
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
                          onPress={() => {
                            setDeliveryChannel(ch.id);
                            if (ch.id === 'clinic') setVisitingFee('');
                          }}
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
                  <Text style={styles.label}>Doctor / Clinic Name *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Dr. Ananya / CityCare Vet Clinic"
                    placeholderTextColor="#9CA3AF"
                    value={vetName}
                    onChangeText={(txt) => {
                      setVetName(txt);
                      if (!editingProduct) setName(txt);
                    }}
                  />

                  <View style={styles.row}>
                    <View style={[styles.col, { marginRight: 8 }]}>
                      <Text style={styles.label}>Phone Number *</Text>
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
                      <Text style={styles.label}>Email ID *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="clinic@domain.com"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        value={vetEmail}
                        onChangeText={setVetEmail}
                      />
                    </View>
                  </View>

                  <Text style={styles.label}>Consultation / Service Title (Optional)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. General Vet Checkup & Consultancy"
                    placeholderTextColor="#9CA3AF"
                    value={name}
                    onChangeText={setName}
                  />

                  <View style={styles.row}>
                    <View style={[styles.col, deliveryChannel !== 'clinic' ? { marginRight: 8 } : null]}>
                      <Text style={styles.label}>Slot Booking Fee (₹) *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="499"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="numeric"
                        value={price}
                        onChangeText={setPrice}
                      />
                    </View>
                    {deliveryChannel !== 'clinic' && (
                      <View style={styles.col}>
                        <Text style={styles.label}>Home Visit Fee (₹)</Text>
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

                  {/* Available From - To Slots Builder */}
                  <View style={styles.variantsSection}>
                    <Text style={styles.variantsTitle}>Available Time Slots (From → To)</Text>
                    <Text style={styles.variantsSub}>
                      Add flexible consultation slots (e.g. 09:00 AM → 10:00 AM or 09:30 AM → 10:00 AM). Booked slots are hidden from other customers automatically.
                    </Text>

                    <View style={[styles.row, { marginTop: 10, alignItems: 'center' }]}>
                      <TextInput
                        style={[styles.input, { flex: 1, marginRight: 6 }]}
                        placeholder="From (e.g. 09:30 AM)"
                        placeholderTextColor="#9CA3AF"
                        value={slotFromTime}
                        onChangeText={setSlotFromTime}
                      />
                      <TextInput
                        style={[styles.input, { flex: 1, marginRight: 6 }]}
                        placeholder="To (e.g. 10:00 AM)"
                        placeholderTextColor="#9CA3AF"
                        value={slotToTime}
                        onChangeText={setSlotToTime}
                      />
                      <TouchableOpacity
                        style={styles.addVariantBtn}
                        onPress={() => {
                          if (!slotFromTime.trim() || !slotToTime.trim()) {
                            Alert.alert('Required', 'Enter both From Time and To Time.');
                            return;
                          }
                          const lbl = `${slotFromTime.trim()} - ${slotToTime.trim()}`;
                          setAvailableSlots((prev) => [
                            ...prev,
                            { id: `slot-${Date.now()}`, fromTime: slotFromTime.trim(), toTime: slotToTime.trim(), label: lbl },
                          ]);
                          setSlotFromTime('');
                          setSlotToTime('');
                        }}
                      >
                        <Ionicons name="add" size={16} color="#FFFFFF" />
                        <Text style={styles.addVariantText}>Add</Text>
                      </TouchableOpacity>
                    </View>

                    {availableSlots.map((sl) => (
                      <View key={sl.id || sl.label} style={[styles.variantCard, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                          <Ionicons name="time-outline" size={16} color="#D97706" />
                          <Text style={{ fontSize: 13, fontWeight: '700', color: '#111827' }}>
                            {sl.fromTime && sl.toTime ? `${sl.fromTime} → ${sl.toTime}` : sl.label}
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => setAvailableSlots((prev) => prev.filter((x) => x.id !== sl.id))}
                        >
                          <Ionicons name="trash-outline" size={17} color="#DC2626" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                </>
              ) : isBoardingService ? (
                <>
                  <Text style={styles.label}>Boarding Hostel / Center Title *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Happy Paws Pet Hostel & Daycare"
                    placeholderTextColor="#9CA3AF"
                    value={name}
                    onChangeText={setName}
                  />

                  <Text style={styles.label}>Supported Pet Type *</Text>
                  <TouchableOpacity style={styles.selectBox} onPress={() => setPetDropdownOpen(true)}>
                    <Text style={styles.selectText}>{supportedPetType}</Text>
                    <Ionicons name="chevron-down" size={18} color="#6B7280" />
                  </TouchableOpacity>

                  {/* Non-AC Pricing */}
                  <View style={[styles.variantsSection, { backgroundColor: '#F8FAFC', borderColor: '#CBD5E1' }]}>
                    <Text style={styles.variantsTitle}>Non-AC Boarding Rates (₹)</Text>
                    <Text style={styles.variantsSub}>
                      Customers booking multiple hours/days/months will be billed as multiples of these rates.
                    </Text>
                    <View style={[styles.row, { marginTop: 8, gap: 6 }]}>
                      <View style={styles.col}>
                        <Text style={[styles.label, { marginTop: 2, fontSize: 11 }]}>Per Hour</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="₹/hr"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={boardingPricing.nonAc.hour}
                          onChangeText={(v) => setBoardingPricing((p) => ({ ...p, nonAc: { ...p.nonAc, hour: v } }))}
                        />
                      </View>
                      <View style={styles.col}>
                        <Text style={[styles.label, { marginTop: 2, fontSize: 11 }]}>Per Day</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="₹/day"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={boardingPricing.nonAc.day}
                          onChangeText={(v) => setBoardingPricing((p) => ({ ...p, nonAc: { ...p.nonAc, day: v } }))}
                        />
                      </View>
                      <View style={styles.col}>
                        <Text style={[styles.label, { marginTop: 2, fontSize: 11 }]}>Per Month</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="₹/mo"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={boardingPricing.nonAc.month}
                          onChangeText={(v) => setBoardingPricing((p) => ({ ...p, nonAc: { ...p.nonAc, month: v } }))}
                        />
                      </View>
                    </View>
                  </View>

                  {/* AC Pricing */}
                  <View style={[styles.variantsSection, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                    <Text style={styles.variantsTitle}>AC Boarding Rates (₹)</Text>
                    <View style={[styles.row, { marginTop: 8, gap: 6 }]}>
                      <View style={styles.col}>
                        <Text style={[styles.label, { marginTop: 2, fontSize: 11 }]}>Per Hour</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="₹/hr"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={boardingPricing.ac.hour}
                          onChangeText={(v) => setBoardingPricing((p) => ({ ...p, ac: { ...p.ac, hour: v } }))}
                        />
                      </View>
                      <View style={styles.col}>
                        <Text style={[styles.label, { marginTop: 2, fontSize: 11 }]}>Per Day</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="₹/day"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={boardingPricing.ac.day}
                          onChangeText={(v) => setBoardingPricing((p) => ({ ...p, ac: { ...p.ac, day: v } }))}
                        />
                      </View>
                      <View style={styles.col}>
                        <Text style={[styles.label, { marginTop: 2, fontSize: 11 }]}>Per Month</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="₹/mo"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={boardingPricing.ac.month}
                          onChangeText={(v) => setBoardingPricing((p) => ({ ...p, ac: { ...p.ac, month: v } }))}
                        />
                      </View>
                    </View>
                  </View>

                  {/* Boarding Slots Capacity Manager */}
                  <View style={styles.variantsSection}>
                    <Text style={styles.variantsTitle}>Hostel Kennels / Boarding Slots</Text>
                    <Text style={styles.variantsSub}>
                      Enter total available slots (like stock e.g. 20 or 25). When all slots are booked it shows "Booking Filled" until you Check Out pets in Orders.
                    </Text>

                    <View style={[styles.row, { marginTop: 10, gap: 10 }]}>
                      <View style={styles.col}>
                        <Text style={[styles.label, { marginTop: 2, fontSize: 12 }]}>Non-AC Total Slots</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. 20"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="number-pad"
                          value={nonAcSlotsCount}
                          onChangeText={(v) => setNonAcSlotsCount(v.replace(/[^0-9]/g, ''))}
                        />
                        {Number(nonAcSlotsCount) > 0 && (
                          <View style={{ marginTop: 6 }}>
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: '800',
                                color: nonAcOccupied >= Number(nonAcSlotsCount) ? '#DC2626' : '#059669',
                              }}
                            >
                              {nonAcOccupied >= Number(nonAcSlotsCount)
                                ? `Booking Filled (${nonAcOccupied}/${Number(nonAcSlotsCount)})`
                                : `${Math.max(0, Number(nonAcSlotsCount) - nonAcOccupied)} of ${Number(nonAcSlotsCount)} Available`}
                            </Text>
                            {nonAcOccupied > 0 && (
                              <TouchableOpacity
                                onPress={() => setNonAcOccupied((o) => Math.max(0, o - 1))}
                                style={{ marginTop: 4, backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start' }}
                              >
                                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#15803D' }}>Check Out 1 (-1 Booked)</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        )}
                      </View>

                      <View style={styles.col}>
                        <Text style={[styles.label, { marginTop: 2, fontSize: 12 }]}>AC Total Slots</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. 25"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="number-pad"
                          value={acSlotsCount}
                          onChangeText={(v) => setAcSlotsCount(v.replace(/[^0-9]/g, ''))}
                        />
                        {Number(acSlotsCount) > 0 && (
                          <View style={{ marginTop: 6 }}>
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: '800',
                                color: acOccupied >= Number(acSlotsCount) ? '#DC2626' : '#059669',
                              }}
                            >
                              {acOccupied >= Number(acSlotsCount)
                                ? `Booking Filled (${acOccupied}/${Number(acSlotsCount)})`
                                : `${Math.max(0, Number(acSlotsCount) - acOccupied)} of ${Number(acSlotsCount)} Available`}
                            </Text>
                            {acOccupied > 0 && (
                              <TouchableOpacity
                                onPress={() => setAcOccupied((o) => Math.max(0, o - 1))}
                                style={{ marginTop: 4, backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start' }}
                              >
                                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#15803D' }}>Check Out 1 (-1 Booked)</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        )}
                      </View>
                    </View>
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
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Dogs Only, Dogs & Cats, Cats"
                    placeholderTextColor="#9CA3AF"
                    value={supportedPetType}
                    onChangeText={setSupportedPetType}
                  />

                  {isGroomingService ? (
                    <>
                      <Text style={styles.label}>Salon / Groomer Name (Optional)</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="e.g. PawSpa Grooming Studio"
                        placeholderTextColor="#9CA3AF"
                        value={vetName}
                        onChangeText={setVetName}
                      />

                      <View style={styles.row}>
                        <View style={[styles.col, { marginRight: 8 }]}>
                          <Text style={styles.label}>Phone Number (Call Button)</Text>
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
                          <Text style={styles.label}>Email ID (Optional)</Text>
                          <TextInput
                            style={styles.input}
                            placeholder="salon@domain.com"
                            placeholderTextColor="#9CA3AF"
                            keyboardType="email-address"
                            autoCapitalize="none"
                            value={vetEmail}
                            onChangeText={setVetEmail}
                          />
                        </View>
                      </View>

                      {isChannelEligibleService && deliveryChannel !== 'clinic' && (
                        <>
                          <Text style={styles.label}>At-Home Extra Fee / Visiting Fee (₹)</Text>
                          <TextInput
                            style={styles.input}
                            placeholder="99"
                            placeholderTextColor="#9CA3AF"
                            keyboardType="numeric"
                            value={visitingFee}
                            onChangeText={setVisitingFee}
                          />
                        </>
                      )}

                      <View style={styles.variantsSection}>
                        <View style={styles.variantsHeader}>
                          <View style={{ flex: 1, paddingRight: 8 }}>
                            <Text style={styles.variantsTitle}>Breed / Size Packages *</Text>
                            <Text style={styles.variantsSub}>
                              Enter Breed or Size (e.g. Small Breed) and Amount (₹)
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={styles.addVariantBtn}
                            onPress={() => setGroomingVariants((prev) => [...prev, { label: '', price: '' }])}
                          >
                            <Ionicons name="add" size={15} color="#FFFFFF" />
                            <Text style={styles.addVariantText}>Add</Text>
                          </TouchableOpacity>
                        </View>

                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                          {['Small Breed', 'Medium Breed', 'Large Breed', 'Extra Large Breed'].map((preset) => (
                            <TouchableOpacity
                              key={preset}
                              style={{
                                backgroundColor: '#FFFFFF',
                                borderWidth: 1,
                                borderColor: '#FCD34D',
                                paddingHorizontal: 8,
                                paddingVertical: 4,
                                borderRadius: 8,
                              }}
                              onPress={() => {
                                setGroomingVariants((prev) => {
                                  if (prev.some((x) => x.label.trim().toLowerCase() === preset.toLowerCase())) return prev;
                                  const emptyIdx = prev.findIndex((x) => !x.label.trim() && !x.price.trim());
                                  if (emptyIdx >= 0) {
                                    return prev.map((x, idx) => (idx === emptyIdx ? { ...x, label: preset } : x));
                                  }
                                  return [...prev, { label: preset, price: '' }];
                                });
                              }}
                            >
                              <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#92400E' }}>+ {preset}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>

                        {groomingVariants.map((gv, idx) => (
                          <View key={idx} style={[styles.variantCard, { padding: 10 }]}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <TextInput
                                style={[styles.input, { flex: 1.4 }]}
                                placeholder="Breed / Size (e.g. Small Breed)"
                                placeholderTextColor="#9CA3AF"
                                value={gv.label}
                                onChangeText={(txt) =>
                                  setGroomingVariants((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, label: txt } : item))
                                  )
                                }
                              />
                              <TextInput
                                style={[styles.input, { flex: 0.9 }]}
                                placeholder="Amount ₹ *"
                                placeholderTextColor="#9CA3AF"
                                keyboardType="numeric"
                                value={gv.price}
                                onChangeText={(txt) =>
                                  setGroomingVariants((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, price: txt } : item))
                                  )
                                }
                              />
                              {groomingVariants.length > 1 && (
                                <TouchableOpacity
                                  style={styles.removeVariantBtn}
                                  onPress={() => setGroomingVariants((prev) => prev.filter((_, i) => i !== idx))}
                                >
                                  <Ionicons name="trash-outline" size={17} color="#DC2626" />
                                </TouchableOpacity>
                              )}
                            </View>
                          </View>
                        ))}
                      </View>
                    </>
                  ) : (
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
                      <View style={[styles.col, isChannelEligibleService && deliveryChannel !== 'clinic' ? { marginRight: 8 } : null]}>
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
                      {isChannelEligibleService && deliveryChannel !== 'clinic' && (
                        <View style={styles.col}>
                          <Text style={styles.label}>At-Home Extra Fee / Visiting Fee (₹)</Text>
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
                  )}
                </>
              )}

              {needsServiceLocation && (
                <View style={[styles.variantsSection, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
                  <Text style={styles.variantsTitle}>
                    {isVetService
                      ? '📍 Veterinary Clinic Location'
                      : isGroomingService
                        ? '📍 Grooming Salon / Store Location'
                        : '📍 Pet Boarding Hostel Location'}
                  </Text>
                  <Text style={styles.variantsSub}>
                    Pin your exact {isVetService ? 'clinic' : isGroomingService ? 'grooming salon / store' : 'hostel'} address using GPS or paste a Google Maps link (can differ from your Pet Store).
                  </Text>

                  <TouchableOpacity
                    style={[styles.addVariantBtn, { marginTop: 10, justifyContent: 'center', paddingVertical: 10 }]}
                    onPress={handleLocateServiceGPS}
                    disabled={locatingGps}
                  >
                    {locatingGps ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="locate" size={16} color="#FFFFFF" />
                        <Text style={styles.addVariantText}>Locate Me (Current GPS)</Text>
                      </>
                    )}
                  </TouchableOpacity>

                  <View style={[styles.row, { marginTop: 8, alignItems: 'center' }]}>
                    <TextInput
                      style={[styles.input, { flex: 1, marginRight: 8 }]}
                      placeholder="Paste Google Maps Link (short or long)"
                      placeholderTextColor="#9CA3AF"
                      value={serviceMapsLink}
                      onChangeText={setServiceMapsLink}
                    />
                    <TouchableOpacity
                      style={[styles.addVariantBtn, { backgroundColor: '#0F172A' }]}
                      onPress={handlePinServiceMapsLink}
                      disabled={locatingGps}
                    >
                      <Text style={styles.addVariantText}>Pin</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.label}>Full Address *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Street, Area, Landmark"
                    placeholderTextColor="#9CA3AF"
                    value={serviceLocAddress}
                    onChangeText={setServiceLocAddress}
                  />

                  <View style={[styles.row, { marginTop: 6, gap: 8 }]}>
                    <View style={styles.col}>
                      <Text style={[styles.label, { marginTop: 2, fontSize: 11 }]}>City</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Hyderabad"
                        placeholderTextColor="#9CA3AF"
                        value={serviceLocCity}
                        onChangeText={setServiceLocCity}
                      />
                    </View>
                    {serviceLocLat !== null && serviceLocLng !== null && (
                      <View style={[styles.col, { justifyContent: 'flex-end', paddingBottom: 10 }]}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D' }}>
                          GPS: {Number(serviceLocLat).toFixed(4)}, {Number(serviceLocLng).toFixed(4)}
                        </Text>
                      </View>
                    )}
                  </View>

                  <Text style={[styles.label, { marginTop: 10, fontSize: 11.5 }]}>
                    {isVetService
                      ? 'Clinic Photo (Optional)'
                      : isGroomingService
                        ? 'Salon / Store Photo (Optional)'
                        : 'Hostel Photo (Optional)'}
                  </Text>
                  <TouchableOpacity
                    style={[styles.uploadBox, { height: serviceStoreImage ? 150 : 96, marginTop: 4, backgroundColor: '#FFFFFF', borderColor: '#86EFAC' }]}
                    onPress={handlePickStoreImage}
                  >
                    {serviceStoreImage ? (
                      <Image source={{ uri: serviceStoreImage }} style={{ width: '100%', height: '100%', borderRadius: 12 }} resizeMode="cover" />
                    ) : (
                      <View style={{ alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                        <Ionicons name="storefront-outline" size={24} color="#15803D" />
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#166534' }}>
                          Tap to upload storefront / salon photo
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                  {!!serviceStoreImage && (
                    <TouchableOpacity
                      onPress={() => setServiceStoreImage('')}
                      style={{ alignSelf: 'flex-end', marginTop: 4 }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#DC2626' }}>Remove Photo</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </>
          )}

          {mode !== 'services' && !isPetSaleSelected && (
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

              <Text style={styles.label}>Pricing Method *</Text>
              <View style={styles.channelRow}>
                <TouchableOpacity
                  style={[styles.channelCard, pricingMode === 'manual' && styles.channelCardActive]}
                  activeOpacity={0.85}
                  onPress={() => setPricingMode('manual')}
                >
                  <Ionicons
                    name="pricetag-outline"
                    size={18}
                    color={pricingMode === 'manual' ? '#D97706' : '#6B7280'}
                    style={{ marginBottom: 4 }}
                  />
                  <Text style={[styles.channelTitle, pricingMode === 'manual' && { color: '#111827' }]}>
                    Manual Price
                  </Text>
                  <Text style={styles.channelSub}>Selling Price & MRP</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.channelCard, pricingMode === 'sizes' && styles.channelCardActive]}
                  activeOpacity={0.85}
                  onPress={() => {
                    setPricingMode('sizes');
                    if (variants.length === 0) {
                      setVariants([{ label: '', price: '', mrp: '', stock: '' }]);
                    }
                  }}
                >
                  <Ionicons
                    name="layers-outline"
                    size={18}
                    color={pricingMode === 'sizes' ? '#D97706' : '#6B7280'}
                    style={{ marginBottom: 4 }}
                  />
                  <Text style={[styles.channelTitle, pricingMode === 'sizes' && { color: '#111827' }]}>
                    Pack Sizes / Quantities
                  </Text>
                  <Text style={styles.channelSub}>Price by size (Add Size)</Text>
                </TouchableOpacity>
              </View>

              {pricingMode === 'manual' && (
                <>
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

                  <Text style={styles.label}>Stock Quantity *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="25"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="numeric"
                    value={stock}
                    onChangeText={setStock}
                  />
                </>
              )}

              {pricingMode === 'sizes' && (
                <View style={styles.variantsSection}>
                  <View style={styles.variantsHeader}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={styles.variantsTitle}>Pack Sizes & Stock *</Text>
                      <Text style={styles.variantsSub}>
                        Set Size / Qty, Price, MRP, and Inventory Stock per size
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.addVariantBtn}
                      onPress={() => setVariants((prev) => [...prev, { label: '', price: '', mrp: '', stock: '' }])}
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
                          onPress={() => {
                            const next = variants.filter((_, i) => i !== idx);
                            setVariants(next);
                          }}
                        >
                          <Ionicons name="trash-outline" size={18} color="#DC2626" />
                        </TouchableOpacity>
                      </View>
                      <View style={[styles.row, { marginTop: 8, gap: 6 }]}>
                        <View style={styles.col}>
                          <TextInput
                            style={styles.input}
                            placeholder="Price ₹ *"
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
                            placeholder="MRP ₹"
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
                        <View style={styles.col}>
                          <TextInput
                            style={styles.input}
                            placeholder="Stock *"
                            placeholderTextColor="#9CA3AF"
                            keyboardType="numeric"
                            value={v.stock !== undefined && v.stock !== null ? String(v.stock) : ''}
                            onChangeText={(txt) =>
                              setVariants((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, stock: txt } : item))
                              )
                            }
                          />
                        </View>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setIsPopularEssential((prev) => !prev)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  backgroundColor: isPopularEssential ? '#FFFBEB' : '#F8FAFC',
                  borderWidth: 1.5,
                  borderColor: isPopularEssential ? '#F59E0B' : '#CBD5E1',
                  borderRadius: 14,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  marginTop: 14,
                }}
              >
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    borderWidth: 2,
                    borderColor: isPopularEssential ? '#D97706' : '#94A3B8',
                    backgroundColor: isPopularEssential ? '#F59E0B' : '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {isPopularEssential && <Ionicons name="checkmark" size={15} color="#FFFFFF" />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0F172A' }}>
                    Show in Popular Pet Essentials (Home Page)
                  </Text>
                  <Text style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                    Tick this to display this product on the User App Home Page (newest items appear first).
                  </Text>
                </View>
              </TouchableOpacity>

              {renderDescriptionEditor(
                'Product Description',
                'Paste or type details — use 1. Numbered, • Bullets, or ¶ Para above...',
                5
              )}
            </>
          )}

          {!isPetSaleSelected && (
            <>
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
            </>
          )}

          {mode === 'services' && (
            <>
              {renderDescriptionEditor(
                'Service Description',
                'Paste or type package details, process, products used — use 1. Numbered, • Bullets, or ¶ Para...',
                4
              )}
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
              : [...adminCategories, '__custom__']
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
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(24,36,43,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(220,38,38,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '900', color: '#18242B', marginHorizontal: 8 },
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
