import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { 
  X, 
  Clock, 
  Home, 
  Store, 
  CheckCircle2, 
  ArrowRight,
  Sparkles,
  MapPin,
  Calendar,
  CreditCard,
  ShieldCheck,
  Plus,
  Building,
  DollarSign,
  Phone,
  Mail,
  ExternalLink,
  Minus
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useVendor } from '../../context/VendorContext';
import { useOrders } from '../../context/OrderContext';
import { api } from '../../services/api';
import { loadRazorpayScript } from '../../utils/razorpay';

function petMatchesService(pet, supportedPetType) {
  const supported = String(supportedPetType || 'Dogs & Cats').toLowerCase();
  if (supported.includes('dog') && supported.includes('cat')) return true;

  const petType = String(pet?.type || pet?.species || pet?.animalType || pet?.breed || '').toLowerCase();
  if (supported.includes('dog')) return petType.includes('dog');
  if (supported.includes('cat')) return petType.includes('cat');
  return true;
}

export default function BookingModal({ salon, isOpen, onClose }) {
  const { user, pets, setIsAuthModalOpen } = useAuth();
  const { addOrder, fetchVendorData } = useVendor();
  const { placeOrder, walletBalance = 0, refreshWallet } = useOrders();
  const [useWallet, setUseWallet] = useState(false);

  const initialDates = Array.from({ length: 4 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() + index);

    const weekday = date.toLocaleDateString('en-US', { weekday: 'short' });
    const dayMonth = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const dayNum = String(date.getDate()).padStart(2, '0');

    return {
      label: index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : weekday,
      date: dayMonth,
      iso: `${y}-${m}-${dayNum}`,
      fullLabel: `${index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : weekday}, ${dayMonth}`
    };
  });

  const firstService = salon?.services?.[0];
  const firstServiceModes = firstService?.serviceModes || [];
  const initialServiceType = firstServiceModes.includes('At-Home Service') ? 'home' : 'clinic';

  const [selectedPet, setSelectedPet] = useState(pets[0]?.id || 'pet-1');
  const [selectedService, setSelectedService] = useState(salon?.services[0]?.id || null);
  const [selectedVariantsMap, setSelectedVariantsMap] = useState(() =>
    Array.isArray(salon?.services?.[0]?.variants) && salon.services[0].variants.length > 0 ? { 0: 1 } : {}
  );
  const [serviceType, setServiceType] = useState(initialServiceType); // 'home' | 'clinic'
  const [selectedDate, setSelectedDate] = useState(initialDates[0].fullLabel);
  const [selectedSlot, setSelectedSlot] = useState('03:00 PM');
  const [homeAddress, setHomeAddress] = useState('Villa 14, Rainbow Meadows, Jubilee Hills');
  const [selectedAddons, setSelectedAddons] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('upi'); // 'upi' | 'card' | 'cod'
  const [specialNotes, setSpecialNotes] = useState('');
  const [roomType, setRoomType] = useState('Non-AC');
  const [durationUnit, setDurationUnit] = useState('day');
  const [durationCount, setDurationCount] = useState(1);
  const [selectedBoardingSlotId, setSelectedBoardingSlotId] = useState('');
  
  const [bookingComplete, setBookingComplete] = useState(false);
  const [createdBooking, setCreatedBooking] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [bookedSlots, setBookedSlots] = useState([]);

  useEffect(() => {
    if (isOpen && (!user || !user.isLoggedIn)) {
      window.location.assign('/login');
    }
  }, [isOpen, user]);

  useEffect(() => {
    if (!isOpen || !salon) return;
    const activeSvc = salon.services?.find(s => s.id === selectedService) || salon.services?.[0];
    const vId = salon.vendorId || salon.vendor || activeSvc?.vendorId || activeSvc?.vendor || '';
    const dateObj = initialDates.find(d => `${d.label}, ${d.date}` === selectedDate) || initialDates[0];
    if (!vId || !dateObj?.iso) {
      setBookedSlots([]);
      return;
    }
    api
      .request(`/orders/booked-slots?vendorId=${encodeURIComponent(String(vId))}&date=${encodeURIComponent(dateObj.iso)}&t=${Date.now()}`)
      .then((res) => {
        if (res?.success && Array.isArray(res.bookedSlots)) {
          setBookedSlots(res.bookedSlots);
        } else {
          setBookedSlots([]);
        }
      })
      .catch(() => setBookedSlots([]));
  }, [isOpen, salon, selectedService, selectedDate]);

  if (!isOpen || !salon || !user || !user.isLoggedIn) return null;

  const dates = initialDates;

  const activeServiceObj = salon.services?.find(s => s.id === selectedService) || salon.services?.[0] || {
    id: 's-def',
    name: 'Standard Pet Care Service',
    price: 899
  };
  const isActiveServicePaused = Boolean(
    activeServiceObj?.isPaused ||
    salon?.isPaused ||
    activeServiceObj?.isAcceptingBookings === false ||
    salon?.isAcceptingBookings === false
  );

  const activeServiceModes = activeServiceObj.serviceModes || (
    activeServiceObj.deliveryMode === 'both'
      ? ['At-Home Service', 'Clinic / Spa Visit']
      : activeServiceObj.deliveryMode === 'home_service'
        ? ['At-Home Service']
        : ['Clinic / Spa Visit']
  );
  const svcCategoryLower = String(activeServiceObj?.category || salon?.type || salon?.category || '').toLowerCase();
  const isBoardingService = svcCategoryLower.includes('board');
  const isVetService = svcCategoryLower.includes('vet') || svcCategoryLower.includes('clinic');
  const isGroomingService = svcCategoryLower.includes('groom') || svcCategoryLower.includes('spa');

  const homeServiceAvailable = isVetService ? false : activeServiceModes.includes('At-Home Service');
  const clinicVisitAvailable = isVetService
    ? true
    : activeServiceModes.includes('Clinic / Spa Visit') ||
      activeServiceModes.includes('Grooming Store') ||
      activeServiceModes.includes('Clinic Visit');
  const supportedPetType = activeServiceObj.petType || 'Dogs & Cats';

  useEffect(() => {
    if (serviceType === 'home' && !homeServiceAvailable) setServiceType('clinic');
    if (serviceType === 'clinic' && !clinicVisitAvailable) setServiceType('home');
  }, [selectedService, serviceType, homeServiceAvailable, clinicVisitAvailable]);

  const rawAddOns = activeServiceObj?.addons || activeServiceObj?.addOns || activeServiceObj?.optionalAddons || [];
  const addOnOptions = Array.isArray(rawAddOns)
    ? rawAddOns
        .map((addon, idx) => {
          const normalized = typeof addon === 'string'
            ? { id: `addon-${idx}`, name: addon, price: 0 }
            : addon;

          const price = Number(normalized.price ?? normalized.cost ?? normalized.amount ?? 0);
          if (!normalized.name && !normalized.title) return null;

          return {
            id: normalized.id || `addon-${idx}`,
            name: normalized.name || normalized.title || 'Service Add-on',
            price
          };
        })
        .filter(Boolean)
        .filter(addon => addon.price > 0 || addon.name)
    : [];

  const showAddons = addOnOptions.length > 0;

  const vendorSlots = Array.isArray(activeServiceObj?.availableSlots) && activeServiceObj.availableSlots.length > 0
    ? activeServiceObj.availableSlots
        .map(s => (typeof s === 'string' ? s : `${s.fromTime || s.from || ''}${s.toTime || s.to ? ` - ${s.toTime || s.to}` : ''}`.trim()))
        .filter(Boolean)
    : [];

  const normalizeSlotStr = (str) =>
    String(str || '')
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/\s*(?:to|→|–|-)\s*/gi, ' - ')
      .toLowerCase();

  const parseTimeTokenToMinutes = (token) => {
    const m = String(token || '').trim().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)?$/i);
    if (!m) return null;
    let hh = parseInt(m[1], 10);
    const mm = parseInt(m[2] || '0', 10);
    const mer = (m[3] || '').toUpperCase();
    if (mer === 'PM' && hh < 12) hh += 12;
    if (mer === 'AM' && hh === 12) hh = 0;
    return hh * 60 + mm;
  };

  const isSlotPassedForToday = (slotStr, now = new Date()) => {
    const parts = String(slotStr || '').split(/\s*(?:-|–|→|\bto\b)\s*/i);
    const startMin = parseTimeTokenToMinutes(parts[0]);
    const rawEndMin = parts.length > 1 ? parseTimeTokenToMinutes(parts[1]) : null;
    if (startMin === null && rawEndMin === null) return false;
    const endMin = rawEndMin !== null ? (rawEndMin === 0 && startMin > 0 ? 1440 : rawEndMin) : startMin;
    return now.getHours() * 60 + now.getMinutes() >= endMin;
  };

  const rawSlots = vendorSlots.length > 0
    ? vendorSlots
    : ['09:30 AM', '11:00 AM', '01:30 PM', '03:00 PM', '04:30 PM', '06:00 PM'];
  const isTodaySelected = String(selectedDate || '').startsWith('Today');
  const nowDate = new Date();
  const upcomingSlots = isTodaySelected
    ? rawSlots.filter((s) => !isSlotPassedForToday(s, nowDate))
    : rawSlots;
  const bookedSet = new Set(bookedSlots.map(normalizeSlotStr));
  const slots = upcomingSlots.filter((s) => !bookedSet.has(normalizeSlotStr(s)));
  const effectiveSelectedSlot = slots.includes(selectedSlot) ? selectedSlot : (slots[0] || '');

  const boardingCfg = activeServiceObj?.boardingConfig || {};
  const acRates = boardingCfg?.pricing?.ac || {};
  const nonAcRates = boardingCfg?.pricing?.nonAc || {};
  const boardingSlotsList = Array.isArray(boardingCfg?.slots) ? boardingCfg.slots : [];
  const hasCapacityConfig = Boolean(boardingCfg?.capacity && (Number(boardingCfg.capacity.nonAc) > 0 || Number(boardingCfg.capacity.ac) > 0));
  const getCapStats = (rt) => {
    const rtKey = rt === 'AC' ? 'ac' : 'nonAc';
    const matching = boardingSlotsList.filter(s => s.roomType === rt);
    const total = hasCapacityConfig ? Math.max(0, Math.floor(Number(boardingCfg.capacity?.[rtKey]) || 0)) : matching.length;
    const occ = hasCapacityConfig
      ? Math.max(0, Math.floor(Number(boardingCfg.occupied?.[rtKey]) || 0))
      : matching.filter(s => s.isOccupied).length;
    const avail = Math.max(0, total - occ);
    return { total, occ, avail, isFilled: total > 0 && avail <= 0 };
  };
  const nonAcCapStats = getCapStats('Non-AC');
  const acCapStats = getCapStats('AC');
  const activeCapStats = roomType === 'AC' ? acCapStats : nonAcCapStats;
  const hasAnyBoardingCap = nonAcCapStats.total + acCapStats.total > 0;
  const isSelectedRoomFilled = isBoardingService && hasAnyBoardingCap && activeCapStats.avail <= 0;
  const freeRoomSlots = boardingSlotsList.filter(s => s.roomType === roomType && !s.isOccupied);
  const effectiveBoardingSlot = freeRoomSlots.find(s => String(s._id || s.id || s.label) === String(selectedBoardingSlotId)) || freeRoomSlots[0] || null;

  const svcLocation = activeServiceObj?.serviceLocation || salon?.serviceLocation || null;
  const displayClinicAddress = svcLocation?.address
    ? `${svcLocation.address}${svcLocation.city ? `, ${svcLocation.city}` : ''}`
    : (salon.address || '');
  const displayClinicLat = svcLocation?.lat ?? salon?.lat;
  const displayClinicLng = svcLocation?.lng ?? salon?.lng;

  const activePetObj = pets.find(p => p.id === selectedPet) || {
    id: 'pet-1',
    name: 'Bruno',
    breed: 'Golden Retriever (2 yrs)'
  };
  const selectedPetAllowed = petMatchesService(activePetObj, supportedPetType);

  const unitRate = (() => {
    if (!isBoardingService) return Number(activeServiceObj?.price || 0);
    const rates = roomType === 'AC' ? acRates : nonAcRates;
    const picked = Number(rates?.[durationUnit] || 0);
    return picked > 0 ? picked : Number(activeServiceObj?.price || 0);
  })();
  const serviceVariants = Array.isArray(activeServiceObj?.variants)
    ? activeServiceObj.variants.filter((v) => v && v.label && Number(v.price) > 0)
    : [];
  const selectedVariantEntries = Object.entries(selectedVariantsMap)
    .map(([idxStr, qty]) => {
      const v = serviceVariants[Number(idxStr)];
      return v && qty > 0 ? { idx: Number(idxStr), qty: Number(qty), ...v } : null;
    })
    .filter(Boolean);
  const selectedVariantsSubtotal = selectedVariantEntries.reduce((sum, entry) => sum + Number(entry.price) * entry.qty, 0);
  const selectedVariantsLabel = selectedVariantEntries
    .map((e) => (e.qty > 1 ? `${e.label} x${e.qty}` : e.label))
    .join(', ');
  const toggleVariantSelection = (idx) => {
    setSelectedVariantsMap((prev) => {
      const next = { ...prev };
      if (next[idx]) delete next[idx];
      else next[idx] = 1;
      return next;
    });
  };
  const adjustVariantQty = (idx, delta) => {
    setSelectedVariantsMap((prev) => {
      const nextQty = Number(prev[idx] || 0) + delta;
      const next = { ...prev };
      if (nextQty <= 0) delete next[idx];
      else next[idx] = nextQty;
      return next;
    });
  };
  const computedBasePrice = isBoardingService
    ? unitRate * Math.max(1, durationCount)
    : serviceVariants.length > 0
      ? selectedVariantsSubtotal
      : Number(activeServiceObj?.price || 0);
  const visitingFee = !isBoardingService && serviceType === 'home'
    ? Number(activeServiceObj.visitingFee ?? salon.homeVisitingFee ?? 0)
    : 0;
  const addonsTotal = selectedAddons.reduce((sum, a) => sum + a.price, 0);
  const finalTotal = computedBasePrice + visitingFee + addonsTotal;
  const walletUsedAmount =
    useWallet && Number(walletBalance) > 0
      ? Math.min(finalTotal, Number(walletBalance || 0))
      : 0;
  const remainingPayable = Math.max(0, finalTotal - walletUsedAmount);

  const toggleAddon = (addon) => {
    if (selectedAddons.some(a => a.id === addon.id)) {
      setSelectedAddons(selectedAddons.filter(a => a.id !== addon.id));
    } else {
      setSelectedAddons([...selectedAddons, addon]);
    }
  };

  const collectOnlinePayment = async () => {
    const isLoaded = await loadRazorpayScript();
    if (!isLoaded || !window.Razorpay) {
      throw new Error('Razorpay could not be loaded. Please try again.');
    }

    const razorpayRes = await api.createRazorpayOrder(remainingPayable, `appointment_${Date.now()}`);
    if (!razorpayRes?.order) {
      throw new Error('Unable to create the Razorpay payment order.');
    }

    return new Promise((resolve, reject) => {
      const options = {
        key: razorpayRes.keyId || razorpayRes.key,
        amount: razorpayRes.order.amount,
        currency: 'INR',
        name: 'PAW NEAR Pet Care',
        description: `Appointment: ${activeServiceObj.name}`,
        order_id: razorpayRes.order.id,
        handler: resolve,
        prefill: {
          name: user?.name || 'Pet Parent',
          email: user?.email || 'customer@pawnear.com',
          contact: user?.phone || '+919876543210'
        },
        notes: {
          service: activeServiceObj.name,
          petType: supportedPetType,
          appointmentMode: serviceType
        },
        theme: { color: '#F59E0B' },
        modal: {
          ondismiss: () => reject(new Error('Payment was cancelled.'))
        }
      };

      const razorpay = new window.Razorpay(options);
      razorpay.on('payment.failed', (response) => {
        reject(new Error(response.error?.description || 'Payment failed.'));
      });
      razorpay.open();
    });
  };

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (isActiveServicePaused) return;
    if (!isBoardingService && serviceVariants.length > 0 && selectedVariantEntries.length === 0) {
      alert('Please select at least one Breed / Size package.');
      return;
    }

    if (!user?.isLoggedIn) {
      setIsAuthModalOpen(true);
      return;
    }

    if (!selectedPetAllowed) {
      return;
    }
    if (isBoardingService && hasAnyBoardingCap && activeCapStats.avail <= 0) {
      window.alert(`Booking Filled! All ${roomType} hostel slots are currently full. Please select the other room type or check back later.`);
      return;
    }
    if (isBoardingService && !hasCapacityConfig && boardingSlotsList.length > 0 && !effectiveBoardingSlot) {
      window.alert(`No free ${roomType} hostel slots available right now. Please select the other room type or check back later.`);
      return;
    }

    if (!isBoardingService && !effectiveSelectedSlot) {
      window.alert('All slots for this date are already booked. Please select another date.');
      return;
    }

    setIsProcessing(true);

    const isClinicVisit = serviceType === 'clinic';
    const vendorId = salon.vendorId || salon.vendor || activeServiceObj.vendorId || activeServiceObj.vendor || '';
    const serviceId = activeServiceObj._id || activeServiceObj.id;
    
    let paymentResponse = null;
    try {
      if (paymentMethod !== 'cod' && remainingPayable > 0) {
        paymentResponse = await collectOnlinePayment();
        const verification = await api.verifyRazorpayPayment({
          razorpayOrderId: paymentResponse.razorpay_order_id,
          razorpayPaymentId: paymentResponse.razorpay_payment_id,
          razorpaySignature: paymentResponse.razorpay_signature
        });
        if (!verification?.success) {
          throw new Error('Razorpay payment verification failed.');
        }
      }
    } catch (paymentError) {
      setIsProcessing(false);
      window.alert(paymentError.message || 'Payment was not completed.');
      return;
    }

    const scheduledSlotStr = isBoardingService
      ? `${selectedDate} • ${durationCount} ${durationUnit}(s) (${roomType}${effectiveBoardingSlot ? ` - ${effectiveBoardingSlot.label}` : ''})`
      : `${selectedDate}, ${effectiveSelectedSlot}`;

    const bookingPayload = {
      id: `BKG-${Math.floor(100000 + Math.random() * 900000)}`,
      orderType: isBoardingService
        ? 'pet_boarding'
        : isVetService
          ? 'vet_consultation'
          : (serviceType === 'home' ? 'home_service' : 'clinic_visit'),
      serviceCategory: isBoardingService ? 'Pet Boarding' : isVetService ? 'Veterinary Clinic' : (salon.type === 'clinic' ? 'Veterinary Clinic' : 'Pet Grooming'),
      serviceName: selectedVariantsLabel ? `${activeServiceObj.name} (${selectedVariantsLabel})` : activeServiceObj.name,
      petName: `${activePetObj.name} (${activePetObj.breed})`,
      customerName: user?.name || 'Pet Parent',
      customerPhone: user?.phone || '+91 98450 11223',
      customerAddress: isBoardingService
        ? `Hostel Drop-off (${displayClinicAddress || salon.name})`
        : serviceType === 'home'
          ? homeAddress
          : `In-Clinic Visit (${salon.name}, ${displayClinicAddress || salon.address})`,
      scheduledSlot: scheduledSlotStr,
      items: [
        {
          id: serviceId,
          product: serviceId,
          name: selectedVariantsLabel ? `${activeServiceObj.name} (${selectedVariantsLabel})` : activeServiceObj.name,
          quantity: 1,
          price: computedBasePrice,
          image: activeServiceObj.image || salon.image || '/images/cat_grooming.jpg',
          type: 'service',
          isService: true,
          vendorId,
          vendorName: salon.name,
          storeName: salon.name,
          serviceMode: isBoardingService ? `Pet Boarding (${roomType})` : isClinicVisit ? 'Clinic Visit' : 'At-Home Service',
          selectedSize: isBoardingService
            ? `${roomType} • ${durationCount} ${durationUnit}(s)`
            : (isClinicVisit ? 'Clinic Visit' : 'At-Home Service')
        },
        ...selectedAddons.map(a => ({
          id: a.id,
          name: a.name,
          quantity: 1,
          price: a.price,
          image: salon.image || '/images/cat_grooming.jpg',
          type: 'service',
          vendorId,
          vendorName: salon.name,
          serviceMode: 'Add-on'
        }))
      ],
      totalAmount: finalTotal,
      paymentMethod: paymentMethod === 'upi' ? 'Prepaid (UPI - GPay)' : paymentMethod === 'card' ? 'Prepaid (Credit Card)' : 'Pay on Arrival / Clinic Counter',
      paymentStatus: paymentMethod === 'cod' ? 'pending' : 'paid',
      razorpayOrderId: paymentResponse?.razorpay_order_id || '',
      razorpayPaymentId: paymentResponse?.razorpay_payment_id || '',
      razorpaySignature: paymentResponse?.razorpay_signature || '',
      orderStatus: 'new',
      assignedDeliveryBoyId: null,
      placedAt: new Date().toISOString(),
      notes: specialNotes || (serviceType === 'home' ? 'Doorstep home service appointment.' : 'In-clinic scheduled visit.')
    };

    try {
      const saved = await placeOrder({
        deliveryAddress: {
          name: user?.name || 'Pet Parent',
          phone: user?.phone || bookingPayload.customerPhone,
          addressLine1: serviceType === 'home' ? homeAddress : `${salon.name}, ${salon.address || 'Hyderabad'}`,
          city: 'Hyderabad',
          pincode: '500034'
        },
        deliverySpeed: bookingPayload.scheduledSlot,
        paymentMethod:
          remainingPayable <= 0 && walletUsedAmount > 0
            ? 'Wallet Paid'
            : paymentMethod === 'cod'
              ? 'Cash on Delivery'
              : 'Online (Razorpay / UPI / Cards)',
        paymentStatus:
          remainingPayable <= 0 && walletUsedAmount > 0
            ? 'paid'
            : bookingPayload.paymentStatus,
        razorpayOrderId: bookingPayload.razorpayOrderId,
        razorpayPaymentId: bookingPayload.razorpayPaymentId,
        razorpaySignature: bookingPayload.razorpaySignature,
        customerEmail: user?.email || '',
        customerPhone: user?.phone || bookingPayload.customerPhone,
        items: bookingPayload.items,
        itemsTotal: finalTotal,
        couponDiscount: 0,
        deliveryFee: 0,
        platformFee: 0,
        walletUsed: walletUsedAmount,
        finalTotal,
        appointment: {
          mode: bookingPayload.orderType,
          scheduledSlot: bookingPayload.scheduledSlot,
          bookingDate: (dates.find(d => `${d.label}, ${d.date}` === selectedDate) || dates[0])?.iso || '',
          slotLabel: isBoardingService ? '' : effectiveSelectedSlot,
          petName: bookingPayload.petName,
          serviceCategory: bookingPayload.serviceCategory,
          serviceName: bookingPayload.serviceName,
          notes: bookingPayload.notes,
          ...(svcLocation ? { serviceLocation: svcLocation } : (displayClinicAddress ? {
            serviceLocation: {
              address: displayClinicAddress,
              ...(displayClinicLat != null && displayClinicLng != null ? { lat: displayClinicLat, lng: displayClinicLng } : {})
            }
          } : {})),
          ...(isBoardingService ? {
            boardingDetails: {
              serviceId: String(serviceId || ''),
              roomType,
              durationUnit,
              durationCount,
              unitRate,
              slotId: effectiveBoardingSlot ? String(effectiveBoardingSlot._id || effectiveBoardingSlot.id || '') : '',
              slotLabel: effectiveBoardingSlot?.label || `${roomType} Hostel Slot`,
              checkedOut: false
            }
          } : {})
        }
      });
      bookingPayload.id = saved?.id || bookingPayload.id;
      bookingPayload._id = saved?._id;
      if (walletUsedAmount > 0) refreshWallet?.();
      if (paymentResponse && (saved?._id || saved?.id)) {
        await api.verifyRazorpayPayment({
          razorpayOrderId: paymentResponse.razorpay_order_id,
          razorpayPaymentId: paymentResponse.razorpay_payment_id,
          razorpaySignature: paymentResponse.razorpay_signature,
          localOrderId: saved._id || saved.id
        });
      }
    } catch (err) {
      if (/occupied|slot|unavailable|already booked/i.test(err?.message || '')) {
        window.alert(err.message);
        setIsProcessing(false);
        return;
      }
      console.warn('Appointment booking saved locally only:', err);
    }

    if (addOrder) {
      addOrder(bookingPayload);
    }
    if (fetchVendorData && vendorId) {
      fetchVendorData();
    }
    setCreatedBooking(bookingPayload);
    setBookingComplete(true);
    setIsProcessing(false);
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-200">
      
      {/* Backdrop Click to Close */}
      <div 
        className="absolute inset-0" 
        onClick={() => {
          setBookingComplete(false);
          onClose();
        }} 
      />

      {/* Modal / Drawer Content */}
      <div className="relative z-10 bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-lg shadow-2xl border border-amber-100/80 overflow-hidden max-h-[92vh] sm:max-h-[88vh] flex flex-col animate-in slide-in-from-bottom-6 sm:slide-in-from-bottom-2 duration-300">
        
        {/* Mobile Drag Indicator */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center bg-amber-50/60">
          <div className="w-12 h-1.5 bg-slate-300 rounded-full" />
        </div>

        {/* Modal Sticky Header */}
        <div className="px-5 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 flex items-center justify-between bg-amber-50/60 shrink-0">
          <div>
            <span className="text-[10px] sm:text-[11px] font-bold text-amber-800 uppercase tracking-wider block">
              {salon.type === 'clinic' ? '🩺 Book Medical & Veterinary Visit' : '✂️ Book Pet Grooming & Spa'}
            </span>
            <h3 className="font-heading font-black text-slate-900 text-base sm:text-lg truncate max-w-[280px]">
              {salon.name}
            </h3>
          </div>
          <button
            onClick={() => {
              setBookingComplete(false);
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center shadow-xs border border-slate-200/80 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {bookingComplete ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <div>
                <h4 className="font-heading font-black text-slate-900 text-xl">Booking Confirmed!</h4>
                <p className="text-xs text-slate-600 max-w-sm mx-auto mt-1">
                  Your <span className="font-bold text-slate-800">{createdBooking?.serviceName}</span> for{' '}
                  <span className="font-bold text-amber-600">{activePetObj?.name}</span> has been confirmed.
                </p>
              </div>

              {/* Booking Summary Card */}
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 text-left space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Booking ID:</span>
                  <span className="font-mono font-bold text-slate-800">{createdBooking?.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Channel Mode:</span>
                  <span className="font-bold text-amber-800">
                    {serviceType === 'home' ? '🏡 At-Home Doorstep Service' : '🏥 In-Clinic / Salon Visit'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Date & Slot:</span>
                  <span className="font-bold text-slate-800">{createdBooking?.scheduledSlot}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Service Location:</span>
                  <span className="font-medium text-slate-800 text-right truncate max-w-[220px]">
                    {createdBooking?.customerAddress}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200">
                  <span className="font-bold text-slate-700">Total Amount:</span>
                  <span className="font-extrabold text-[#E5A015] text-base">₹{createdBooking?.totalAmount}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-2">
                <button
                  onClick={() => {
                    setBookingComplete(false);
                    onClose();
                  }}
                  className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              
              {/* Step 1: Select Pet */}
              <div>
                <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2">
                  1. Select Your Pet
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {pets.map((pet) => {
                    const isSelected = selectedPet === pet.id;
                    const isAllowed = petMatchesService(pet, supportedPetType);
                    return (
                      <div
                        key={pet.id}
                        onClick={() => isAllowed && setSelectedPet(pet.id)}
                        className={`p-2.5 rounded-2xl border transition-all flex items-center gap-2 ${
                          isAllowed ? 'cursor-pointer' : 'cursor-not-allowed opacity-45 bg-slate-50' 
                        } ${
                          isSelected
                            ? 'border-[#E5A015] bg-amber-50/70 shadow-xs ring-2 ring-[#E5A015]'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <img
                          src={pet.image}
                          alt={pet.name}
                          className="w-9 h-9 rounded-xl object-cover"
                        />
                        <div className="min-w-0">
                          <div className="font-heading font-black text-xs text-slate-900 truncate">{pet.name}</div>
                          <div className="text-[10px] text-slate-500 truncate">{pet.breed}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[10px] text-slate-500 mt-2">
                  This service is available for: <span className="font-bold text-slate-700">{supportedPetType}</span>
                </p>
                {!selectedPetAllowed && (
                  <p className="text-[10px] font-bold text-red-600 mt-1">
                    Select a compatible pet to continue.
                  </p>
                )}
              </div>

              {/* Step 2: Choose Service Location Mode (Home Service vs Store/Clinic Visit) */}
              <div>
                <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2">
                  2. Choose Service Delivery Channel *
                </label>
                <div className={`grid gap-2.5 ${isVetService ? 'grid-cols-1' : 'grid-cols-2'}`}>
                  {!isVetService && (
                    <button
                      type="button"
                      disabled={!homeServiceAvailable}
                      onClick={() => homeServiceAvailable && setServiceType('home')}
                      className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 ${
                        !homeServiceAvailable ? 'opacity-45 cursor-not-allowed bg-slate-50' : 'cursor-pointer'
                      } ${
                        serviceType === 'home'
                          ? 'border-[#E5A015] bg-[#E5A015] text-slate-950 shadow-sm ring-2 ring-amber-300'
                          : 'border-slate-200 bg-slate-50/80 hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <Home className={`w-5 h-5 mt-0.5 shrink-0 ${serviceType === 'home' ? 'text-slate-950' : 'text-slate-500'}`} />
                      <div>
                        <div className="text-xs font-black">🏡 At-Home</div>
                        <div className={`text-[10px] leading-tight mt-0.5 ${serviceType === 'home' ? 'text-slate-950 font-bold' : 'text-slate-500'}`}>
                          {homeServiceAvailable ? `Groomer visits your doorstep (+₹${Number(activeServiceObj.visitingFee ?? salon.homeVisitingFee ?? 0)})` : 'Not available for this service'}
                        </div>
                      </div>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!clinicVisitAvailable}
                    onClick={() => clinicVisitAvailable && setServiceType('clinic')}
                    className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 ${
                      !clinicVisitAvailable ? 'opacity-45 cursor-not-allowed bg-slate-50' : 'cursor-pointer'
                    } ${
                      (isVetService || serviceType === 'clinic')
                        ? 'border-[#023047] bg-[#023047] text-white shadow-sm ring-2 ring-amber-300'
                        : 'border-slate-200 bg-slate-50/80 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <Building className={`w-5 h-5 mt-0.5 shrink-0 ${(isVetService || serviceType === 'clinic') ? 'text-amber-300' : 'text-slate-500'}`} />
                    <div>
                      <div className="text-xs font-black">{isGroomingService ? '🏪 Grooming Store' : '🏥 In-Clinic Visit'}</div>
                      <div className={`text-[10px] leading-tight mt-0.5 ${(isVetService || serviceType === 'clinic') ? 'text-amber-100 font-medium' : 'text-slate-500'}`}>
                        {clinicVisitAvailable
                          ? (isGroomingService ? 'Visit grooming store (₹0 Visiting fee)' : 'Visit clinic facility (₹0 Visiting fee)')
                          : 'Not available for this service'}
                      </div>
                    </div>
                  </button>
                </div>

                {/* If Home Service: Address Input */}
                {serviceType === 'home' && (
                  <div className="mt-2 bg-amber-50/80 p-3 rounded-xl border border-amber-200/80 text-xs space-y-1">
                    <label className="block font-bold text-amber-950 text-[11px]">
                      Doorstep Service Address:
                    </label>
                    <input
                      type="text"
                      value={homeAddress}
                      onChange={(e) => setHomeAddress(e.target.value)}
                      placeholder="Enter flat / house, street & landmark"
                      className="w-full bg-white border border-amber-200 rounded-lg p-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400 font-medium"
                    />
                  </div>
                )}
              </div>

              {/* Vet Contact & Service Location Card */}
              {((isVetService && (activeServiceObj?.consultationContact?.name || activeServiceObj?.consultationContact?.phone || activeServiceObj?.consultationContact?.email)) || displayClinicAddress) && (
                <div className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50/50 space-y-2">
                  {isVetService && (activeServiceObj?.consultationContact?.name || activeServiceObj?.consultationContact?.phone || activeServiceObj?.consultationContact?.email) && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                        Veterinary Clinic / Doctor Details
                      </div>
                      {activeServiceObj.consultationContact.name && (
                        <div className="text-xs font-black text-slate-900">
                          {activeServiceObj.consultationContact.name}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-slate-600">
                        {activeServiceObj.consultationContact.phone && (
                          <a href={`tel:${activeServiceObj.consultationContact.phone}`} className="inline-flex items-center gap-1 hover:text-amber-700">
                            <Phone className="w-3 h-3" /> {activeServiceObj.consultationContact.phone}
                          </a>
                        )}
                        {activeServiceObj.consultationContact.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3 h-3" /> {activeServiceObj.consultationContact.email}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {displayClinicAddress && (
                    <div className="flex items-start justify-between gap-2 pt-1 border-t border-amber-200/70">
                      <div className="text-[11px] text-slate-700 min-w-0">
                        <div className="font-black text-slate-900 text-[10px] uppercase tracking-wider mb-0.5">
                          {isBoardingService ? 'Hostel Drop-Off Location' : isVetService ? 'Clinic Location' : 'Service Center Location'}
                        </div>
                        <div className="inline-flex items-start gap-1">
                          <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <span>{displayClinicAddress}</span>
                        </div>
                      </div>
                      {(displayClinicLat != null && displayClinicLng != null) || displayClinicAddress ? (
                        <a
                          href={
                            displayClinicLat != null && displayClinicLng != null
                              ? `https://www.google.com/maps/search/?api=1&query=${displayClinicLat},${displayClinicLng}`
                              : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(displayClinicAddress)}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-[10px] font-black text-amber-800 hover:bg-amber-100"
                        >
                          <ExternalLink className="w-3 h-3" /> Open Map
                        </a>
                      ) : null}
                    </div>
                  )}
                </div>
              )}

              {/* Pet Boarding Configurator (AC/Non-AC + Duration Multiplier + Free/Occupied Slots) */}
              {isBoardingService && (
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                  <div>
                    <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1.5">
                      Room Type (AC / Non-AC)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {['Non-AC', 'AC'].map(rt => {
                        const rPricing = rt === 'AC' ? acRates : nonAcRates;
                        const rtStats = rt === 'AC' ? acCapStats : nonAcCapStats;
                        const active = roomType === rt;
                        return (
                          <button
                            key={rt}
                            type="button"
                            onClick={() => {
                              setRoomType(rt);
                              setSelectedBoardingSlotId('');
                            }}
                            className={`p-2.5 rounded-xl border text-left transition-all ${
                              rtStats.isFilled
                                ? active ? 'border-red-500 bg-red-50 ring-1 ring-red-400' : 'border-red-200 bg-red-50/40'
                                : active ? 'border-[#E5A015] bg-amber-50 ring-1 ring-[#E5A015]' : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-black text-slate-900">{rt} Hostel</span>
                              {rtStats.total > 0 && (
                                <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full ${rtStats.isFilled ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                  {rtStats.isFilled ? 'Booking Filled' : `${rtStats.avail} free`}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {rPricing?.day ? `₹${rPricing.day}/day` : rPricing?.hour ? `₹${rPricing.hour}/hr` : rPricing?.month ? `₹${rPricing.month}/mo` : `₹${activeServiceObj?.price || 0}`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 items-end">
                    <div>
                      <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1.5">
                        Stay Duration Unit
                      </label>
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { k: 'hour', label: 'Hour' },
                          { k: 'day', label: 'Day' },
                          { k: 'month', label: 'Month' }
                        ].map(u => {
                          const rate = Number((roomType === 'AC' ? acRates : nonAcRates)?.[u.k] || 0);
                          return (
                            <button
                              key={u.k}
                              type="button"
                              onClick={() => setDurationUnit(u.k)}
                              className={`py-1.5 px-1 rounded-lg border text-center transition-all ${
                                durationUnit === u.k
                                  ? 'border-[#E5A015] bg-[#E5A015] text-slate-950 font-black'
                                  : 'border-slate-200 bg-white text-slate-700 font-bold'
                              }`}
                            >
                              <div className="text-[10px]">{u.label}</div>
                              <div className="text-[9px] opacity-80">{rate > 0 ? `₹${rate}` : '—'}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1.5">
                        Duration ({durationCount} {durationUnit}{durationCount > 1 ? 's' : ''})
                      </label>
                      <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2 py-1">
                        <button
                          type="button"
                          onClick={() => setDurationCount(c => Math.max(1, c - 1))}
                          className="w-7 h-7 rounded-md bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-800"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-black text-slate-900">
                          {durationCount} × ₹{unitRate} = ₹{computedBasePrice}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDurationCount(c => Math.min(60, c + 1))}
                          className="w-7 h-7 rounded-md bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-800"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {hasAnyBoardingCap && (
                    <div className={`px-3 py-2 rounded-xl border text-xs font-bold ${isSelectedRoomFilled || activeCapStats.total <= 0 ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
                      {activeCapStats.total <= 0
                        ? `No ${roomType} slots configured`
                        : isSelectedRoomFilled
                          ? `Booking Filled · All ${activeCapStats.total} ${roomType} hostel slots are currently booked.`
                          : `${activeCapStats.avail} of ${activeCapStats.total} ${roomType} hostel slots available`}
                    </div>
                  )}
                  {!hasCapacityConfig && boardingSlotsList.filter(s => s.roomType === roomType).length > 0 && (
                    <div>
                      <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1.5">
                        Select {roomType} Hostel Slot
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {boardingSlotsList.filter(s => s.roomType === roomType).map((slotItem, idx) => {
                          const sId = String(slotItem._id || slotItem.id || slotItem.label || idx);
                          const active = !slotItem.isOccupied && effectiveBoardingSlot && String(effectiveBoardingSlot._id || effectiveBoardingSlot.id || effectiveBoardingSlot.label) === sId;
                          return (
                            <button
                              key={sId}
                              type="button"
                              disabled={Boolean(slotItem.isOccupied)}
                              onClick={() => setSelectedBoardingSlotId(sId)}
                              className={`p-2 rounded-lg border text-center transition-all ${
                                slotItem.isOccupied
                                  ? 'border-red-200 bg-red-50/70 text-red-500 cursor-not-allowed opacity-70'
                                  : active
                                    ? 'border-[#E5A015] bg-amber-50 text-slate-950 font-black ring-1 ring-[#E5A015]'
                                    : 'border-emerald-200 bg-emerald-50/60 text-emerald-900 font-bold hover:border-emerald-400'
                              }`}
                            >
                              <div className="text-[11px] truncate">{slotItem.label}</div>
                              <div className="text-[9px] font-black uppercase">
                                {slotItem.isOccupied ? 'Booked' : 'Free'}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Step 3: Select Service Package */}
              <div>
                <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2">
                  3. Select Service Package
                </label>
                <div className="space-y-2">
                  {salon.services.map((svc) => {
                    const isSelected = selectedService === svc.id;
                    return (
                      <div
                        key={svc.id}
                        onClick={() => {
                          setSelectedService(svc.id);
                          const hasV = Array.isArray(svc.variants) && svc.variants.length > 0;
                          setSelectedVariantsMap(hasV ? { 0: 1 } : {});
                        }}
                        className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${
                          isSelected
                            ? 'border-[#E5A015] bg-amber-50/70 shadow-xs ring-1 ring-[#E5A015]'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="text-xs font-black text-slate-900">{svc.name}</div>
                          {svc.desc && <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">{svc.desc}</p>}
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-sm font-black text-slate-900">
                            ₹{serviceVariants.length > 0 && isSelected ? selectedVariantsSubtotal : svc.price}
                          </span>
                          {!(serviceVariants.length > 0) && svc.originalPrice && (
                            <span className="text-[10px] text-slate-400 line-through block">
                              ₹{svc.originalPrice}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {!isBoardingService && serviceVariants.length > 0 && (
                  <div className="mt-3 p-3 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-2">
                    <label className="block text-[10px] font-black text-amber-950 uppercase tracking-wider">
                      Select Breed / Size Packages (Multi-Select)
                    </label>
                    <div className="space-y-1.5">
                      {serviceVariants.map((v, idx) => {
                        const qty = Number(selectedVariantsMap[idx] || 0);
                        const isSel = qty > 0;
                        return (
                          <div
                            key={`${v.label}-${idx}`}
                            onClick={() => toggleVariantSelection(idx)}
                            className={`px-3 py-2 rounded-xl border cursor-pointer flex items-center justify-between transition-all ${
                              isSel
                                ? 'bg-white border-[#E5A015] ring-1 ring-[#E5A015]'
                                : 'bg-white/80 border-amber-200 hover:border-amber-400'
                            }`}
                          >
                            <div className="flex items-center gap-2 text-xs">
                              <input
                                type="checkbox"
                                checked={isSel}
                                onChange={() => {}}
                                className="accent-amber-500 rounded"
                              />
                              <span className="font-bold text-slate-900">{v.label}</span>
                              <span className="font-black text-amber-700">₹{v.price}</span>
                            </div>
                            {isSel && (
                              <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => adjustVariantQty(idx, -1)}
                                  className="w-6 h-6 rounded-md bg-amber-100 text-amber-900 font-black text-xs"
                                >
                                  -
                                </button>
                                <span className="text-xs font-black min-w-[16px] text-center">{qty}</span>
                                <button
                                  type="button"
                                  onClick={() => adjustVariantQty(idx, 1)}
                                  className="w-6 h-6 rounded-md bg-amber-500 text-white font-black text-xs"
                                >
                                  +
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Step 4: Add-Ons */}
              {showAddons && (
                <div>
                  <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2">
                    4. Optional Add-ons
                  </label>
                  <div className="space-y-1.5">
                    {addOnOptions.map((addon) => {
                      const isChecked = selectedAddons.some(a => a.id === addon.id);
                      return (
                        <div
                          key={addon.id}
                          onClick={() => toggleAddon(addon)}
                          className={`p-2.5 rounded-xl border cursor-pointer flex items-center justify-between transition-all ${
                            isChecked
                              ? 'border-amber-400 bg-amber-50/60'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              className="rounded text-amber-500 pointer-events-none"
                            />
                            <span className="text-xs font-bold text-slate-800">{addon.name}</span>
                          </div>
                          <span className="text-xs font-black text-slate-900">+₹{addon.price}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Step 5: Choose Date and Slot */}
              <div>
                <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2">
                  5. Choose Date & Time Slot
                </label>
                
                {/* Dates */}
                <div className="grid grid-cols-4 gap-2 mb-2.5">
                  {dates.map((d) => {
                    const dateStr = `${d.label}, ${d.date}`;
                    const isSelected = selectedDate === dateStr;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => setSelectedDate(dateStr)}
                        className={`py-2 px-1 rounded-xl text-center transition-all border ${
                          isSelected
                            ? 'border-[#E5A015] bg-[#E5A015] text-slate-950 font-black shadow-xs'
                            : 'border-slate-200 bg-slate-50/80 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <div className="text-[9px] uppercase font-bold tracking-tight">{d.label}</div>
                        <div className="text-xs font-black">{d.date}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Slots */}
                {isActiveServicePaused ? (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                    Appointments are currently not available.
                  </div>
                ) : !isBoardingService && (
                  slots.length === 0 ? (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                      {isTodaySelected && upcomingSlots.length === 0
                        ? 'Slots are not available now. Please select another date.'
                        : 'Slots are not available for this date. Please select another date.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {slots.map((s) => {
                        const isSelected = effectiveSelectedSlot === s;
                        return (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setSelectedSlot(s)}
                            className={`py-2 px-1 text-xs font-bold rounded-xl transition-all border ${
                              isSelected
                                ? 'border-[#E5A015] bg-amber-50 text-slate-950 ring-1 ring-[#E5A015]'
                                : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                            }`}
                          >
                            {s}
                          </button>
                        );
                      })}
                    </div>
                  )
                )}
              </div>

              {/* Step 6: Payment Method */}
              <div>
                <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2">
                  6. Payment Method
                </label>

                {Number(walletBalance) > 0 && (
                  <label className="mb-2.5 flex items-center justify-between gap-2 p-3 rounded-xl border border-emerald-200 bg-emerald-50/70 cursor-pointer">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={useWallet}
                        onChange={(e) => setUseWallet(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600 rounded"
                      />
                      <div>
                        <p className="text-xs font-black text-slate-900">
                          Use Paws Near Wallet (Available: ₹{Number(walletBalance).toLocaleString('en-IN')})
                        </p>
                        <p className="text-[11px] text-slate-600 font-semibold">
                          {useWallet
                            ? `Deducting ₹${walletUsedAmount} from Wallet • Payable ₹${remainingPayable}`
                            : 'Tick to pay using your wallet balance'}
                        </p>
                      </div>
                    </div>
                  </label>
                )}

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'upi', label: 'UPI (GPay/PhonePe)', icon: '⚡' },
                    { id: 'card', label: 'Credit/Debit Card', icon: '💳' },
                    { id: 'cod', label: serviceType === 'home' ? 'Pay on Delivery' : 'Pay at Clinic', icon: '💵' }
                  ].map(pm => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`p-2.5 rounded-xl border text-center transition-all flex flex-col items-center gap-1 ${
                        paymentMethod === pm.id
                          ? 'border-amber-500 bg-amber-50 text-slate-950 font-black ring-1 ring-amber-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-sm">{pm.icon}</span>
                      <span className="text-[10px] leading-tight">{pm.label}</span>
                    </button>
                  ))}
                </div>
              </div>

            </div>
          )}
        </div>

        {/* Modal Sticky Bottom CTA Bar */}
        {!bookingComplete && (
          <div className="p-4 bg-white border-t border-slate-100 shrink-0">
            {isActiveServicePaused && (
              <div className="mb-2.5 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 text-center">
                Appointments are currently not available
              </div>
            )}
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-slate-500">
                {isBoardingService
                  ? `${roomType} Stay (${durationCount} ${durationUnit}${durationCount > 1 ? 's' : ''}):`
                  : showAddons
                    ? `Service + ${serviceType === 'home' ? `Visiting Fee (₹${visitingFee})` : (isGroomingService ? 'Grooming Store (₹0)' : 'In-Clinic (₹0)')} + Addons:`
                    : `Service + ${serviceType === 'home' ? `Visiting Fee (₹${visitingFee})` : (isGroomingService ? 'Grooming Store (₹0)' : 'In-Clinic (₹0)')}:`}
              </span>
              <span className="font-extrabold text-slate-900 text-sm">
                {walletUsedAmount > 0 ? `Payable: ₹${remainingPayable}` : `Total: ₹${finalTotal}`}
              </span>
            </div>
            <button
              onClick={handleConfirm}
              disabled={isProcessing || isActiveServicePaused || isSelectedRoomFilled}
              className="w-full py-3.5 bg-[#E5A015] hover:bg-[#D49010] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed active:scale-98 text-slate-950 font-black text-sm rounded-2xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2"
            >
              <span>
                {isActiveServicePaused
                  ? 'Appointments Not Available'
                  : isSelectedRoomFilled
                    ? 'Booking Filled'
                    : isProcessing
                      ? 'Processing Payment...'
                      : remainingPayable <= 0 && walletUsedAmount > 0
                        ? `Pay ₹${walletUsedAmount} via Wallet & Book`
                        : `Confirm & Book Appointment (₹${remainingPayable})`}
              </span>
              {!isActiveServicePaused && !isSelectedRoomFilled && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        )}

      </div>
    </div>,
    document.body
  );
}
