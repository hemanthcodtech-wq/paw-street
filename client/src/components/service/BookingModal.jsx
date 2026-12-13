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
  ExternalLink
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
  const { placeOrder } = useOrders();

  const initialDates = Array.from({ length: 4 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() + index);

    const weekday = date.toLocaleDateString('en-US', { weekday: 'short' });
    const dayMonth = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

    return {
      label: index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : weekday,
      date: dayMonth,
      fullLabel: `${index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : weekday}, ${dayMonth}`
    };
  });

  const firstService = salon?.services?.[0];
  const firstServiceModes = firstService?.serviceModes || [];
  const initialServiceType = firstServiceModes.includes('At-Home Service') ? 'home' : 'clinic';

  const [selectedPet, setSelectedPet] = useState(pets[0]?.id || 'pet-1');
  const [selectedService, setSelectedService] = useState(salon?.services[0]?.id || null);
  const [serviceType, setServiceType] = useState(initialServiceType); // 'home' | 'clinic'
  const [selectedDate, setSelectedDate] = useState(initialDates[0].fullLabel);
  const [selectedSlot, setSelectedSlot] = useState('03:00 PM');
  const [selectedVetSlotId, setSelectedVetSlotId] = useState('');
  const [roomType, setRoomType] = useState('AC');
  const [durationUnit, setDurationUnit] = useState('daily'); // 'hourly' | 'daily' | 'monthly'
  const [durationCount, setDurationCount] = useState(1);
  const [selectedBoardingSlotId, setSelectedBoardingSlotId] = useState('');
  const [homeAddress, setHomeAddress] = useState('Villa 14, Rainbow Meadows, Jubilee Hills');
  const [selectedAddons, setSelectedAddons] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('upi'); // 'upi' | 'card' | 'cod'
  const [specialNotes, setSpecialNotes] = useState('');
  
  const [bookingComplete, setBookingComplete] = useState(false);
  const [createdBooking, setCreatedBooking] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (isOpen && (!user || !user.isLoggedIn)) {
      window.location.assign('/login');
    }
  }, [isOpen, user]);

  if (!isOpen || !salon || !user || !user.isLoggedIn) return null;

  const dates = initialDates;

  const activeServiceObj = salon.services?.find(s => s.id === selectedService) || salon.services?.[0] || {
    id: 's-def',
    name: 'Standard Pet Care Service',
    price: 899
  };

  const activeServiceModes = activeServiceObj.serviceModes || (
    activeServiceObj.deliveryMode === 'both'
      ? ['At-Home Service', 'Clinic / Spa Visit']
      : activeServiceObj.deliveryMode === 'home_service'
        ? ['At-Home Service']
        : ['Clinic / Spa Visit']
  );
  const homeServiceAvailable = activeServiceModes.includes('At-Home Service');
  const clinicVisitAvailable = activeServiceModes.includes('Clinic / Spa Visit');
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

  const vetCfg = activeServiceObj?.vetConfig || salon.vetConfig || null;
  const boardingCfg = activeServiceObj?.boardingConfig || salon.boardingConfig || null;
  const isVet = activeServiceObj?.serviceType === 'clinic' || salon.type === 'clinic' || Boolean(vetCfg && (vetCfg.clinicName || vetCfg.doctorName || (vetCfg.slots || []).length > 0));
  const isBoarding = activeServiceObj?.serviceType === 'boarding' || salon.type === 'boarding' || Boolean(boardingCfg && ((boardingCfg.slots || []).length > 0 || boardingCfg.acRates?.daily > 0 || boardingCfg.nonAcRates?.daily > 0));
  const serviceLoc = activeServiceObj?.effectiveLocation || activeServiceObj?.serviceLocation || salon.effectiveLocation || salon.serviceLocation || null;
  const formattedServiceLoc = serviceLoc
    ? ([serviceLoc.address, serviceLoc.city, serviceLoc.pincode].filter(Boolean).join(', ') || salon.address)
    : (salon.address || '');
  const mapsUrl = serviceLoc && Number.isFinite(Number(serviceLoc.lat)) && Number.isFinite(Number(serviceLoc.lng)) && Number(serviceLoc.lat) !== 0
    ? `https://www.google.com/maps/search/?api=1&query=${serviceLoc.lat},${serviceLoc.lng}`
    : formattedServiceLoc
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formattedServiceLoc)}`
      : '';

  const configuredVetSlots = Array.isArray(vetCfg?.slots)
    ? vetCfg.slots.filter((s) => s && s.isActive !== false && (s.from || s.to)).map((s, idx) => ({
        id: s.id || `vet_${idx}`,
        label: `${s.from || ''} - ${s.to || ''}`.trim().replace(/^-|-$/g, '').trim(),
        tag: s.label || ''
      }))
    : [];
  const defaultSlots = ['09:30 AM', '11:00 AM', '01:30 PM', '03:00 PM', '04:30 PM', '06:00 PM'];
  const slotOptions = configuredVetSlots.length > 0
    ? configuredVetSlots
    : defaultSlots.map((s, idx) => ({ id: `def_${idx}`, label: s, tag: '' }));

  useEffect(() => {
    if (slotOptions.length > 0 && !slotOptions.some((s) => s.label === selectedSlot)) {
      setSelectedSlot(slotOptions[0].label);
      setSelectedVetSlotId(slotOptions[0].id);
    }
  }, [selectedService, configuredVetSlots.length]);

  const allBoardingSlots = Array.isArray(boardingCfg?.slots) ? boardingCfg.slots : [];
  const filteredBoardingSlots = allBoardingSlots.filter((s) => (s.roomType || 'AC') === roomType);
  useEffect(() => {
    if (!isBoarding) return;
    const avail = filteredBoardingSlots.find((s) => s.status !== 'occupied');
    setSelectedBoardingSlotId(avail ? (avail.id || avail._id) : '');
  }, [roomType, isBoarding, filteredBoardingSlots.length]);

  const getBoardingRate = (rType, unit) => {
    const bag = rType === 'AC' ? (boardingCfg?.acRates || {}) : (boardingCfg?.nonAcRates || {});
    const v = Number(bag?.[unit] || 0);
    if (v > 0) return v;
    return Number(bag?.daily || bag?.hourly || bag?.monthly || activeServiceObj?.price || 0);
  };
  const boardingUnitRate = getBoardingRate(roomType, durationUnit);

  const activePetObj = pets.find(p => p.id === selectedPet) || {
    id: 'pet-1',
    name: 'Bruno',
    breed: 'Golden Retriever (2 yrs)'
  };
  const selectedPetAllowed = petMatchesService(activePetObj, supportedPetType);

  const vetSlotFee = Number(vetCfg?.slotFee) > 0 ? Number(vetCfg.slotFee) : Number(activeServiceObj?.price || 0);
  const baseServicePrice = isBoarding
    ? boardingUnitRate * Math.max(1, durationCount)
    : isVet
      ? vetSlotFee
      : Number(activeServiceObj?.price || 0);

  const visitingFee = (!isBoarding && serviceType === 'home')
    ? Number(activeServiceObj.visitingFee ?? salon.homeVisitingFee ?? 0)
    : 0;
  const addonsTotal = selectedAddons.reduce((sum, a) => sum + a.price, 0);
  const finalTotal = baseServicePrice + visitingFee + addonsTotal;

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

    const razorpayRes = await api.createRazorpayOrder(finalTotal, `appointment_${Date.now()}`);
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

    if (!user?.isLoggedIn) {
      setIsAuthModalOpen(true);
      return;
    }

    if (!selectedPetAllowed) {
      return;
    }

    if (isBoarding && filteredBoardingSlots.length > 0 && !selectedBoardingSlotId) {
      window.alert(`All ${roomType} boarding slots are currently occupied. Please pick another room type.`);
      return;
    }

    setIsProcessing(true);

    const isClinicVisit = serviceType === 'clinic';
    const vendorId = salon.vendorId || salon.vendor || activeServiceObj.vendorId || activeServiceObj.vendor || '';
    const serviceId = activeServiceObj._id || activeServiceObj.id;
    const chosenBoardingSlot = filteredBoardingSlots.find((s) => (s.id || s._id) === selectedBoardingSlotId);
    const unitLabel = durationUnit === 'hourly' ? 'Hour(s)' : durationUnit === 'monthly' ? 'Month(s)' : 'Day(s)';
    
    let paymentResponse = null;
    try {
      if (paymentMethod !== 'cod') {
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

    const bookingPayload = {
      id: `BKG-${Math.floor(100000 + Math.random() * 900000)}`,
      orderType: isBoarding ? 'boarding' : serviceType === 'home' ? 'home_service' : 'clinic_visit',
      serviceCategory: isBoarding ? 'Pet Boarding' : isVet ? 'Veterinary' : 'Grooming',
      serviceName: activeServiceObj.name,
      petName: `${activePetObj.name} (${activePetObj.breed})`,
      customerName: user?.name || 'Pet Parent',
      customerPhone: user?.phone || '+91 98450 11223',
      customerAddress: isBoarding
        ? `Boarding Drop-off: ${formattedServiceLoc || salon.name}`
        : serviceType === 'home'
          ? homeAddress
          : `In-Clinic Visit (${salon.name}, ${formattedServiceLoc || salon.address})`,
      scheduledSlot: isBoarding
        ? `${selectedDate} • ${durationCount} ${unitLabel}${chosenBoardingSlot ? ` (${chosenBoardingSlot.name})` : ''}`
        : `${selectedDate}, ${selectedSlot}`,
      items: [
        {
          id: serviceId,
          product: serviceId,
          name: activeServiceObj.name,
          quantity: isBoarding ? durationCount : 1,
          price: isBoarding ? boardingUnitRate : baseServicePrice,
          image: activeServiceObj.image || salon.image || '/images/cat_grooming.jpg',
          type: 'service',
          isService: true,
          vendorId,
          vendorName: salon.name,
          storeName: salon.name,
          serviceMode: isBoarding
            ? `${roomType} (${durationCount} ${unitLabel})`
            : isClinicVisit ? 'Clinic Visit' : 'At-Home Service',
          selectedSize: isBoarding
            ? `${roomType} (${durationCount} ${unitLabel})`
            : isClinicVisit ? 'Clinic Visit' : 'At-Home Service'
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
        paymentMethod: paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online (Razorpay / UPI / Cards)',
        paymentStatus: bookingPayload.paymentStatus,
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
        finalTotal,
        appointment: {
          mode: bookingPayload.orderType,
          bookingDate: selectedDate,
          scheduledSlot: bookingPayload.scheduledSlot,
          petName: bookingPayload.petName,
          serviceCategory: bookingPayload.serviceCategory,
          serviceName: bookingPayload.serviceName,
          serviceId: serviceId || '',
          vetSlotId: isVet ? selectedVetSlotId : '',
          roomType: isBoarding ? roomType : '',
          boardingSlotId: isBoarding ? selectedBoardingSlotId : '',
          boardingSlotName: isBoarding ? (chosenBoardingSlot?.name || '') : '',
          durationUnit: isBoarding ? durationUnit : '',
          durationCount: isBoarding ? durationCount : 1,
          serviceLocation: serviceLoc || undefined,
          notes: bookingPayload.notes
        }
      });
      bookingPayload.id = saved?.id || bookingPayload.id;
      bookingPayload._id = saved?._id;
      if (paymentResponse && (saved?._id || saved?.id)) {
        await api.verifyRazorpayPayment({
          razorpayOrderId: paymentResponse.razorpay_order_id,
          razorpayPaymentId: paymentResponse.razorpay_payment_id,
          razorpaySignature: paymentResponse.razorpay_signature,
          localOrderId: saved._id || saved.id
        });
      }
    } catch (err) {
      if (isBoarding && err?.message) {
        setIsProcessing(false);
        window.alert(err.message);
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
              {salon.type === 'boarding' ? '🏨 Book Pet Boarding Hostel' : salon.type === 'clinic' ? '🩺 Book Medical & Veterinary Visit' : '✂️ Book Pet Grooming & Spa'}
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

              {/* Clinic / Boarding Location & Vet Contact Details Card */}
              {(isVet || isBoarding || formattedServiceLoc) && (
                <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 space-y-2 text-xs">
                  {isVet && (vetCfg?.clinicName || vetCfg?.doctorName || vetCfg?.phone || salon.vendorPhone || vetCfg?.email || salon.vendorEmail) && (
                    <div className="space-y-1 pb-2 border-b border-slate-200/80">
                      {(vetCfg?.clinicName || vetCfg?.doctorName) && (
                        <div className="font-black text-slate-900">
                          🩺 {[vetCfg?.doctorName, vetCfg?.clinicName].filter(Boolean).join(' • ')}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 font-semibold">
                        {(vetCfg?.phone || salon.vendorPhone) && (
                          <a href={`tel:${vetCfg?.phone || salon.vendorPhone}`} className="inline-flex items-center gap-1 text-emerald-700 font-bold hover:underline">
                            <Phone className="w-3 h-3" /> {vetCfg?.phone || salon.vendorPhone}
                          </a>
                        )}
                        {(vetCfg?.email || salon.vendorEmail) && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3 h-3" /> {vetCfg?.email || salon.vendorEmail}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
                        {isBoarding ? '📍 Hostel Drop-Off Location' : isVet ? '📍 Clinic Location' : '📍 Center Location'}
                      </span>
                      <span className="font-bold text-slate-800 block mt-0.5">{formattedServiceLoc || salon.address}</span>
                    </div>
                    {mapsUrl && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 inline-flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-white px-2.5 py-1.5 rounded-lg text-[10px] font-black"
                      >
                        <ExternalLink className="w-3 h-3" /> Maps
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* Step 2: Boarding Options (AC / Non-AC + Multipliers + Slots) OR Delivery Channel */}
              {isBoarding ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2">
                      2. Choose Room Type (AC / Non-AC) *
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      {['AC', 'Non-AC'].map((rType) => {
                        const active = roomType === rType;
                        const avail = allBoardingSlots.filter((s) => (s.roomType || 'AC') === rType && s.status !== 'occupied').length;
                        const totalS = allBoardingSlots.filter((s) => (s.roomType || 'AC') === rType).length;
                        const rRate = getBoardingRate(rType, durationUnit);
                        return (
                          <button
                            key={rType}
                            type="button"
                            onClick={() => setRoomType(rType)}
                            className={`p-3 rounded-2xl border text-left transition-all ${
                              active
                                ? 'border-[#E5A015] bg-amber-50 text-slate-950 ring-2 ring-amber-300 shadow-xs'
                                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <div className="text-xs font-black">{rType === 'AC' ? '❄️ AC Hostel Room' : '🛏️ Non-AC Room'}</div>
                            <div className="text-[11px] font-bold text-amber-800 mt-0.5">
                              ₹{rRate} / {durationUnit === 'hourly' ? 'hr' : durationUnit === 'monthly' ? 'mo' : 'day'}
                            </div>
                            {totalS > 0 && (
                              <div className={`text-[10px] font-bold mt-0.5 ${avail === 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                                {avail} / {totalS} slots free
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2">
                      3. Stay Duration *
                    </label>
                    <div className="grid grid-cols-3 gap-2 mb-2.5">
                      {[
                        { id: 'hourly', label: 'Per Hour', rate: getBoardingRate(roomType, 'hourly') },
                        { id: 'daily', label: 'Per Day', rate: getBoardingRate(roomType, 'daily') },
                        { id: 'monthly', label: 'Per Month', rate: getBoardingRate(roomType, 'monthly') },
                      ].map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setDurationUnit(u.id)}
                          className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all ${
                            durationUnit === u.id
                              ? 'border-[#E5A015] bg-[#E5A015] text-slate-950 font-black'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {u.label} (₹{u.rate})
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                      <div>
                        <span className="text-xs font-black text-slate-800 block">
                          Number of {durationUnit === 'hourly' ? 'Hours' : durationUnit === 'monthly' ? 'Months' : 'Days'}
                        </span>
                        <span className="text-[11px] font-bold text-amber-700">
                          ₹{boardingUnitRate} × {durationCount} = ₹{baseServicePrice}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDurationCount((c) => Math.max(1, c - 1))}
                          className="w-8 h-8 rounded-lg bg-white border border-slate-200 font-black text-slate-800"
                        >-</button>
                        <span className="w-7 text-center font-black text-sm text-slate-900">{durationCount}</span>
                        <button
                          type="button"
                          onClick={() => setDurationCount((c) => c + 1)}
                          className="w-8 h-8 rounded-lg bg-white border border-slate-200 font-black text-slate-800"
                        >+</button>
                      </div>
                    </div>
                  </div>

                  {filteredBoardingSlots.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2">
                        4. Select Available {roomType} Kennel / Slot *
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {filteredBoardingSlots.map((slot) => {
                          const sId = slot.id || slot._id;
                          const occupied = slot.status === 'occupied';
                          const selected = !occupied && selectedBoardingSlotId === sId;
                          return (
                            <button
                              key={sId}
                              type="button"
                              disabled={occupied}
                              onClick={() => setSelectedBoardingSlotId(sId)}
                              className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all ${
                                occupied
                                  ? 'border-slate-200 bg-slate-100 text-slate-400 line-through cursor-not-allowed'
                                  : selected
                                    ? 'border-[#E5A015] bg-amber-50 text-slate-950 ring-1 ring-[#E5A015] font-black'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                              }`}
                            >
                              {slot.name || 'Slot'} {occupied ? '(Full)' : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
              <div>
                <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2">
                  2. Choose Service Delivery Channel *
                </label>
                <div className="grid grid-cols-2 gap-2.5">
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
                      <div className="text-xs font-black">🏡 At-Home Doorstep</div>
                      <div className={`text-[10px] leading-tight mt-0.5 ${serviceType === 'home' ? 'text-slate-950 font-bold' : 'text-slate-500'}`}>
                        {homeServiceAvailable ? `Mobile Van / Doctor visits your doorstep (+₹${Number(activeServiceObj.visitingFee ?? salon.homeVisitingFee ?? 0)})` : 'Not available for this service'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={!clinicVisitAvailable}
                    onClick={() => clinicVisitAvailable && setServiceType('clinic')}
                    className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 ${
                      !clinicVisitAvailable ? 'opacity-45 cursor-not-allowed bg-slate-50' : 'cursor-pointer'
                    } ${
                      serviceType === 'clinic'
                        ? 'border-blue-500 bg-blue-500 text-white shadow-sm ring-2 ring-blue-300'
                        : 'border-slate-200 bg-slate-50/80 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <Building className={`w-5 h-5 mt-0.5 shrink-0 ${serviceType === 'clinic' ? 'text-white' : 'text-slate-500'}`} />
                    <div>
                      <div className="text-xs font-black">🏥 In-Clinic Visit</div>
                      <div className={`text-[10px] leading-tight mt-0.5 ${serviceType === 'clinic' ? 'text-blue-100 font-medium' : 'text-slate-500'}`}>
                        {clinicVisitAvailable ? 'Visit salon / hospital room (₹0 Visiting fee)' : 'Not available for this service'}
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
                        onClick={() => setSelectedService(svc.id)}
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
                          <span className="text-sm font-black text-slate-900">₹{svc.price}</span>
                          {svc.originalPrice && (
                            <span className="text-[10px] text-slate-400 line-through block">
                              ₹{svc.originalPrice}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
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
                {/* Slots */}
                {!isBoarding && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {slotOptions.map((s) => {
                      const isSelected = selectedSlot === s.label;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setSelectedSlot(s.label);
                            setSelectedVetSlotId(s.id);
                          }}
                          className={`py-2 px-2 text-xs font-bold rounded-xl transition-all border ${
                            isSelected
                              ? 'border-[#E5A015] bg-amber-50 text-slate-950 ring-1 ring-[#E5A015]'
                              : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                          }`}
                        >
                          {s.label}{s.tag ? ` (${s.tag})` : ''}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Step 6: Payment Method */}
              <div>
                <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2">
                  6. Payment Method
                </label>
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
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-slate-500">
                {isBoarding
                  ? `${roomType} Room (${durationCount} × ₹${boardingUnitRate}):`
                  : showAddons
                    ? `Service + ${serviceType === 'home' ? `Visiting Fee (₹${visitingFee})` : 'In-Clinic (₹0)'} + Addons:`
                    : `Service + ${serviceType === 'home' ? `Visiting Fee (₹${visitingFee})` : 'In-Clinic (₹0)'}:`}
              </span>
              <span className="font-extrabold text-slate-900 text-sm">Total: ₹{finalTotal}</span>
            </div>
            <button
              onClick={handleConfirm}
              disabled={isProcessing}
              className="w-full py-3.5 bg-[#E5A015] hover:bg-[#D49010] disabled:opacity-60 disabled:cursor-wait active:scale-98 text-slate-950 font-black text-sm rounded-2xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2"
            >
              <span>{isProcessing ? 'Processing Payment...' : isBoarding ? `Confirm & Book Stay (₹${finalTotal})` : `Confirm & Book Appointment (₹${finalTotal})`}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

      </div>
    </div>,
    document.body
  );
}
