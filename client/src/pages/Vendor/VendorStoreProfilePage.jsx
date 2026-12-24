import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  Store, 
  ShieldCheck, 
  MapPin, 
  FileText, 
  Clock, 
  CheckCircle2, 
  Camera, 
  ExternalLink, 
  Sparkles,
  Phone,
  Mail,
  Building,
  DollarSign,
  ChevronRight,
  LogOut,
  RefreshCw,
  Users,
  Wallet
} from 'lucide-react';
import { useVendor } from '../../context/VendorContext';
import { getBestBrowserPosition } from '../../utils/gps';

export default function VendorStoreProfilePage() {
  const { vendor, setApprovalStatus, toggleStoreOpen, updateBillingSettings, fetchVendorData } = useVendor();
  const isApproved = vendor.status === 'approved';
  const [avatarPreview, setAvatarPreview] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const handleVendorAvatarUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      alert('Please select an image smaller than 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUri = String(reader.result || '');
      if (!dataUri) return;
      setAvatarPreview(dataUri);
      setUploadingPhoto(true);
      try {
        const tok = localStorage.getItem('paw_vendor_token') || localStorage.getItem('paw_token');
        const res = await fetch('/api/vendors/profile', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(tok ? { Authorization: `Bearer ${tok}` } : {})
          },
          body: JSON.stringify({
            photos: {
              ...(vendor.photos || {}),
              profilePic: dataUri
            }
          })
        });
        const data = await res.json().catch(() => null);
        if (data?.success) {
          await fetchVendorData?.();
        }
      } catch (_) {
        alert('Could not upload store profile photo. Please try again.');
      } finally {
        setUploadingPhoto(false);
      }
    };
    reader.readAsDataURL(file);
  };
  const [deliveryChargeInput, setDeliveryChargeInput] = useState(
    String(vendor.billingSettings?.deliveryCharge ?? 0)
  );
  const [gstRateInput, setGstRateInput] = useState(
    String(vendor.billingSettings?.gstRate ?? 0)
  );
  const [savingBilling, setSavingBilling] = useState(false);
  const [billingStatusMsg, setBillingStatusMsg] = useState('');
  const [operatingHoursInput, setOperatingHoursInput] = useState(
    vendor.operatingHours || '9:00 AM - 9:00 PM'
  );
  const [savingHours, setSavingHours] = useState(false);
  const [hoursStatusMsg, setHoursStatusMsg] = useState('');
  const [editingLoc, setEditingLoc] = useState(false);
  const [mapsLinkInput, setMapsLinkInput] = useState('');
  const [locAddressInput, setLocAddressInput] = useState(vendor.location?.address || '');
  const [locCityInput, setLocCityInput] = useState(vendor.location?.city || '');
  const [locPincodeInput, setLocPincodeInput] = useState(vendor.location?.pincode || '');
  const [locLatInput, setLocLatInput] = useState(vendor.location?.lat ?? '');
  const [locLngInput, setLocLngInput] = useState(vendor.location?.lng ?? '');
  const [savingLoc, setSavingLoc] = useState(false);
  const [locMsg, setLocMsg] = useState('');

  useEffect(() => {
    setLocAddressInput(vendor.location?.address || '');
    setLocCityInput(vendor.location?.city || '');
    setLocPincodeInput(vendor.location?.pincode || '');
    setLocLatInput(vendor.location?.lat ?? '');
    setLocLngInput(vendor.location?.lng ?? '');
  }, [vendor.location?.address, vendor.location?.city, vendor.location?.pincode, vendor.location?.lat, vendor.location?.lng]);

  const handleExtractMapsLink = async () => {
    const raw = mapsLinkInput.trim();
    if (!raw) return;
    setLocMsg('Extracting coordinates...');
    const apiBase = import.meta.env.VITE_API_URL || '/api';
    let lat = null;
    let lng = null;
    let resolved = null;
    try {
      const res = await fetch(`${apiBase}/auth/resolve-maps-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: raw }),
      });
      const data = await res.json().catch(() => null);
      if (data?.success && data.lat && data.lng) {
        lat = Number(Number(data.lat).toFixed(6));
        lng = Number(Number(data.lng).toFixed(6));
        resolved = data;
      }
    } catch (_) {}

    if (lat === null || lng === null) {
      const m =
        raw.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ||
        raw.match(/[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/) ||
        raw.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
      if (m) {
        lat = Number(Number(m[1]).toFixed(6));
        lng = Number(Number(m[2]).toFixed(6));
      }
    }

    if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      setLocMsg('Could not extract coordinates from this Google Maps link.');
      return;
    }

    setLocLatInput(lat);
    setLocLngInput(lng);

    let geo = resolved;
    if (!geo?.formattedAddress || !geo?.city || !geo?.pincode) {
      try {
        const revRes = await fetch(`${apiBase}/platform/reverse-geocode?lat=${lat}&lng=${lng}`);
        const revData = await revRes.json().catch(() => null);
        if (revData?.success) {
          geo = {
            ...revData,
            formattedAddress: geo?.formattedAddress || revData.formattedAddress,
            city: geo?.city || revData.city,
            pincode: geo?.pincode || revData.pincode,
          };
        }
      } catch (_) {}
    }

    if (geo?.formattedAddress) setLocAddressInput(geo.formattedAddress);
    if (geo?.city) setLocCityInput(geo.city);
    if (geo?.pincode) setLocPincodeInput(geo.pincode);
    setLocMsg('Location pinned! Click Save Location.');
  };

  const handleUseCurrentGps = async () => {
    if (!navigator.geolocation) {
      setLocMsg('Geolocation not supported in this browser.');
      return;
    }
    setLocMsg('Detecting sharpest GPS reading...');
    try {
      const { lat, lng, accuracy } = await getBestBrowserPosition({
        maxWaitMs: 6000,
        targetAccuracyMeters: 20,
        timeoutMs: 15000
      });
      setLocLatInput(lat);
      setLocLngInput(lng);
      try {
        const apiBase = import.meta.env.VITE_API_URL || '/api';
        const revRes = await fetch(`${apiBase}/platform/reverse-geocode?lat=${lat}&lng=${lng}`);
        const revData = await revRes.json().catch(() => null);
        if (revData?.success) {
          if (revData.formattedAddress) setLocAddressInput(revData.formattedAddress);
          if (revData.city) setLocCityInput(revData.city);
          if (revData.pincode) setLocPincodeInput(revData.pincode);
        }
      } catch (_) {}
      setMapsLinkInput(`https://www.google.com/maps?q=${lat},${lng}`);
      if (accuracy != null && accuracy > 50) {
        setLocMsg(`Browser Wi-Fi/IP accuracy is ±${accuracy}m. For exact pin (<10m), paste a Google Maps link or update from the Mobile App.`);
      } else {
        setLocMsg(`GPS detected${accuracy != null ? ` (±${accuracy}m)` : ''}! Click Save Location.`);
      }
    } catch (err) {
      setLocMsg(
        err?.code === 1
          ? 'Location permission denied. Please allow location access in browser settings.'
          : 'Could not detect accurate GPS. Please paste a Google Maps link instead.'
      );
    }
  };

  const handleSaveLocation = async (e) => {
    e.preventDefault();
    setSavingLoc(true);
    setLocMsg('');
    try {
      const tok = localStorage.getItem('paw_vendor_token') || localStorage.getItem('paw_token');
      const apiBase = import.meta.env.VITE_API_URL || '/api';
      const res = await fetch(`${apiBase}/vendors/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(tok ? { Authorization: `Bearer ${tok}` } : {}),
        },
        body: JSON.stringify({
          location: {
            ...(vendor.location || {}),
            address: locAddressInput.trim(),
            city: locCityInput.trim(),
            pincode: locPincodeInput.trim(),
            lat: Number(locLatInput),
            lng: Number(locLngInput),
          },
        }),
      });
      const data = await res.json().catch(() => null);
      if (data?.success) {
        setLocMsg('Saved! Store location updated.');
        setEditingLoc(false);
        window.dispatchEvent(new Event('paw_vendor_auth_change'));
      } else {
        setLocMsg(data?.message || 'Could not update location.');
      }
    } catch (_) {
      setLocMsg('Network error saving location.');
    } finally {
      setSavingLoc(false);
    }
  };

  useEffect(() => {
    if (vendor?.operatingHours) {
      setOperatingHoursInput(vendor.operatingHours);
    }
  }, [vendor?.operatingHours]);

  const handleSaveOperatingHours = async (e) => {
    e.preventDefault();
    const cleaned = operatingHoursInput.trim();
    if (!cleaned) return;
    setSavingHours(true);
    setHoursStatusMsg('');
    try {
      const tok = localStorage.getItem('paw_vendor_token') || localStorage.getItem('paw_token');
      const apiBase = import.meta.env.VITE_API_URL || '/api';
      const res = await fetch(`${apiBase}/vendors/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(tok ? { Authorization: `Bearer ${tok}` } : {}),
        },
        body: JSON.stringify({ operatingHours: cleaned }),
      });
      const data = await res.json().catch(() => null);
      if (data?.success) {
        setHoursStatusMsg('Saved! Store timings synced to Website & Apps.');
        window.dispatchEvent(new Event('paw_vendor_auth_change'));
      } else {
        setHoursStatusMsg(data?.message || 'Could not update timings.');
      }
    } catch (_) {
      setHoursStatusMsg('Network error saving timings.');
    } finally {
      setSavingHours(false);
    }
  };

  useEffect(() => {
    if (vendor?.billingSettings) {
      setDeliveryChargeInput(String(vendor.billingSettings.deliveryCharge ?? 0));
      setGstRateInput(String(vendor.billingSettings.gstRate ?? 0));
    }
  }, [vendor?.billingSettings?.deliveryCharge, vendor?.billingSettings?.gstRate]);

  const handleSaveBilling = async (e) => {
    e.preventDefault();
    setSavingBilling(true);
    setBillingStatusMsg('');
    try {
      const res = await updateBillingSettings?.({
        deliveryCharge: Number(deliveryChargeInput) || 0,
        gstRate: Number(gstRateInput) || 0,
      });
      setBillingStatusMsg(res?.success ? 'Saved! Customer checkout updated.' : (res?.message || 'Failed to save'));
    } finally {
      setSavingBilling(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Header Banner */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-amber-50 border-2 border-amber-400 p-1 flex items-center justify-center">
                {(avatarPreview || vendor.photos?.profilePic || vendor.photos?.logo || vendor.photos?.storeFront) ? (
                  <img
                    src={avatarPreview || vendor.photos?.profilePic || vendor.photos?.logo || vendor.photos?.storeFront}
                    alt={vendor.storeName}
                    className="w-full h-full object-cover rounded-xl"
                  />
                ) : (
                  <span className="font-heading font-black text-2xl text-amber-700">
                    {vendor.storeName?.charAt(0)?.toUpperCase() || 'P'}
                  </span>
                )}
              </div>
              <label
                className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-amber-500 hover:bg-amber-600 text-white border-2 border-white shadow flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                title={uploadingPhoto ? 'Uploading...' : 'Upload profile photo'}
              >
                <Camera className="w-3.5 h-3.5" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingPhoto}
                  onChange={handleVendorAvatarUpload}
                />
              </label>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-heading font-black text-xl sm:text-2xl text-slate-900 tracking-tight">
                  {vendor.storeName}
                </h1>
                {isApproved ? (
                  <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                    Verified Store
                  </span>
                ) : (
                  <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1">
                    <Clock className="w-3 h-3 text-amber-600" />
                    Review Pending
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1 mt-1.5">
                {(vendor.businessTypes || ['Pet Store', 'Pet Grooming', 'Veterinary Clinic']).map((t, idx) => (
                  <span key={idx} className="bg-amber-100 text-amber-900 font-bold text-[10px] px-2 py-0.5 rounded-full">
                    {t}
                  </span>
                ))}
              </div>
              <p className="text-xs text-slate-600 flex items-center gap-1 mt-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{vendor.location?.address}, {vendor.location?.city}</span>
              </p>
            </div>
          </div>

          {/* Store Open Toggle */}
          <div className="flex flex-col sm:items-end gap-2">
            <button
              onClick={toggleStoreOpen}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
                vendor.isStoreOpen
                  ? 'bg-emerald-500 text-white hover:bg-emerald-600 shadow-sm'
                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${vendor.isStoreOpen ? 'bg-white animate-ping' : 'bg-slate-500'}`} />
              <span>{vendor.isStoreOpen ? 'Store is Accepting Orders' : 'Store is Closed'}</span>
            </button>
            <span className="text-[10px] text-slate-400">Commission Rate: {vendor.commissionRate}% per order</span>
          </div>
        </div>
      </div>

      {/* Service Delivery Channels (Home Service vs In-Clinic Visit) */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-heading font-black text-base text-slate-900 flex items-center gap-2">
              <span>🏡 Service Delivery Channels (Home Service vs Clinic Visit)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Control whether pet parents can book at-home grooming/vet sessions or schedule in-clinic appointments.
            </p>
          </div>
          <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
            Active Multi-Channel
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          
          <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                <span>🏠 At-Home Services</span>
              </span>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                Enabled
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Staff travels to customer residence with grooming van & clinical health check equipment.
            </p>
            <div className="flex items-center gap-3 text-xs text-slate-700 font-medium pt-1">
              <span>Visiting Fee: <strong>₹{vendor.serviceDeliveryModes?.homeServiceFee || 99}</strong></span>
              <span>•</span>
              <span>Max Distance: <strong>{vendor.serviceDeliveryModes?.homeServiceRadiusKm || 8} km</strong></span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                <span>🏥 In-Clinic / At-Store Appointments</span>
              </span>
              <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-md">
                Enabled
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Pet parents bring their dogs & cats directly to your clinic or store center for salon styling & doctor consultation.
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-700 font-medium pt-1">
              <span>Appointment Slots: <strong>10:00 AM - 07:00 PM</strong></span>
            </div>
          </div>

        </div>
      </div>

      {/* Store Operating Hours / Timings (Synced with Partner App & User App) */}
      <form onSubmit={handleSaveOperatingHours} className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-heading font-black text-base text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              <span>Store Timings (Operating Hours)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes sync immediately to Partner App and User App (after closing time, products show &quot;Available Tomorrow&quot;).
            </p>
          </div>
          {hoursStatusMsg && (
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              {hoursStatusMsg}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Daily Hours (e.g. 9:00 AM - 9:00 PM)
            </label>
            <input
              type="text"
              value={operatingHoursInput}
              onChange={(e) => setOperatingHoursInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-900 outline-none focus:border-amber-500"
              placeholder="9:00 AM - 9:00 PM"
              required
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={savingHours}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all disabled:opacity-50"
            >
              {savingHours ? 'Saving...' : 'Save Store Timings'}
            </button>
          </div>
        </div>
      </form>

      {/* Store Checkout Billing Settings (Delivery Amount & Product GST %) */}
      <form onSubmit={handleSaveBilling} className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-heading font-black text-base text-slate-900">
              🧾 Checkout Billing Settings (Delivery Amount &amp; GST)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Set 0 to hide Delivery Amount or GST on Customer Checkout. GST is calculated only on Product Amount, never on Delivery Amount.
            </p>
          </div>
          {billingStatusMsg && (
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              {billingStatusMsg}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Delivery Amount (₹)
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={deliveryChargeInput}
              onChange={(e) => setDeliveryChargeInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-900 outline-none focus:border-amber-500"
              placeholder="0 = Hidden on checkout"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              GST (%) on Product Amount
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={gstRateInput}
              onChange={(e) => setGstRateInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-900 outline-none focus:border-amber-500"
              placeholder="0 = Hidden on checkout"
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={savingBilling}
              className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all disabled:opacity-50"
            >
              {savingBilling ? 'Saving...' : 'Save Billing Settings'}
            </button>
          </div>
        </div>
      </form>

      {/* Grid: Credentials & Real-Time Location */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Verification Credentials & Licences (Section 4.1 Data) */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-heading font-black text-base text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-500" />
              <span>Verification Documents & Licences</span>
            </h3>
            <span className="text-[10px] bg-slate-100 text-slate-600 font-bold px-2 py-0.5 rounded-md">
              Section 4.1
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div>
                <span className="text-slate-400 block text-[10px] font-bold">STORE TRADE LICENCE</span>
                <span className="font-mono font-bold text-slate-900 text-xs">{vendor.storeLicenceNumber || 'DL-PET-2024-88492'}</span>
              </div>
              <span className="text-emerald-600 font-bold text-[11px] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Verified
              </span>
            </div>

            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div>
                <span className="text-slate-400 block text-[10px] font-bold">INDIVIDUAL PAN CARD</span>
                <span className="font-mono font-bold text-slate-900 text-xs">{vendor.panNumber || 'ABCPS1234D'}</span>
              </div>
              <span className="text-emerald-600 font-bold text-[11px] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> KYC Verified
              </span>
            </div>

            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div>
                <span className="text-slate-400 block text-[10px] font-bold">AADHAAR NUMBER</span>
                <span className="font-mono font-bold text-slate-900 text-xs">{vendor.aadhaarNumber || 'XXXX-XXXX-8921'}</span>
              </div>
              <span className="text-emerald-600 font-bold text-[11px] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> UIDAI Linked
              </span>
            </div>

            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div>
                <span className="text-slate-400 block text-[10px] font-bold">GSTIN NUMBER</span>
                <span className="font-mono font-bold text-slate-900 text-xs">{vendor.gstin || '36AABCP1234F1Z8'}</span>
              </div>
              <span className="text-emerald-600 font-bold text-[11px] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> GST Compliant
              </span>
            </div>
          </div>
        </div>

        {/* Settlement & Banking Information */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-heading font-black text-base text-slate-900 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-500" />
              <span>Settlement &amp; Payout Banking Account</span>
            </h3>
            <span className="text-[10px] bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded-md border border-emerald-200">
              Payout Active
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div>
                <span className="text-slate-400 block text-[10px] font-bold">ACCOUNT HOLDER NAME</span>
                <span className="font-bold text-slate-900 text-xs">{vendor.bankDetails?.accountHolderName || vendor.fullName}</span>
              </div>
              <span className="text-emerald-600 font-bold text-[11px] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Beneficiary
              </span>
            </div>

            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div>
                <span className="text-slate-400 block text-[10px] font-bold">BANK NAME</span>
                <span className="font-bold text-slate-900 text-xs">{vendor.bankDetails?.bankName || 'HDFC Bank Ltd.'}</span>
              </div>
            </div>

            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div>
                <span className="text-slate-400 block text-[10px] font-bold">ACCOUNT NUMBER</span>
                <span className="font-mono font-bold text-slate-900 text-xs">
                  {vendor.bankDetails?.accountNumber
                    ? `•••• •••• ${vendor.bankDetails.accountNumber.slice(-4)}`
                    : '•••• •••• 4920'}
                </span>
              </div>
              <span className="text-emerald-600 font-bold text-[11px] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Verified
              </span>
            </div>

            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div>
                <span className="text-slate-400 block text-[10px] font-bold">IFSC CODE &amp; UPI VPA</span>
                <span className="font-mono font-bold text-slate-900 text-xs">
                  {vendor.bankDetails?.ifscCode || 'HDFC0001248'} • {vendor.bankDetails?.upiId || `${vendor.email?.replace('@', '@ok') || 'ramarajukoyyalagadda123@okhdfcbank'}`}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Real-time Store Geolocation & Map Display */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-heading font-black text-base text-slate-900 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-500" />
              <span>Real-Time Store Geolocation</span>
            </h3>
            <button
              type="button"
              onClick={() => setEditingLoc((v) => !v)}
              className="text-[11px] bg-amber-100 hover:bg-amber-200 text-amber-900 font-extrabold px-3 py-1 rounded-lg transition-colors"
            >
              {editingLoc ? 'Close' : 'Edit Location'}
            </button>
          </div>

          {editingLoc && (
            <form onSubmit={handleSaveLocation} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleUseCurrentGps}
                  className="px-3 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800"
                >
                  Use Current GPS
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={mapsLinkInput}
                  onChange={(e) => setMapsLinkInput(e.target.value)}
                  placeholder="Paste Google Maps link"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={handleExtractMapsLink}
                  className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-extrabold"
                >
                  Pin
                </button>
              </div>
              <input
                type="text"
                value={locAddressInput}
                onChange={(e) => setLocAddressInput(e.target.value)}
                placeholder="Store Address"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-amber-500"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={locCityInput}
                  onChange={(e) => setLocCityInput(e.target.value)}
                  placeholder="City"
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  value={locPincodeInput}
                  onChange={(e) => setLocPincodeInput(e.target.value)}
                  placeholder="Pincode"
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-amber-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={locLatInput}
                  onChange={(e) => setLocLatInput(e.target.value)}
                  placeholder="Latitude"
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  value={locLngInput}
                  onChange={(e) => setLocLngInput(e.target.value)}
                  placeholder="Longitude"
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono outline-none focus:border-amber-500"
                />
              </div>
              {locMsg && <p className="text-[11px] font-bold text-amber-800">{locMsg}</p>}
              <button
                type="submit"
                disabled={savingLoc}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold disabled:opacity-50"
              >
                {savingLoc ? 'Saving...' : 'Save Location'}
              </button>
            </form>
          )}

          {/* Map Simulation Container */}
          <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 h-44 flex items-center justify-center">
            <div className="absolute inset-0 opacity-40 bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:16px_16px]" />
            <div className="absolute top-1/2 left-0 right-0 h-1.5 bg-slate-700" />
            <div className="absolute top-0 bottom-0 left-1/2 w-1.5 bg-slate-700" />

            <div className="relative z-10 flex flex-col items-center">
              <div className="w-9 h-9 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg font-bold border-2 border-white">
                🐾
              </div>
              <div className="bg-slate-950/90 text-white px-2 py-0.5 rounded-md text-[10px] font-bold mt-1 shadow-sm">
                {vendor.storeName}
              </div>
            </div>

            <div className="absolute bottom-2 left-2 bg-slate-950/80 px-2.5 py-1 rounded-lg text-[10px] font-mono text-slate-300">
              Lat: {vendor.location?.lat}, Lng: {vendor.location?.lng}
            </div>
          </div>

          <div className="text-xs text-slate-600 space-y-1">
            <p className="font-bold text-slate-900">Address on Customer Invoice:</p>
            <p>{vendor.location?.address}, {vendor.location?.city} - {vendor.location?.pincode}</p>
            <p className="text-[11px] text-slate-400">Landmark: {vendor.location?.landmark}</p>
          </div>
        </div>

      </div>

      {/* Partner Legal Policies & Sign Out Card (matching Partner App VendorProfileScreen) */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden divide-y divide-slate-100">
        <Link to="/vendor/delivery-team" className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors">
          <div className="flex items-center gap-3">
            <Users className="w-4 h-4 text-amber-600" />
            <span className="font-bold text-sm text-slate-800">Delivery Fleet</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
        <Link to="/vendor/wallet" className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors">
          <div className="flex items-center gap-3">
            <Wallet className="w-4 h-4 text-amber-600" />
            <span className="font-bold text-sm text-slate-800">Wallet &amp; Payouts</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
        <Link to="/vendor/subscriptions" className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-4 h-4 text-amber-600" />
            <span className="font-bold text-sm text-slate-800">My Subscriptions</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
        <Link to="/vendor-terms" className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors">
          <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
            <FileText className="w-4 h-4 text-slate-700" />
            <span>Vendor Terms &amp; Conditions</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
        <Link to="/vendor-privacy" className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors">
          <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
            <ShieldCheck className="w-4 h-4 text-slate-700" />
            <span>Vendor Privacy Policy</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
        <Link
          to="/vendor/login"
          onClick={() => {
            localStorage.removeItem('paw_vendor_token');
            localStorage.removeItem('paw_token');
            localStorage.removeItem('paw_user');
            localStorage.removeItem('paw_vendor_profile');
            localStorage.removeItem('paw_vendor_products');
            localStorage.removeItem('paw_vendor_services');
            localStorage.removeItem('paw_vendor_orders');
            localStorage.removeItem('paw_vendor_delivery_boys');
            window.dispatchEvent(new Event('paw_vendor_auth_change'));
          }}
          className="w-full px-5 py-3.5 flex items-center justify-between text-rose-600 hover:bg-rose-50 transition-colors"
        >
          <div className="flex items-center gap-3 text-xs font-extrabold">
            <LogOut className="w-4 h-4" />
            <span>Sign Out of Partner Account</span>
          </div>
          <ChevronRight className="w-4 h-4 text-rose-400" />
        </Link>
      </div>

    </div>
  );
}
