import React, { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  MapPin,
  Camera,
  CheckCircle2,
  ArrowRight,
  Upload,
  Store,
  Stethoscope,
  Scissors,
  Home,
  Truck,
  User,
  Phone,
  Mail,
  ArrowLeft,
  Compass,
  FileText,
  ShieldCheck,
  Eye,
  EyeOff,
  Lock,
  Check,
  Sparkles,
  AlertCircle,
  Clock,
  CreditCard
} from 'lucide-react';
import { useVendor } from '../../context/VendorContext';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

const customIcon = new L.DivIcon({
  html: `<div class="w-10 h-10 rounded-full bg-gradient-to-tr from-[#FFB703] to-[#FB8500] text-slate-950 flex items-center justify-center shadow-xl border-2 border-white"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-store"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h2V14h8v8h2a2 2 0 0 0 2-2v-8"/><path d="M2 7h20v2l-1.6 4a2 2 0 0 1-1.8 1.4H5.4a2 2 0 0 1-1.8-1.4L2 9z"/></svg></div>`,
  className: '',
  iconSize: [40, 40],
  iconAnchor: [20, 40]
});

function LocationMarker({ position, setPosition }) {
  useMapEvents({
    click(e) {
      setPosition(e.latlng);
    },
  });
  return position === null ? null : (
    <Marker position={position} icon={customIcon} />
  );
}
import Logo from '../../components/common/Logo';

export default function VendorOnboardingPage() {
  const navigate = useNavigate();
  const { submitOnboardingApplication } = useVendor();

  const [currentStep, setCurrentStep] = useState(1);
  const [submittedApplication, setSubmittedApplication] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsSuccess, setGpsSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    // 1. Owner & Basic
    fullName: '',
    email: '',
    phone: '',
    password: '',
    // 2. Store Details & Multi-Service Selection
    businessTypes: [],
    businessType: '',
    storeName: '',
    storeCategory: '',
    serviceDeliveryModes: {
      homeServiceEnabled: false,
      clinicVisitEnabled: false,
      homeServiceFee: '',
      homeServiceRadiusKm: ''
    },
    // 3. Store Licence, PAN & Aadhaar (Section 4.1)
    storeLicenceNumber: '',
    licenceType: '',
    gstin: '',
    panNumber: '',
    aadhaarNumber: '',
    kycDocs: {
      tradeLicenceUrl: '',
      panCardUrl: '',
      aadhaarUrl: ''
    },
    // 4. Banking & Payout Settlement Details
    bankDetails: {
      accountHolderName: '',
      bankName: '',
      accountNumber: '',
      confirmAccountNumber: '',
      ifscCode: '',
      upiId: ''
    },
    // 5. Real-time store location capture (via Google Maps / GPS)
    location: {
      address: '',
      city: '',
      pincode: '',
      lat: null,
      lng: null,
      landmark: ''
    },
    // 6. Store Photographs
    photos: {
      storeFront: '',
      interior: '',
      logo: '',
      profilePic: ''
    },
    customOnboardingFields: {}
  });
  const [onboardingConfig, setOnboardingConfig] = useState(null);

  React.useEffect(() => {
    const loadConfig = () => {
      const base = import.meta.env.VITE_API_URL || '/api';
      fetch(`${base}/platform/onboarding-config?t=${Date.now()}`, { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => {
          if (d?.success && d.config) {
            setOnboardingConfig(d.config);
          }
        })
        .catch(() => {});
    };
    loadConfig();
    const onFocus = () => loadConfig();
    const onVis = () => {
      if (document.visibilityState === 'visible') loadConfig();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const SERVICE_ICONS = {
    store: Store,
    stethoscope: Stethoscope,
    scissors: Scissors,
    home: Home,
    truck: Truck,
    sparkles: Sparkles
  };

  const activeOnboardingServices = React.useMemo(() => {
    const fallback = [
      { id: 'Pet Store', name: 'Pet Store', description: 'Food, Accessories & Medicine', icon: 'store', enabled: true, supportsDeliveryChannels: false },
      { id: 'Veterinary Clinic', name: 'Veterinary Clinic', description: 'Doctor & Medical Check', icon: 'stethoscope', enabled: true, supportsDeliveryChannels: true },
      { id: 'Pet Grooming', name: 'Pet Grooming', description: 'Wash, Cut & Spa', icon: 'scissors', enabled: true, supportsDeliveryChannels: true },
      { id: 'Pet Boarding', name: 'Pet Boarding', description: 'Hostel & Sitting', icon: 'home', enabled: true, supportsDeliveryChannels: false },
      { id: 'Mobile Pet Van Services', name: 'Mobile Pet Van Services', description: 'Doorstep Grooming Van', icon: 'truck', enabled: true, supportsDeliveryChannels: false }
    ];
    const list = Array.isArray(onboardingConfig?.services) && onboardingConfig.services.length > 0
      ? onboardingConfig.services
      : fallback;
    return list.filter((s) => s.enabled !== false);
  }, [onboardingConfig]);

  const fieldMeta = (key, fallbackLabel, fallbackPlaceholder = '', fallbackRequired = false) => {
    const deletedFields = Array.isArray(onboardingConfig?.deletedFields) ? onboardingConfig.deletedFields : [];
    if (deletedFields.includes(key)) {
      return { enabled: false, required: false, label: fallbackLabel, placeholder: fallbackPlaceholder };
    }
    const f = (onboardingConfig?.fields || []).find((x) => x.key === key);
    if (!f) {
      if (Array.isArray(onboardingConfig?.fields) && onboardingConfig.fields.length > 0) {
        return { enabled: false, required: false, label: fallbackLabel, placeholder: fallbackPlaceholder };
      }
      return {
        enabled: true,
        required: fallbackRequired,
        label: fallbackLabel,
        placeholder: fallbackPlaceholder
      };
    }
    return {
      enabled: f.enabled !== false,
      required: Boolean(f.required),
      label: f.label || fallbackLabel,
      placeholder: f.placeholder !== undefined ? f.placeholder : fallbackPlaceholder
    };
  };

  const sectionMeta = (secKey, fallbackTitle, fallbackSubtitle) => {
    const deletedSecs = Array.isArray(onboardingConfig?.deletedSections) ? onboardingConfig.deletedSections : [];
    if (deletedSecs.includes(secKey)) {
      return { enabled: false, title: fallbackTitle, subtitle: fallbackSubtitle };
    }
    const s = onboardingConfig?.sections?.[secKey];
    if (!s) {
      if (onboardingConfig?.sections && Object.keys(onboardingConfig.sections).length > 0) {
        return { enabled: false, title: fallbackTitle, subtitle: fallbackSubtitle };
      }
      return { enabled: true, title: fallbackTitle, subtitle: fallbackSubtitle };
    }
    return {
      enabled: s.enabled !== false,
      title: s.title || fallbackTitle,
      subtitle: s.subtitle || fallbackSubtitle
    };
  };

  const handleCustomFieldChange = (cfId, value) => {
    setFormData((prev) => ({
      ...prev,
      customOnboardingFields: {
        ...(prev.customOnboardingFields || {}),
        [cfId]: value
      }
    }));
  };

  const handleCustomFileUpload = async (e, cfId) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(`cf_${cfId}`);
    try {
      const { api } = await import('../../services/api');
      const res = await api.uploadImage(file, 'pawnear/vendors/custom');
      if (res?.success && res.url) {
        handleCustomFieldChange(cfId, res.url);
      } else {
        alert(res?.message || 'Upload failed');
      }
    } catch (err) {
      alert('Upload error: ' + err.message);
    } finally {
      setUploadingDoc(null);
    }
  };

  const renderCustomFields = (secKey) => {
    const list = (onboardingConfig?.customFields || []).filter(
      (cf) => cf.section === secKey && cf.enabled !== false
    );
    if (list.length === 0) return null;
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
        {list.map((cf) => {
          const val = formData.customOnboardingFields?.[cf.id] || '';
          return (
            <div key={cf.id} className={cf.fieldType === 'textarea' ? 'sm:col-span-2' : ''}>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {cf.label}{cf.required ? ' *' : ''}
              </label>
              {cf.fieldType === 'textarea' ? (
                <textarea
                  rows={2}
                  required={cf.required}
                  value={val}
                  onChange={(e) => handleCustomFieldChange(cf.id, e.target.value)}
                  placeholder={cf.placeholder || ''}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400"
                />
              ) : cf.fieldType === 'select' ? (
                <select
                  required={cf.required}
                  value={val}
                  onChange={(e) => handleCustomFieldChange(cf.id, e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400"
                >
                  <option value="">{cf.placeholder || '-- Select Option --'}</option>
                  {(cf.options || []).map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              ) : cf.fieldType === 'image' ? (
                <div className="flex items-center gap-3">
                  <label className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-amber-50 border border-dashed border-slate-300 text-xs font-bold text-slate-700 cursor-pointer">
                    {uploadingDoc === `cf_${cf.id}` ? 'Uploading...' : val ? 'Change Uploaded Proof' : 'Upload File / Image'}
                    <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => handleCustomFileUpload(e, cf.id)} />
                  </label>
                  {val && <span className="text-[11px] font-bold text-emerald-700">Uploaded ✓</span>}
                </div>
              ) : (
                <input
                  type={cf.fieldType === 'number' ? 'number' : 'text'}
                  required={cf.required}
                  value={val}
                  onChange={(e) => handleCustomFieldChange(cf.id, e.target.value)}
                  placeholder={cf.placeholder || ''}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400"
                />
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const toggleBusinessType = (typeId) => {
    setFormData(prev => {
      const exists = prev.businessTypes.includes(typeId);
      const updated = exists
        ? prev.businessTypes.filter(t => t !== typeId)
        : [...prev.businessTypes, typeId];
      // Keep at least one
      const finalTypes = updated.length > 0 ? updated : [typeId];
      return {
        ...prev,
        businessTypes: finalTypes,
        businessType: finalTypes.join(', ')
      };
    });
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleBankChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      bankDetails: {
        ...prev.bankDetails,
        [field]: value
      }
    }));
  };

  const handleLocationChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      location: {
        ...prev.location,
        [field]: value
      }
    }));
  };

  const tradeRef = useRef(null);
  const panRef = useRef(null);
  const aadhaarRef = useRef(null);
  const storeFrontRef = useRef(null);
  const interiorRef = useRef(null);
  const logoRef = useRef(null);
  const profilePicRef = useRef(null);
  const [uploadingDoc, setUploadingDoc] = useState(null);

  const handleFileUpload = async (e, docType, isKyc = true) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingDoc(docType);
    try {
      const { api } = await import('../../services/api');
      const res = await api.uploadImage(file, 'pawnear/vendors/uploads');
      if (res.success) {
        setFormData(prev => {
          if (isKyc) {
            return { ...prev, kycDocs: { ...prev.kycDocs, [docType]: res.url } };
          } else {
            return { ...prev, photos: { ...prev.photos, [docType]: res.url } };
          }
        });
      } else {
        alert(res.message || 'Upload failed');
      }
    } catch (err) {
      alert('Upload error: ' + err.message);
    } finally {
      setUploadingDoc(null);
    }
  };

  // Reverse geocoding helper using Google Geocoding API + Nominatim fallback
  const reverseGeocodeCoords = async (lat, lng) => {
    try {
      const gUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=AIzaSyC1GuN_tIuHPzUkpD5B01icJTb96Tu49S0`;
      const res = await fetch(gUrl);
      const data = await res.json();
      if (data.status === 'OK' && data.results?.[0]) {
        const item = data.results[0];
        let address = item.formatted_address || '';
        let city = '';
        let pincode = '';
        item.address_components?.forEach(c => {
          if (c.types.includes('locality')) city = c.long_name;
          if (c.types.includes('postal_code')) pincode = c.long_name;
        });
        setFormData(prev => ({
          ...prev,
          location: {
            ...prev.location,
            address: address || prev.location.address,
            city: city || prev.location.city,
            pincode: pincode || prev.location.pincode
          }
        }));
        return;
      }
    } catch (e) {
      console.warn('Google reverse geocode error:', e);
    }

    try {
      let data = null;
      try {
        const res = await fetch(`/api/platform/reverse-geocode?lat=${lat}&lng=${lng}`);
        const d = await res.json();
        if (d?.success) data = d;
      } catch (_) {}
      if (!data) {
        const nUrl = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&addressdetails=1&format=json`;
        const res = await fetch(nUrl, { headers: { 'User-Agent': 'PawNear/1.0' } });
        const raw = await res.json();
        if (raw && raw.address) {
          const a = raw.address;
          data = {
            formattedAddress: raw.display_name?.split(',').slice(0, 4).join(', ') || '',
            city: a.city || a.state_district || a.town || a.county || '',
            pincode: a.postcode || ''
          };
        }
      }
      if (data) {
        setFormData(prev => ({
          ...prev,
          location: {
            ...prev.location,
            address: data.formattedAddress || data.area || prev.location.address,
            city: data.city || prev.location.city,
            pincode: data.pincode || prev.location.pincode
          }
        }));
      }
    } catch (e) {
      console.warn('Reverse geocode error:', e);
    }
  };

  // Real-time GPS Location Trigger
  const handleCaptureGPS = () => {
    setGpsLoading(true);
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = Number(position.coords.latitude.toFixed(6));
          const lng = Number(position.coords.longitude.toFixed(6));
          setFormData(prev => ({
            ...prev,
            location: {
              ...prev.location,
              lat,
              lng
            }
          }));
          setGpsLoading(false);
          setGpsSuccess(true);
          reverseGeocodeCoords(lat, lng);
        },
        () => {
          setGpsLoading(false);
          setGpsSuccess(false);
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    } else {
      setGpsLoading(false);
      setGpsSuccess(true);
    }
  };

  const validateStep = (step) => {
    const deletedFields = Array.isArray(onboardingConfig?.deletedFields) ? onboardingConfig.deletedFields : [];
    const deletedSecs = Array.isArray(onboardingConfig?.deletedSections) ? onboardingConfig.deletedSections : [];
    const isReq = (key, fallbackReq) => {
      if (deletedFields.includes(key)) return false;
      const m = fieldMeta(key, '', '', fallbackReq);
      const secKey = onboardingConfig?.fields?.find((x) => x.key === key)?.section;
      if (secKey && (deletedSecs.includes(secKey) || !sectionMeta(secKey, '', '').enabled)) return false;
      return m.enabled && m.required;
    };

    switch (step) {
      case 1: {
        if (!sectionMeta('basic', '', '').enabled) return true;
        if (
          (isReq('fullName', true) && !formData.fullName) ||
          (isReq('email', true) && !formData.email) ||
          (isReq('phone', true) && !formData.phone) ||
          (isReq('password', false) && !formData.password) ||
          (isReq('storeName', true) && !formData.storeName) ||
          (isReq('profilePic', false) && !formData.photos?.profilePic) ||
          (isReq('businessTypes', true) && formData.businessTypes.length === 0)
        ) {
          alert('Please fill all required store & owner information fields in Step 1.');
          return false;
        }
        if (formData.password && formData.password.length < 6) {
          alert('Account password must be at least 6 characters.');
          return false;
        }
        for (const cf of (onboardingConfig?.customFields || [])) {
          if (cf.section === 'basic' && cf.enabled !== false && cf.required && !formData.customOnboardingFields?.[cf.id]) {
            alert(`Please complete "${cf.label}" in Step 1.`);
            return false;
          }
        }
        return true;
      }
      case 2: {
        if (!sectionMeta('kyc', '', '').enabled) return true;
        if (
          (isReq('storeLicenceNumber', true) && !formData.storeLicenceNumber) ||
          (isReq('gstin', false) && !formData.gstin) ||
          (isReq('panNumber', true) && !formData.panNumber) ||
          (isReq('aadhaarNumber', true) && !formData.aadhaarNumber) ||
          (isReq('kycDocs.tradeLicenceUrl', true) && !formData.kycDocs.tradeLicenceUrl) ||
          (isReq('kycDocs.panCardUrl', true) && !formData.kycDocs.panCardUrl) ||
          (isReq('kycDocs.aadhaarUrl', true) && !formData.kycDocs.aadhaarUrl)
        ) {
          alert('Please complete all required KYC details and document proofs in Step 2.');
          return false;
        }
        for (const cf of (onboardingConfig?.customFields || [])) {
          if (cf.section === 'kyc' && cf.enabled !== false && cf.required && !formData.customOnboardingFields?.[cf.id]) {
            alert(`Please complete "${cf.label}" in Step 2.`);
            return false;
          }
        }
        return true;
      }
      case 3: {
        if (!sectionMeta('bank', '', '').enabled) return true;
        const effectiveHolder = (formData.bankDetails?.accountHolderName || formData.fullName || '').trim();
        if (
          (isReq('bankDetails.accountHolderName', true) && !effectiveHolder) ||
          (isReq('bankDetails.bankName', true) && !formData.bankDetails?.bankName?.trim()) ||
          (isReq('bankDetails.accountNumber', true) && !formData.bankDetails?.accountNumber?.trim()) ||
          (isReq('bankDetails.ifscCode', true) && !formData.bankDetails?.ifscCode?.trim()) ||
          (isReq('bankDetails.upiId', false) && !formData.bankDetails?.upiId?.trim())
        ) {
          alert('Please fill all required Bank details in Step 3.');
          return false;
        }
        if (formData.bankDetails.confirmAccountNumber && formData.bankDetails.accountNumber !== formData.bankDetails.confirmAccountNumber) {
          alert('Bank Account Number and Confirm Account Number do not match.');
          return false;
        }
        if (!formData.bankDetails.accountHolderName && effectiveHolder) {
          setFormData(prev => ({
            ...prev,
            bankDetails: {
              ...prev.bankDetails,
              accountHolderName: effectiveHolder
            }
          }));
        }
        for (const cf of (onboardingConfig?.customFields || [])) {
          if (cf.section === 'bank' && cf.enabled !== false && cf.required && !formData.customOnboardingFields?.[cf.id]) {
            alert(`Please complete "${cf.label}" in Step 3.`);
            return false;
          }
        }
        return true;
      }
      case 4: {
        if (!sectionMeta('location', '', '').enabled) return true;
        if (
          (isReq('location.address', true) && !formData.location.address) ||
          (isReq('location.city', true) && !formData.location.city) ||
          (isReq('location.pincode', true) && !formData.location.pincode) ||
          (isReq('location.landmark', false) && !formData.location.landmark)
        ) {
          alert('Please fill all required address fields in Step 4.');
          return false;
        }
        for (const cf of (onboardingConfig?.customFields || [])) {
          if (cf.section === 'location' && cf.enabled !== false && cf.required && !formData.customOnboardingFields?.[cf.id]) {
            alert(`Please complete "${cf.label}" in Step 4.`);
            return false;
          }
        }
        return true;
      }
      case 5: {
        if (!sectionMeta('photos', '', '').enabled) return true;
        if (
          (isReq('photos.storeFront', true) && !formData.photos.storeFront) ||
          (isReq('photos.interior', true) && !formData.photos.interior) ||
          (isReq('photos.logo', false) && !formData.photos.logo)
        ) {
          alert('Please upload required Store photos in Step 5.');
          return false;
        }
        for (const cf of (onboardingConfig?.customFields || [])) {
          if (cf.section === 'photos' && cf.enabled !== false && cf.required && !formData.customOnboardingFields?.[cf.id]) {
            alert(`Please complete "${cf.label}" in Step 5.`);
            return false;
          }
        }
        return true;
      }
      default:
        return true;
    }
  };

  const handleNextStep = (nextStep) => {
    if (nextStep > currentStep) {
      for (let i = currentStep; i < nextStep; i++) {
        if (!validateStep(i)) return;
      }
    }
    if (nextStep === 3 && !formData.bankDetails.accountHolderName && formData.fullName) {
      setFormData(prev => ({
        ...prev,
        bankDetails: {
          ...prev.bankDetails,
          accountHolderName: prev.fullName
        }
      }));
    }
    setCurrentStep(nextStep);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitApplication = async (e) => {
    e.preventDefault();
    
    // Final check for all steps
    for (let i = 1; i <= 5; i++) {
      if (!validateStep(i)) {
        setCurrentStep(i);
        return;
      }
    }
    for (const cf of (onboardingConfig?.customFields || [])) {
      if (cf.enabled === false || !cf.required) continue;
      if (cf.section && onboardingConfig?.sections?.[cf.section]?.enabled === false) continue;
      if (!['basic', 'kyc', 'bank', 'location', 'photos'].includes(cf.section) && !formData.customOnboardingFields?.[cf.id]) {
        alert(`Please complete "${cf.label}".`);
        return;
      }
    }
    
    try {
      const effectiveHolder = (formData.bankDetails?.accountHolderName || formData.fullName || '').trim();
      const payload = {
        ...formData,
        bankDetails: {
          ...formData.bankDetails,
          accountHolderName: effectiveHolder
        }
      };
      const submittedVendor = await submitOnboardingApplication(payload);
      setSubmittedApplication(submittedVendor);
    } catch (err) {
      alert(err.message || 'Unable to submit onboarding application. Please try again.');
    }
  };

  const steps = [
    { number: 1, title: 'Store & Owner', desc: 'Basic info & contact', icon: Store },
    { number: 2, title: 'Licences & ID', desc: 'Licence, PAN & Aadhaar', icon: FileText },
    { number: 3, title: 'Bank & Payout', desc: 'Settlement account & UPI', icon: CreditCard },
    { number: 4, title: 'Store Geolocation', desc: 'Google Maps GPS capture', icon: MapPin },
    { number: 5, title: 'Store Photos', desc: 'Exterior & interior gallery', icon: Camera },
    { number: 6, title: 'Review & Submit', desc: 'Admin review submission', icon: CheckCircle2 }
  ];

  // SUBMITTED STATE: Under Admin Review
  const hasSubmittedApplication = submittedApplication && typeof submittedApplication === 'object' && submittedApplication.id;

  if (hasSubmittedApplication) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] py-12 px-4 sm:px-6 lg:px-8 flex flex-col justify-center items-center font-sans">
        <div className="max-w-2xl w-full bg-white rounded-3xl p-6 sm:p-10 border border-slate-200 shadow-xl text-center space-y-6 animate-in zoom-in-95 duration-300">

          {/* Animated Status Icon */}
          <div className="w-20 h-20 rounded-full bg-amber-50 border-4 border-amber-200 text-amber-500 flex items-center justify-center mx-auto shadow-inner">
            <Clock className="w-10 h-10 animate-pulse" />
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-900 border border-amber-300/80 px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              Under Admin Review
            </span>
            <h2 className="font-heading font-black text-2xl sm:text-3xl text-slate-900 tracking-tight">
              {onboardingConfig?.pendingTitle || 'Application Submitted for Admin Approval!'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto">
              Thank you, <strong>{submittedApplication.fullName}</strong> ({submittedApplication.storeName}).{' '}
              {onboardingConfig?.pendingMessage || 'Your onboarding application is under verification by the PAW NEAR compliance team.'}
            </p>
          </div>

          <div className="pt-2">
            <Link
              to="/"
              className="w-full py-3 px-4 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs sm:text-sm rounded-xl transition-colors flex items-center justify-center"
            >
              Return to Customer App
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] py-6 sm:py-10 px-4 sm:px-6 lg:px-8 text-slate-900 font-sans selection:bg-[#FFB703] selection:text-slate-950">
      <div className="max-w-4xl mx-auto space-y-6">

        {/* Top Navbar */}
        <header className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
          <div className="flex items-center gap-2">
            <Logo to="/" size="md" />
            <span className="bg-amber-100 text-amber-900 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider hidden xs:inline-block">
              Partner Onboarding
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                localStorage.removeItem('paw_vendor_profile');
                window.location.reload();
              }}
              className="text-[10px] font-bold text-slate-500 hover:text-slate-700 bg-slate-100 px-2 py-1 rounded-md"
            >
              Reset Form
            </button>
            <Link
              to="/vendor/login"
              className="text-xs font-bold text-amber-600 hover:text-amber-700 bg-white border border-slate-200 px-3.5 py-2 rounded-xl shadow-2xs flex items-center gap-1.5 transition-all hover:bg-slate-50"
            >
              <span>Already approved? Sign In</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>

        {/* Page Hero Title */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="bg-amber-100 text-amber-900 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              Store Registration
            </span>
          </div>
          <h1 className="font-heading font-black text-2xl sm:text-3xl text-slate-900 tracking-tight">
            {onboardingConfig?.heroTitle || 'Vendor Partner Application'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {onboardingConfig?.heroSubtitle || 'Apply to list your pet store, veterinary clinic or grooming center on PAW NEAR'}
          </p>
        </div>

        {/* Multi-Step Indicator Progress Bar */}
        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-xs space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-900">
              Complete Store Application (All Sections Below)
            </span>
            <span className="text-slate-400 font-semibold">Single Scrollable Form</span>
          </div>

          {/* Progress bar line */}
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-[#FB8500] transition-all duration-300 rounded-full"
              style={{ width: `${(currentStep / 5) * 100}%` }}
            />
          </div>

          {/* Steps Pills */}
          <div className="grid grid-cols-5 gap-1.5 pt-1">
            {steps.map((s) => {
              const Icon = s.icon;
              const isDone = currentStep > s.number;
              const isCurrent = currentStep === s.number;
              return (
                <button
                  key={s.number}
                  type="button"
                  onClick={() => handleNextStep(s.number)}
                  className={`flex flex-col items-center gap-1 p-1.5 sm:p-2 rounded-2xl transition-all text-center ${isCurrent
                    ? 'bg-amber-50 border border-amber-300 text-amber-950 font-bold'
                    : isDone
                      ? 'text-emerald-700 font-semibold hover:bg-slate-50'
                      : 'text-slate-400 hover:text-slate-600'
                    }`}
                >
                  <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold transition-transform ${isCurrent
                    ? 'bg-[#FFB703] text-slate-950 shadow-xs scale-105'
                    : isDone
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-100 text-slate-500'
                    }`}>
                    {isDone ? <Check className="w-4 h-4 stroke-[3]" /> : <Icon className="w-3.5 h-3.5" />}
                  </div>
                  <span className="text-[10px] hidden sm:block truncate w-full font-bold">{s.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Wizard Form Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 md:p-10 border border-slate-200/90 shadow-xl shadow-slate-200/50 space-y-8">
          {(Array.isArray(onboardingConfig?.sectionOrder) && onboardingConfig.sectionOrder.length > 0
            ? onboardingConfig.sectionOrder
            : ['basic', 'kyc', 'bank', 'location', 'photos']
          ).map((secKey) => {
            if (secKey === 'basic') {
              if (!sectionMeta('basic', '', '').enabled) return null;
              return (
            <div key="basic" className="space-y-6 animate-in fade-in duration-200">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="font-heading font-black text-lg sm:text-xl text-slate-900">
                  {sectionMeta('basic', 'Step 1: Store & Owner Information', '').title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  {sectionMeta('basic', '', 'Provide your official business identity and registered authorized manager contact.').subtitle}
                </p>
              </div>

              {/* Multi-Select Business Types & Services */}
              {fieldMeta('businessTypes', 'Select Your Business Types & Offered Services', '', true).enabled && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700">
                    {fieldMeta('businessTypes', 'Select Your Business Types & Offered Services', '', true).label}{fieldMeta('businessTypes', '', '', true).required ? ' *' : ''} (Select Multiple)
                  </label>
                  <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                    {formData.businessTypes.length} Selected
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {activeOnboardingServices.map(bt => {
                    const Icon = SERVICE_ICONS[bt.icon] || Sparkles;
                    const isSelected = formData.businessTypes.includes(bt.id);
                    return (
                      <div
                        key={bt.id}
                        onClick={() => toggleBusinessType(bt.id)}
                        className={`p-3.5 rounded-2xl border cursor-pointer text-center flex flex-col items-center gap-1.5 transition-all select-none relative ${isSelected
                          ? 'border-amber-500 bg-amber-50/80 ring-2 ring-amber-300 shadow-xs'
                          : 'border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                          }`}
                      >
                        {isSelected && (
                          <div className="absolute top-2 right-2 w-4 h-4 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-[10px]">
                            ✓
                          </div>
                        )}
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${isSelected ? 'bg-amber-400 text-slate-950' : 'bg-slate-100 text-slate-600'}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="font-bold text-xs text-slate-900 leading-tight">{bt.name}</span>
                        <span className="text-[10px] text-slate-500">{bt.description || bt.desc || 'Platform Service'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
                {fieldMeta('profilePic', 'Vendor Profile Picture', '', false).enabled && (
                <div className="sm:col-span-2 flex items-center gap-4">
                  <div 
                    onClick={() => profilePicRef.current?.click()}
                    className="w-16 h-16 rounded-full bg-slate-100 border-2 border-dashed border-slate-300 flex items-center justify-center cursor-pointer hover:border-amber-400 overflow-hidden relative shrink-0"
                  >
                    {uploadingDoc === 'profilePic' ? (
                      <span className="w-6 h-6 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
                    ) : formData.photos.profilePic ? (
                      <img src={formData.photos.profilePic} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <Camera className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <input type="file" ref={profilePicRef} onChange={(e) => handleFileUpload(e, 'profilePic', false)} className="hidden" accept="image/*" />
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {fieldMeta('profilePic', 'Vendor Profile Picture', '', false).label}
                    </label>
                    <p className="text-[10px] text-slate-500">{fieldMeta('profilePic', '', 'Upload a clear photo of the store owner/manager.', false).placeholder || 'Upload a clear photo of the store owner/manager.'}</p>
                  </div>
                </div>
                )}

                {fieldMeta('fullName', 'Store Owner / Manager Full Name', 'Full Name', true).enabled && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {fieldMeta('fullName', 'Store Owner / Manager Full Name', '', true).label}{fieldMeta('fullName', '', '', true).required ? ' *' : ''}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required={fieldMeta('fullName', '', '', true).required}
                      value={formData.fullName}
                      onChange={(e) => handleChange('fullName', e.target.value)}
                      placeholder={fieldMeta('fullName', '', 'Full Name', true).placeholder}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 focus:bg-white transition-all font-medium"
                    />
                  </div>
                </div>
                )}

                {fieldMeta('storeName', 'Pet Store / Business Name', 'Store Name', true).enabled && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {fieldMeta('storeName', 'Pet Store / Business Name', '', true).label}{fieldMeta('storeName', '', '', true).required ? ' *' : ''}
                  </label>
                  <div className="relative">
                    <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required={fieldMeta('storeName', '', '', true).required}
                      value={formData.storeName}
                      onChange={(e) => handleChange('storeName', e.target.value)}
                      placeholder={fieldMeta('storeName', '', 'Store Name', true).placeholder}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 focus:bg-white transition-all font-medium"
                    />
                  </div>
                </div>
                )}

                {fieldMeta('phone', 'Contact Phone Number (For order alerts)', 'Phone Number', true).enabled && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {fieldMeta('phone', 'Contact Phone Number (For order alerts)', '', true).label}{fieldMeta('phone', '', '', true).required ? ' *' : ''}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required={fieldMeta('phone', '', '', true).required}
                      value={formData.phone}
                      onChange={(e) => handleChange('phone', e.target.value)}
                      placeholder={fieldMeta('phone', '', 'Phone Number', true).placeholder}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 focus:bg-white transition-all font-medium"
                    />
                  </div>
                </div>
                )}

                {fieldMeta('email', 'Official Email Address', 'Email Address', true).enabled && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {fieldMeta('email', 'Official Email Address', '', true).label}{fieldMeta('email', '', '', true).required ? ' *' : ''}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required={fieldMeta('email', '', '', true).required}
                      value={formData.email}
                      onChange={(e) => handleChange('email', e.target.value)}
                      placeholder={fieldMeta('email', '', 'Email Address', true).placeholder}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 focus:bg-white transition-all font-medium"
                    />
                  </div>
                </div>
                )}

                {fieldMeta('password', 'Account Password', 'Min 6 characters', true).enabled && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {fieldMeta('password', 'Account Password', '', true).label}{fieldMeta('password', '', '', true).required ? ' *' : ''}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required={fieldMeta('password', '', '', true).required}
                      value={formData.password}
                      onChange={(e) => handleChange('password', e.target.value)}
                      placeholder={fieldMeta('password', '', 'Min 6 characters', true).placeholder}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-10 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 focus:bg-white transition-all font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                )}
              </div>

              {renderCustomFields('basic')}

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleNextStep(2)}
                  className="px-6 py-2.5 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-xs transition-all flex items-center gap-2 active:scale-95"
                >
                  <span className="hidden">Proceed to Licence & ID (PAN/Aadhaar)</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
              );
            }

            if (secKey === 'kyc') {
              if (!sectionMeta('kyc', '', '').enabled) return null;
              return (
            <div key="kyc" className="space-y-6 animate-in fade-in duration-200">
              <div className="border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2">
                  <h3 className="font-heading font-black text-lg sm:text-xl text-slate-900">
                    {sectionMeta('kyc', 'Step 2: Store Licence Details, PAN & Aadhaar', '').title}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  {sectionMeta('kyc', '', 'Required verification documents for compliant payouts and municipal trade approvals.').subtitle}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {fieldMeta('storeLicenceNumber', 'Store Licence / Trade Certificate No.', 'DL-PET-2024-88492', true).enabled && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {fieldMeta('storeLicenceNumber', 'Store Licence / Trade Certificate No.', '', true).label}{fieldMeta('storeLicenceNumber', '', '', true).required ? ' *' : ''}
                  </label>
                  <input
                    type="text"
                    required={fieldMeta('storeLicenceNumber', '', '', true).required}
                    value={formData.storeLicenceNumber}
                    onChange={(e) => handleChange('storeLicenceNumber', e.target.value)}
                    placeholder={fieldMeta('storeLicenceNumber', '', 'DL-PET-2024-88492', true).placeholder}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 font-mono"
                  />
                </div>
                )}

                {fieldMeta('gstin', 'GSTIN Number (Optional/If Registered)', '36AABCP1234F1Z8', false).enabled && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {fieldMeta('gstin', 'GSTIN Number', '', false).label}{fieldMeta('gstin', '', '', false).required ? ' *' : ''}
                  </label>
                  <input
                    type="text"
                    required={fieldMeta('gstin', '', '', false).required}
                    value={formData.gstin}
                    onChange={(e) => handleChange('gstin', e.target.value.toUpperCase())}
                    placeholder={fieldMeta('gstin', '', '36AABCP1234F1Z8', false).placeholder}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 uppercase font-mono"
                  />
                </div>
                )}

                {fieldMeta('panNumber', 'Individual PAN Card Number', 'ABCPS1234D', true).enabled && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {fieldMeta('panNumber', 'Individual PAN Card Number', '', true).label}{fieldMeta('panNumber', '', '', true).required ? ' *' : ''}
                  </label>
                  <input
                    type="text"
                    required={fieldMeta('panNumber', '', '', true).required}
                    maxLength={10}
                    value={formData.panNumber}
                    onChange={(e) => handleChange('panNumber', e.target.value.toUpperCase())}
                    placeholder={fieldMeta('panNumber', '', 'ABCPS1234D', true).placeholder}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 uppercase font-mono"
                  />
                </div>
                )}

                {fieldMeta('aadhaarNumber', 'Owner Aadhaar Number', 'XXXX-XXXX-8921', true).enabled && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {fieldMeta('aadhaarNumber', 'Owner Aadhaar Number', '', true).label}{fieldMeta('aadhaarNumber', '', '', true).required ? ' *' : ''}
                  </label>
                  <input
                    type="text"
                    required={fieldMeta('aadhaarNumber', '', '', true).required}
                    value={formData.aadhaarNumber}
                    onChange={(e) => handleChange('aadhaarNumber', e.target.value)}
                    placeholder={fieldMeta('aadhaarNumber', '', 'XXXX-XXXX-8921', true).placeholder}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 font-mono"
                  />
                </div>
                )}
              </div>

              {renderCustomFields('kyc')}

              {/* Upload Dropzones */}
              {(fieldMeta('kycDocs.tradeLicenceUrl', 'Trade Licence Document', '', true).enabled ||
                fieldMeta('kycDocs.panCardUrl', 'PAN Card Proof', '', true).enabled ||
                fieldMeta('kycDocs.aadhaarUrl', 'Aadhaar Document Proof', '', true).enabled) && (
              <div className="space-y-3 pt-2">
                <label className="block text-xs font-bold text-slate-700">
                  Supporting Verification Proofs
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Trade Licence */}
                  {fieldMeta('kycDocs.tradeLicenceUrl', 'Trade Licence Document', 'Upload Trade Licence proof', true).enabled && (() => {
                    const m = fieldMeta('kycDocs.tradeLicenceUrl', 'Trade Licence Document', 'Click to upload', true);
                    return (
                    <div
                      onClick={() => tradeRef.current?.click()}
                      className="bg-slate-50 hover:bg-amber-50/50 border-2 border-dashed border-slate-300 hover:border-amber-400 rounded-2xl p-4 text-center flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer relative"
                    >
                      <input type="file" ref={tradeRef} onChange={(e) => handleFileUpload(e, 'tradeLicenceUrl', true)} className="hidden" accept=".pdf,image/*" />
                      {uploadingDoc === 'tradeLicenceUrl' ? (
                        <span className="inline-block w-6 h-6 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <FileText className="w-6 h-6 text-amber-600" />
                          <span className="text-xs font-bold text-slate-900">{m.label}{m.required ? ' *' : ''}</span>
                          {formData.kycDocs.tradeLicenceUrl ? (
                            <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5"><CheckCircle2 className="w-3 h-3" /> Uploaded</span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-bold">{m.placeholder || 'Click to upload'}</span>
                          )}
                        </>
                      )}
                    </div>
                    );
                  })()}

                  {/* PAN Card */}
                  {fieldMeta('kycDocs.panCardUrl', 'PAN Card Proof', 'Upload PAN Card image', true).enabled && (() => {
                    const m = fieldMeta('kycDocs.panCardUrl', 'PAN Card Proof', 'Click to upload', true);
                    return (
                    <div
                      onClick={() => panRef.current?.click()}
                      className="bg-slate-50 hover:bg-amber-50/50 border-2 border-dashed border-slate-300 hover:border-amber-400 rounded-2xl p-4 text-center flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer relative"
                    >
                      <input type="file" ref={panRef} onChange={(e) => handleFileUpload(e, 'panCardUrl', true)} className="hidden" accept="image/*" />
                      {uploadingDoc === 'panCardUrl' ? (
                        <span className="inline-block w-6 h-6 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <ShieldCheck className="w-6 h-6 text-emerald-600" />
                          <span className="text-xs font-bold text-slate-900">{m.label}{m.required ? ' *' : ''}</span>
                          {formData.kycDocs.panCardUrl ? (
                            <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5"><CheckCircle2 className="w-3 h-3" /> Uploaded</span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-bold">{m.placeholder || 'Click to upload'}</span>
                          )}
                        </>
                      )}
                    </div>
                    );
                  })()}

                  {/* Aadhaar */}
                  {fieldMeta('kycDocs.aadhaarUrl', 'Aadhaar Document Proof', 'Upload Aadhaar proof', true).enabled && (() => {
                    const m = fieldMeta('kycDocs.aadhaarUrl', 'Aadhaar Document Proof', 'Click to upload', true);
                    return (
                    <div
                      onClick={() => aadhaarRef.current?.click()}
                      className="bg-slate-50 hover:bg-amber-50/50 border-2 border-dashed border-slate-300 hover:border-amber-400 rounded-2xl p-4 text-center flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer relative"
                    >
                      <input type="file" ref={aadhaarRef} onChange={(e) => handleFileUpload(e, 'aadhaarUrl', true)} className="hidden" accept=".pdf,image/*" />
                      {uploadingDoc === 'aadhaarUrl' ? (
                        <span className="inline-block w-6 h-6 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <Upload className="w-6 h-6 text-blue-600" />
                          <span className="text-xs font-bold text-slate-900">{m.label}{m.required ? ' *' : ''}</span>
                          {formData.kycDocs.aadhaarUrl ? (
                            <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5"><CheckCircle2 className="w-3 h-3" /> Uploaded</span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-bold">{m.placeholder || 'Click to upload'}</span>
                          )}
                        </>
                      )}
                    </div>
                    );
                  })()}
                </div>
              </div>
              )}

              <div className="flex justify-between pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleNextStep(1)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm rounded-xl transition-colors flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNextStep(3)}
                  className="px-6 py-2.5 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs sm:text-sm rounded-xl transition-all flex items-center gap-2 active:scale-95"
                >
                  <span className="hidden">Proceed to Banking & Payout Details</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
              );
            }

            if (secKey === 'bank') {
              if (!sectionMeta('bank', '', '').enabled) return null;
              return (
            <div key="bank" className="space-y-6 animate-in fade-in duration-200">
              <div className="border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-6 h-6 text-amber-500" />
                  <h3 className="font-heading font-black text-lg sm:text-xl text-slate-900">
                    {sectionMeta('bank', 'Step 3: Bank Account & Payout Settlement Information', '').title}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  {sectionMeta('bank', '', 'Provide your verified bank details and UPI ID for automated disbursements of customer orders.').subtitle}
                </p>
              </div>

              {/* Quick Bank Selector Pills */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  Quick Select Common Banks
                </label>
                <div className="flex flex-wrap gap-2">
                  {['HDFC Bank Ltd.', 'State Bank of India', 'ICICI Bank Ltd.', 'Axis Bank', 'Kotak Mahindra Bank', 'Punjab National Bank'].map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => handleBankChange('bankName', b)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                        formData.bankDetails.bankName === b
                          ? 'bg-[#FFB703] border-amber-400 text-slate-950 shadow-2xs'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {fieldMeta('bankDetails.accountHolderName', 'Account Holder Name', 'e.g. Venkata Ramaraju', true).enabled && (() => {
                  const m = fieldMeta('bankDetails.accountHolderName', 'Account Holder Name', 'e.g. Venkata Ramaraju', true);
                  return (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {m.label}{m.required ? ' *' : ''}
                    </label>
                    <input
                      type="text"
                      required={m.required}
                      value={formData.bankDetails.accountHolderName || formData.fullName}
                      onChange={(e) => handleBankChange('accountHolderName', e.target.value)}
                      placeholder={m.placeholder}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 font-medium"
                    />
                  </div>
                  );
                })()}

                {fieldMeta('bankDetails.bankName', 'Bank Name', 'e.g. HDFC Bank Ltd.', true).enabled && (() => {
                  const m = fieldMeta('bankDetails.bankName', 'Bank Name', 'e.g. HDFC Bank Ltd.', true);
                  return (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {m.label}{m.required ? ' *' : ''}
                    </label>
                    <input
                      type="text"
                      required={m.required}
                      value={formData.bankDetails.bankName}
                      onChange={(e) => handleBankChange('bankName', e.target.value)}
                      placeholder={m.placeholder}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 font-medium"
                    />
                  </div>
                  );
                })()}

                {fieldMeta('bankDetails.accountNumber', 'Bank Account Number', 'Enter Bank Account Number', true).enabled && (() => {
                  const m = fieldMeta('bankDetails.accountNumber', 'Bank Account Number', 'Enter Bank Account Number', true);
                  return (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        {m.label}{m.required ? ' *' : ''}
                      </label>
                      <input
                        type="password"
                        required={m.required}
                        value={formData.bankDetails.accountNumber}
                        onChange={(e) => handleBankChange('accountNumber', e.target.value)}
                        placeholder={m.placeholder}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Re-Enter Account Number (Confirm){m.required ? ' *' : ''}
                      </label>
                      <input
                        type="text"
                        required={m.required}
                        value={formData.bankDetails.confirmAccountNumber || ''}
                        onChange={(e) => handleBankChange('confirmAccountNumber', e.target.value)}
                        placeholder="Re-enter to confirm account number"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 font-mono"
                      />
                    </div>
                  </>
                  );
                })()}

                {fieldMeta('bankDetails.ifscCode', 'Bank IFSC Code', 'e.g. HDFC0001248', true).enabled && (() => {
                  const m = fieldMeta('bankDetails.ifscCode', 'Bank IFSC Code', 'e.g. HDFC0001248', true);
                  return (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {m.label}{m.required ? ' *' : ''}
                    </label>
                    <input
                      type="text"
                      required={m.required}
                      maxLength={11}
                      value={formData.bankDetails.ifscCode}
                      onChange={(e) => handleBankChange('ifscCode', e.target.value.toUpperCase())}
                      placeholder={m.placeholder}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 uppercase font-mono"
                    />
                  </div>
                  );
                })()}

                {fieldMeta('bankDetails.upiId', 'UPI VPA ID', 'e.g. yourname@okhdfcbank', false).enabled && (() => {
                  const m = fieldMeta('bankDetails.upiId', 'UPI VPA ID', 'e.g. yourname@okhdfcbank', false);
                  return (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {m.label}{m.required ? ' *' : ''}
                    </label>
                    <input
                      type="text"
                      required={m.required}
                      value={formData.bankDetails.upiId}
                      onChange={(e) => handleBankChange('upiId', e.target.value)}
                      placeholder={m.placeholder}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400 font-medium"
                    />
                  </div>
                  );
                })()}
              </div>

              {renderCustomFields('bank')}

              {/* Bank Security Notice */}
              <div className="bg-emerald-50 border border-emerald-200/80 rounded-2xl p-4 flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                <p className="text-xs text-emerald-800 leading-relaxed">
                  <strong>Direct Bank Settlement Guarantee:</strong> Order revenue minus platform commission is disbursed directly to this verified bank account via automated IMPS / NEFT batch cycles.
                </p>
              </div>

              <div className="flex justify-between pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleNextStep(2)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm rounded-xl transition-colors flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNextStep(4)}
                  className="px-6 py-2.5 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs sm:text-sm rounded-xl transition-all flex items-center gap-2 active:scale-95"
                >
                  <span className="hidden">Proceed to Real-Time Location Capture</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
              );
            }

            if (secKey === 'location') {
              if (!sectionMeta('location', '', '').enabled) return null;
              return (
            <div key="location" className="space-y-6 animate-in fade-in duration-200">
              <div className="border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2">
                  <h3 className="font-heading font-black text-lg sm:text-xl text-slate-900">
                    {sectionMeta('location', 'Step 4: Real-Time Store Location Capture (Google Maps / GPS)', '').title}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  {sectionMeta('location', '', 'Pinpoint your exact store GPS coordinates for superfast 15-20 min quick delivery calculations.').subtitle}
                </p>
              </div>

              {/* Real-time GPS Trigger Banner */}
              <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#FFB703] text-slate-950 flex items-center justify-center font-bold shadow-xs">
                    <Compass className="w-5 h-5 animate-spin" style={{ animationDuration: '6s' }} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs sm:text-sm">Real-Time Store Geolocation</h4>
                    <p className="text-[11px] text-slate-600">
                      Latitude: <span className="font-mono text-slate-900 font-bold">{formData.location.lat}</span> | Longitude: <span className="font-mono text-slate-900 font-bold">{formData.location.lng}</span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCaptureGPS}
                  disabled={gpsLoading}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 active:scale-95 shrink-0"
                >
                  {gpsLoading ? (
                    <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <MapPin className="w-3.5 h-3.5 text-amber-400" />
                      <span>{gpsSuccess ? 'Re-capture GPS Location' : 'Capture Live GPS Location'}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Paste Google Maps Link */}
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Paste Google Maps link to pin store location..."
                  className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-600 focus:outline-none focus:border-amber-500"
                  onKeyDown={async (e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const btn = e.currentTarget.nextSibling;
                      if (btn && typeof btn.click === 'function') btn.click();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={async (e) => {
                    const input = e.currentTarget.previousSibling;
                    const val = (input?.value || '').trim();
                    if (!val) return;
                    setGpsLoading(true);
                    try {
                      let lat = null;
                      let lng = null;
                      let resolvedData = null;
                      try {
                        const rRes = await fetch('/api/auth/resolve-maps-link', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ url: val })
                        });
                        const rData = await rRes.json();
                        if (rData?.success && rData.lat && rData.lng) {
                          lat = Number(rData.lat);
                          lng = Number(rData.lng);
                          resolvedData = rData;
                        }
                      } catch (_) {}
                      if (lat == null || lng == null) {
                        const pinM = val.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
                        const qM = val.match(/[?&](?:q|ll|query|center)=(-?\d+\.\d+)[,%2C]+(-?\d+\.\d+)/i);
                        const atM = val.match(/[@?=](-?\d+\.\d+),(-?\d+\.\d+)/);
                        const m = pinM || qM || atM;
                        if (m) {
                          lat = parseFloat(m[1]);
                          lng = parseFloat(m[2]);
                        }
                      }
                      if (lat != null && lng != null) {
                        setFormData((prev) => ({
                          ...prev,
                          location: {
                            ...prev.location,
                            lat,
                            lng,
                            ...(resolvedData?.formattedAddress ? { address: resolvedData.formattedAddress } : {}),
                            ...(resolvedData?.city ? { city: resolvedData.city } : {}),
                            ...(resolvedData?.pincode ? { pincode: resolvedData.pincode } : {})
                          }
                        }));
                        setGpsSuccess(true);
                        if (!resolvedData?.formattedAddress || !resolvedData?.city) {
                          reverseGeocodeCoords(lat, lng);
                        }
                      }
                    } finally {
                      setGpsLoading(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                >
                  Pin Link
                </button>
              </div>

              {/* Address Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {fieldMeta('location.address', 'Full Street Address', 'Complete shop address & building', true).enabled && (() => {
                  const m = fieldMeta('location.address', 'Full Street Address', 'Complete shop address & building', true);
                  return (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {m.label}{m.required ? ' *' : ''}
                    </label>
                    <input
                      type="text"
                      required={m.required}
                      placeholder={m.placeholder}
                      value={formData.location.address}
                      onChange={(e) => handleLocationChange('address', e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  );
                })()}

                {fieldMeta('location.city', 'City', 'e.g. Hyderabad', true).enabled && (() => {
                  const m = fieldMeta('location.city', 'City', 'e.g. Hyderabad', true);
                  return (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {m.label}{m.required ? ' *' : ''}
                    </label>
                    <input
                      type="text"
                      required={m.required}
                      placeholder={m.placeholder}
                      value={formData.location.city}
                      onChange={(e) => handleLocationChange('city', e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  );
                })()}

                {fieldMeta('location.pincode', 'Pincode', 'e.g. 500034', true).enabled && (() => {
                  const m = fieldMeta('location.pincode', 'Pincode', 'e.g. 500034', true);
                  return (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {m.label}{m.required ? ' *' : ''}
                    </label>
                    <input
                      type="text"
                      required={m.required}
                      placeholder={m.placeholder}
                      value={formData.location.pincode}
                      onChange={(e) => handleLocationChange('pincode', e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  );
                })()}

                {fieldMeta('location.landmark', 'Nearby Landmark', 'e.g. Opposite Park, Beside State Bank', false).enabled && (() => {
                  const m = fieldMeta('location.landmark', 'Nearby Landmark', 'e.g. Opposite Park, Beside State Bank', false);
                  return (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {m.label}{m.required ? ' *' : ''}
                    </label>
                    <input
                      type="text"
                      required={m.required}
                      value={formData.location.landmark}
                      onChange={(e) => handleLocationChange('landmark', e.target.value)}
                      placeholder={m.placeholder}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  );
                })()}

              </div>

              {renderCustomFields('location')}

              <div className="flex justify-between pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleNextStep(3)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm rounded-xl transition-colors flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNextStep(5)}
                  className="px-6 py-2.5 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs sm:text-sm rounded-xl transition-all flex items-center gap-2 active:scale-95"
                >
                  <span className="hidden">Proceed to Store Photographs</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
              );
            }

            if (secKey === 'photos') {
              if (!sectionMeta('photos', '', '').enabled) return null;
              return (
            <div key="photos" className="space-y-6 animate-in fade-in duration-200">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="font-heading font-black text-lg sm:text-xl text-slate-900">
                  {sectionMeta('photos', 'Step 5: Store Photographs & Branding', '').title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  {sectionMeta('photos', '', 'High-quality photographs of your storefront and shelves build trust with nearby pet parents.').subtitle}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">

                {/* Storefront */}
                {fieldMeta('photos.storeFront', 'Storefront Exterior (Signboard)', 'Upload storefront photo', true).enabled && (() => {
                  const m = fieldMeta('photos.storeFront', 'Storefront Exterior (Signboard)', 'Upload Image', true);
                  return (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      {m.label}{m.required ? ' *' : ''}
                    </label>
                    <div 
                      onClick={() => storeFrontRef.current?.click()}
                      className="relative aspect-video rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 group shadow-xs cursor-pointer flex items-center justify-center"
                    >
                      {uploadingDoc === 'storeFront' ? (
                        <span className="inline-block w-8 h-8 border-4 border-amber-600 border-t-transparent rounded-full animate-spin" />
                      ) : formData.photos.storeFront ? (
                        <img
                          src={formData.photos.storeFront}
                          alt="Storefront"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      ) : (
                        <div className="flex flex-col items-center text-slate-400 px-2 text-center">
                          <Upload className="w-8 h-8 mb-2" />
                          <span className="text-xs font-bold">{m.placeholder || 'Upload Image'}</span>
                        </div>
                      )}
                    </div>
                    <input type="file" ref={storeFrontRef} onChange={(e) => handleFileUpload(e, 'storeFront', false)} className="hidden" accept="image/*" />
                    {formData.photos.storeFront && (
                      <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Photo Attached
                      </span>
                    )}
                  </div>
                  );
                })()}

                {/* Interior */}
                {fieldMeta('photos.interior', 'Store Interior & Shelves', 'Upload interior photo', true).enabled && (() => {
                  const m = fieldMeta('photos.interior', 'Store Interior & Shelves', 'Upload Image', true);
                  return (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      {m.label}{m.required ? ' *' : ''}
                    </label>
                    <div 
                      onClick={() => interiorRef.current?.click()}
                      className="relative aspect-video rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 group shadow-xs cursor-pointer flex items-center justify-center"
                    >
                      {uploadingDoc === 'interior' ? (
                        <span className="inline-block w-8 h-8 border-4 border-amber-600 border-t-transparent rounded-full animate-spin" />
                      ) : formData.photos.interior ? (
                        <img
                          src={formData.photos.interior}
                          alt="Interior"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      ) : (
                        <div className="flex flex-col items-center text-slate-400 px-2 text-center">
                          <Upload className="w-8 h-8 mb-2" />
                          <span className="text-xs font-bold">{m.placeholder || 'Upload Image'}</span>
                        </div>
                      )}
                    </div>
                    <input type="file" ref={interiorRef} onChange={(e) => handleFileUpload(e, 'interior', false)} className="hidden" accept="image/*" />
                    {formData.photos.interior && (
                      <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Photo Attached
                      </span>
                    )}
                  </div>
                  );
                })()}

                {/* Logo */}
                {fieldMeta('photos.logo', 'Store Brand Logo Icon', 'Upload store logo', false).enabled && (() => {
                  const m = fieldMeta('photos.logo', 'Store Brand Logo Icon', 'Upload Logo', false);
                  return (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      {m.label}{m.required ? ' *' : ''}
                    </label>
                    <div 
                      onClick={() => logoRef.current?.click()}
                      className="relative aspect-video rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 group shadow-xs cursor-pointer flex items-center justify-center"
                    >
                      {uploadingDoc === 'logo' ? (
                        <span className="inline-block w-8 h-8 border-4 border-amber-600 border-t-transparent rounded-full animate-spin" />
                      ) : formData.photos.logo ? (
                        <img
                          src={formData.photos.logo}
                          alt="Logo"
                          className="w-full h-full object-cover border-2 border-amber-400 group-hover:scale-105 transition-transform"
                        />
                      ) : (
                        <div className="flex flex-col items-center text-slate-400 px-2 text-center">
                          <Upload className="w-8 h-8 mb-2" />
                          <span className="text-xs font-bold">{m.placeholder || 'Upload Logo'}</span>
                        </div>
                      )}
                    </div>
                    <input type="file" ref={logoRef} onChange={(e) => handleFileUpload(e, 'logo', false)} className="hidden" accept="image/*" />
                    {formData.photos.logo && (
                      <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Logo Attached
                      </span>
                    )}
                  </div>
                  );
                })()}
              </div>

              {renderCustomFields('photos')}

              <div className="flex justify-between pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleNextStep(4)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm rounded-xl transition-colors flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNextStep(6)}
                  className="px-6 py-2.5 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs sm:text-sm rounded-xl transition-all flex items-center gap-2 active:scale-95"
                >
                  <span>Review Application Summary</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
              );
            }

            // Custom Admin-Added Section in exact sectionOrder
            const customSec = onboardingConfig?.sections?.[secKey];
            if (!customSec || customSec.enabled === false) return null;
            return (
              <div key={secKey} className="space-y-4 animate-in fade-in duration-200 pt-2">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="font-heading font-black text-lg sm:text-xl text-slate-900">
                    {customSec.title || 'Additional Information'}
                  </h3>
                  {customSec.subtitle && (
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{customSec.subtitle}</p>
                  )}
                </div>
                {renderCustomFields(secKey) || (
                  <p className="text-xs text-slate-400 italic">No active questions in this section.</p>
                )}
              </div>
            );
          })}

          {/* STEP 6: Final Review & Application Submission */}
          {true && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="font-heading font-black text-lg sm:text-xl text-slate-900">
                  Step 6: Final Review & Submission for Admin Approval
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Verify your submitted credentials before transmitting to the PAW NEAR admin team.
                </p>
              </div>

              {/* Comprehensive Summary Card */}
              <div className="bg-slate-50 rounded-2xl p-5 sm:p-6 border border-slate-200 space-y-6 text-xs sm:text-sm">

                {/* Header: Owner & Store */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 pb-4 border-b border-slate-200">
                  <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-slate-200 shrink-0 bg-white shadow-xs flex items-center justify-center">
                    {formData.photos.profilePic ? (
                      <img src={formData.photos.profilePic} alt="Owner" className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-8 h-8 text-slate-300" />
                    )}
                  </div>
                  <div>
                    <h4 className="font-black text-slate-900 text-lg">{formData.storeName || 'Unnamed Store'}</h4>
                    <p className="font-bold text-slate-600">{formData.fullName || 'No Owner Name'}</p>
                    <p className="text-slate-500 text-xs mt-0.5">{formData.phone || 'No Phone'} • {formData.email || 'No Email'}</p>
                  </div>
                </div>

                {/* Services & Location */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-4 border-b border-slate-200">
                  <div>
                    <span className="text-slate-400 block text-[11px] font-bold mb-1.5">OFFERED SERVICES</span>
                    <div className="flex flex-wrap gap-1 mb-2">
                      {formData.businessTypes.length > 0 ? formData.businessTypes.map((t, idx) => (
                        <span key={idx} className="bg-amber-100 text-amber-900 font-bold text-[10px] px-2 py-0.5 rounded-full">
                          {t}
                        </span>
                      )) : <span className="text-slate-500 text-xs">None selected</span>}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px] font-bold mb-1.5">GPS LOCATION & ADDRESS</span>
                    <p className="text-slate-800 font-medium leading-tight">
                      {formData.location.address || 'No Address'}, {formData.location.landmark && `${formData.location.landmark}, `}{formData.location.city || 'No City'} - {formData.location.pincode || 'No Pincode'}
                    </p>
                    <p className="font-mono text-slate-500 text-[11px] mt-1">
                      Lat: {formData.location.lat} | Lng: {formData.location.lng}
                    </p>
                  </div>
                </div>

                {/* KYC & Licences */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-4 border-b border-slate-200">
                  <div>
                    <span className="text-slate-400 block text-[11px] font-bold mb-1.5">REGISTRATION & KYC</span>
                    <div className="space-y-1.5 text-xs font-mono">
                      <p><span className="text-slate-500 font-sans">Licence:</span> <span className="font-bold">{formData.storeLicenceNumber || 'N/A'}</span></p>
                      <p><span className="text-slate-500 font-sans">PAN:</span> <span className="font-bold text-emerald-700">{formData.panNumber || 'N/A'}</span></p>
                      <p><span className="text-slate-500 font-sans">Aadhaar:</span> <span className="font-bold text-blue-700">{formData.aadhaarNumber || 'N/A'}</span></p>
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px] font-bold mb-1.5">UPLOADED DOCUMENTS</span>
                    <div className="flex flex-wrap gap-2">
                      {formData.kycDocs.tradeLicenceUrl && <a href={formData.kycDocs.tradeLicenceUrl} target="_blank" rel="noreferrer" className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded-md font-bold flex items-center gap-1"><FileText className="w-3 h-3"/> Licence</a>}
                      {formData.kycDocs.panCardUrl && <a href={formData.kycDocs.panCardUrl} target="_blank" rel="noreferrer" className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded-md font-bold flex items-center gap-1"><ShieldCheck className="w-3 h-3"/> PAN</a>}
                      {formData.kycDocs.aadhaarUrl && <a href={formData.kycDocs.aadhaarUrl} target="_blank" rel="noreferrer" className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded-md font-bold flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> Aadhaar</a>}
                      {!formData.kycDocs.tradeLicenceUrl && !formData.kycDocs.panCardUrl && !formData.kycDocs.aadhaarUrl && <span className="text-slate-500 text-xs">No documents uploaded</span>}
                    </div>
                  </div>
                </div>

                {/* Bank Account & Settlement Summary */}
                <div className="pb-4 border-b border-slate-200">
                  <span className="text-slate-400 block text-[11px] font-bold mb-1.5">BANK ACCOUNT & SETTLEMENT</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <p><span className="text-slate-500 font-sans">Account Holder:</span> <span className="font-bold text-slate-900">{formData.bankDetails?.accountHolderName || formData.fullName}</span></p>
                    <p><span className="text-slate-500 font-sans">Bank Name:</span> <span className="font-bold text-slate-900">{formData.bankDetails?.bankName || 'N/A'}</span></p>
                    <p><span className="text-slate-500 font-sans">Account No:</span> <span className="font-mono font-bold text-slate-900">••••{formData.bankDetails?.accountNumber?.slice(-4) || 'N/A'}</span></p>
                    <p><span className="text-slate-500 font-sans">IFSC Code:</span> <span className="font-mono font-bold text-emerald-700">{formData.bankDetails?.ifscCode || 'N/A'}</span></p>
                    <p className="sm:col-span-2"><span className="text-slate-500 font-sans">UPI ID:</span> <span className="font-mono font-bold text-blue-700">{formData.bankDetails?.upiId || 'N/A'}</span></p>
                  </div>
                </div>

                {/* Store Photos */}
                <div>
                  <span className="text-slate-400 block text-[11px] font-bold mb-2">STORE PHOTOGRAPHS & BRANDING</span>
                  <div className="flex gap-3 overflow-x-auto pb-2">
                    {formData.photos.storeFront && (
                      <div className="w-24 h-16 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                        <img src={formData.photos.storeFront} alt="Storefront" className="w-full h-full object-cover" />
                      </div>
                    )}
                    {formData.photos.interior && (
                      <div className="w-24 h-16 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                        <img src={formData.photos.interior} alt="Interior" className="w-full h-full object-cover" />
                      </div>
                    )}
                    {formData.photos.logo && (
                      <div className="w-16 h-16 rounded-lg overflow-hidden border border-slate-200 shrink-0 p-1 bg-white">
                        <img src={formData.photos.logo} alt="Logo" className="w-full h-full object-contain" />
                      </div>
                    )}
                    {!formData.photos.storeFront && !formData.photos.interior && !formData.photos.logo && <span className="text-slate-500 text-xs">No photos uploaded</span>}
                  </div>
                </div>

              </div>

              {/* Declaration */}
              <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  defaultChecked
                  className="rounded border-slate-300 text-amber-500 focus:ring-amber-400 w-4 h-4 mt-0.5 accent-amber-500"
                />
                <span>
                  {onboardingConfig?.declarationText || 'I declare that the store details, licences, bank account, tax PAN/Aadhaar and location provided above are genuine and accurate as per local municipal trade regulations.'}
                </span>
              </label>

              <div className="flex justify-between pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCurrentStep(5)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm rounded-xl transition-colors flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={handleSubmitApplication}
                  className="px-8 py-3 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-sm rounded-xl shadow-lg shadow-amber-500/10 transition-all flex items-center gap-2 active:scale-95"
                >
                  <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
                  <span>Submit Application for Admin Review</span>
                </button>
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
}
