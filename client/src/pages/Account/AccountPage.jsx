import React, { useState, useEffect } from 'react';
import { useSearchParams, useLocation, Link } from 'react-router-dom';
import { 
  User, 
  Heart, 
  Package, 
  MapPin, 
  CreditCard, 
  Plus, 
  Edit3, 
  Trash2, 
  ShieldCheck, 
  Sparkles, 
  LogOut, 
  Check, 
  RotateCcw,
  Calendar,
  Zap,
  ArrowRight,
  Camera,
  Loader2,
  HelpCircle,
  FileText,
  ChevronRight,
  RefreshCw,
  Copy,
  ClipboardPaste
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLocationContext } from '../../context/LocationContext';
import { useOrders } from '../../context/OrderContext';
import { PRODUCTS } from '../../data/products';
import ProductCard from '../../components/product/ProductCard';

export default function AccountPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const activeTabFromUrl = searchParams.get('tab');

  const resolveTab = () => {
    if (activeTabFromUrl === 'wishlist' || location.pathname.includes('/wishlist')) return 'wishlist';
    if (activeTabFromUrl === 'wallet' || location.pathname.includes('/wallet')) return 'wallet';
    if (activeTabFromUrl === 'refunds' || location.pathname.includes('/refunds')) return 'refunds';
    if (activeTabFromUrl === 'orders' || location.pathname.includes('/orders')) return 'orders';
    return typeof window !== 'undefined' && window.innerWidth < 768 ? 'profile' : 'orders';
  };

  const [activeTab, setActiveTab] = useState(resolveTab);

  useEffect(() => {
    setActiveTab(resolveTab());
  }, [location.pathname, activeTabFromUrl]);

  const isMobileSubScreen =
    activeTab === 'orders' ||
    activeTab === 'wishlist' ||
    activeTab === 'wallet' ||
    activeTab === 'refunds';

  const { user, pets, addPet, deletePet, uploadAvatar, logout } = useAuth();
  const { wishlist, addToCart } = useCart();
  const { savedAddresses, addAddress, deleteAddress } = useLocationContext();
  const { orders, walletBalance, walletTransactions, refundOrders, cancelOrder, submitRefundCancel } = useOrders();
  const [refundOrderTarget, setRefundOrderTarget] = useState(null);
  const [refundMode, setRefundMode] = useState('wallet');
  const [payoutMethod, setPayoutMethod] = useState('upi');
  const [enteredOrderCode, setEnteredOrderCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [qrImage, setQrImage] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [paymentProofRef, setPaymentProofRef] = useState('');
  const [paymentProofImage, setPaymentProofImage] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);
  const [copiedRefundId, setCopiedRefundId] = useState(false);
  const [proofPreviewItem, setProofPreviewItem] = useState(null);
  const [ordersFilter, setOrdersFilter] = useState('orders'); // 'orders' | 'appointments'

  const isPetVanOrderWeb = (ord) => {
    if (!ord) return false;
    const idStr = String(ord.orderId || ord.id || '');
    const typeStr = String(ord.orderType || '').toLowerCase();
    const catStr = String(ord.appointment?.serviceCategory || '').toLowerCase();
    return (
      /^VAN-/i.test(idStr) ||
      typeStr === 'pet_van' ||
      /pet van/i.test(catStr) ||
      (Array.isArray(ord.items) &&
        ord.items.some((it) => /mobile pet van|pet van/i.test(String(it?.title || it?.name || ''))))
    );
  };

  const isVetClinicAppointmentWeb = (ord) => {
    if (!ord || isPetVanOrderWeb(ord)) return false;
    const typeStr = String(ord.orderType || '').toLowerCase();
    const apptMode = String(ord.appointment?.mode || '').toLowerCase();
    const apptCat = String(ord.appointment?.serviceCategory || '').toLowerCase();
    const firstSvcMode = String(ord.items?.[0]?.serviceMode || '').toLowerCase();
    if (
      typeStr === 'vet_consultation' ||
      typeStr === 'clinic_visit' ||
      apptMode === 'vet_consultation' ||
      apptMode === 'clinic_visit'
    ) {
      return true;
    }
    if (/vet|clinic|doctor|vaccin|consult/i.test(apptCat) && apptMode !== 'home_service' && !firstSvcMode.includes('at-home')) {
      return true;
    }
    if (
      firstSvcMode.includes('clinic') ||
      (Array.isArray(ord.items) &&
        ord.items.some((it) => /vet|clinic|doctor|vaccin|consult/i.test(String(it?.title || it?.name || ''))))
    ) {
      return true;
    }
    return false;
  };

  const handleCopyRefundOrderId = async (code) => {
    const clean = String(code || '').replace(/^#/, '').trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setCopiedRefundId(true);
      setTimeout(() => setCopiedRefundId(false), 1800);
    } catch (_) {
      window.prompt('Copy Order ID:', clean);
    }
  };

  const handlePasteRefundOrderId = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) {
        setEnteredOrderCode(String(txt).replace(/^#/, '').trim());
      } else {
        alert('Clipboard is empty. Tap Copy ID above first.');
      }
    } catch (_) {
      const fallback = String(refundOrderTarget?.orderId || refundOrderTarget?.id || '').replace(/^#/, '').trim();
      if (fallback) setEnteredOrderCode(fallback);
    }
  };

  const readFileAsDataUrl = (file, cb) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => cb(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleOpenRefundModal = (ord) => {
    setRefundOrderTarget(ord);
    setRefundMode('wallet');
    setPayoutMethod('upi');
    setEnteredOrderCode('');
    setUpiId('');
    setQrImage('');
    setAccountHolder('');
    setBankName('');
    setAccountNumber('');
    setIfscCode('');
    setPaymentProofRef(ord.razorpayPaymentId || '');
    setPaymentProofImage('');
    setRefundReason('');
  };

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    if (!refundOrderTarget) return;
    setSubmittingRefund(true);
    try {
      const res = await submitRefundCancel({
        orderId: refundOrderTarget._id || refundOrderTarget.id,
        enteredOrderCode: enteredOrderCode.trim().replace(/^#/, ''),
        refundMode,
        payoutMethod: refundMode === 'wallet' ? 'wallet' : payoutMethod,
        upiId: upiId.trim(),
        qrImage,
        bankDetails: { accountHolder, bankName, accountNumber, ifscCode },
        paymentProofImage,
        paymentProofRef: paymentProofRef.trim(),
        reason: refundReason.trim() || 'Cancelled by customer',
        customerEmail: user?.email || '',
      });
      setRefundOrderTarget(null);
      alert(res.message || 'Refund processed.');
      setActiveTab('refunds');
    } catch (err) {
      alert(err.message || 'Could not submit refund request.');
    } finally {
      setSubmittingRefund(false);
    }
  };

  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');

  // Add Pet Form State
  const [showAddPet, setShowAddPet] = useState(false);
  const [newPet, setNewPet] = useState({
    name: '',
    type: 'Dog',
    breed: '',
    gender: 'Male',
    ageYears: 1,
    weightKg: 12,
    vaccinated: true,
    vaccineExpiry: '30 Dec 2026',
    allergies: 'None'
  });
  const [showAddAddress, setShowAddAddress] = useState(savedAddresses.length === 0);
  const [newAddress, setNewAddress] = useState({
    type: 'Home',
    name: user?.name || '',
    phone: user?.phone || '',
    addressLine1: '',
    area: '',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: ''
  });

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAvatar(true);
    setUploadMsg('Uploading to Cloudinary...');
    try {
      const res = await uploadAvatar(file);
      if (res && res.success) {
        setUploadMsg('Photo updated!');
        setTimeout(() => setUploadMsg(''), 3000);
      } else {
        setUploadMsg(res?.message || 'Upload failed');
        setTimeout(() => setUploadMsg(''), 3000);
      }
    } catch (err) {
      setUploadMsg('Error uploading photo');
      setTimeout(() => setUploadMsg(''), 3000);
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleAddPetSubmit = (e) => {
    e.preventDefault();
    if (newPet.name && newPet.breed) {
      addPet(newPet);
      setShowAddPet(false);
      setNewPet({
        name: '',
        type: 'Dog',
        breed: '',
        gender: 'Male',
        ageYears: 1,
        weightKg: 12,
        vaccinated: true,
        vaccineExpiry: '30 Dec 2026',
        allergies: 'None'
      });
    }
  };

  const handleAddAddressSubmit = (e) => {
    e.preventDefault();
    addAddress({ ...newAddress, tag: newAddress.type });
    setShowAddAddress(false);
    setNewAddress({
      type: 'Home',
      name: user?.name || '',
      phone: user?.phone || '',
      addressLine1: '',
      area: '',
      city: 'Hyderabad',
      state: 'Telangana',
      pincode: ''
    });
  };

  const wishlistedProducts = PRODUCTS.filter(p => wishlist.includes(p.id));

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-24 md:pb-12">
      
      {/* Top User Profile Header (hidden on mobile when viewing dedicated Orders/Wishlist screens like User App) */}
      <div className={`${isMobileSubScreen ? 'hidden md:flex' : 'flex'} bg-white rounded-3xl p-4 sm:p-6 md:p-8 border border-slate-200 shadow-xs flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6`}>
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="relative shrink-0 group">
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user?.name}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-amber-400 shadow-xs"
              />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-amber-500 via-amber-400 to-orange-400 text-white font-black text-2xl sm:text-3xl flex items-center justify-center border-2 border-amber-300 shadow-xs">
                {(user?.name || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            
            {/* Cloudinary Upload Trigger Button */}
            <label
              className="absolute -bottom-1 -right-1 bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-600 p-1.5 rounded-full border border-slate-200 shadow-md cursor-pointer transition-transform hover:scale-110 active:scale-95"
              title="Upload photo to Cloudinary"
            >
              {isUploadingAvatar ? (
                <Loader2 className="w-3.5 h-3.5 text-amber-500 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={isUploadingAvatar}
                onChange={handleAvatarUpload}
              />
            </label>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="font-heading font-black text-lg sm:text-xl md:text-2xl text-slate-900 truncate">{user?.name}</h1>
              <span className="p-0.5 rounded-full bg-emerald-100 text-emerald-600" title="Verified Pet Parent">
                <ShieldCheck className="w-3.5 h-3.5" />
              </span>
              {uploadMsg && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                  {uploadMsg}
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 truncate">{user?.phone ? `${user.phone} • ` : ''}{user?.email}</p>
            <div className="flex items-center gap-2 pt-1.5 text-[11px] flex-wrap">
              {user?.deliveryOtp && (
                <span className="font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-md border border-amber-300 whitespace-nowrap flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-amber-700" />
                  Fixed Delivery OTP: {user.deliveryOtp}
                </span>
              )}
              <span className="font-semibold text-slate-600 whitespace-nowrap">
                Paw Club Member
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={logout}
          className="px-3.5 py-2 bg-slate-50 hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 self-start sm:self-auto"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Log Out</span>
        </button>
      </div>

      {/* Mobile Horizontal Tabs Pill Bar (hidden — Profile uses menu list matching User App) */}
      <div className="hidden">
        {[
          { id: 'orders', label: '📦 Orders', count: orders.length },
          { id: 'wallet', label: `💰 Wallet (₹${walletBalance})`, count: walletTransactions.length },
          { id: 'refunds', label: '🔄 Refund Orders', count: refundOrders.length }
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all select-none flex items-center gap-1.5 ${
                isActive
                  ? 'bg-amber-500 text-white shadow-md shadow-amber-500/20'
                  : 'bg-white text-slate-700 border border-slate-200 hover:border-amber-300'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                  isActive ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tabs Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        
        {/* Navigation Sidebar (Desktop only) */}
        <aside className="hidden md:block md:col-span-4 bg-white rounded-3xl p-3 border border-slate-200 shadow-xs space-y-1">
          {[
            { id: 'orders', label: 'Orders & History', icon: Package, count: orders.length },
            { id: 'wallet', label: `My Wallet (₹${walletBalance})`, icon: CreditCard, count: walletTransactions.length },
            { id: 'refunds', label: 'Refund Orders', icon: RotateCcw, count: refundOrders.length }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-amber-500 text-white shadow-md shadow-amber-500/20'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </div>
                {tab.count !== undefined && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-2 mt-2 border-t border-slate-100 space-y-1">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('open-pawbot'))}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-all"
            >
              <div className="flex items-center gap-3">
                <HelpCircle className="w-4 h-4 text-slate-600" />
                <span>Help &amp; Pet Care Support</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
            <Link
              to="/terms"
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-all"
            >
              <div className="flex items-center gap-3">
                <FileText className="w-4 h-4 text-slate-600" />
                <span>Terms &amp; Conditions</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            </Link>
            <Link
              to="/privacy"
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-all"
            >
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-4 h-4 text-slate-600" />
                <span>Privacy Policy</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            </Link>
            <Link
              to="/refund-policy"
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-all"
            >
              <div className="flex items-center gap-3">
                <RefreshCw className="w-4 h-4 text-slate-600" />
                <span>Refund Policy</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            </Link>
            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-all"
            >
              <div className="flex items-center gap-3">
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-rose-400" />
            </button>
          </div>
        </aside>

        {/* Main Tab Panel Content */}
        <main className="w-full md:col-span-8 space-y-4">
          
          {/* TAB 1: MY PETS */}
          {activeTab === 'pets' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-heading font-black text-slate-900 text-xl">My Furry Family</h2>
                  <p className="text-xs text-slate-500">Track health, diet, weight, and vaccinations</p>
                </div>
                <button
                  onClick={() => setShowAddPet(!showAddPet)}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Pet</span>
                </button>
              </div>

              {/* Add Pet Form */}
              {showAddPet && (
                <form onSubmit={handleAddPetSubmit} className="bg-white rounded-3xl p-5 border border-amber-200 shadow-sm space-y-4">
                  <h3 className="font-heading font-bold text-sm text-slate-900">Add Pet Profile</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Pet Name (e.g. Bruno)"
                      value={newPet.name}
                      onChange={(e) => setNewPet({ ...newPet, name: e.target.value })}
                      className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-amber-500"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Breed (e.g. Golden Retriever)"
                      value={newPet.breed}
                      onChange={(e) => setNewPet({ ...newPet, breed: e.target.value })}
                      className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-amber-500"
                      required
                    />
                    <div className="flex gap-2">
                      {['Dog', 'Cat'].map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setNewPet({ ...newPet, type: t })}
                          className={`flex-1 py-2 text-xs font-bold rounded-xl border ${
                            newPet.type === t ? 'bg-amber-500 text-white border-amber-500' : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {t === 'Dog' ? '🐶 Dog' : '🐱 Cat'}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      placeholder="Age in Years"
                      value={newPet.ageYears}
                      onChange={(e) => setNewPet({ ...newPet, ageYears: Number(e.target.value) })}
                      className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddPet(false)}
                      className="px-4 py-2 text-xs font-bold text-slate-500"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl"
                    >
                      Save Pet Profile
                    </button>
                  </div>
                </form>
              )}

              {/* Pets List */}
              {pets.length === 0 ? (
                <div className="bg-white rounded-3xl p-10 text-center border border-slate-200 space-y-3">
                  <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center mx-auto text-3xl">
                    🐾
                  </div>
                  <div>
                    <h3 className="font-heading font-bold text-slate-800 text-base">No Pets Added Yet</h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                      Register your dogs and cats to get tailored food suggestions, size advice, and vaccine tracking!
                    </p>
                  </div>
                  <button
                    onClick={() => setShowAddPet(true)}
                    className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-xs inline-flex items-center gap-2 transition-transform active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Your First Pet</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {pets.map((pet) => (
                    <div
                      key={pet.id}
                      className="bg-white rounded-3xl p-5 border border-slate-200 hover:border-amber-400 hover:shadow-md transition-all space-y-3 relative group"
                    >
                      <button
                        onClick={() => deletePet(pet.id)}
                        className="absolute top-4 right-4 text-slate-300 hover:text-rose-500 p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Remove pet profile"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>

                      <div className="flex items-center gap-3.5">
                        <img
                          src={pet.image}
                          alt={pet.name}
                          className="w-16 h-16 rounded-2xl object-cover border border-amber-200"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-heading font-bold text-slate-900 text-base">{pet.name}</h3>
                            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-amber-50 text-amber-800">
                              {pet.type}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">{pet.breed} • {pet.gender}</p>
                          <p className="text-[11px] text-slate-400">{pet.ageYears} yrs • {pet.weightKg} kg</p>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-[11px]">
                        <div className="p-2 rounded-xl bg-slate-50">
                          <span className="text-slate-400 block">Vaccination</span>
                          <span className="font-bold text-emerald-600">Active (valid 2026)</span>
                        </div>
                        <div className="p-2 rounded-xl bg-slate-50">
                          <span className="text-slate-400 block">Allergies</span>
                          <span className="font-bold text-slate-700">{pet.allergies || 'None'}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ORDER HISTORY */}
          {activeTab === 'orders' && (() => {
            const regularOrders = orders.filter((ord) => !isVetClinicAppointmentWeb(ord));
            const appointmentOrders = orders.filter((ord) => isVetClinicAppointmentWeb(ord));
            const filteredOrders = ordersFilter === 'appointments' ? appointmentOrders : regularOrders;
            const statusPalette = {
              placed: 'bg-sky-100 text-sky-800',
              confirmed: 'bg-amber-100 text-amber-800',
              store_preparing: 'bg-amber-100 text-amber-800',
              assigned_rider: 'bg-indigo-100 text-indigo-800',
              accepted: 'bg-indigo-100 text-indigo-800',
              picked_up: 'bg-amber-100 text-amber-800',
              out_for_delivery: 'bg-amber-100 text-amber-800 animate-pulse',
              arrived: 'bg-emerald-100 text-emerald-800',
              delivered: 'bg-emerald-100 text-emerald-800',
              completed: 'bg-emerald-100 text-emerald-800',
              cancelled: 'bg-rose-100 text-rose-800',
            };
            return (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-heading font-black text-slate-900 text-xl">My Orders</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('refunds')}
                  className="px-3.5 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-black transition-colors shrink-0"
                >
                  Refund Orders
                </button>
              </div>

              {/* Filter Pills matching User App (Orders | Appointments) */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOrdersFilter('orders')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl text-xs font-black border transition-all ${
                    ordersFilter === 'orders'
                      ? 'bg-[#FFF8E7] border-[#FFB703] text-[#B45309] shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Orders ({regularOrders.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOrdersFilter('appointments')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl text-xs font-black border transition-all ${
                    ordersFilter === 'appointments'
                      ? 'bg-[#FFF8E7] border-[#FFB703] text-[#B45309] shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Appointments ({appointmentOrders.length})</span>
                </button>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="bg-white rounded-3xl p-10 text-center border border-slate-200 space-y-3">
                  <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center mx-auto">
                    {ordersFilter === 'appointments' ? <Calendar className="w-8 h-8" /> : <Package className="w-8 h-8" />}
                  </div>
                  <div>
                    <h3 className="font-heading font-bold text-slate-800 text-base">
                      {ordersFilter === 'appointments' ? 'No Appointments Yet' : 'No Orders Yet'}
                    </h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                      {ordersFilter === 'appointments'
                        ? 'Your booked veterinary clinic visits and doctor appointments will appear here.'
                        : 'Once you place a product or Pet Van service order, it will appear here with a unique Order ID for live tracking.'}
                    </p>
                  </div>
                  <Link
                    to={ordersFilter === 'appointments' ? '/services' : '/products'}
                    className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-xs inline-flex items-center gap-2 transition-transform active:scale-95"
                  >
                    <span>{ordersFilter === 'appointments' ? 'Explore Services' : 'Start Shopping'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredOrders.map((order) => {
                    const stKey = String(order.status || '').toLowerCase();
                    const isCancelled = stKey === 'cancelled';
                    const isDelivered = stKey === 'delivered' || stKey === 'completed';
                    const isVetAppt = isVetClinicAppointmentWeb(order);
                    const isVan = isPetVanOrderWeb(order);
                    const showTrackBtn = !isDelivered && !isCancelled && !isVetAppt;
                    const otp = order.deliveryOtp || user?.deliveryOtp || '';
                    return (
                    <div
                      key={order.id}
                      className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between pb-3 border-b border-slate-100 gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-heading font-black text-slate-900 text-sm">#{order.id}</span>
                            <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                              statusPalette[stKey] || 'bg-slate-100 text-slate-700'
                            }`}>
                              {order.statusLabel || order.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">{order.date} • {order.store?.name || 'Local Store'}</p>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-black text-slate-900 text-sm sm:text-base">₹{order.totalAmount}</span>
                          <span className="text-[10px] text-slate-400 block">{order.paymentMode}</span>
                        </div>
                      </div>

                      {/* Order items */}
                      <div className="space-y-2">
                        {order.items?.map((it, idx) => (
                          <div key={idx} className="flex items-center justify-between text-xs text-slate-700 gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img src={it.image} alt="" className="w-10 h-10 rounded-xl object-contain bg-slate-50 p-1 shrink-0" />
                              <div className="min-w-0">
                                <span className="font-bold text-slate-800 line-clamp-1">{it.name}</span>
                                <span className="text-[11px] text-slate-400 block">Qty: {it.quantity}</span>
                              </div>
                            </div>
                            <span className="font-bold shrink-0">₹{it.price * it.quantity}</span>
                          </div>
                        ))}
                      </div>

                      {(order.hasService || isVetAppt || isVan) && order.appointment && (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                          <span className="font-bold">{isVan ? 'Pet Van Slot:' : 'Appointment:'}</span>{' '}
                          {order.appointment.scheduledSlot || order.appointment.slotLabel || 'Scheduled appointment'}
                          {order.appointment.mode ? ` • ${order.appointment.mode === 'clinic_visit' ? 'In-Clinic Visit' : 'At-Home Service'}` : ''}
                        </div>
                      )}

                      {!isVetAppt && otp && !isDelivered && !isCancelled && (
                        <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-[11px] font-black text-emerald-800">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Delivery OTP: {otp}</span>
                        </div>
                      )}

                      {/* Order Actions */}
                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                        {showTrackBtn ? (
                          <Link
                            to={`/track-order/${order.id}`}
                            className={`px-4 py-2 font-black text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 ${
                              isVan
                                ? 'bg-[#FFB703] hover:bg-[#E5A015] text-slate-950'
                                : 'bg-slate-900 hover:bg-slate-800 text-white'
                            }`}
                          >
                            <Zap className={`w-3.5 h-3.5 ${isVan ? 'text-slate-950' : 'text-amber-400'}`} />
                            <span>{isVan ? 'Track Van Live' : 'Track Live Map'}</span>
                          </Link>
                        ) : <span />}

                        <div className="flex items-center gap-2">
                          {!order.assignedRider &&
                            !order.assignedDeliveryBoyId &&
                            !['assigned_rider', 'accepted', 'picked_up', 'out_for_delivery', 'arrived', 'delivered', 'completed', 'cancelled'].includes(stKey) && (
                              <button
                                onClick={async () => {
                                  const isPaid = order.rawPaymentStatus === 'paid' || order.rawPaymentMethod !== 'COD' || order.walletUsed > 0;
                                  if (isPaid) {
                                    handleOpenRefundModal(order);
                                  } else if (window.confirm(`Cancel COD Order #${order.id}?`)) {
                                    try {
                                      await cancelOrder(order._id || order.id, 'Cancelled by customer');
                                    } catch (e) {
                                      alert(e.message);
                                    }
                                  }
                                }}
                                className="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs rounded-xl border border-red-200 transition-colors"
                              >
                                Cancel Order
                              </button>
                            )}
                        </div>
                      </div>
                    </div>
                  );
                  })}
                </div>
              )}
            </div>
            );
          })()}

          {/* TAB 2B: MY WALLET */}
          {activeTab === 'wallet' && (
            <div className="space-y-4">
              <div className="bg-slate-900 text-white rounded-3xl p-6 space-y-2">
                <span className="text-xs font-extrabold text-amber-300 uppercase">Available Paws Near Wallet Balance</span>
                <div className="text-3xl font-black">₹{Number(walletBalance || 0).toLocaleString('en-IN')}</div>
                <p className="text-xs text-slate-300">Apply wallet balance at Checkout, or withdraw directly to UPI / Bank / QR.</p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const amtStr = window.prompt('Enter amount to withdraw from Wallet (₹):', String(walletBalance || ''));
                      const amt = Number(amtStr);
                      if (!amt || amt <= 0) return;
                      if (amt > Number(walletBalance || 0)) {
                        alert('Amount exceeds your available wallet balance.');
                        return;
                      }
                      const upi = window.prompt('Enter your UPI ID (e.g. yourname@okicici):', '');
                      if (!upi || !upi.trim()) return;
                      const tok = localStorage.getItem('paw_token');
                      fetch(`${import.meta.env.VITE_API_URL || '/api'}/refunds/wallet-withdraw`, {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${tok}`,
                        },
                        body: JSON.stringify({ amount: amt, payoutMethod: 'upi', upiId: upi.trim() }),
                      })
                        .then((r) => r.json())
                        .then((d) => {
                          if (d?.success) {
                            alert(d.message || 'Withdrawal request submitted to Admin!');
                          } else {
                            alert(d?.message || 'Could not submit withdrawal request.');
                          }
                        })
                        .catch(() => alert('Network error while submitting withdrawal request.'));
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[#FFB703] hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer"
                  >
                    Withdraw to UPI / Bank
                  </button>
                </div>
              </div>
              <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
                <h3 className="font-heading font-bold text-sm text-slate-900">Wallet Transactions</h3>
                {walletTransactions.length === 0 ? (
                  <p className="text-xs text-slate-500">No wallet transactions yet.</p>
                ) : (
                  walletTransactions.map((tx, idx) => {
                    const isCredit = tx.type === 'credit';
                    const isRejected = tx.status === 'rejected';
                    const isPending = tx.status === 'pending';
                    const amtColor = isCredit ? 'text-emerald-600' : isRejected ? 'text-slate-500' : isPending ? 'text-amber-600' : 'text-rose-600';
                    const amtText = isCredit
                      ? `+₹${tx.amount}`
                      : isRejected
                      ? `₹${tx.amount} Not Debited`
                      : isPending
                      ? `₹${tx.amount} Pending`
                      : `-₹${tx.amount}`;
                    return (
                      <div key={tx._id || idx} className="flex items-center justify-between gap-3 py-2.5 border-t border-slate-100 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900">{tx.title}</p>
                          <p className="text-slate-500">{tx.description}</p>
                          {!!tx.proofReceipt && (String(tx.proofReceipt).startsWith('http') || String(tx.proofReceipt).startsWith('data:')) && (
                            <a
                              href={tx.proofReceipt}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 mt-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[11px] hover:bg-emerald-100"
                            >
                              View Admin Payment Proof
                            </a>
                          )}
                        </div>
                        <span className={`font-black text-sm shrink-0 ${amtColor}`}>
                          {amtText}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 2C: REFUND ORDERS */}
          {activeTab === 'refunds' && (
            <div className="space-y-4">
              <h2 className="font-heading font-black text-slate-900 text-xl">Refund Orders &amp; Status</h2>
              {refundOrders.length === 0 ? (
                <div className="bg-white rounded-3xl p-10 text-center border border-slate-200 text-xs text-slate-500 font-bold">
                  No refund orders yet.
                </div>
              ) : (
                refundOrders.map((r) => (
                  <div key={r._id} className="bg-white rounded-3xl p-5 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-black text-sm text-slate-900">#{r.orderCode}</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${r.status === 'rejected' ? 'bg-rose-100 text-rose-700' : r.status === 'pending_admin' ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'}`}>
                        {r.status === 'refunded_to_wallet' ? 'Refunded to Wallet' : r.status === 'approved_refunded' ? 'Refunded to Account' : r.status === 'pending_admin' ? 'Pending Admin' : 'Rejected'}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs font-bold text-slate-800">
                      <span>Mode: {r.refundMode === 'wallet' ? 'Wallet (Instant)' : `Account (${r.payoutMethod?.toUpperCase()})`}</span>
                      <span className="text-base font-black text-emerald-700">₹{r.refundAmount}</span>
                    </div>
                    {!!r.adminRefundProof && (
                      String(r.adminRefundProof).startsWith('http') || String(r.adminRefundProof).startsWith('data:') ? (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => setProofPreviewItem(r)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-extrabold text-xs transition-colors"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>View Admin Payment Proof</span>
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-600">
                          Ref / Proof: <span className="font-bold text-slate-900">{r.adminRefundProof}</span>
                        </p>
                      )
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 3: WISHLIST */}
          {activeTab === 'wishlist' && (
            <div className="space-y-4">
              <h2 className="font-heading font-black text-slate-900 text-xl">
                Saved Wishlist ({wishlistedProducts.length} items)
              </h2>

              {wishlistedProducts.length === 0 ? (
                <div className="bg-white rounded-3xl p-10 text-center border border-slate-200 space-y-3">
                  <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-400 flex items-center justify-center mx-auto">
                    <Heart className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="font-heading font-bold text-slate-800 text-base">Your Wishlist is Empty</h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                      Tap the heart icon on any product to save it here for fast ordering later!
                    </p>
                  </div>
                  <Link
                    to="/products"
                    className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-xs inline-flex items-center gap-2"
                  >
                    <span>Browse Products</span>
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {wishlistedProducts.map(p => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: SAVED ADDRESSES */}
          {activeTab === 'addresses' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-heading font-black text-slate-900 text-xl">Saved Delivery Addresses</h2>
                  <p className="text-xs text-slate-500 mt-1">Save addresses for faster checkout.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddAddress(prev => !prev)}
                  className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Address</span>
                </button>
              </div>

              {showAddAddress && (
                <form onSubmit={handleAddAddressSubmit} className="bg-white rounded-3xl p-5 border border-amber-200 shadow-xs space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                    <MapPin className="w-4 h-4 text-amber-500" />
                    Add delivery address
                  </div>
                  <div className="flex gap-2">
                    {['Home', 'Work', 'Other'].map(type => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setNewAddress(prev => ({ ...prev, type }))}
                        className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${newAddress.type === type ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-slate-600 border-slate-200'}`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input required value={newAddress.name} onChange={e => setNewAddress({ ...newAddress, name: e.target.value })} placeholder="Recipient name" className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
                    <input required value={newAddress.phone} onChange={e => setNewAddress({ ...newAddress, phone: e.target.value })} placeholder="Phone number" className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
                    <input required value={newAddress.addressLine1} onChange={e => setNewAddress({ ...newAddress, addressLine1: e.target.value })} placeholder="Flat / house / street" className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:col-span-2" />
                    <input required value={newAddress.area} onChange={e => setNewAddress({ ...newAddress, area: e.target.value })} placeholder="Area / locality" className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
                    <input required value={newAddress.pincode} onChange={e => setNewAddress({ ...newAddress, pincode: e.target.value })} placeholder="Pincode" className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setShowAddAddress(false)} className="px-4 py-2 text-xs font-bold text-slate-500">Cancel</button>
                    <button type="submit" className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl">Save Address</button>
                  </div>
                </form>
              )}

              {savedAddresses.length === 0 ? (
                <div className="bg-white rounded-3xl p-8 text-center border border-slate-200 space-y-2">
                  <MapPin className="w-8 h-8 text-blue-500 mx-auto" />
                  <h3 className="font-heading font-bold text-slate-800 text-base">No Saved Addresses</h3>
                  <p className="text-xs text-slate-500">Add your home, work, or office address above.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {savedAddresses.map((addr) => (
                    <div
                      key={addr.id}
                      className="bg-white rounded-3xl p-5 border border-slate-200 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg">
                          {addr.type} ({addr.tag})
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-800">{addr.addressLine1}</p>
                      <p className="text-xs text-slate-500">{addr.shortDisplay}</p>
                      <p className="text-[11px] text-slate-400 pt-1">Phone: {addr.phone || user?.phone || 'N/A'}</p>
                      <button
                        type="button"
                        onClick={() => deleteAddress(addr.id)}
                        className="text-[11px] font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 pt-1"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Mobile App Profile Menu Card matching AccountScreen (ONLY on Profile screen, hidden on Orders/Wishlist) */}
          <div className={`${isMobileSubScreen ? 'hidden' : 'block'} md:hidden bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden divide-y divide-slate-100`}>
            <button
              type="button"
              onClick={() => setActiveTab('wallet')}
              className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
                <CreditCard className="w-4 h-4 text-amber-600" />
                <span>My Wallet &amp; Transactions (₹{walletBalance})</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('refunds')}
              className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
                <RotateCcw className="w-4 h-4 text-emerald-600" />
                <span>Refund Orders</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('open-pawbot'))}
              className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
                <HelpCircle className="w-4 h-4 text-slate-700" />
                <span>Help &amp; Pet Care Support</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
            <Link to="/terms" className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors">
              <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
                <FileText className="w-4 h-4 text-slate-700" />
                <span>Terms &amp; Conditions</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </Link>
            <Link to="/privacy" className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors">
              <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
                <ShieldCheck className="w-4 h-4 text-slate-700" />
                <span>Privacy Policy</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </Link>
            <Link to="/refund-policy" className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors">
              <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
                <RefreshCw className="w-4 h-4 text-slate-700" />
                <span>Refund Policy</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </Link>
          </div>
        </main>
      </div>

      {/* Web Dual Refund Request Modal */}
      {refundOrderTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4" onClick={() => setRefundOrderTarget(null)}>
          <form
            onSubmit={handleRefundSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-heading font-black text-lg text-slate-900">Cancel &amp; Refund Order</h3>
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  <p className="text-xs text-amber-700 font-bold">
                    Order #{refundOrderTarget.orderId || refundOrderTarget.id} • ₹{refundOrderTarget.totalAmount}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopyRefundOrderId(refundOrderTarget.orderId || refundOrderTarget.id)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold border transition-colors ${
                      copiedRefundId
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                        : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {copiedRefundId ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedRefundId ? 'Copied' : 'Copy ID'}</span>
                  </button>
                </div>
              </div>
              <button type="button" onClick={() => setRefundOrderTarget(null)} className="text-slate-500 font-bold text-sm">Close</button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Enter or Paste Order ID to Confirm ({refundOrderTarget.orderId || refundOrderTarget.id}) *
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  placeholder={`Paste ${refundOrderTarget.orderId || refundOrderTarget.id}`}
                  value={enteredOrderCode}
                  onChange={(e) => setEnteredOrderCode(e.target.value)}
                  className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-mono font-bold outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={handlePasteRefundOrderId}
                  className="px-3.5 py-2.5 bg-amber-100 hover:bg-amber-200 border border-amber-300 text-slate-900 font-extrabold text-xs rounded-xl flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRefundMode('wallet')}
                className={`p-3 rounded-xl border text-left text-xs font-bold ${refundMode === 'wallet' ? 'border-amber-500 bg-amber-50' : 'border-slate-200'}`}
              >
                Credit to Wallet (Instant)
              </button>
              <button
                type="button"
                onClick={() => setRefundMode('account')}
                className={`p-3 rounded-xl border text-left text-xs font-bold ${refundMode === 'account' ? 'border-amber-500 bg-amber-50' : 'border-slate-200'}`}
              >
                Credit to Bank / UPI / QR
              </button>
            </div>

            {refundMode === 'account' && (
              <div className="space-y-3">
                <input type="text" placeholder="Cancellation Reason" value={refundReason} onChange={(e) => setRefundReason(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input type="text" placeholder="Razorpay Payment ID / UTR Reference" value={paymentProofRef} onChange={(e) => setPaymentProofRef(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Upload Payment Screenshot Proof</label>
                  <input type="file" accept="image/*" onChange={(e) => readFileAsDataUrl(e.target.files?.[0], setPaymentProofImage)} className="text-xs" />
                </div>
                <div className="flex gap-2">
                  {[{ key: 'upi', label: 'UPI ID' }, { key: 'bank', label: 'Bank Details' }, { key: 'qr', label: 'QR Code' }].map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setPayoutMethod(t.key)}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold border ${payoutMethod === t.key ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-200 text-slate-600'}`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {payoutMethod === 'upi' && (
                  <input type="text" placeholder="UPI ID (e.g. name@okaxis)" value={upiId} onChange={(e) => setUpiId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                )}
                {payoutMethod === 'bank' && (
                  <div className="space-y-2">
                    <input type="text" placeholder="Account Holder Name *" value={accountHolder} onChange={(e) => setAccountHolder(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                    <input type="text" placeholder="Bank Name *" value={bankName} onChange={(e) => setBankName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                    <input type="text" placeholder="Account Number *" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                    <input type="text" placeholder="IFSC Code *" value={ifscCode} onChange={(e) => setIfscCode(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                  </div>
                )}
                {payoutMethod === 'qr' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Upload QR Code Image *</label>
                    <input type="file" accept="image/*" onChange={(e) => readFileAsDataUrl(e.target.files?.[0], setQrImage)} className="text-xs" />
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submittingRefund}
              className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl"
            >
              {submittingRefund ? 'Submitting...' : refundMode === 'wallet' ? `Cancel & Credit ₹${refundOrderTarget.totalAmount} to Wallet` : 'Submit Account Refund Request'}
            </button>
          </form>
        </div>
      )}

      {/* Admin Refund Payment Proof Preview Modal */}
      {proofPreviewItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          onClick={() => setProofPreviewItem(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-heading font-black text-base text-slate-900">Admin Refund Proof</h3>
                <p className="text-xs text-slate-500 font-bold">Order #{proofPreviewItem.orderCode} • ₹{proofPreviewItem.refundAmount}</p>
              </div>
              <button
                type="button"
                onClick={() => setProofPreviewItem(null)}
                className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
              >
                Close
              </button>
            </div>
            <img
              src={proofPreviewItem.adminRefundProof}
              alt="Admin payment proof"
              className="w-full max-h-[65vh] object-contain rounded-2xl border border-slate-200 bg-slate-50"
            />
          </div>
        </div>
      )}
    </div>
  );
}
