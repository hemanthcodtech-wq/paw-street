import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { 
  Package, 
  Plus, 
  Search, 
  Edit, 
  Trash2, 
  CheckCircle2, 
  X, 
  AlertCircle, 
  Sparkles,
  Eye,
  EyeOff,
  Home,
  Building,
  Clock,
  Scissors,
  Calendar,
  Upload,
  ImagePlus,
  Loader2,
  MapPin,
  LocateFixed,
  CreditCard
} from 'lucide-react';
import { useVendor } from '../../context/VendorContext';
import { api } from '../../services/api';
import { loadRazorpayScript } from '../../utils/razorpay';

// ─── Cloudinary Image Upload Component ──────────────────────────────────────
function ImageUploadField({ value, onChange, folder = 'pawnear/products', label = 'Product Image' }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const handleFile = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Only image files are allowed (JPG, PNG, WEBP)');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Image must be smaller than 5MB');
      return;
    }
    setUploadError('');
    setUploading(true);
    try {
      const result = await api.uploadImage(file, folder);
      if (result?.success && result?.url) {
        onChange(result.url);
      } else {
        setUploadError(result?.message || 'Upload failed. Please try again.');
      }
    } catch (err) {
      setUploadError('Upload failed. Check your connection.');
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  return (
    <div>
      <label className="block font-bold text-slate-700 mb-1.5 text-xs">
        {label} *
      </label>

      {/* If image is already uploaded, show preview + change option */}
      {value && !uploading ? (
        <div className="relative group rounded-2xl overflow-hidden border-2 border-amber-400 bg-slate-50">
          <img
            src={value}
            alt="Product"
            className="w-full h-36 object-contain p-2"
          />
          <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="px-3 py-1.5 bg-white text-slate-900 font-bold text-xs rounded-xl flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              Change Image
            </button>
            <button
              type="button"
              onClick={() => onChange('')}
              className="p-1.5 bg-rose-600 text-white rounded-xl"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="absolute top-2 right-2 bg-emerald-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            Uploaded
          </div>
        </div>
      ) : (
        <div
          onClick={() => !uploading && inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`relative border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center gap-2 cursor-pointer transition-all ${
            dragOver
              ? 'border-amber-500 bg-amber-50 scale-[1.01]'
              : uploading
              ? 'border-blue-300 bg-blue-50 cursor-not-allowed'
              : 'border-slate-300 bg-slate-50 hover:border-amber-400 hover:bg-amber-50/50'
          }`}
        >
          {uploading ? (
            <>
              <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
              <p className="text-xs font-bold text-blue-600">Uploading to Cloudinary...</p>
              <p className="text-[10px] text-slate-400">Please wait</p>
            </>
          ) : (
            <>
              <div className="w-12 h-12 rounded-2xl bg-amber-100 flex items-center justify-center">
                <ImagePlus className="w-6 h-6 text-amber-600" />
              </div>
              <div className="text-center">
                <p className="text-xs font-bold text-slate-700">Click or drag & drop to upload</p>
                <p className="text-[10px] text-slate-400 mt-0.5">JPG, PNG, WEBP · Max 5MB · Saved to Cloudinary</p>
              </div>
            </>
          )}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {uploadError && (
        <p className="mt-1.5 text-[11px] text-rose-600 font-medium flex items-center gap-1">
          <AlertCircle className="w-3 h-3 shrink-0" />
          {uploadError}
        </p>
      )}
    </div>
  );
}
// ─────────────────────────────────────────────────────────────────────────────

export default function VendorProductsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    vendor,
    products,
    services,
    addProduct,
    updateProduct,
    toggleProductActive,
    toggleProductStock,
    deleteProduct,
    addService,
    updateService,
    toggleServiceActive,
    deleteService
  } = useVendor();

  const [searchParams, setSearchParams] = useSearchParams();

  const DEFAULT_ONBOARDING_SERVICES = [
    { id: 'Pet Store', name: 'Pet Store', description: 'Food & Accessories' },
    { id: 'Veterinary Clinic', name: 'Veterinary Clinic', description: 'Doctor & Medical Check' },
    { id: 'Pet Grooming', name: 'Pet Grooming', description: 'Wash, Cut & Spa' },
    { id: 'Pet Boarding', name: 'Pet Boarding', description: 'Hostel & Sitting' },
    { id: 'Mobile Pet Van Services', name: 'Mobile Pet Van Services', description: 'Doorstep Grooming Van' }
  ];

  const getCanonicalServiceGroup = (val) => {
    const s = String(val || '').toLowerCase();
    if (!s) return null;
    if (s.includes('store') || s.includes('retail') || s.includes('food')) return 'store';
    if (s.includes('vet') || s.includes('clinic')) return 'vet';
    if (s.includes('groom') || s.includes('spa')) return 'grooming';
    if (s.includes('board') || s.includes('hostel') || s.includes('daycare')) return 'boarding';
    if (s.includes('van')) return 'van';
    return null;
  };

  const matchesServiceItem = (value, srv) => {
    const v = String(value || '').trim().toLowerCase();
    if (!v) return false;
    const name = typeof srv === 'object' ? String(srv?.name || srv?.id || '').trim().toLowerCase() : String(srv || '').trim().toLowerCase();
    const id = typeof srv === 'object' ? String(srv?.id || srv?.name || '').trim().toLowerCase() : name;
    if (v === name || v === id) return true;
    const vGroup = getCanonicalServiceGroup(v);
    const sGroup = getCanonicalServiceGroup(name) || getCanonicalServiceGroup(id);
    return Boolean(vGroup && sGroup && vGroup === sGroup);
  };

  const [liveBusinessTypes, setLiveBusinessTypes] = useState(
    Array.isArray(vendor?.businessTypes) ? vendor.businessTypes : []
  );

  useEffect(() => {
    if (Array.isArray(vendor?.businessTypes)) {
      setLiveBusinessTypes(vendor.businessTypes);
    }
  }, [vendor?.businessTypes]);

  const businessTypesList = liveBusinessTypes;
  const hasBusinessType = (keywords) => {
    if (businessTypesList.length === 0) return true;
    return businessTypesList.some((t) => {
      const lower = String(t || '').toLowerCase();
      return keywords.some((kw) => lower.includes(kw));
    });
  };

  const showRetailTab = hasBusinessType(['store', 'retail', 'food']) || products.some((p) => !isPetSaleProd(p));
  const showPetsTab = hasBusinessType(['store', 'retail']) || products.some(isPetSaleProd);
  const showGroomingTab = hasBusinessType(['groom', 'spa']) || (services || []).some((s) => String(s.category || s.serviceCategory || '').toLowerCase().includes('groom'));
  const showVetTab = hasBusinessType(['vet', 'clinic']) || (services || []).some((s) => String(s.category || s.serviceCategory || '').toLowerCase().includes('vet') || String(s.category || s.serviceCategory || '').toLowerCase().includes('clinic'));
  const showBoardingTab = hasBusinessType(['board', 'hostel', 'daycare']) || (services || []).some((s) => String(s.category || s.serviceCategory || '').toLowerCase().includes('board'));
  const showPetVanTab = hasBusinessType(['van']);

  const isBuiltinBusinessType = (t) => {
    const l = String(t || '').toLowerCase();
    return ['store', 'retail', 'food', 'vet', 'clinic', 'groom', 'spa', 'board', 'hostel', 'daycare', 'van']
      .some((k) => l.includes(k));
  };
  const customBusinessServices = businessTypesList.filter((t) => !isBuiltinBusinessType(t));

  // Top Section Mode: 'products' | 'pet-sale' | 'grooming' | 'veterinary' | 'boarding' | 'custom:<name>' | 'services'
  const [activeCatalogMode, setActiveCatalogMode] = useState(() => {
    const tab = location.state?.tab || searchParams.get('tab');
    return ['services', 'pet-sale', 'grooming', 'veterinary', 'boarding'].includes(tab) ? tab : 'products';
  });

  // Product Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);

  // Service Filters
  const [serviceSearchQuery, setServiceSearchQuery] = useState('');
  const [serviceModeFilter, setServiceModeFilter] = useState('all'); // 'all' | 'home_service' | 'clinic_visit' | 'Grooming' | 'Veterinary' | 'Boarding'
  const [showAddServiceModal, setShowAddServiceModal] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [adminCategories, setAdminCategories] = useState(['Food', 'Treats', 'Grooming', 'Toys', 'Beds', 'Medicine', 'Accessories']);
  const [adminBreeds, setAdminBreeds] = useState([]);
  const [adminPetTypes, setAdminPetTypes] = useState([]);
  const [adminSubCategoriesMap, setAdminSubCategoriesMap] = useState({});
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [productPricingMode, setProductPricingMode] = useState(null); // null | 'manual' | 'sizes'
  const [petSubStatus, setPetSubStatus] = useState({ hasActiveSubscription: false, subscription: null, latestSubscription: null, plans: [], daysRemaining: 0 });
  const [showSubModal, setShowSubModal] = useState(false);
  const [payingPlanId, setPayingPlanId] = useState(null);
  const [pendingActionAfterSub, setPendingActionAfterSub] = useState(null);
  const descTextareaRef = useRef(null);
  const svcDescTextareaRef = useRef(null);

  const normalizePastedPlainText = (raw = '') =>
    String(raw)
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/^[\t ]*[▪◦●]\s*/gm, '• ')
      .replace(/^[\t ]*o\s+(?=[A-Za-z0-9])/gm, '• ');

  const convertHtmlClipboardToFormattedText = (html) => {
    if (!html || typeof DOMParser === 'undefined') return '';
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const root = doc.body;
      if (!root) return '';
      const hasRichBlocks = Boolean(root.querySelector('ol, ul, li, p, div, br, h1, h2, h3, h4, h5, h6, tr'));
      if (!hasRichBlocks) return '';

      const lines = [];
      const extractText = (node) => {
        if (!node) return '';
        if (node.nodeType === 3) return node.nodeValue || '';
        if (node.nodeType !== 1) return '';
        if (node.tagName === 'BR') return '\n';
        return Array.from(node.childNodes).map(extractText).join('');
      };

      const walk = (node) => {
        if (!node) return;
        if (node.nodeType === 3) {
          const t = (node.nodeValue || '').replace(/\s+/g, ' ').trim();
          if (t) lines.push(t);
          return;
        }
        if (node.nodeType !== 1) return;
        const tag = node.tagName;
        if (tag === 'OL') {
          let num = 1;
          Array.from(node.children).forEach((child) => {
            if (child.tagName === 'LI') {
              const liText = extractText(child).replace(/\s+/g, ' ').trim().replace(/^\d+[.)]\s+/, '');
              if (liText) lines.push(`${num++}. ${liText}`);
            }
          });
          return;
        }
        if (tag === 'UL') {
          Array.from(node.children).forEach((child) => {
            if (child.tagName === 'LI') {
              const liText = extractText(child).replace(/\s+/g, ' ').trim().replace(/^[•●▪◦\-*]\s*/, '');
              if (liText) lines.push(`• ${liText}`);
            }
          });
          return;
        }
        if (['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TR', 'LI'].includes(tag)) {
          const nestedList = node.querySelector(':scope > ol, :scope > ul');
          if (nestedList) {
            Array.from(node.childNodes).forEach(walk);
            return;
          }
          const blockText = extractText(node).replace(/\n+/g, '\n').trim();
          if (blockText) {
            blockText.split('\n').forEach((sub) => {
              const s = sub.trim();
              if (s) lines.push(normalizePastedPlainText(s));
            });
          }
          return;
        }
        Array.from(node.childNodes).forEach(walk);
      };

      Array.from(root.childNodes).forEach(walk);
      return lines.join('\n').trim();
    } catch (_) {
      return '';
    }
  };

  const applyDescriptionFormat = (mode, target = 'product') => {
    const isServiceDesc = target === 'service';
    const current = isServiceDesc ? (serviceFormData.description || '') : (productFormData.description || '');
    const setTargetDesc = (val) => {
      if (isServiceDesc) setServiceFormData((prev) => ({ ...prev, description: val }));
      else setProductFormData((prev) => ({ ...prev, description: val }));
    };
    const el = isServiceDesc ? svcDescTextareaRef.current : descTextareaRef.current;
    const start = el ? el.selectionStart : 0;
    const end = el ? el.selectionEnd : current.length;
    const hasSelection = el && end > start;

    const stripPrefix = (line) => line.replace(/^\s*(?:\d+[.)]\s*|[•●▪◦\-*]\s+)/, '');

    if (!current.trim()) {
      const starter = mode === 'numbered' ? '1. ' : mode === 'bullet' ? '• ' : '';
      setTargetDesc(starter);
      setTimeout(() => el?.focus(), 0);
      return;
    }

    let rangeStart = 0;
    let rangeEnd = current.length;
    if (hasSelection) {
      rangeStart = current.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const nextNl = current.indexOf('\n', end);
      rangeEnd = nextNl === -1 ? current.length : nextNl;
    }

    const slice = current.slice(rangeStart, rangeEnd);
    let numCounter = 1;
    const transformed = slice
      .split('\n')
      .map((line) => {
        if (!line.trim()) return '';
        const clean = stripPrefix(line).trim();
        if (mode === 'numbered') return `${numCounter++}. ${clean}`;
        if (mode === 'bullet') return `• ${clean}`;
        return clean;
      })
      .join('\n');

    const updated = current.slice(0, rangeStart) + transformed + current.slice(rangeEnd);
    setTargetDesc(updated);
    setTimeout(() => el?.focus(), 0);
  };

  const handleDescriptionPaste = (e, target = 'product') => {
    const html = e.clipboardData?.getData('text/html') || '';
    const plain = e.clipboardData?.getData('text/plain') || '';
    const htmlConverted = html ? convertHtmlClipboardToFormattedText(html) : '';
    const finalInsert = htmlConverted || normalizePastedPlainText(plain);
    if (!finalInsert) return;

    e.preventDefault();
    const isServiceDesc = target === 'service';
    const el = e.target;
    const current = isServiceDesc ? (serviceFormData.description || '') : (productFormData.description || '');
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const nextText = current.slice(0, start) + finalInsert + current.slice(end);
    if (isServiceDesc) setServiceFormData((prev) => ({ ...prev, description: nextText }));
    else setProductFormData((prev) => ({ ...prev, description: nextText }));
    const nextPos = start + finalInsert.length;
    const refObj = isServiceDesc ? svcDescTextareaRef : descTextareaRef;
    setTimeout(() => {
      if (refObj.current) {
        refObj.current.selectionStart = nextPos;
        refObj.current.selectionEnd = nextPos;
      }
    }, 0);
  };

  const handleDescriptionKeyDown = (e, target = 'product') => {
    if (e.key !== 'Enter') return;
    const isServiceDesc = target === 'service';
    const el = e.target;
    const current = isServiceDesc ? (serviceFormData.description || '') : (productFormData.description || '');
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const lineStart = current.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const currentLineBeforeCursor = current.slice(lineStart, start);

    const numMatch = /^(\d+)([.)])\s+(.*)$/.exec(currentLineBeforeCursor);
    const bulletMatch = /^([•●▪◦\-*])\s+(.*)$/.exec(currentLineBeforeCursor);
    if (!numMatch && !bulletMatch) return;

    e.preventDefault();
    const bodyText = numMatch ? numMatch[3] : bulletMatch[2];
    const refObj = isServiceDesc ? svcDescTextareaRef : descTextareaRef;
    if (!bodyText.trim()) {
      // Double-Enter on empty item exits list cleanly
      const nextText = current.slice(0, lineStart) + '\n' + current.slice(end);
      if (isServiceDesc) setServiceFormData((prev) => ({ ...prev, description: nextText }));
      else setProductFormData((prev) => ({ ...prev, description: nextText }));
      const nextPos = lineStart + 1;
      setTimeout(() => {
        if (refObj.current) {
          refObj.current.selectionStart = nextPos;
          refObj.current.selectionEnd = nextPos;
        }
      }, 0);
      return;
    }

    const prefix = numMatch ? `\n${Number(numMatch[1]) + 1}. ` : '\n• ';
    const nextText = current.slice(0, start) + prefix + current.slice(end);
    if (isServiceDesc) setServiceFormData((prev) => ({ ...prev, description: nextText }));
    else setProductFormData((prev) => ({ ...prev, description: nextText }));
    const nextPos = start + prefix.length;
    setTimeout(() => {
      if (refObj.current) {
        refObj.current.selectionStart = nextPos;
        refObj.current.selectionEnd = nextPos;
      }
    }, 0);
  };

  // Request New Services state
  const [showRequestServiceModal, setShowRequestServiceModal] = useState(false);
  const [platformServices, setPlatformServices] = useState([]);
  const [serviceRequests, setServiceRequests] = useState([]);
  const [reqSelectedService, setReqSelectedService] = useState('');
  const [reqCustomService, setReqCustomService] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);

  const loadServiceRequestsData = async () => {
    try {
      const res = await api.request('/vendors/service-requests');
      if (res?.success) {
        if (Array.isArray(res.availableServiceItems) && res.availableServiceItems.length > 0) {
          setPlatformServices(res.availableServiceItems);
        } else if (Array.isArray(res.availableServices)) {
          setPlatformServices(
            res.availableServices.map((s) =>
              typeof s === 'object' ? s : { id: s, name: s, description: '' }
            )
          );
        }
        if (Array.isArray(res.myBusinessTypes)) {
          setLiveBusinessTypes(res.myBusinessTypes);
        }
        setServiceRequests(Array.isArray(res.requests) ? res.requests : []);
      }
    } catch (_) {}
  };

  const loadPetSubStatus = async () => {
    try {
      const res = await api.request('/subscriptions/my-status');
      if (res?.success) {
        setPetSubStatus(res);
        return res;
      }
    } catch (_) {}
    return null;
  };

  useEffect(() => {
    loadServiceRequestsData();
    loadPetSubStatus();
    const handleFocus = () => {
      loadServiceRequestsData();
      loadPetSubStatus();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, []);

  useEffect(() => {
    const fetchAdminCats = () => {
      fetch(`${api.getBaseUrl()}/platform/app-categories?t=${Date.now()}`, { cache: 'no-store' })
        .then((r) => r.json())
        .then((res) => {
          const list = res?.productCategories;
          if (Array.isArray(list) && list.length > 0) {
            const clean = list.filter((c) => {
              const lc = String(c || '').trim().toLowerCase();
              return c && lc !== 'all' && !lc.includes('pets for sale');
            });
            if (!clean.some((c) => String(c).toLowerCase().includes('accessor'))) {
              clean.push('Accessories');
            }
            if (clean.length > 0) setAdminCategories(clean);
          }
          if (Array.isArray(res?.petCategories) && res.petCategories.length > 0) {
            const seen = new Set();
            const petNames = [];
            res.petCategories.forEach((p) => {
              const label = String(p?.name || p?.label || (typeof p === 'string' ? p : '')).trim();
              const lower = label.toLowerCase();
              if (!label || lower === 'all' || lower === 'all pets' || seen.has(lower)) return;
              seen.add(lower);
              petNames.push(label);
            });
            if (petNames.length > 0) setAdminPetTypes(petNames);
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
    window.addEventListener('focus', fetchAdminCats);
    return () => window.removeEventListener('focus', fetchAdminCats);
  }, []);

  useEffect(() => {
    const tab = location.state?.tab || searchParams.get('tab');
    if (['services', 'pet-sale', 'grooming', 'veterinary', 'boarding', 'products'].includes(tab)) {
      setActiveCatalogMode(tab);
    }
  }, [searchParams, location.state?.tab]);

  useEffect(() => {
    const visibleTabs = [
      showRetailTab && 'products',
      showVetTab && 'veterinary',
      showGroomingTab && 'grooming',
      showBoardingTab && 'boarding',
      ...customBusinessServices.map((c) => `custom:${c}`),
      'services',
    ].filter(Boolean);
    if (visibleTabs.length > 0 && !visibleTabs.includes(activeCatalogMode)) {
      setActiveCatalogMode(visibleTabs[0]);
    }
  }, [showRetailTab, showVetTab, showGroomingTab, showBoardingTab, customBusinessServices.join(','), activeCatalogMode]);

  useEffect(() => {
    if (location.state?.action === 'new' || searchParams.get('action') === 'new') {
      if (['services', 'grooming', 'veterinary', 'boarding'].includes(activeCatalogMode) || activeCatalogMode.startsWith('custom:')) {
        setShowAddServiceModal(true);
      } else {
        setShowAddProductModal(true);
      }
    }
  }, [searchParams, location.state?.action, activeCatalogMode]);

  // Form State for Add / Edit Product
  const [productFormData, setProductFormData] = useState({
    name: '',
    shortName: '',
    category: 'food',
    petType: 'Dog',
    brand: '',
    price: '',
    mrp: '',
    stockCount: 20,
    image: '',
    images: ['', '', ''],
    consultationContact: { name: '', phone: '', email: '' },
    serviceLocation: { address: '', city: '', lat: null, lng: null, mapLink: '', storeImage: '' },
    description: '',
    breed: '',
    ageYears: '',
    subCategory: '',
    suitableBreeds: []
  });

  // Form State for Add / Edit Service
  const [serviceFormData, setServiceFormData] = useState({
    name: '',
    shortName: '',
    category: 'Grooming',
    deliveryMode: 'home_service',
    price: '',
    mrp: '',
    durationMinutes: '',
    petType: 'Dogs & Cats',
    visitingFee: '',
    image: '',
    description: '',
    featuresText: '',
    variants: [{ label: '', price: '' }],
    consultationContact: { name: '', phone: '', email: '' },
    availableSlots: [
      { id: 'slot-1', fromTime: '09:00 AM', toTime: '10:00 AM', label: '09:00 AM - 10:00 AM' },
      { id: 'slot-2', fromTime: '11:00 AM', toTime: '12:00 PM', label: '11:00 AM - 12:00 PM' },
      { id: 'slot-3', fromTime: '04:00 PM', toTime: '05:00 PM', label: '04:00 PM - 05:00 PM' }
    ],
    boardingConfig: {
      pricing: {
        nonAc: { hour: '', day: '', month: '' },
        ac: { hour: '', day: '', month: '' }
      },
      capacity: { nonAc: '', ac: '' },
      occupied: { nonAc: 0, ac: 0 },
      slots: []
    },
    serviceLocation: { address: '', city: '', lat: null, lng: null, mapLink: '', storeImage: '' }
  });
  const [vetSlotFrom, setVetSlotFrom] = useState('');
  const [vetSlotTo, setVetSlotTo] = useState('');
  const [resolvingServiceLoc, setResolvingServiceLoc] = useState(false);

  const handleLocateServiceGpsWeb = () => {
    if (!('geolocation' in navigator)) {
      alert('Geolocation is not supported in this browser.');
      return;
    }
    setResolvingServiceLoc(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const mapLink = `https://www.google.com/maps?q=${lat},${lng}`;
        let resolvedAddr = `${lat}, ${lng}`;
        let resolvedCity = '';
        try {
          const nUrl = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`;
          const nr = await fetch(nUrl, { headers: { 'User-Agent': 'PawNear/1.0' } });
          const nd = await nr.json();
          if (nd?.display_name) resolvedAddr = nd.display_name;
          resolvedCity = nd?.address?.city || nd?.address?.town || nd?.address?.state_district || '';
        } catch (_) {}
        setServiceFormData((prev) => ({
          ...prev,
          serviceLocation: { ...prev.serviceLocation, lat, lng, mapLink, address: resolvedAddr, city: resolvedCity || prev.serviceLocation?.city || '' }
        }));
        setResolvingServiceLoc(false);
      },
      () => {
        alert('Could not fetch GPS coordinates. Please allow location access or paste a Google Maps link.');
        setResolvingServiceLoc(false);
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  const handlePinServiceMapsLinkWeb = async () => {
    const url = (serviceFormData.serviceLocation?.mapLink || '').trim();
    if (!url) {
      alert('Please paste a Google Maps link first.');
      return;
    }
    setResolvingServiceLoc(true);
    try {
      const res = await api.request('/auth/resolve-maps-link', {
        method: 'POST',
        body: JSON.stringify({ url })
      });
      if (res?.success && res.lat && res.lng) {
        setServiceFormData((prev) => ({
          ...prev,
          serviceLocation: {
            ...prev.serviceLocation,
            lat: Number(res.lat),
            lng: Number(res.lng),
            address: res.formattedAddress || prev.serviceLocation?.address || `${res.lat}, ${res.lng}`,
            city: res.city || prev.serviceLocation?.city || ''
          }
        }));
      } else {
        alert(res?.message || 'Could not resolve coordinates from this link.');
      }
    } catch (err) {
      alert(err.message || 'Could not resolve link.');
    } finally {
      setResolvingServiceLoc(false);
    }
  };

  const handleOpenAddProduct = () => {
    setEditingProduct(null);
    setProductPricingMode(null);
    setProductFormData({
      name: '',
      shortName: '',
      category: 'food',
      petType: 'All Pets',
      brand: '',
      price: '',
      mrp: '',
      stockCount: 25,
      image: '',
      description: '',
      breed: '',
      ageYears: '',
      subCategory: '',
      suitableBreeds: [],
      isPopularEssential: false,
      variants: []
    });
    setShowAddProductModal(true);
  };

  const openAddPetModalForm = () => {
    setEditingProduct(null);
    setProductPricingMode('manual');
    setProductFormData({
      name: '',
      shortName: '',
      category: 'pet-sale',
      petType: 'Dog',
      brand: '',
      price: '',
      mrp: '',
      stockCount: 1,
      image: '',
      description: '',
      breed: '',
      ageYears: ''
    });
    setCategoryFilter('pet-sale');
    setActiveCatalogMode('pet-sale');
    setShowAddProductModal(true);
  };

  const handleOpenAddPet = async () => {
    const fresh = await loadPetSubStatus();
    const active = fresh ? fresh.hasActiveSubscription : petSubStatus?.hasActiveSubscription;
    if (!active) {
      setPendingActionAfterSub('add_pet');
      setShowSubModal(true);
      return;
    }
    openAddPetModalForm();
  };

  const handleOpenEditProduct = async (prod) => {
    if (isPetSaleProd(prod)) {
      const fresh = await loadPetSubStatus();
      const active = fresh ? fresh.hasActiveSubscription : petSubStatus?.hasActiveSubscription;
      if (!active) {
        setPendingActionAfterSub(null);
        setShowSubModal(true);
        return;
      }
    }
    setEditingProduct(prod);
    const existingVars = Array.isArray(prod.variants)
      ? prod.variants.map((v) => ({
          label: v.label || '',
          price: v.price ?? '',
          mrp: v.mrp ?? '',
          stock: v.stock !== undefined && v.stock !== null ? v.stock : (prod.stockCount ?? 0)
        }))
      : [];
    setProductPricingMode(existingVars.length > 0 ? 'sizes' : 'manual');
    setProductFormData({
      name: prod.name,
      shortName: prod.shortName || prod.name,
      category: prod.category || 'food',
      petType: prod.petType || 'Dog',
      variants: existingVars,
      brand: prod.brand || '',
      price: prod.price,
      mrp: prod.mrp || prod.price,
      stockCount: prod.stockCount ?? 10,
      image: prod.image,
      images: (() => {
        const arr = Array.isArray(prod.images) ? prod.images.filter(Boolean).slice(0, 3) : [];
        if (arr.length === 0 && prod.image) arr.push(prod.image);
        while (arr.length < 3) arr.push('');
        return arr;
      })(),
      consultationContact: {
        name: prod.consultationContact?.name || '',
        phone: prod.consultationContact?.phone || '',
        email: prod.consultationContact?.email || ''
      },
      serviceLocation: {
        address: prod.serviceLocation?.address || '',
        city: prod.serviceLocation?.city || '',
        lat: prod.serviceLocation?.lat ?? null,
        lng: prod.serviceLocation?.lng ?? null,
        mapLink: prod.serviceLocation?.mapLink || '',
        storeImage: prod.serviceLocation?.storeImage || ''
      },
      description: prod.description || '',
      breed: prod.breed || '',
      ageYears: prod.ageYears ?? '',
      subCategory: prod.subCategory || '',
      suitableBreeds: Array.isArray(prod.suitableBreeds) ? prod.suitableBreeds : [],
      isPopularEssential: Boolean(prod.isPopularEssential)
    });
    setShowAddProductModal(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (productFormData.category === '__custom__' && !customCategoryName.trim()) {
      alert('Please enter your custom category name.');
      return;
    }
    const resolvedCategory =
      productFormData.category === '__custom__' ? customCategoryName.trim() : productFormData.category;
    const isCustom = productFormData.category === '__custom__';

    let payload;
    if (productFormData.category === 'pet-sale') {
      if (!(Number(productFormData.price) > 0)) {
        alert('Please enter a valid Amount.');
        return;
      }
      const cleanedImgs = (Array.isArray(productFormData.images) ? productFormData.images : [])
        .map((u) => String(u || '').trim())
        .filter(Boolean)
        .slice(0, 3);
      const mainImg = cleanedImgs[0] || productFormData.image || '';
      payload = {
        ...productFormData,
        name: `${productFormData.petType} - ${productFormData.breed}`,
        mrp: productFormData.price,
        stockCount: editingProduct ? productFormData.stockCount : 1,
        image: mainImg,
        primaryImage: mainImg,
        images: cleanedImgs.length > 0 ? cleanedImgs : (mainImg ? [mainImg] : []),
        consultationContact: productFormData.consultationContact || { name: '', phone: '', email: '' },
        serviceLocation: productFormData.serviceLocation || { address: '', city: '', lat: null, lng: null, mapLink: '', storeImage: '' }
      };
    } else {
      if (!productPricingMode) {
        alert('Please select either Manual Price or Pack Sizes / Quantities.');
        return;
      }
      if (productPricingMode === 'sizes') {
        const rawVariants = Array.isArray(productFormData.variants) ? productFormData.variants : [];
        if (rawVariants.length === 0) {
          alert('Please add at least one Pack Size with Price and Stock.');
          return;
        }
        const hasInvalidVariant = rawVariants.some(
          (v) =>
            !String(v.label || '').trim() ||
            !(Number(v.price) > 0) ||
            String(v.stock ?? '').trim() === '' ||
            Number(v.stock) < 0 ||
            Number.isNaN(Number(v.stock))
        );
        if (hasInvalidVariant) {
          alert('Please enter Size / Qty, Price, and Stock quantity for each added pack size.');
          return;
        }
        const cleanedVariants = rawVariants.map((v) => ({
          label: String(v.label).trim(),
          price: Number(v.price),
          mrp: Number(v.mrp) || Number(v.price),
          stock: Math.max(0, Number(v.stock) || 0)
        }));
        const baseVar = cleanedVariants.reduce(
          (min, v) => (v.price < min.price ? v : min),
          cleanedVariants[0]
        );
        const totalSizeStock = cleanedVariants.reduce((sum, v) => sum + v.stock, 0);
        payload = {
          ...productFormData,
          category: resolvedCategory,
          isCustomCategory: isCustom,
          isPopularEssential: Boolean(productFormData.isPopularEssential),
          variants: cleanedVariants,
          price: baseVar.price,
          mrp: baseVar.mrp,
          stockCount: totalSizeStock
        };
      } else {
        if (!(Number(productFormData.price) > 0)) {
          alert('Please enter a valid Selling Price.');
          return;
        }
        payload = {
          ...productFormData,
          category: resolvedCategory,
          isCustomCategory: isCustom,
          isPopularEssential: Boolean(productFormData.isPopularEssential),
          variants: [],
          price: Number(productFormData.price),
          mrp: Number(productFormData.mrp) || Number(productFormData.price),
          stockCount: Math.max(0, Number(productFormData.stockCount) || 0)
        };
      }
    }
    let saveRes;
    if (editingProduct) {
      saveRes = await updateProduct(editingProduct.id, payload);
    } else {
      saveRes = await addProduct(payload);
    }
    if (saveRes?.requiresSubscription) {
      setPendingActionAfterSub(null);
      setShowSubModal(true);
      return;
    }
    if (saveRes?.success === false) {
      alert(saveRes.message || 'Could not save item.');
      return;
    }
    setShowAddProductModal(false);
    setEditingProduct(null);
    setCustomCategoryName('');
  };

  const handleSubscribePlan = async (plan) => {
    if (payingPlanId) return;
    setPayingPlanId(plan._id);
    try {
      const orderRes = await api.request('/subscriptions/create-order', {
        method: 'POST',
        body: JSON.stringify({ planId: plan._id })
      });
      if (!orderRes?.success || !orderRes.order) {
        alert(orderRes?.message || 'Could not initiate subscription payment.');
        return;
      }

      if (orderRes.isFreePlan || orderRes.isSimulated) {
        const verRes = await api.request('/subscriptions/verify-and-activate', {
          method: 'POST',
          body: JSON.stringify({
            planId: plan._id,
            razorpayOrderId: orderRes.order.id,
            razorpayPaymentId: `pay_web_${Date.now()}`,
            razorpaySignature: 'verified'
          })
        });
        if (!verRes?.success) {
          alert(verRes?.message || 'Activation failed.');
          return;
        }
        await loadPetSubStatus();
        setShowSubModal(false);
        alert(verRes.message || 'Subscription activated!');
        if (pendingActionAfterSub === 'add_pet') {
          setPendingActionAfterSub(null);
          openAddPetModalForm();
        }
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        alert('Razorpay SDK failed to load. Please retry.');
        return;
      }

      await new Promise((resolve) => {
        const rzp = new window.Razorpay({
          key: orderRes.keyId || orderRes.key,
          amount: orderRes.order.amount,
          currency: 'INR',
          name: 'PAW NEAR Pet Care',
          description: `Pet-for-Sale Subscription: ${plan.name}`,
          order_id: orderRes.order.id,
          prefill: {
            name: vendor?.storeName || 'Partner',
            email: vendor?.email || '',
            contact: vendor?.phone || ''
          },
          handler: async (rzpResp) => {
            try {
              const verRes = await api.request('/subscriptions/verify-and-activate', {
                method: 'POST',
                body: JSON.stringify({
                  planId: plan._id,
                  razorpayOrderId: rzpResp.razorpay_order_id,
                  razorpayPaymentId: rzpResp.razorpay_payment_id,
                  razorpaySignature: rzpResp.razorpay_signature
                })
              });
              if (verRes?.success) {
                await loadPetSubStatus();
                setShowSubModal(false);
                alert(verRes.message || 'Subscription activated!');
                if (pendingActionAfterSub === 'add_pet') {
                  setPendingActionAfterSub(null);
                  openAddPetModalForm();
                }
              } else {
                alert(verRes?.message || 'Subscription activation failed.');
              }
            } catch (e) {
              alert(e.message || 'Verification failed.');
            }
            resolve();
          },
          modal: { ondismiss: resolve }
        });
        rzp.open();
      });
    } catch (err) {
      alert(err.message || 'Subscription payment failed.');
    } finally {
      setPayingPlanId(null);
    }
  };

  const getServiceDefaultCategory = (mode) => {
    if (mode === 'veterinary') return 'Veterinary';
    if (mode === 'boarding') return 'Boarding';
    if (typeof mode === 'string' && mode.startsWith('custom:')) return mode.replace('custom:', '');
    return 'Grooming';
  };

  const handleOpenAddService = (overrideCategory) => {
    const defaultCat = typeof overrideCategory === 'string'
      ? overrideCategory
      : getServiceDefaultCategory(activeCatalogMode);
    setEditingService(null);
    setVetSlotFrom('');
    setVetSlotTo('');
    setServiceFormData({
      name: '',
      shortName: '',
      category: defaultCat,
      deliveryMode: defaultCat === 'Boarding' ? 'clinic_visit' : 'home_service',
      price: '',
      mrp: '',
      durationMinutes: '',
      petType: /board|hostel|daycare|van/i.test(String(defaultCat || '')) ? 'Dogs & Cats' : '',
      visitingFee: '',
      image: '',
      description: '',
      featuresText: '',
      variants: [{ label: '', price: '' }],
      consultationContact: {
        name: '',
        phone: '',
        email: ''
      },
      availableSlots: [
        { id: 'slot-1', fromTime: '09:00 AM', toTime: '10:00 AM', label: '09:00 AM - 10:00 AM' },
        { id: 'slot-2', fromTime: '11:00 AM', toTime: '12:00 PM', label: '11:00 AM - 12:00 PM' },
        { id: 'slot-3', fromTime: '04:00 PM', toTime: '05:00 PM', label: '04:00 PM - 05:00 PM' }
      ],
      boardingConfig: {
        pricing: {
          nonAc: { hour: '', day: '', month: '' },
          ac: { hour: '', day: '', month: '' }
        },
        capacity: { nonAc: '', ac: '' },
        occupied: { nonAc: 0, ac: 0 },
        slots: []
      },
      serviceLocation: { address: '', city: '', lat: null, lng: null, mapLink: '', storeImage: '' }
    });
    setShowAddServiceModal(true);
  };

  const handleOpenEditService = (srv) => {
    setEditingService(srv);
    setVetSlotFrom('');
    setVetSlotTo('');
    const bCfg = srv.boardingConfig || {};
    const legacySlots = Array.isArray(bCfg.slots) ? bCfg.slots : [];
    const capNonAc = bCfg?.capacity?.nonAc !== undefined
      ? (Number(bCfg.capacity.nonAc) > 0 ? String(Number(bCfg.capacity.nonAc)) : '')
      : (legacySlots.filter((s) => s.roomType !== 'AC').length > 0 ? String(legacySlots.filter((s) => s.roomType !== 'AC').length) : '');
    const capAc = bCfg?.capacity?.ac !== undefined
      ? (Number(bCfg.capacity.ac) > 0 ? String(Number(bCfg.capacity.ac)) : '')
      : (legacySlots.filter((s) => s.roomType === 'AC').length > 0 ? String(legacySlots.filter((s) => s.roomType === 'AC').length) : '');
    const occNonAc = bCfg?.occupied?.nonAc !== undefined
      ? Math.max(0, Number(bCfg.occupied.nonAc) || 0)
      : legacySlots.filter((s) => s.roomType !== 'AC' && s.isOccupied).length;
    const occAc = bCfg?.occupied?.ac !== undefined
      ? Math.max(0, Number(bCfg.occupied.ac) || 0)
      : legacySlots.filter((s) => s.roomType === 'AC' && s.isOccupied).length;
    setServiceFormData({
      name: srv.name,
      shortName: srv.shortName || srv.name,
      category: srv.category || srv.serviceCategory || 'Grooming',
      deliveryMode: srv.deliveryMode || 'home_service',
      price: srv.price,
      mrp: srv.mrp || srv.price,
      durationMinutes: srv.durationMinutes || 45,
      petType: srv.petType || (/board|hostel|daycare|van/i.test(String(srv.category || srv.serviceCategory || '')) ? 'Dogs & Cats' : ''),
      visitingFee: srv.visitingFee ? srv.visitingFee : '',
      image: srv.image || '',
      description: srv.description || '',
      featuresText: (srv.features || []).join('\n'),
      variants: Array.isArray(srv.variants) && srv.variants.length > 0
        ? srv.variants.map((v) => ({ label: v.label || '', price: v.price ? String(v.price) : '' }))
        : [{ label: '', price: '' }],
      consultationContact: {
        name: srv.consultationContact?.name || srv.name || '',
        phone: srv.consultationContact?.phone || '',
        email: srv.consultationContact?.email || ''
      },
      availableSlots: Array.isArray(srv.availableSlots) && srv.availableSlots.length > 0
        ? srv.availableSlots
        : [
            { id: 'slot-1', fromTime: '09:00 AM', toTime: '10:00 AM', label: '09:00 AM - 10:00 AM' },
            { id: 'slot-2', fromTime: '11:00 AM', toTime: '12:00 PM', label: '11:00 AM - 12:00 PM' }
          ],
      boardingConfig: {
        pricing: {
          nonAc: {
            hour: bCfg?.pricing?.nonAc?.hour ?? '',
            day: bCfg?.pricing?.nonAc?.day ?? '',
            month: bCfg?.pricing?.nonAc?.month ?? ''
          },
          ac: {
            hour: bCfg?.pricing?.ac?.hour ?? '',
            day: bCfg?.pricing?.ac?.day ?? '',
            month: bCfg?.pricing?.ac?.month ?? ''
          }
        },
        capacity: { nonAc: capNonAc, ac: capAc },
        occupied: { nonAc: occNonAc, ac: occAc },
        slots: []
      },
      serviceLocation: {
        address: srv.serviceLocation?.address || '',
        city: srv.serviceLocation?.city || '',
        lat: srv.serviceLocation?.lat ?? null,
        lng: srv.serviceLocation?.lng ?? null,
        mapLink: srv.serviceLocation?.mapLink || '',
        storeImage: srv.serviceLocation?.storeImage || ''
      }
    });
    setShowAddServiceModal(true);
  };

  const handleSaveService = (e) => {
    e.preventDefault();
    const isVet = /vet|clinic|vaccin/i.test(String(serviceFormData.category || ''));
    const isBoarding = /board|hostel|daycare/i.test(String(serviceFormData.category || ''));
    const isGrooming = /groom|spa/i.test(String(serviceFormData.category || ''));

    let computedPrice = Number(serviceFormData.price) || 0;
    let cleanedGroomVariants = [];
    if (isGrooming) {
      cleanedGroomVariants = (Array.isArray(serviceFormData.variants) ? serviceFormData.variants : [])
        .filter((v) => v && String(v.label || '').trim() && Number(v.price) > 0)
        .map((v) => ({
          label: String(v.label).trim(),
          price: Number(v.price),
          mrp: Number(v.price),
          stock: 99
        }));
      if (cleanedGroomVariants.length === 0) {
        alert('Please enter at least one Breed / Size and Amount (₹).');
        return;
      }
      computedPrice = Math.min(...cleanedGroomVariants.map((v) => v.price));
    } else if (isBoarding) {
      const p = serviceFormData.boardingConfig?.pricing || {};
      const rates = [
        Number(p.nonAc?.day),
        Number(p.ac?.day),
        Number(p.nonAc?.hour),
        Number(p.ac?.hour),
        Number(p.nonAc?.month),
        Number(p.ac?.month)
      ].filter((n) => n > 0);
      if (rates.length === 0) {
        alert('Please enter at least one AC or Non-AC hourly/daily/monthly rate.');
        return;
      }
      const capNonAcNum = Math.max(0, Math.floor(Number(serviceFormData.boardingConfig?.capacity?.nonAc) || 0));
      const capAcNum = Math.max(0, Math.floor(Number(serviceFormData.boardingConfig?.capacity?.ac) || 0));
      if (capNonAcNum + capAcNum <= 0) {
        alert('Please enter total slots for Non-AC or AC (e.g. 20 or 25).');
        return;
      }
      computedPrice = Math.min(...rates);
    }

    const normalizedBoardingPayload = isBoarding
      ? {
          pricing: serviceFormData.boardingConfig?.pricing || {},
          capacity: {
            nonAc: Math.max(0, Math.floor(Number(serviceFormData.boardingConfig?.capacity?.nonAc) || 0)),
            ac: Math.max(0, Math.floor(Number(serviceFormData.boardingConfig?.capacity?.ac) || 0))
          },
          occupied: {
            nonAc: Math.max(0, Math.floor(Number(serviceFormData.boardingConfig?.occupied?.nonAc) || 0)),
            ac: Math.max(0, Math.floor(Number(serviceFormData.boardingConfig?.occupied?.ac) || 0))
          },
          slots: []
        }
      : serviceFormData.boardingConfig;

    const payload = {
      ...serviceFormData,
      ...(isBoarding ? { boardingConfig: normalizedBoardingPayload } : {}),
      name: isVet ? (serviceFormData.name?.trim() || serviceFormData.consultationContact?.name || 'Veterinary Consultation') : serviceFormData.name,
      price: computedPrice,
      mrp: isBoarding || isGrooming ? computedPrice : (Number(serviceFormData.mrp) || computedPrice),
      visitingFee: serviceFormData.deliveryMode === 'clinic_visit' ? 0 : (Number(serviceFormData.visitingFee) || 0),
      features: [],
      ...(isGrooming ? { variants: cleanedGroomVariants } : {}),
      serviceCategory: serviceFormData.category,
      category: `Service - ${serviceFormData.category}`
    };

    if (editingService) {
      updateService(editingService.id, payload);
    } else {
      addService(payload);
    }
    setShowAddServiceModal(false);
    setEditingService(null);
  };

  const handleQuickStockCount = (id, newCount) => {
    const val = Math.max(0, parseInt(newCount) || 0);
    updateProduct(id, { stockCount: val, inStock: val > 0 });
  };

  const isPetSaleProd = (p) => {
    const c = (p?.category || '').toLowerCase();
    return c === 'pet-sale' || c.includes('pets for sale') || c.includes('pet-sale');
  };

  const matchesVendorCategory = (p, filterVal) => {
    const f = String(filterVal || '').trim().toLowerCase();
    if (!f || f === 'all' || f === 'all categories') return true;
    if (f === 'pet-sale' || f === 'pets for sale') return isPetSaleProd(p);
    if (isPetSaleProd(p)) return false;

    const rawCat = String(p?.category || '').trim().toLowerCase();
    const rawSub = String(p?.subcategory || p?.subCategory || '').trim().toLowerCase();
    const combined = `${rawCat} ${rawSub}`.trim();

    if (combined.includes(f)) return true;
    if (rawCat && rawCat !== 'general' && f.includes(rawCat)) return true;
    if (rawSub && rawSub !== 'general' && f.includes(rawSub)) return true;

    const CATEGORY_ALIASES = {
      food: ['food', 'nutrition', 'kibble', 'meal', 'diet', 'dry food', 'wet food', 'pet food'],
      treats: ['treat', 'chew', 'biscuit', 'snack', 'jerky'],
      grooming: ['groom', 'shampoo', 'conditioner', 'brush', 'comb', 'wipe', 'spray', 'bath', 'soap'],
      toys: ['toy', 'ball', 'plush', 'scratcher', 'rope', 'teaser'],
      beds: ['bed', 'cushion', 'mattress', 'kennel', 'house', 'mat'],
      medicine: ['medicin', 'pharma', 'health', 'supplement', 'tablet', 'syrup', 'drop', 'vitamin', 'deworm'],
      accessories: ['accessor', 'collar', 'leash', 'harness', 'bowl', 'feeder', 'carrier', 'belt', 'tag'],
    };

    for (const [key, kws] of Object.entries(CATEGORY_ALIASES)) {
      if (f.includes(key) || kws.some((k) => f.includes(k))) {
        if (kws.some((k) => combined.includes(k))) return true;
        if (!rawCat || rawCat === 'general' || rawCat === 'pet store' || rawCat === 'other') {
          const itemTitle = `${p?.name || ''} ${p?.title || ''}`.toLowerCase();
          if (kws.some((k) => itemTitle.includes(k))) return true;
        }
        return false;
      }
    }
    return false;
  };

  const filterCategoryOptions = React.useMemo(() => {
    const seen = new Set();
    const out = [];
    const addOpt = (val, label) => {
      const key = String(val || '').trim().toLowerCase();
      if (!key || key === 'all' || key === 'pet-sale' || key === 'pets for sale' || seen.has(key)) return;
      seen.add(key);
      out.push({ value: val, label: label || val });
    };
    (adminCategories || []).forEach((c) => addOpt(c, c));
    (products || []).forEach((p) => {
      if (!isPetSaleProd(p) && p?.category) {
        addOpt(p.category, p.category);
      }
    });
    return out;
  }, [adminCategories, products]);

  // Filtered Products
  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (p.brand && p.brand.toLowerCase().includes(searchQuery.toLowerCase())) ||
                          (p.breed && p.breed.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesMode = activeCatalogMode === 'pet-sale' ? isPetSaleProd(p) : !isPetSaleProd(p);
    const matchesCategory =
      activeCatalogMode === 'pet-sale'
        ? true
        : matchesVendorCategory(p, categoryFilter);
    const effStock =
      Array.isArray(p.variants) && p.variants.length > 0 && p.variants.some((v) => v && v.stock !== undefined)
        ? p.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
        : Number(p.stockCount ?? p.stock ?? 0) || 0;
    const itemInStock = effStock > 0 && p.inStock !== false;
    const matchesStock = stockFilter === 'all'
      ? true
      : stockFilter === 'in_stock'
      ? itemInStock
      : !itemInStock;
    return matchesSearch && matchesMode && matchesCategory && matchesStock;
  });

  const isServiceCategoryMatch = (srv, target) => {
    const cat = `${srv?.category || ''} ${srv?.serviceCategory || ''}`.toLowerCase();
    if (target === 'Grooming' || target === 'grooming') return cat.includes('groom') || cat.includes('spa');
    if (target === 'Veterinary' || target === 'veterinary') return cat.includes('vet') || cat.includes('clinic') || cat.includes('vaccin');
    if (target === 'Boarding' || target === 'boarding') return cat.includes('board') || cat.includes('daycare') || cat.includes('hostel');
    return cat.includes(String(target || '').toLowerCase());
  };

  // Filtered Services
  const filteredServices = (services || []).filter(s => {
    const matchesSearch = s.name.toLowerCase().includes(serviceSearchQuery.toLowerCase()) || 
                          (s.description && s.description.toLowerCase().includes(serviceSearchQuery.toLowerCase()));
    let matchesTab = true;
    if (activeCatalogMode === 'grooming') matchesTab = isServiceCategoryMatch(s, 'Grooming');
    else if (activeCatalogMode === 'veterinary') matchesTab = isServiceCategoryMatch(s, 'Veterinary');
    else if (activeCatalogMode === 'boarding') matchesTab = isServiceCategoryMatch(s, 'Boarding');
    else if (activeCatalogMode.startsWith('custom:')) matchesTab = isServiceCategoryMatch(s, activeCatalogMode.replace('custom:', ''));

    let matchesMode = true;
    if (serviceModeFilter === 'home_service') matchesMode = s.deliveryMode === 'home_service' || s.deliveryMode === 'both';
    else if (serviceModeFilter === 'clinic_visit') matchesMode = s.deliveryMode === 'clinic_visit' || s.deliveryMode === 'both';
    else if (serviceModeFilter === 'Grooming') matchesMode = isServiceCategoryMatch(s, 'Grooming');
    else if (serviceModeFilter === 'Veterinary') matchesMode = isServiceCategoryMatch(s, 'Veterinary');
    else if (serviceModeFilter === 'Boarding') matchesMode = isServiceCategoryMatch(s, 'Boarding');
    return matchesSearch && matchesTab && matchesMode;
  });

  const isServiceSection = ['services', 'grooming', 'veterinary', 'boarding'].includes(activeCatalogMode) || activeCatalogMode.startsWith('custom:');
  const serviceTabLabel =
    activeCatalogMode === 'grooming'
      ? 'Pet Grooming Service'
      : activeCatalogMode === 'veterinary'
        ? 'Veterinary Service'
        : activeCatalogMode === 'boarding'
          ? 'Pet Boarding Package'
          : activeCatalogMode.startsWith('custom:')
            ? `${activeCatalogMode.replace('custom:', '')} Package`
            : 'New Service';

  const isPetSaleForm = productFormData.category === 'pet-sale';

  return (
    <div className="space-y-6">
      
      {/* Top Main Mode Switcher: Products vs Services */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-heading font-black text-xl sm:text-2xl text-slate-900 tracking-tight">
              Catalog & Service Management
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manage your retail product inventory, at-home doorstep services, and in-clinic appointments.
          </p>
        </div>

        {/* Multi-Tab Business Services & Catalog Switcher */}
        <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap items-center bg-slate-100 p-1 rounded-2xl border border-slate-200 gap-1 w-full sm:w-auto max-w-full no-scrollbar">
          {showRetailTab && (
            <button
              onClick={() => { setActiveCatalogMode('products'); setCategoryFilter('all'); }}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                activeCatalogMode === 'products'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Package className="w-3.5 h-3.5 text-amber-500" />
              <span>📦 Pet Store ({products.filter((p) => !isPetSaleProd(p)).length})</span>
            </button>
          )}

          {(showRetailTab || products.some(isPetSaleProd)) && (
            <button
              onClick={() => { setActiveCatalogMode('pet-sale'); setCategoryFilter('pet-sale'); }}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                activeCatalogMode === 'pet-sale'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>🐾 Pets for Sale ({products.filter(isPetSaleProd).length})</span>
            </button>
          )}

          {showVetTab && (
            <button
              onClick={() => { setActiveCatalogMode('veterinary'); setServiceModeFilter('all'); }}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                activeCatalogMode === 'veterinary'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>🩺 Vet Clinic ({(services || []).filter(s => isServiceCategoryMatch(s, 'Veterinary')).length})</span>
            </button>
          )}

          {showGroomingTab && (
            <button
              onClick={() => { setActiveCatalogMode('grooming'); setServiceModeFilter('all'); }}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                activeCatalogMode === 'grooming'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>✂️ Pet Grooming ({(services || []).filter(s => isServiceCategoryMatch(s, 'Grooming')).length})</span>
            </button>
          )}

          {showBoardingTab && (
            <button
              onClick={() => { setActiveCatalogMode('boarding'); setServiceModeFilter('all'); }}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                activeCatalogMode === 'boarding'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>🏨 Pet Boarding ({(services || []).filter(s => isServiceCategoryMatch(s, 'Boarding')).length})</span>
            </button>
          )}

          {showPetVanTab && (
            <button
              onClick={() => navigate('/vendor/pet-van-services')}
              className="px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 bg-amber-100/80 text-amber-900 hover:bg-amber-200 border border-amber-200"
            >
              <span>🚐 Mobile Pet Van</span>
            </button>
          )}

          {customBusinessServices.map((cName) => {
            const tabKey = `custom:${cName}`;
            return (
              <button
                key={tabKey}
                onClick={() => { setActiveCatalogMode(tabKey); setServiceModeFilter('all'); }}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                  activeCatalogMode === tabKey
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>✨ {cName} ({(services || []).filter((s) => isServiceCategoryMatch(s, cName)).length})</span>
              </button>
            );
          })}

          <button
            onClick={() => { loadServiceRequestsData(); setShowRequestServiceModal(true); }}
            className="px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 bg-slate-900 text-white hover:bg-slate-800 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span>Request New Services</span>
          </button>
        </div>
      </div>

      {/* =========================================================================
          TAB 1: RETAIL PRODUCTS CATALOG
      ========================================================================= */}
      {(activeCatalogMode === 'products' || activeCatalogMode === 'pet-sale') && (
        <div className="space-y-4">
          {activeCatalogMode === 'pet-sale' && (
            <div className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
              petSubStatus?.hasActiveSubscription
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}>
              <div className="space-y-0.5 text-xs">
                <p className="font-black text-sm flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4" />
                  <span>
                    {petSubStatus?.hasActiveSubscription
                      ? `Active Pet-for-Sale Plan: ${petSubStatus.subscription?.planName}`
                      : 'Pet-for-Sale Subscription Required'}
                  </span>
                </p>
                <p className="font-semibold opacity-90">
                  {petSubStatus?.hasActiveSubscription
                    ? `Valid till ${new Date(petSubStatus.subscription?.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} (${petSubStatus.daysRemaining} day(s) remaining)`
                    : petSubStatus?.latestSubscription
                      ? `Previous plan expired on ${new Date(petSubStatus.latestSubscription.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}. Renew to add or show Pets for Sale.`
                      : 'Subscribe to an Admin-approved plan to add Pets for Sale and keep them visible to customers.'}
                </p>
              </div>
              {!petSubStatus?.hasActiveSubscription && (
                <button
                  type="button"
                  onClick={() => {
                    setPendingActionAfterSub(null);
                    setShowSubModal(true);
                  }}
                  className="px-4 py-2 rounded-xl font-black text-xs bg-rose-600 hover:bg-rose-700 text-white"
                >
                  Subscribe Now
                </button>
              )}
            </div>
          )}
          
          {/* Action & Filters */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products by title, pet type, or brand..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-xs sm:text-sm focus:outline-none focus:border-amber-400 transition-colors"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeCatalogMode !== 'pet-sale' && (
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:border-amber-400"
                >
                  <option value="all">All Categories</option>
                  {filterCategoryOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              )}

              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:border-amber-400"
              >
                <option value="all">All Stock Status</option>
                <option value="in_stock">In Stock Only</option>
                <option value="out_of_stock">Out of Stock Only</option>
              </select>

              <button
                onClick={activeCatalogMode === 'pet-sale' ? handleOpenAddPet : handleOpenAddProduct}
                className="px-4 py-2 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 active:scale-95"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                <span>{activeCatalogMode === 'pet-sale' ? 'Add Pet for Sale' : 'Add Product'}</span>
              </button>
            </div>
          </div>

          {/* Mobile 2-Column Product Card Grid matching Partner App */}
          <div className="md:hidden">
            {filteredProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/90 py-10 px-4 text-center text-slate-400">
                <Package className="w-10 h-10 mx-auto mb-2 text-slate-300 stroke-[1.5]" />
                <p className="font-bold text-slate-700 text-sm">No products found</p>
                <p className="text-xs text-slate-400 mt-1 mb-4">Add items or adjust your stock filter.</p>
                <button
                  onClick={activeCatalogMode === 'pet-sale' ? handleOpenAddPet : handleOpenAddProduct}
                  className="px-4 py-2 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                  <span>{activeCatalogMode === 'pet-sale' ? 'Add Pet' : 'Add Product'}</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {filteredProducts.map((product) => {
                  const hasVars = Array.isArray(product.variants) && product.variants.length > 0;
                  const minVar = hasVars
                    ? product.variants.reduce((min, v) => (Number(v.price) < Number(min.price) ? v : min), product.variants[0])
                    : null;
                  const shownPrice = minVar ? Number(minVar.price) : product.price;
                  const effStock = hasVars && product.variants.some((v) => v && v.stock !== undefined && v.stock !== null && v.stock !== '')
                    ? product.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
                    : (Number(product.stockCount ?? product.stock ?? 0) || 0);
                  const itemInStock = product.inStock !== false && effStock > 0;
                  return (
                    <div
                      key={product.id || product._id}
                      className="bg-white rounded-2xl border border-slate-200/90 p-2.5 shadow-2xs flex flex-col justify-between min-w-0"
                    >
                      <div>
                        <img
                          src={product.image}
                          alt={product.name}
                          className="w-full h-24 rounded-xl object-contain bg-slate-50 p-1 border border-slate-100 mb-2"
                        />
                        <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 truncate">
                          {product.category}
                        </p>
                        <p className="text-xs font-black text-slate-900 line-clamp-2 leading-snug mt-0.5 min-h-[32px]">
                          {product.name}
                        </p>
                        <p className="text-sm font-black text-slate-900 mt-1">
                          {hasVars ? `From ₹${shownPrice}` : `₹${shownPrice}`}
                        </p>
                        <p className={`text-[10.5px] mt-0.5 leading-tight ${effStock <= 0 ? 'text-rose-600 font-black' : 'text-slate-500 font-semibold'}`}>
                          {effStock <= 0
                            ? 'Stock: 0 • Out of Stock'
                            : (hasVars
                                ? product.variants.map((v) => `${v.label}: ${v.stock ?? product.stockCount ?? 0}`).join(' · ')
                                : `Stock: ${effStock}`)}
                          {product.isPaused ? ' · Hidden' : ''}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-1.5 mt-2.5 pt-2 border-t border-slate-100">
                        <button
                          onClick={() => handleOpenEditProduct(product)}
                          className="bg-amber-100 text-amber-800 px-2.5 py-1 rounded-lg text-[10.5px] font-black active:scale-95"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => deleteProduct(product.id || product._id)}
                          className="bg-rose-50 text-rose-600 p-1.5 rounded-lg active:scale-95"
                          title="Delete Product"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleProductActive(product.id)}
                          aria-label={product.isPaused ? 'Show Product' : 'Hide Product'}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            !product.isPaused ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              !product.isPaused ? 'translate-x-[18px]' : 'translate-x-[3px]'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Desktop Product Table */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3.5 px-4">Product Details</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4">Price / MRP</th>
                    <th className="py-3.5 px-4">Stock Qty</th>
                    <th className="py-3.5 px-4">Stock Status</th>
                    <th className="py-3.5 px-4">Catalog Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <Package className="w-10 h-10 mx-auto mb-2.5 text-slate-300 stroke-[1.5]" />
                        <p className="font-bold text-slate-700 text-sm">No products listed in your store catalog yet</p>
                        <p className="text-xs text-slate-400 mt-1 mb-4">Add your inventory items to start receiving instant delivery orders from pet parents.</p>
                        <button
                          onClick={activeCatalogMode === 'pet-sale' ? handleOpenAddPet : handleOpenAddProduct}
                          className="px-4 py-2 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs rounded-xl shadow-xs transition-all inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5 stroke-[3]" />
                          <span>{activeCatalogMode === 'pet-sale' ? 'Add Your First Pet' : 'Add Your First Product'}</span>
                        </button>
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((product) => (
                      <tr key={product.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <img 
                              src={product.image} 
                            alt={product.name} 
                            className="w-11 h-11 rounded-xl object-contain bg-slate-50 p-1 border border-slate-100 shrink-0" 
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate max-w-xs">{product.name}</p>
                            <p className="text-[11px] text-slate-400 truncate">{product.brand} • {product.petType || 'Pet'}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="capitalize bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md font-semibold text-[11px]">
                          {product.category}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        {(() => {
                          const hasVars = Array.isArray(product.variants) && product.variants.length > 0;
                          const minVar = hasVars
                            ? product.variants.reduce((min, v) => (Number(v.price) < Number(min.price) ? v : min), product.variants[0])
                            : null;
                          const shownPrice = minVar ? Number(minVar.price) : product.price;
                          const shownMrp = minVar ? Number(minVar.mrp) : product.mrp;
                          return (
                            <div>
                              <p className="font-black text-slate-900">
                                {hasVars ? `From ₹${shownPrice}` : `₹${shownPrice}`}
                              </p>
                              {hasVars ? (
                                <p className="text-[10px] text-amber-700 font-bold">{product.variants.length} pack sizes</p>
                              ) : (
                                shownMrp && shownMrp > shownPrice && (
                                  <p className="text-[10px] text-slate-400 line-through">₹{shownMrp}</p>
                                )
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      <td className="py-3 px-4">
                        {Array.isArray(product.variants) && product.variants.length > 0 ? (
                          <div className="space-y-0.5 text-[11px]">
                            {product.variants.map((v, vi) => {
                              const vs = v.stock !== undefined && v.stock !== null ? Number(v.stock) : product.stockCount;
                              return (
                                <div key={vi} className="flex items-center gap-1.5 font-semibold text-slate-700">
                                  <span className="text-slate-500">{v.label}:</span>
                                  <span className={vs > 0 ? 'font-bold text-slate-900' : 'font-bold text-rose-600'}>
                                    {vs} {vs === 1 ? 'unit' : 'units'}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              value={product.stockCount}
                              onChange={(e) => handleQuickStockCount(product.id, e.target.value)}
                              className="w-16 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-center font-bold text-slate-800 text-xs focus:outline-none focus:border-amber-400"
                            />
                            <span className="text-[10px] text-slate-400">units</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <button
                          onClick={() => toggleProductStock(product.id)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black transition-all flex items-center gap-1 ${
                            product.inStock && product.stockCount > 0
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${product.inStock && product.stockCount > 0 ? 'bg-emerald-600' : 'bg-rose-600'}`} />
                          <span>{product.inStock && product.stockCount > 0 ? 'In Stock' : 'Out of Stock'}</span>
                        </button>
                      </td>

                      <td className="py-3 px-4">
                        <button
                          onClick={() => toggleProductActive(product.id)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-all flex items-center gap-1.5 ${
                            product.isActive
                              ? 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
                              : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                          }`}
                        >
                          {product.isActive ? (
                            <>
                              <Eye className="w-3 h-3 text-blue-600" />
                              <span>Active</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3 text-slate-400" />
                              <span>Inactive</span>
                            </>
                          )}
                        </button>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleOpenEditProduct(product)}
                            className="p-1.5 hover:bg-slate-100 text-slate-600 rounded-lg transition-colors"
                            title="Edit Product"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => deleteProduct(product.id || product._id)}
                            className="p-1.5 hover:bg-rose-50 text-rose-600 rounded-lg transition-colors"
                            title="Delete Product"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 2: SERVICES (GROOMING, VETERINARY CLINIC & PET BOARDING)
      ========================================================================= */}
      {isServiceSection && (
        <div className="space-y-4">
          
          {/* Service Filters & Add Button */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={serviceSearchQuery}
                onChange={(e) => setServiceSearchQuery(e.target.value)}
                placeholder="Search services (e.g. Grooming, Vet Consultation, Pet Boarding)..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-xs sm:text-sm focus:outline-none focus:border-amber-400 transition-colors"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center bg-slate-50 p-0.5 rounded-xl border border-slate-200 text-xs">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'home_service', label: '🏡 At-Home' },
                  { id: 'clinic_visit', label: '🏥 In-Clinic / Store' },
                  ...(activeCatalogMode === 'services' ? [
                    { id: 'Grooming', label: '✂️ Grooming' },
                    { id: 'Veterinary', label: '🩺 Veterinary' },
                    { id: 'Boarding', label: '🏨 Boarding' }
                  ] : [])
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setServiceModeFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                      serviceModeFilter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                onClick={() => handleOpenAddService()}
                className="px-4 py-2 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 active:scale-95"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                <span>Add {serviceTabLabel}</span>
              </button>
            </div>
          </div>

          {/* Service Cards Grid */}
          {filteredServices.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-12 text-center">
              <Scissors className="w-10 h-10 mx-auto mb-2.5 text-slate-300 stroke-[1.5]" />
              <p className="font-bold text-slate-700 text-sm">
                No {activeCatalogMode === 'boarding' ? 'Pet Boarding' : activeCatalogMode === 'grooming' ? 'Pet Grooming' : activeCatalogMode === 'veterinary' ? 'Veterinary Clinic' : ''} services added yet
              </p>
              <p className="text-xs text-slate-400 mt-1 mb-4">
                {activeCatalogMode === 'boarding'
                  ? 'Add Pet Hostel, Overnight Boarding, or Daycare packages for pet parents.'
                  : activeCatalogMode === 'grooming'
                    ? 'Add Bath, Haircut, Spa, or Nail Trim packages for pet parents.'
                    : 'Add At-Home or In-Clinic Veterinary consultations and health packages.'}
              </p>
              <button
                onClick={() => handleOpenAddService()}
                className="px-4 py-2 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs rounded-xl shadow-xs transition-all inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                <span>Add {serviceTabLabel}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredServices.map(srv => {
                const isHome = srv.deliveryMode === 'home_service';
                const isBoth = srv.deliveryMode === 'both';
                return (
                  <div 
                    key={srv.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between gap-4 hover:border-amber-300 transition-all group"
                >
                  <div className="space-y-3">
                    
                    {/* Top Badges */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isBoth ? (
                          <span className="bg-emerald-100 text-emerald-900 text-[10px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 border border-emerald-200">
                            <Home className="w-3 h-3 text-emerald-700" />
                            <span>Home + In-Clinic Options</span>
                          </span>
                        ) : isHome ? (
                          <span className="bg-amber-100 text-amber-900 text-[10px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 border border-amber-200">
                            <Home className="w-3 h-3 text-amber-700" />
                            <span>At-Home Doorstep Service</span>
                          </span>
                        ) : (
                          <span className="bg-blue-100 text-blue-900 text-[10px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 border border-blue-200">
                            <Building className="w-3 h-3 text-blue-700" />
                            <span>In-Clinic Facility Visit</span>
                          </span>
                        )}

                        <span className="bg-slate-100 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          {srv.category}
                        </span>
                      </div>

                      {/* Active Status Toggle */}
                      <button
                        onClick={() => toggleServiceActive(srv.id)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-all flex items-center gap-1 ${
                          srv.isActive
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${srv.isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                        <span>{srv.isActive ? 'Accepting Bookings' : 'Paused'}</span>
                      </button>
                    </div>

                    {/* Title & Description */}
                    <div>
                      <h3 className="font-heading font-black text-base text-slate-900 group-hover:text-amber-600 transition-colors">
                        {srv.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                        {srv.description}
                      </p>
                    </div>

                    {/* Features Checklist */}
                    {srv.features && srv.features.length > 0 && (
                      <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100 space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Included In Service:</p>
                        <ul className="text-xs text-slate-700 space-y-1">
                          {srv.features.map((feat, idx) => (
                            <li key={idx} className="flex items-center gap-1.5 text-[11px]">
                              <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Meta info: Pet Type & Visiting Fee */}
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 pt-1">
                      <span>{srv.petType || 'Dogs & Cats'}</span>
                      {isHome && srv.visitingFee > 0 && (
                        <>
                          <span className="text-slate-300">•</span>
                          <span className="text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded-md border border-amber-100">
                            Visiting Fee: ₹{srv.visitingFee}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Bottom Price & Actions */}
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 mt-2">
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-heading font-black text-lg text-slate-900">₹{srv.price}</span>
                        {srv.mrp && srv.mrp > srv.price && (
                          <span className="text-xs text-slate-400 line-through">₹{srv.mrp}</span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400">Per session / pet</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        to={`/vendor/orders`}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors flex items-center gap-1"
                        title="View Orders / Bookings for this service"
                      >
                        <Calendar className="w-3.5 h-3.5 text-slate-500" />
                        <span>Bookings</span>
                      </Link>

                      <button
                        onClick={() => handleOpenEditService(srv)}
                        className="p-2 hover:bg-slate-100 text-slate-700 rounded-xl transition-colors border border-slate-200"
                        title="Edit Service"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => deleteService(srv.id || srv._id)}
                        className="p-2 hover:bg-rose-50 text-rose-600 rounded-xl transition-colors border border-rose-100"
                        title="Delete Service"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          MODAL 1: ADD / EDIT PRODUCT
      ========================================================================= */}
      {showAddProductModal && createPortal(
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[92vh] sm:max-h-[85vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden animate-in slide-in-from-bottom duration-300">
            
            {/* Mobile Grab Bar */}
            <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto my-2 sm:hidden shrink-0" />

            {/* Header */}
            <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center shrink-0 shadow-xs">
                  <Package className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-heading font-black text-sm sm:text-base text-slate-900 truncate">
                    {editingProduct
                      ? (productFormData.category === 'pet-sale' ? 'Edit Pet for Sale' : 'Edit Retail Product')
                      : (productFormData.category === 'pet-sale' ? 'Add Pet for Sale' : 'Add New Product to Store')}
                  </h3>
                  <p className="text-[10px] sm:text-[11px] text-slate-500 truncate">
                    {productFormData.category === 'pet-sale'
                      ? 'List a pet with verified details, pricing, stock, and a clear photo.'
                      : 'Post new pet supplies with live pricing and stock availability.'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAddProductModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form onSubmit={handleSaveProduct} className="flex flex-col min-h-0 flex-1">
              <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain flex-1 space-y-4 text-xs">
                {!isPetSaleForm && <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Product Full Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={productFormData.name || ''}
                    onChange={(e) => setProductFormData({ ...productFormData, name: e.target.value })}
                    placeholder="e.g. Royal Canin Medium Adult Dog Food 4kg"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                  />
                </div>}

                <div className={isPetSaleForm ? 'grid grid-cols-1 gap-3' : 'grid grid-cols-2 gap-3'}>
                  {!isPetSaleForm && (
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Brand Name
                      </label>
                      <input
                        type="text"
                        value={productFormData.brand || ''}
                        onChange={(e) => setProductFormData({ ...productFormData, brand: e.target.value })}
                        placeholder="e.g. Royal Canin / Pedigree"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  )}

                  {!isPetSaleForm && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Category / Subcategory *
                    </label>
                    <select
                      value={productFormData.category}
                      onChange={(e) => setProductFormData({ ...productFormData, category: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-xs focus:outline-none focus:border-amber-400"
                    >
                      {adminCategories.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                      <option value="__custom__">+ Custom Category (Admin Approval)</option>
                    </select>
                    {productFormData.category === '__custom__' && (
                      <div className="mt-2">
                        <input
                          type="text"
                          required
                          value={customCategoryName}
                          onChange={(e) => setCustomCategoryName(e.target.value)}
                          placeholder="Enter custom category name (requires Admin approval)"
                          className="w-full bg-amber-50 border border-amber-300 rounded-xl px-3 py-2.5 text-xs focus:outline-none focus:border-amber-500"
                        />
                        <p className="text-[11px] text-amber-700 font-semibold mt-1">
                          Product will stay in Pending status until Admin approves this category.
                        </p>
                      </div>
                    )}

                    {/* Optional Sub-Category */}
                    {(() => {
                      const matchKey = Object.keys(adminSubCategoriesMap || {}).find(
                        (k) => k.toLowerCase() === String(productFormData.category || '').toLowerCase()
                      );
                      const opts = matchKey && Array.isArray(adminSubCategoriesMap[matchKey]) ? adminSubCategoriesMap[matchKey] : [];
                      if (opts.length === 0) return null;
                      return (
                        <div className="mt-3">
                          <label className="block font-bold text-slate-700 mb-1">
                            Sub-Category <span className="text-slate-400 font-medium">(Optional — leave as None if not needed)</span>
                          </label>
                          <select
                            value={productFormData.subCategory || ''}
                            onChange={(e) => setProductFormData({ ...productFormData, subCategory: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs focus:outline-none focus:border-amber-400"
                          >
                            <option value="">None (Optional)</option>
                            {opts.map((sc) => (
                              <option key={sc} value={sc}>{sc}</option>
                            ))}
                          </select>
                        </div>
                      );
                    })()}
                  </div>
                  )}
                </div>

                {/* Optional Suitable Breeds Multi-Select (Full Width) */}
                {!isPetSaleForm && adminBreeds.length > 0 && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Suitable Breeds <span className="text-slate-400 font-medium">(Optional — leave as None if not needed)</span>
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setProductFormData((prev) => ({ ...prev, suitableBreeds: [] }))}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                          !Array.isArray(productFormData.suitableBreeds) || productFormData.suitableBreeds.length === 0
                            ? 'bg-[#023047] text-white border-[#023047]'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        None
                      </button>
                      {adminBreeds.map((b) => {
                        const bName = String(b.name || '').trim();
                        const selected = Array.isArray(productFormData.suitableBreeds) &&
                          productFormData.suitableBreeds.some((x) => String(x).toLowerCase() === bName.toLowerCase());
                        return (
                          <button
                            key={b._id || bName}
                            type="button"
                            onClick={() =>
                              setProductFormData((prev) => {
                                const cur = Array.isArray(prev.suitableBreeds) ? prev.suitableBreeds : [];
                                const exists = cur.some((x) => String(x).toLowerCase() === bName.toLowerCase());
                                return {
                                  ...prev,
                                  suitableBreeds: exists
                                    ? cur.filter((x) => String(x).toLowerCase() !== bName.toLowerCase())
                                    : [...cur, bName]
                                };
                              })
                            }
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                              selected
                                ? 'bg-amber-100 text-amber-900 border-amber-400'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-amber-300'
                            }`}
                          >
                            {bName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {isPetSaleForm ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Amount (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        value={productFormData.price}
                        onChange={(e) => setProductFormData({ ...productFormData, price: e.target.value })}
                        placeholder="849"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Stock Quantity *
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        value={productFormData.stockCount ?? 1}
                        onChange={(e) => setProductFormData({ ...productFormData, stockCount: Number(e.target.value) })}
                        placeholder="1"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400 font-bold"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">
                        Pricing Method *
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setProductPricingMode('manual')}
                          className={`p-3 rounded-2xl border text-left transition-all ${
                            productPricingMode === 'manual'
                              ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-200'
                              : 'bg-slate-50 border-slate-200 hover:border-amber-300'
                          }`}
                        >
                          <p className="font-bold text-slate-900 text-xs">Manual Price</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">Selling Price, MRP &amp; Stock</p>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProductPricingMode('sizes');
                            if (!Array.isArray(productFormData.variants) || productFormData.variants.length === 0) {
                              setProductFormData((prev) => ({
                                ...prev,
                                variants: [{ label: '', price: '', mrp: '', stock: '' }]
                              }));
                            }
                          }}
                          className={`p-3 rounded-2xl border text-left transition-all ${
                            productPricingMode === 'sizes'
                              ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-200'
                              : 'bg-slate-50 border-slate-200 hover:border-amber-300'
                          }`}
                        >
                          <p className="font-bold text-slate-900 text-xs">Pack Sizes / Quantities</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">Price &amp; Stock by size (Add Size)</p>
                        </button>
                      </div>
                    </div>

                    {productPricingMode === 'manual' && (
                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Selling Price (₹) *
                          </label>
                          <input
                            type="number"
                            required
                            min="1"
                            value={productFormData.price}
                            onChange={(e) => setProductFormData({ ...productFormData, price: e.target.value })}
                            placeholder="849"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400 font-bold"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            MRP / Strike Price
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={productFormData.mrp || ''}
                            onChange={(e) => setProductFormData({ ...productFormData, mrp: e.target.value })}
                            placeholder="999"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Initial Stock *
                          </label>
                          <input
                            type="number"
                            required
                            min="0"
                            value={productFormData.stockCount ?? ''}
                            onChange={(e) => setProductFormData({ ...productFormData, stockCount: e.target.value })}
                            placeholder="25"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {isPetSaleForm && (
                  <div className="grid grid-cols-1 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Pet Type *
                      </label>
                      <select
                        value={productFormData.petType}
                        onChange={(e) => setProductFormData({ ...productFormData, petType: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-xs focus:outline-none focus:border-amber-400"
                      >
                        {adminPetTypes.length > 0 ? (
                          adminPetTypes.map((pt) => (
                            <option key={pt} value={pt}>{pt}</option>
                          ))
                        ) : (
                          <>
                            <option value="Dogs">Dogs</option>
                            <option value="Cats">Cats</option>
                          </>
                        )}
                      </select>
                    </div>
                  </div>
                )}

                {productFormData.category === 'pet-sale' && (
                  <div className="grid grid-cols-2 gap-3 rounded-2xl bg-lime-50 border border-lime-200 p-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Breed *</label>
                      <input
                        type="text"
                        required
                        value={productFormData.breed || ''}
                        onChange={(e) => setProductFormData({ ...productFormData, breed: e.target.value })}
                        placeholder="e.g. Golden Retriever"
                        className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-lime-500"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Age (years) *</label>
                      <input
                        type="number"
                        required
                        min="0"
                        step="0.1"
                        value={productFormData.ageYears ?? ''}
                        onChange={(e) => setProductFormData({ ...productFormData, ageYears: e.target.value })}
                        placeholder="e.g. 1.5"
                        className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-lime-500"
                      />
                    </div>
                  </div>
                )}

                {isPetSaleForm ? (
                  <div className="space-y-3">
                    <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 space-y-2.5">
                      <p className="font-bold text-amber-950 text-xs">📸 Pet Photos (Up to 3 Photos)</p>
                      <p className="text-[11px] text-amber-800">
                        Photo 1 appears on Home/Shop cards. Photos 2 &amp; 3 appear in the scrollable gallery inside the Pet Details page.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {[0, 1, 2].map((idx) => (
                          <ImageUploadField
                            key={`pet-img-${idx}`}
                            label={idx === 0 ? 'Photo 1 (Main)' : `Photo ${idx + 1} (Optional)`}
                            folder="pawnear/pets"
                            value={(productFormData.images && productFormData.images[idx]) || (idx === 0 ? productFormData.image : '')}
                            onChange={(url) =>
                              setProductFormData((prev) => {
                                const arr = Array.isArray(prev.images) ? [...prev.images] : ['', '', ''];
                                while (arr.length < 3) arr.push('');
                                arr[idx] = url;
                                return {
                                  ...prev,
                                  images: arr,
                                  image: arr.find(Boolean) || ''
                                };
                              })
                            }
                          />
                        ))}
                      </div>
                    </div>

                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 space-y-2.5">
                      <p className="font-bold text-emerald-950 text-xs">📞 Seller Contact &amp; Pickup Location (No Online Payment)</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={productFormData.consultationContact?.name || ''}
                          onChange={(e) =>
                            setProductFormData((p) => ({
                              ...p,
                              consultationContact: { ...(p.consultationContact || {}), name: e.target.value }
                            }))
                          }
                          placeholder="Store / Seller Name"
                          className="bg-white border border-emerald-200 rounded-xl px-3 py-2 text-xs"
                        />
                        <input
                          type="tel"
                          value={productFormData.consultationContact?.phone || ''}
                          onChange={(e) =>
                            setProductFormData((p) => ({
                              ...p,
                              consultationContact: { ...(p.consultationContact || {}), phone: e.target.value }
                            }))
                          }
                          placeholder="Phone Number (for Call button)"
                          className="bg-white border border-emerald-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        value={productFormData.serviceLocation?.mapLink || ''}
                        onChange={(e) =>
                          setProductFormData((p) => ({
                            ...p,
                            serviceLocation: { ...(p.serviceLocation || {}), mapLink: e.target.value }
                          }))
                        }
                        placeholder="Google Maps Link (for View Map button)"
                        className="w-full bg-white border border-emerald-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={productFormData.serviceLocation?.address || ''}
                          onChange={(e) =>
                            setProductFormData((p) => ({
                              ...p,
                              serviceLocation: { ...(p.serviceLocation || {}), address: e.target.value }
                            }))
                          }
                          placeholder="Full Store / Pickup Address"
                          className="bg-white border border-emerald-200 rounded-xl px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          value={productFormData.serviceLocation?.city || ''}
                          onChange={(e) =>
                            setProductFormData((p) => ({
                              ...p,
                              serviceLocation: { ...(p.serviceLocation || {}), city: e.target.value }
                            }))
                          }
                          placeholder="City"
                          className="bg-white border border-emerald-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <ImageUploadField
                    label="Product Image"
                    folder="pawnear/products"
                    value={productFormData.image}
                    onChange={(url) => setProductFormData(prev => ({ ...prev, image: url }))}
                  />
                )}

                {!isPetSaleForm && productPricingMode === 'sizes' && (
                  <div className="bg-amber-50/60 border border-amber-200/80 rounded-2xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <label className="block font-bold text-slate-800 text-xs">
                          Pack Sizes &amp; Stock *
                        </label>
                        <p className="text-[11px] text-slate-500">
                          Set Size / Qty, Price, MRP, and Inventory Stock for each pack size.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setProductFormData((prev) => ({
                            ...prev,
                            variants: [...(prev.variants || []), { label: '', price: '', mrp: '', stock: '' }]
                          }))
                        }
                        className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold transition"
                      >
                        + Add Size
                      </button>
                    </div>

                    {(productFormData.variants || []).map((v, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-12 gap-2 items-center bg-white border border-slate-200 rounded-xl p-2"
                      >
                        <input
                          type="text"
                          value={v.label}
                          onChange={(e) => {
                            const next = [...(productFormData.variants || [])];
                            next[idx] = { ...next[idx], label: e.target.value };
                            setProductFormData({ ...productFormData, variants: next });
                          }}
                          placeholder="Size (e.g. 1 kg)"
                          className="col-span-4 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-amber-400"
                        />
                        <input
                          type="number"
                          min="1"
                          value={v.price}
                          onChange={(e) => {
                            const next = [...(productFormData.variants || [])];
                            next[idx] = { ...next[idx], price: e.target.value };
                            setProductFormData({ ...productFormData, variants: next });
                          }}
                          placeholder="Price ₹ *"
                          className="col-span-3 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-amber-400"
                        />
                        <input
                          type="number"
                          min="1"
                          value={v.mrp}
                          onChange={(e) => {
                            const next = [...(productFormData.variants || [])];
                            next[idx] = { ...next[idx], mrp: e.target.value };
                            setProductFormData({ ...productFormData, variants: next });
                          }}
                          placeholder="MRP ₹"
                          className="col-span-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-amber-400"
                        />
                        <input
                          type="number"
                          min="0"
                          value={v.stock ?? ''}
                          onChange={(e) => {
                            const next = [...(productFormData.variants || [])];
                            next[idx] = { ...next[idx], stock: e.target.value };
                            setProductFormData({ ...productFormData, variants: next });
                          }}
                          placeholder="Stock *"
                          className="col-span-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-amber-400 font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = (productFormData.variants || []).filter((_, i) => i !== idx);
                            setProductFormData({ ...productFormData, variants: next });
                          }}
                          className="col-span-1 flex items-center justify-center p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                          title="Remove size"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {!isPetSaleForm && (
                  <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-amber-200 bg-amber-50/70 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(productFormData.isPopularEssential)}
                      onChange={(e) => setProductFormData({ ...productFormData, isPopularEssential: e.target.checked })}
                      className="mt-0.5 w-4 h-4 accent-amber-500 rounded cursor-pointer shrink-0"
                    />
                    <div>
                      <span className="block text-xs font-black text-slate-900">
                        Show in Popular Pet Essentials (Home Page)
                      </span>
                      <span className="block text-[11px] text-slate-500 mt-0.5">
                        Tick this to show this product under Popular Pet Essentials on the User App Home Page (newest items appear on top).
                      </span>
                    </div>
                  </label>
                )}

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="block font-bold text-slate-700">
                      {isPetSaleForm ? 'Pet Description' : 'Product Description'}
                    </label>
                    <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                      <button
                        type="button"
                        onClick={() => applyDescriptionFormat('numbered', 'product')}
                        className="px-2 py-0.5 rounded-lg bg-white hover:bg-amber-50 text-slate-800 border border-slate-200 text-[10px] font-bold transition-colors whitespace-nowrap"
                        title="Format as 1, 2, 3 numbered points"
                      >
                        1. Numbered
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDescriptionFormat('bullet', 'product')}
                        className="px-2 py-0.5 rounded-lg bg-white hover:bg-amber-50 text-slate-800 border border-slate-200 text-[10px] font-bold transition-colors whitespace-nowrap"
                        title="Format as bullet points"
                      >
                        • Bullets
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDescriptionFormat('paragraph', 'product')}
                        className="px-2 py-0.5 rounded-lg bg-white hover:bg-amber-50 text-slate-700 border border-slate-200 text-[10px] font-bold transition-colors whitespace-nowrap"
                        title="Format as plain paragraph"
                      >
                        ¶ Para
                      </button>
                    </div>
                  </div>
                  <textarea
                    ref={descTextareaRef}
                    rows={5}
                    value={productFormData.description || ''}
                    onChange={(e) => setProductFormData({ ...productFormData, description: e.target.value })}
                    onPaste={handleDescriptionPaste}
                    onKeyDown={handleDescriptionKeyDown}
                    placeholder={
                      isPetSaleForm
                        ? 'Vaccination status, temperament, diet, health notes...'
                        : 'Paste or type details — use 1. Numbered, • Bullets, or ¶ Paragraph above...'
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400 leading-relaxed"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Copy-pasting numbered (1., 2.) or bulleted lists preserves formatting automatically.
                  </p>
                </div>
              </div>

              {/* Sticky Footer */}
              <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAddProductModal(false)}
                  className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 font-bold rounded-xl border border-slate-200 transition-colors text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 sm:flex-initial px-6 py-2.5 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black rounded-xl shadow-xs transition-all active:scale-95 text-xs text-center"
                >
                  {editingProduct ? 'Save Product Changes' : 'Post Product to Store'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* =========================================================================
          MODAL 3: REQUEST NEW SERVICES (APPROVAL REQUEST TO ADMIN)
      ========================================================================= */}
      {showRequestServiceModal && createPortal(
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-base text-slate-900">Request New Services</h3>
                  <p className="text-[11px] text-slate-500">Request Admin approval to unlock new service categories in your store.</p>
                </div>
              </div>
              <button
                onClick={() => setShowRequestServiceModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const targetName = reqSelectedService === '__custom__' ? reqCustomService.trim() : reqSelectedService.trim();
                if (!targetName) {
                  alert('Please select or enter a service to request.');
                  return;
                }
                setSubmittingReq(true);
                try {
                  const res = await api.request('/vendors/service-requests', {
                    method: 'POST',
                    body: JSON.stringify({ serviceName: targetName, note: reqNote.trim() })
                  });
                  if (res?.success) {
                    alert(res.message || `Approval request sent for ${targetName}!`);
                    setReqSelectedService('');
                    setReqCustomService('');
                    setReqNote('');
                    await loadServiceRequestsData();
                  } else {
                    alert(res?.message || 'Could not submit request.');
                  }
                } catch (err) {
                  alert(err.message || 'Network error.');
                } finally {
                  setSubmittingReq(false);
                }
              }}
              className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs"
            >
              <div>
                <label className="block font-bold text-slate-700 mb-2">
                  Select Onboarding Platform Service
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(platformServices.length ? platformServices : DEFAULT_ONBOARDING_SERVICES).map((rawSrv) => {
                    const srv = typeof rawSrv === 'object' ? rawSrv : { id: rawSrv, name: rawSrv, description: '' };
                    const srvLabel = srv.name || srv.id;
                    const alreadyOwned = businessTypesList.some((b) => matchesServiceItem(b, srv));
                    const pendingReq = serviceRequests.find((r) => r.status === 'pending' && matchesServiceItem(r.serviceName, srv));
                    const selected = reqSelectedService === srvLabel;
                    return (
                      <button
                        type="button"
                        key={srv.id || srvLabel}
                        disabled={alreadyOwned || !!pendingReq}
                        onClick={() => setReqSelectedService(srvLabel)}
                        className={`p-3 rounded-xl border text-left transition flex items-center justify-between gap-2 ${
                          alreadyOwned
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800 opacity-80 cursor-not-allowed'
                            : pendingReq
                              ? 'bg-amber-50 border-amber-200 text-amber-800 cursor-not-allowed'
                              : selected
                                ? 'bg-amber-100 border-amber-500 ring-2 ring-amber-300 text-slate-900'
                                : 'bg-slate-50 border-slate-200 hover:bg-white text-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-xs block">{srvLabel}</span>
                          {!!srv.description && (
                            <span className="text-[10px] text-slate-500 block truncate">{srv.description}</span>
                          )}
                        </div>
                        {alreadyOwned ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-[10px] font-black text-emerald-700 shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Selected</span>
                          </span>
                        ) : pendingReq ? (
                          <span className="text-[10px] font-black text-amber-700 shrink-0">Pending</span>
                        ) : selected ? (
                          <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setReqSelectedService('__custom__')}
                    className={`p-3 rounded-xl border text-left transition font-bold text-xs ${
                      reqSelectedService === '__custom__'
                        ? 'bg-amber-100 border-amber-500 ring-2 ring-amber-300 text-slate-900'
                        : 'bg-slate-50 border-dashed border-slate-300 hover:bg-white text-slate-700'
                    }`}
                  >
                    + Request Other Custom Service
                  </button>
                </div>
              </div>

              {reqSelectedService === '__custom__' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Custom Service Name *</label>
                  <input
                    type="text"
                    required
                    value={reqCustomService}
                    onChange={(e) => setReqCustomService(e.target.value)}
                    placeholder="e.g. Pet Training & Behavioural Therapy"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Note for Admin (Optional)</label>
                <textarea
                  rows="2"
                  value={reqNote}
                  onChange={(e) => setReqNote(e.target.value)}
                  placeholder="Share experience, staff availability, or equipment details..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                />
              </div>

              {serviceRequests.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <p className="font-bold text-slate-700 text-[11px] uppercase tracking-wider">Your Service Requests</p>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {serviceRequests.map((r) => (
                      <div key={r._id} className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                        <span className="font-bold text-slate-800">{r.serviceName}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          r.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.status === 'rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}>
                          {r.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRequestServiceModal(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submittingReq || !reqSelectedService}
                  className="px-5 py-2.5 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black rounded-xl text-xs disabled:opacity-50"
                >
                  {submittingReq ? 'Sending Request...' : 'Send Approval Request'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* =========================================================================
          MODAL 2: ADD / EDIT SERVICE (HOME SERVICE VS CLINIC VISIT)
      ========================================================================= */}
      {showAddServiceModal && createPortal(
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[92vh] sm:max-h-[85vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden animate-in slide-in-from-bottom duration-300">
            
            {/* Mobile Grab Bar */}
            <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto my-2 sm:hidden shrink-0" />

            {/* Header */}
            <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center shrink-0 shadow-xs">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-heading font-black text-sm sm:text-base text-slate-900 truncate">
                    {editingService ? `Edit ${serviceFormData.category || 'Care'} Service` : `Add ${serviceFormData.category || 'Care'} Service`}
                  </h3>
                  <p className="text-[10px] sm:text-[11px] text-slate-500 truncate">
                    {/vet|clinic|groom|spa|vaccin/i.test(String(serviceFormData.category || ''))
                      ? 'Configure at-home doorstep or in-clinic appointment package.'
                      : `Add a ${serviceFormData.category || 'store'} package with pricing & details.`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAddServiceModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form onSubmit={handleSaveService} className="flex flex-col min-h-0 flex-1">
              <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain flex-1 space-y-4 text-xs">
                {/* Locked Service Tab Pill (auto-set from active tab) */}
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2 flex items-center justify-between">
                  <span className="font-black text-amber-900 text-xs flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    Service Type: {serviceFormData.category}
                  </span>
                </div>

                {/* Delivery Channel Radio — ONLY for Veterinary Clinic & Pet Grooming */}
                {/vet|clinic|groom|spa|vaccin/i.test(String(serviceFormData.category || '')) && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Service Delivery Channel *
                  </label>
                  <div className={`grid grid-cols-1 gap-3 ${/vet|clinic|vaccin/i.test(String(serviceFormData.category || '')) ? 'sm:grid-cols-1' : 'sm:grid-cols-3'}`}>
                    {!/vet|clinic|vaccin/i.test(String(serviceFormData.category || '')) && (
                      <label 
                        className={`p-3 rounded-2xl border cursor-pointer flex items-center gap-2.5 transition-all ${
                          serviceFormData.deliveryMode === 'home_service'
                            ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-300'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="deliveryMode"
                          checked={serviceFormData.deliveryMode === 'home_service'}
                          onChange={() => setServiceFormData({ ...serviceFormData, deliveryMode: 'home_service', visitingFee: serviceFormData.visitingFee || '' })}
                          className="text-amber-500 focus:ring-amber-400"
                        />
                        <div>
                          <span className="font-bold text-slate-900 block text-xs">🏡 At-Home</span>
                          <span className="text-[10px] text-slate-500">Staff travels to home</span>
                        </div>
                      </label>
                    )}

                    <label 
                      className={`p-3 rounded-2xl border cursor-pointer flex items-center gap-2.5 transition-all ${
                        (/vet|clinic|vaccin/i.test(String(serviceFormData.category || '')) || serviceFormData.deliveryMode === 'clinic_visit')
                          ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-300'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="deliveryMode"
                        checked={/vet|clinic|vaccin/i.test(String(serviceFormData.category || '')) || serviceFormData.deliveryMode === 'clinic_visit'}
                        onChange={() => setServiceFormData({ ...serviceFormData, deliveryMode: 'clinic_visit', visitingFee: '' })}
                        className="text-amber-500 focus:ring-amber-400"
                      />
                      <div>
                        <span className="font-bold text-slate-900 block text-xs">
                          {/groom|spa/i.test(String(serviceFormData.category || '')) ? '🏪 Grooming Store' : '🏥 In-Clinic Visit'}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {/groom|spa/i.test(String(serviceFormData.category || '')) ? 'Customer visits grooming store' : 'Customer visits clinic'}
                        </span>
                      </div>
                    </label>

                    {!/vet|clinic|vaccin/i.test(String(serviceFormData.category || '')) && (
                      <label
                        className={`p-3 rounded-2xl border cursor-pointer flex items-center gap-2.5 transition-all ${
                          serviceFormData.deliveryMode === 'both'
                            ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-300'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="deliveryMode"
                          checked={serviceFormData.deliveryMode === 'both'}
                          onChange={() => setServiceFormData({ ...serviceFormData, deliveryMode: 'both', visitingFee: serviceFormData.visitingFee || '' })}
                          className="text-emerald-500 focus:ring-emerald-400"
                        />
                        <div>
                          <span className="font-bold text-slate-900 block text-xs">🏡 + 🏪 Both Options</span>
                          <span className="text-[10px] text-slate-500">At-Home &amp; Grooming Store</span>
                        </div>
                      </label>
                    )}
                  </div>
                </div>
                )}

                {/vet|clinic|vaccin/i.test(String(serviceFormData.category || '')) ? (
                  <>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Doctor / Clinic Name *</label>
                      <input
                        type="text"
                        required
                        value={serviceFormData.consultationContact?.name || ''}
                        onChange={(e) => setServiceFormData((p) => ({
                          ...p,
                          name: !editingService && (!p.name || p.name === p.consultationContact?.name) ? e.target.value : p.name,
                          consultationContact: { ...p.consultationContact, name: e.target.value }
                        }))}
                        placeholder="e.g. Dr. Ananya / CityCare Vet Clinic"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Phone Number *</label>
                        <input
                          type="tel"
                          required
                          value={serviceFormData.consultationContact?.phone || ''}
                          onChange={(e) => setServiceFormData((p) => ({
                            ...p,
                            consultationContact: { ...p.consultationContact, phone: e.target.value }
                          }))}
                          placeholder="+91 9876543210"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Email ID *</label>
                        <input
                          type="email"
                          required
                          value={serviceFormData.consultationContact?.email || ''}
                          onChange={(e) => setServiceFormData((p) => ({
                            ...p,
                            consultationContact: { ...p.consultationContact, email: e.target.value }
                          }))}
                          placeholder="clinic@domain.com"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>

                    <div className={serviceFormData.deliveryMode !== 'clinic_visit' ? 'grid grid-cols-1 sm:grid-cols-3 gap-3' : 'grid grid-cols-2 gap-3'}>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Consultation / Service Title</label>
                        <input
                          type="text"
                          value={serviceFormData.name || ''}
                          onChange={(e) => setServiceFormData({ ...serviceFormData, name: e.target.value })}
                          placeholder="e.g. General Vet Checkup"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Slot Booking Fee (₹) *</label>
                        <input
                          type="number"
                          required
                          min="0"
                          value={serviceFormData.price || ''}
                          onChange={(e) => setServiceFormData({ ...serviceFormData, price: e.target.value })}
                          placeholder="499"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-bold focus:outline-none focus:border-amber-400"
                        />
                      </div>
                      {serviceFormData.deliveryMode !== 'clinic_visit' && (
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Home Visit Fee (₹)</label>
                          <input
                            type="number"
                            min="0"
                            value={serviceFormData.visitingFee ?? ''}
                            onChange={(e) => setServiceFormData({ ...serviceFormData, visitingFee: e.target.value })}
                            placeholder="99"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-bold text-amber-800 focus:outline-none focus:border-amber-400"
                          />
                        </div>
                      )}
                    </div>

                    {/* Available From -> To Time Slots */}
                    <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 space-y-2.5">
                      <p className="font-bold text-slate-800 text-xs">Available Slots (From Time → To Time)</p>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={vetSlotFrom}
                          onChange={(e) => setVetSlotFrom(e.target.value)}
                          placeholder="From (e.g. 09:30 AM)"
                          className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          value={vetSlotTo}
                          onChange={(e) => setVetSlotTo(e.target.value)}
                          placeholder="To (e.g. 10:00 AM)"
                          className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!vetSlotFrom.trim() || !vetSlotTo.trim()) return;
                            const lbl = `${vetSlotFrom.trim()} - ${vetSlotTo.trim()}`;
                            setServiceFormData((p) => ({
                              ...p,
                              availableSlots: [...(p.availableSlots || []), { id: `slot-${Date.now()}`, fromTime: vetSlotFrom.trim(), toTime: vetSlotTo.trim(), label: lbl }]
                            }));
                            setVetSlotFrom('');
                            setVetSlotTo('');
                          }}
                          className="px-3 py-2 bg-amber-500 text-slate-950 font-black rounded-xl text-xs"
                        >
                          + Add
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {(serviceFormData.availableSlots || []).map((sl) => (
                          <div key={sl.id || sl.label} className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-amber-100">
                            <span className="font-bold text-slate-800">{sl.fromTime && sl.toTime ? `${sl.fromTime} → ${sl.toTime}` : sl.label}</span>
                            <button
                              type="button"
                              onClick={() => setServiceFormData((p) => ({ ...p, availableSlots: (p.availableSlots || []).filter((x) => x.id !== sl.id) }))}
                              className="text-rose-500 hover:text-rose-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : /board|hostel|daycare/i.test(String(serviceFormData.category || '')) ? (
                  <>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Boarding Hostel / Center Name *</label>
                      <input
                        type="text"
                        required
                        value={serviceFormData.name || ''}
                        onChange={(e) => setServiceFormData({ ...serviceFormData, name: e.target.value })}
                        placeholder="e.g. Happy Paws AC & Non-AC Hostel"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
                      <p className="font-bold text-slate-800 text-xs">Non-AC Boarding Rates (₹)</p>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { k: 'hour', l: 'Per Hour (₹)' },
                          { k: 'day', l: 'Per Day (₹)' },
                          { k: 'month', l: 'Per Month (₹)' }
                        ].map((u) => (
                          <div key={u.k}>
                            <label className="block text-[10px] font-bold text-slate-600 mb-1">{u.l}</label>
                            <input
                              type="number"
                              min="0"
                              value={serviceFormData.boardingConfig?.pricing?.nonAc?.[u.k] ?? ''}
                              onChange={(e) => setServiceFormData((p) => ({
                                ...p,
                                boardingConfig: {
                                  ...p.boardingConfig,
                                  pricing: {
                                    ...p.boardingConfig?.pricing,
                                    nonAc: { ...p.boardingConfig?.pricing?.nonAc, [u.k]: e.target.value }
                                  }
                                }
                              }))}
                              placeholder="Enter ₹"
                              className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-bold"
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-sky-50/70 border border-sky-200 rounded-2xl p-3.5 space-y-2">
                      <p className="font-bold text-sky-950 text-xs">AC Boarding Rates (₹)</p>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { k: 'hour', l: 'Per Hour (₹)' },
                          { k: 'day', l: 'Per Day (₹)' },
                          { k: 'month', l: 'Per Month (₹)' }
                        ].map((u) => (
                          <div key={u.k}>
                            <label className="block text-[10px] font-bold text-slate-600 mb-1">{u.l}</label>
                            <input
                              type="number"
                              min="0"
                              value={serviceFormData.boardingConfig?.pricing?.ac?.[u.k] ?? ''}
                              onChange={(e) => setServiceFormData((p) => ({
                                ...p,
                                boardingConfig: {
                                  ...p.boardingConfig,
                                  pricing: {
                                    ...p.boardingConfig?.pricing,
                                    ac: { ...p.boardingConfig?.pricing?.ac, [u.k]: e.target.value }
                                  }
                                }
                              }))}
                              placeholder="Enter ₹"
                              className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-bold"
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 space-y-2.5">
                      <div>
                        <p className="font-bold text-slate-800 text-xs">Hostel Kennels / Boarding Slots</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Enter total available slots (e.g. 20 or 25). Once full it displays "Booking Filled" until you Check Out pets in Orders.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        {[
                          { key: 'nonAc', label: 'Non-AC Total Slots', placeholder: 'e.g. 20' },
                          { key: 'ac', label: 'AC Total Slots', placeholder: 'e.g. 25' }
                        ].map((rt) => {
                          const capVal = Number(serviceFormData.boardingConfig?.capacity?.[rt.key] || 0);
                          const occVal = Number(serviceFormData.boardingConfig?.occupied?.[rt.key] || 0);
                          const availVal = Math.max(0, capVal - occVal);
                          return (
                            <div key={rt.key} className="bg-white border border-amber-100 rounded-xl p-2.5 space-y-1.5">
                              <label className="block text-[10px] font-bold text-slate-700">{rt.label}</label>
                              <input
                                type="number"
                                min="0"
                                value={serviceFormData.boardingConfig?.capacity?.[rt.key] ?? ''}
                                onChange={(e) => setServiceFormData((p) => ({
                                  ...p,
                                  boardingConfig: {
                                    ...p.boardingConfig,
                                    capacity: { ...p.boardingConfig?.capacity, [rt.key]: e.target.value }
                                  }
                                }))}
                                placeholder={rt.placeholder}
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                              />
                              {capVal > 0 && (
                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${occVal >= capVal ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                    {occVal >= capVal ? `Booking Filled (${occVal}/${capVal})` : `${availVal}/${capVal} Available`}
                                  </span>
                                  {occVal > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setServiceFormData((p) => ({
                                        ...p,
                                        boardingConfig: {
                                          ...p.boardingConfig,
                                          occupied: {
                                            ...p.boardingConfig?.occupied,
                                            [rt.key]: Math.max(0, Number(p.boardingConfig?.occupied?.[rt.key] || 0) - 1)
                                          }
                                        }
                                      }))}
                                      className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded text-[10px]"
                                    >
                                      Check Out 1
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Service Package Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={serviceFormData.name || ''}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, name: e.target.value })}
                    placeholder="e.g. Full Bath, Haircut & Nail Styling"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Supported Pet Type *
                  </label>
                  <input
                    type="text"
                    required
                    value={serviceFormData.petType || ''}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, petType: e.target.value })}
                    placeholder="e.g. Dogs Only, Dogs & Cats, Cats"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                  />
                </div>

                {/groom|spa/i.test(String(serviceFormData.category || '')) ? (
                  <div className="space-y-3">
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                      <p className="font-bold text-slate-900 text-xs">Salon / Groomer Contact Details</p>
                      <input
                        type="text"
                        value={serviceFormData.consultationContact?.name || ''}
                        onChange={(e) => setServiceFormData((p) => ({
                          ...p,
                          consultationContact: { ...p.consultationContact, name: e.target.value }
                        }))}
                        placeholder="Salon / Groomer Name (Optional)"
                        className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs focus:outline-none focus:border-amber-400"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="tel"
                          value={serviceFormData.consultationContact?.phone || ''}
                          onChange={(e) => setServiceFormData((p) => ({
                            ...p,
                            consultationContact: { ...p.consultationContact, phone: e.target.value }
                          }))}
                          placeholder="Phone Number (e.g. +91 9876543210)"
                          className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs focus:outline-none focus:border-amber-400"
                        />
                        <input
                          type="email"
                          value={serviceFormData.consultationContact?.email || ''}
                          onChange={(e) => setServiceFormData((p) => ({
                            ...p,
                            consultationContact: { ...p.consultationContact, email: e.target.value }
                          }))}
                          placeholder="Email ID (Optional)"
                          className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>

                    {serviceFormData.deliveryMode !== 'clinic_visit' && (
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          At-Home Extra Fee / Visiting Fee (₹)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={serviceFormData.visitingFee || ''}
                          onChange={(e) => setServiceFormData({ ...serviceFormData, visitingFee: e.target.value })}
                          placeholder="99"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400 font-bold text-amber-800"
                        />
                      </div>
                    )}

                    <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-amber-950 text-xs">Breed / Size Packages *</p>
                          <p className="text-[11px] text-amber-800">Enter Breed or Size (e.g. Small Breed) and Amount (₹)</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setServiceFormData((p) => ({
                              ...p,
                              variants: [...(Array.isArray(p.variants) ? p.variants : []), { label: '', price: '' }]
                            }))
                          }
                          className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-[11px]"
                        >
                          + Add
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {['Small Breed', 'Medium Breed', 'Large Breed', 'Extra Large Breed'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              setServiceFormData((p) => {
                                const list = Array.isArray(p.variants) ? p.variants : [];
                                if (list.some((x) => String(x.label || '').trim().toLowerCase() === preset.toLowerCase())) return p;
                                const emptyIdx = list.findIndex((x) => !String(x.label || '').trim() && !String(x.price || '').trim());
                                if (emptyIdx >= 0) {
                                  return {
                                    ...p,
                                    variants: list.map((x, idx) => (idx === emptyIdx ? { ...x, label: preset } : x))
                                  };
                                }
                                return { ...p, variants: [...list, { label: preset, price: '' }] };
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold text-[10px] hover:bg-amber-100"
                          >
                            + {preset}
                          </button>
                        ))}
                      </div>

                      <div className="space-y-2">
                        {(Array.isArray(serviceFormData.variants) ? serviceFormData.variants : []).map((v, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={v.label || ''}
                              onChange={(e) =>
                                setServiceFormData((p) => ({
                                  ...p,
                                  variants: p.variants.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                                }))
                              }
                              placeholder="Breed / Size (e.g. Small Breed)"
                              className="flex-1 bg-white border border-amber-200 rounded-xl px-3 py-2 text-xs"
                            />
                            <input
                              type="number"
                              min="0"
                              value={v.price || ''}
                              onChange={(e) =>
                                setServiceFormData((p) => ({
                                  ...p,
                                  variants: p.variants.map((item, i) => (i === idx ? { ...item, price: e.target.value } : item))
                                }))
                              }
                              placeholder="Amount ₹ *"
                              className="w-28 bg-white border border-amber-200 rounded-xl px-3 py-2 text-xs font-bold"
                            />
                            {serviceFormData.variants.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setServiceFormData((p) => ({
                                    ...p,
                                    variants: p.variants.filter((_, i) => i !== idx)
                                  }))
                                }
                                className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                <div className="grid gap-3 grid-cols-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Base Price (₹) *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={serviceFormData.price || ''}
                      onChange={(e) => setServiceFormData({ ...serviceFormData, price: e.target.value })}
                      placeholder="999"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400 font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Strike MRP (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={serviceFormData.mrp || ''}
                      onChange={(e) => setServiceFormData({ ...serviceFormData, mrp: e.target.value })}
                      placeholder="1299"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
                )}
                  </>
                )}

                {/vet|clinic|vaccin|board|hostel|daycare|groom|spa/i.test(String(serviceFormData.category || '')) && (
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-emerald-950 text-xs flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                          {/vet|clinic|vaccin/i.test(String(serviceFormData.category || ''))
                            ? 'Clinic Location (Can differ from Store)'
                            : /groom|spa/i.test(String(serviceFormData.category || ''))
                              ? 'Grooming Salon / Store Location (Can differ from Store)'
                              : 'Boarding Hostel Location (Can differ from Store)'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleLocateServiceGpsWeb}
                        disabled={resolvingServiceLoc}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-[11px] flex items-center gap-1 disabled:opacity-60"
                      >
                        <LocateFixed className="w-3.5 h-3.5" />
                        <span>{resolvingServiceLoc ? 'Locating...' : 'Locate Me'}</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={serviceFormData.serviceLocation?.mapLink || ''}
                        onChange={(e) => setServiceFormData((p) => ({
                          ...p,
                          serviceLocation: { ...p.serviceLocation, mapLink: e.target.value }
                        }))}
                        placeholder="Paste Google Maps Link (short or long)"
                        className="flex-1 bg-white border border-emerald-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handlePinServiceMapsLinkWeb}
                        disabled={resolvingServiceLoc}
                        className="px-3 py-2 bg-slate-900 text-white font-bold rounded-xl text-xs disabled:opacity-60"
                      >
                        Pin
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={serviceFormData.serviceLocation?.address || ''}
                        onChange={(e) => setServiceFormData((p) => ({
                          ...p,
                          serviceLocation: { ...p.serviceLocation, address: e.target.value }
                        }))}
                        placeholder="Full Street Address *"
                        className="bg-white border border-emerald-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={serviceFormData.serviceLocation?.city || ''}
                        onChange={(e) => setServiceFormData((p) => ({
                          ...p,
                          serviceLocation: { ...p.serviceLocation, city: e.target.value }
                        }))}
                        placeholder="City"
                        className="bg-white border border-emerald-200 rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                    {serviceFormData.serviceLocation?.lat !== null && serviceFormData.serviceLocation?.lat !== undefined && (
                      <p className="text-[11px] font-bold text-emerald-700">
                        Pinned GPS: {Number(serviceFormData.serviceLocation.lat).toFixed(5)}, {Number(serviceFormData.serviceLocation.lng).toFixed(5)}
                      </p>
                    )}
                  </div>
                )}

                <ImageUploadField
                  label="Store Image"
                  folder="pawnear/services"
                  value={serviceFormData.image}
                  onChange={(url) => setServiceFormData(prev => ({ ...prev, image: url }))}
                />

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="block font-bold text-slate-700">
                      Service Description
                    </label>
                    <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                      <button
                        type="button"
                        onClick={() => applyDescriptionFormat('numbered', 'service')}
                        className="px-2 py-0.5 rounded-lg bg-white hover:bg-amber-50 text-slate-800 border border-slate-200 text-[10px] font-bold transition-colors whitespace-nowrap"
                      >
                        1. Numbered
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDescriptionFormat('bullet', 'service')}
                        className="px-2 py-0.5 rounded-lg bg-white hover:bg-amber-50 text-slate-800 border border-slate-200 text-[10px] font-bold transition-colors whitespace-nowrap"
                      >
                        • Bullets
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDescriptionFormat('paragraph', 'service')}
                        className="px-2 py-0.5 rounded-lg bg-white hover:bg-amber-50 text-slate-700 border border-slate-200 text-[10px] font-bold transition-colors whitespace-nowrap"
                      >
                        ¶ Para
                      </button>
                    </div>
                  </div>
                  <textarea
                    ref={svcDescTextareaRef}
                    rows="4"
                    value={serviceFormData.description || ''}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, description: e.target.value })}
                    onPaste={(e) => handleDescriptionPaste(e, 'service')}
                    onKeyDown={(e) => handleDescriptionKeyDown(e, 'service')}
                    placeholder="Paste or type package details, process, products used — use 1. Numbered, • Bullets, or ¶ Para above..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:outline-none focus:border-amber-400 leading-relaxed"
                  />
                </div>
              </div>

              {/* Sticky Footer */}
              <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAddServiceModal(false)}
                  className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 font-bold rounded-xl border border-slate-200 transition-colors text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 sm:flex-initial px-6 py-2.5 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black rounded-xl shadow-xs transition-all active:scale-95 text-xs text-center"
                >
                  {editingService ? 'Save Service Changes' : 'Publish Service to Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {showSubModal && createPortal(
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Pet-for-Sale Subscription Plans</h3>
                <p className="text-xs text-slate-500">Mandatory active plan to list or display Pets for Sale</p>
              </div>
              <button onClick={() => setShowSubModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {petSubStatus?.hasActiveSubscription ? (
              <div className="p-5 bg-emerald-50 rounded-2xl border border-emerald-200 space-y-1.5">
                <p className="text-sm font-black text-emerald-900">
                  Plan Active: {petSubStatus.subscription?.planName}
                </p>
                <p className="text-xs font-semibold text-emerald-700">
                  Valid till {new Date(petSubStatus.subscription?.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} ({petSubStatus.daysRemaining || 0}d left). You can subscribe to a new plan once your current subscription expires.
                </p>
              </div>
            ) : (!petSubStatus?.plans || petSubStatus.plans.length === 0) ? (
              <div className="p-6 text-center bg-slate-50 rounded-2xl border border-slate-200 text-xs font-bold text-slate-600">
                No subscription plans are configured by Admin yet. Please ask Admin to create plans under Admin Panel → Subscriptions.
              </div>
            ) : (
              <div className="space-y-3">
                {petSubStatus.plans.map((pl) => {
                  const valNum = Math.max(1, Number(pl.durationValue) || 1);
                  const validityText =
                    pl.durationUnit === 'days'
                      ? `Valid for ${valNum} ${valNum === 1 ? 'Day' : 'Days'}`
                      : `Valid for ${valNum} ${valNum === 1 ? 'Month' : 'Months'} (${valNum * 30} Days)`;
                  return (
                    <div key={pl._id} className="border border-amber-200 bg-amber-50/50 rounded-2xl p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h4 className="font-black text-slate-900 text-sm">{pl.name}</h4>
                          <p className="text-[11px] font-bold text-amber-800">{validityText}</p>
                        </div>
                        <span className="text-xl font-black text-slate-950">₹{pl.price}</span>
                      </div>
                      {pl.description && <p className="text-xs text-slate-600">{pl.description}</p>}
                      <button
                        type="button"
                        disabled={Boolean(payingPlanId)}
                        onClick={() => handleSubscribePlan(pl)}
                        className="w-full py-2.5 rounded-xl bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs"
                      >
                        {payingPlanId === pl._id ? 'Processing Payment...' : `Subscribe & Pay ₹${pl.price}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
