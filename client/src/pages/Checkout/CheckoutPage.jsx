import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  MapPin, 
  CreditCard, 
  ShieldCheck, 
  ArrowLeft, 
  Lock,
  AlertCircle,
  Check,
  Navigation,
  Loader2,
  Link2
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useCart } from '../../context/CartContext';
import { useLocationContext } from '../../context/LocationContext';
import { useOrders } from '../../context/OrderContext';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { loadRazorpayScript } from '../../utils/razorpay';

function extractCoordsFromMapsUrl(url) {
  if (!url) return null;
  const mPin = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (mPin) return { lat: parseFloat(mPin[1]), lng: parseFloat(mPin[2]) };
  const mQ = url.match(/[?&](?:q|ll|query|center)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/i);
  if (mQ) return { lat: parseFloat(mQ[1]), lng: parseFloat(mQ[2]) };
  const mAt = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (mAt) return { lat: parseFloat(mAt[1]), lng: parseFloat(mAt[2]) };
  const mPlace = url.match(/place\/[^@]+@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (mPlace) return { lat: parseFloat(mPlace[1]), lng: parseFloat(mPlace[2]) };
  return null;
}

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { items, itemsTotal, mrpTotal, deliveryFee, platformFee, gstRate = 0, gstAmount = 0, vendorBillingBreakdown = [], couponDiscount, finalTotal, clearCart } = useCart();
  const { selectedLocation, switchLocation, setIsLocationModalOpen, detectCurrentLocation } = useLocationContext();
  const { placeOrder, walletBalance } = useOrders();
  const { user } = useAuth();
  const [useWallet, setUseWallet] = useState(false);
  const [selectedPayMode, setSelectedPayMode] = useState('ONLINE'); // 'ONLINE' | 'COD'

  const isCodEligible = items.length > 0 && items.every((it) => {
    const t = String(it?.type || '').toLowerCase();
    const c = String(it?.category || '').toLowerCase();
    const isSvc = it?.isService || t === 'service' || /pet.?for.?sale|pet-sale|vet|groom|board|van/.test(c);
    return !isSvc;
  });

  const [addressLine, setAddressLine] = useState(
    selectedLocation?.formattedAddress || selectedLocation?.addressLine1 || selectedLocation?.area || ''
  );
  const [checkoutMapsLink, setCheckoutMapsLink] = useState(
    selectedLocation?.mapsUrl ||
      (selectedLocation?.lat != null && selectedLocation?.lng != null
        ? `https://www.google.com/maps?q=${selectedLocation.lat},${selectedLocation.lng}`
        : '')
  );
  const [locatingMe, setLocatingMe] = useState(false);
  const [pinningLink, setPinningLink] = useState(false);
  const [pinNotice, setPinNotice] = useState('');

  const [tipAmount, setTipAmount] = useState(0); // Delivery partner tip
  const [isProcessing, setIsProcessing] = useState(false);
  const submittingRef = useRef(false);
  const [addressError, setAddressError] = useState('');

  useEffect(() => {
    const nextAddr =
      selectedLocation?.formattedAddress ||
      selectedLocation?.addressLine1 ||
      (selectedLocation?.area && selectedLocation.area !== 'Select Location' ? selectedLocation.area : '');
    if (nextAddr) setAddressLine(nextAddr);
    const nextUrl =
      selectedLocation?.mapsUrl ||
      (selectedLocation?.lat != null && selectedLocation?.lng != null
        ? `https://www.google.com/maps?q=${selectedLocation.lat},${selectedLocation.lng}`
        : '');
    if (nextUrl) setCheckoutMapsLink(nextUrl);
  }, [
    selectedLocation?.formattedAddress,
    selectedLocation?.addressLine1,
    selectedLocation?.area,
    selectedLocation?.lat,
    selectedLocation?.lng,
    selectedLocation?.mapsUrl
  ]);

  const grandTotalWithTip = finalTotal + tipAmount;
  const walletUsedAmount = useWallet && walletBalance > 0 ? Math.min(grandTotalWithTip, Number(walletBalance || 0)) : 0;
  const remainingPayable = Math.max(0, grandTotalWithTip - walletUsedAmount);

  if (items.length === 0) {
    navigate('/cart');
    return null;
  }

  const handleLocateMe = async () => {
    setLocatingMe(true);
    setAddressError('');
    setPinNotice('');
    try {
      const result = await detectCurrentLocation({ autoConfirm: true });
      if (!result?.success) {
        setAddressError(result?.error || 'Could not detect current GPS. Try pasting a Google Maps link below.');
        return;
      }
      const loc = result.location;
      const generatedUrl = `https://www.google.com/maps?q=${loc.lat},${loc.lng}`;
      const fullAddr = loc.formattedAddress || [loc.area || 'Current Location', loc.city].filter(Boolean).join(', ');
      setAddressLine(fullAddr);
      setCheckoutMapsLink(generatedUrl);
      if (result.lowAccuracy) {
        setPinNotice(`Browser Wi-Fi/IP accuracy is ±${result.accuracy}m. For exact pin (<10m), paste your Google Maps link below.`);
      } else {
        setPinNotice(`Location updated from GPS${result.accuracy != null ? ` (±${result.accuracy}m)` : ''}!`);
      }
    } catch (_) {
      setAddressError('Could not detect current GPS. Try pasting a Google Maps link below.');
    } finally {
      setLocatingMe(false);
    }
  };

  const handlePinCheckoutLink = async () => {
    const trimmed = checkoutMapsLink.trim();
    if (!trimmed) {
      setAddressError('Paste a Google Maps link first.');
      return;
    }
    setPinningLink(true);
    setAddressError('');
    setPinNotice('');
    try {
      let coords = extractCoordsFromMapsUrl(trimmed);
      let backendAddr = '';
      let backendArea = '';
      let backendCity = '';
      let backendPincode = '';

      if (!coords) {
        const res = await fetch('/api/auth/resolve-maps-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: trimmed })
        });
        const data = await res.json();
        if (data?.success && data.lat != null && data.lng != null) {
          coords = { lat: Number(data.lat), lng: Number(data.lng) };
          if (data.formattedAddress && !/^-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+$/.test(data.formattedAddress)) {
            backendAddr = String(data.formattedAddress).trim();
          }
          backendArea = data.area || '';
          backendCity = data.city || '';
          backendPincode = data.pincode || '';
        }
      }

      if (!coords) {
        setAddressError('Could not extract coordinates from this Google Maps link.');
        return;
      }

      let geo = {};
      try {
        const revRes = await fetch(`/api/platform/reverse-geocode?lat=${coords.lat}&lng=${coords.lng}`);
        const revData = await revRes.json();
        if (revData?.success) geo = revData;
      } catch (_) {}

      const resolvedArea = geo?.area || backendArea || 'Pinned Location';
      const resolvedCity = geo?.city || backendCity || '';
      const resolvedPincode = geo?.pincode || backendPincode || '';
      const fullAddr =
        (geo?.formattedAddress && !/^-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+$/.test(geo.formattedAddress) && geo.formattedAddress) ||
        backendAddr ||
        [resolvedArea, resolvedCity].filter(Boolean).join(', ');
      const resolvedUrl = `https://www.google.com/maps?q=${coords.lat},${coords.lng}`;

      const nextLoc = {
        id: `addr-pin-${Date.now()}`,
        type: 'Pinned Location',
        tag: 'Pinned',
        addressLine1: fullAddr,
        area: resolvedArea,
        city: resolvedCity,
        state: geo?.state || '',
        pincode: resolvedPincode,
        shortDisplay: resolvedArea,
        formattedAddress: fullAddr,
        lat: coords.lat,
        lng: coords.lng,
        mapsUrl: resolvedUrl
      };

      setAddressLine(fullAddr);
      setCheckoutMapsLink(resolvedUrl);
      switchLocation(nextLoc);
      setPinNotice('Delivery address updated from Maps link!');
    } catch (_) {
      setAddressError('Could not pin location from link. Please try again.');
    } finally {
      setPinningLink(false);
    }
  };

  const completeOrderSuccess = async (paymentDetails = null, forcedMethod = null) => {
    const cleanAddr = addressLine.trim();
    const activeAddress = {
      name: user?.name || selectedLocation?.name || 'Pet Parent',
      phone: user?.phone || selectedLocation?.phone || '',
      addressLine1: cleanAddr,
      area: selectedLocation?.area || '',
      city: selectedLocation?.city || '',
      pincode: selectedLocation?.pincode || '',
      lat: selectedLocation?.lat ?? undefined,
      lng: selectedLocation?.lng ?? undefined,
      mapsUrl: checkoutMapsLink.trim() || selectedLocation?.mapsUrl || '',
      shortDisplay: [cleanAddr, selectedLocation?.area, selectedLocation?.city].filter(Boolean).join(', ')
    };

    const resolvedMethod =
      forcedMethod ||
      (remainingPayable <= 0 && walletUsedAmount > 0
        ? 'Wallet Paid'
        : isCodEligible && selectedPayMode === 'COD'
          ? 'Cash on Delivery'
          : 'Online (Razorpay / UPI / Cards)');

    // Create new active order
    const newOrder = await placeOrder({
      deliveryAddress: activeAddress,
      deliverySpeed: 'Standard Delivery',
      paymentMethod: resolvedMethod,
      paymentStatus: resolvedMethod === 'Cash on Delivery' ? 'pending' : undefined,
      paymentDetails,
      customerEmail: user?.email || '',
      customerPhone: user?.phone || activeAddress.phone || '',
      items: items,
      itemsTotal: itemsTotal,
      couponDiscount: couponDiscount,
      deliveryFee: deliveryFee,
      platformFee: platformFee,
      gstRate: gstRate,
      gstAmount: gstAmount,
      tip: tipAmount,
      walletUsed: walletUsedAmount,
      finalTotal: grandTotalWithTip
    });

    // Fire celebratory confetti
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 }
    });

    clearCart();
    submittingRef.current = false;
    setIsProcessing(false);
    navigate(`/order-success/${newOrder.id || 'ORD-89421'}`);
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (submittingRef.current || isProcessing) return;
    setAddressError('');

    if (!addressLine.trim()) {
      setAddressError('Please pin your location or enter your house/flat and street address.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    submittingRef.current = true;
    setIsProcessing(true);

    // 1. WALLET FULL PAYMENT
    if (remainingPayable <= 0 && walletUsedAmount > 0) {
      completeOrderSuccess({ mode: 'wallet', status: 'paid' }, 'Wallet Paid');
      return;
    }

    // 1B. CASH ON DELIVERY (Retail Products Only)
    if (isCodEligible && selectedPayMode === 'COD') {
      try {
        await completeOrderSuccess({ mode: 'cod', status: 'pending' }, 'Cash on Delivery');
      } catch (codErr) {
        submittingRef.current = false;
        setIsProcessing(false);
        alert(codErr?.message || 'Could not place COD order. Please try again.');
      }
      return;
    }

    // 2. ONLINE PAYMENT VIA RAZORPAY
    try {
      const isLoaded = await loadRazorpayScript();
      if (!isLoaded || !window.Razorpay) {
        submittingRef.current = false;
        setIsProcessing(false);
        alert('Razorpay Checkout could not load. Please check your internet connection and retry.');
        return;
      }

      const razorpayRes = await api.createRazorpayOrder(remainingPayable, `rcpt_${Date.now()}`);
      const key = razorpayRes?.keyId || razorpayRes?.key || import.meta.env.VITE_RAZORPAY_KEY_ID;
      if (!razorpayRes?.success || !razorpayRes?.order || !key) {
        submittingRef.current = false;
        setIsProcessing(false);
        alert(razorpayRes?.message || 'Unable to initiate Razorpay payment. Please try again.');
        return;
      }

      const options = {
        key,
        amount: razorpayRes.order.amount,
        currency: 'INR',
        name: 'PAWS NEAR Pet Care',
        description: `Payment for ${items.length} item(s)`,
        order_id: razorpayRes.order.id,
        handler: async function (response) {
          try {
            const verifyRes = await api.verifyRazorpayPayment({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature
            });
            if (!verifyRes?.success) {
              submittingRef.current = false;
              setIsProcessing(false);
              alert(verifyRes?.message || 'Payment verification failed. Contact support@pawsnear.com if deducted.');
              return;
            }
            completeOrderSuccess(response);
          } catch (verifyErr) {
            submittingRef.current = false;
            setIsProcessing(false);
            alert(verifyErr?.message || 'Payment verification failed.');
          }
        },
        prefill: {
          name: user?.name || selectedLocation?.name || 'Pet Parent',
          email: user?.email || '',
          contact: user?.phone || selectedLocation?.phone || ''
        },
        theme: {
          color: '#F59E0B'
        },
        modal: {
          ondismiss: function () {
            submittingRef.current = false;
            setIsProcessing(false);
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', function (resp) {
        console.warn('Payment failed', resp.error);
        submittingRef.current = false;
        setIsProcessing(false);
        alert(resp.error?.description || 'Payment was not completed. Please try again.');
      });
      rzp.open();
      return;
    } catch (err) {
      console.warn('Razorpay SDK flow notice:', err);
      submittingRef.current = false;
      setIsProcessing(false);
      alert(err?.message || 'Could not launch Razorpay payment. Please try again.');
      return;
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-20 md:pb-12">
      
      {/* Header & Back */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/cart')}
          className="p-2 bg-white rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors"
        >
          <ArrowLeft className="w-5 h-5 text-slate-700" />
        </button>
        <div>
          <h1 className="font-heading font-black text-2xl sm:text-3xl text-slate-900">Checkout & Payment</h1>
          <p className="text-xs text-slate-500">Secure 256-bit encrypted transaction</p>
        </div>
      </div>

      {/* Address Error Alert */}
      {addressError && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center gap-3 text-rose-700 text-xs font-bold">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <span>{addressError}</span>
        </div>
      )}

      {pinNotice && !addressError && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 flex items-center gap-2 text-emerald-700 text-xs font-bold">
          <Check className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{pinNotice}</span>
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        
        {/* Left Column: Delivery Address & Payment Selection */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* 1. Delivery Address Card (Synced with User App) */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="font-heading font-extrabold text-sm text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <MapPin className="w-4 h-4 text-amber-500" />
                Delivery Address
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleLocateMe}
                  disabled={locatingMe}
                  className="text-xs font-extrabold text-slate-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 px-3 py-1.5 rounded-xl flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                >
                  {locatingMe ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Navigation className="w-3.5 h-3.5" />
                  )}
                  <span>Locate Me</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsLocationModalOpen(true)}
                  className="text-xs font-extrabold text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Pin</span>
                </button>
              </div>
            </div>

            <p className="text-xs font-bold text-slate-600">
              {[selectedLocation?.area, selectedLocation?.city].filter(Boolean).join(', ') || 'Select Location'}
              {selectedLocation?.pincode ? ` (${selectedLocation.pincode})` : ''}
            </p>

            <textarea
              rows={2}
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              placeholder="Flat, House No, Street name"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-amber-500 focus:bg-white transition-colors resize-none"
            />

            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus-within:border-amber-500 focus-within:bg-white transition-colors">
                <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={checkoutMapsLink}
                  onChange={(e) => setCheckoutMapsLink(e.target.value)}
                  placeholder="Paste Google Maps link or tap Locate Me"
                  className="w-full bg-transparent text-xs font-medium text-slate-900 outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handlePinCheckoutLink}
                disabled={pinningLink}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-extrabold rounded-xl shrink-0 transition-colors flex items-center gap-1.5"
              >
                {pinningLink ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>Pin Link</span>
              </button>
            </div>

            <p className="text-[11px] text-slate-400">
              Delivering to: {selectedLocation?.area || 'Current Location'}
              {selectedLocation?.lat != null && selectedLocation?.lng != null
                ? ` (${Number(selectedLocation.lat).toFixed(4)}, ${Number(selectedLocation.lng).toFixed(4)})`
                : ''}
            </p>
          </div>

          {/* 2. Payment Method: Wallet + Online (Razorpay pre-selected) */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
            <h3 className="font-heading font-extrabold text-sm text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-amber-500" />
              Payment Method
            </h3>

            <div className="space-y-3">
              {Number(walletBalance || 0) > 0 && (
                <label className={`p-4 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${useWallet ? 'border-emerald-500 bg-emerald-50/70' : 'border-emerald-200 bg-emerald-50/30'}`}>
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={useWallet}
                      onChange={(e) => setUseWallet(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Use Paws Near Wallet (Available: ₹{Number(walletBalance || 0).toLocaleString('en-IN')})
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {useWallet ? `Deducting ₹${walletUsedAmount} from Wallet • Remaining ₹${remainingPayable}` : 'Tick to deduct from your wallet balance'}
                      </p>
                    </div>
                  </div>
                </label>
              )}

              {/* Online Payment via Razorpay */}
              <button
                type="button"
                onClick={() => setSelectedPayMode('ONLINE')}
                className={`w-full text-left p-4 rounded-2xl border shadow-xs flex items-start justify-between transition-all ${
                  !isCodEligible || selectedPayMode === 'ONLINE'
                    ? 'border-amber-500 bg-amber-50/50'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    !isCodEligible || selectedPayMode === 'ONLINE' ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">UPI, Cards & NetBanking (Razorpay)</span>
                      <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                        Instant • Secure
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Instant 100% secure online payment via Google Pay, PhonePe, Paytm, Cards & NetBanking
                    </p>
                  </div>
                </div>
                <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                  !isCodEligible || selectedPayMode === 'ONLINE' ? 'bg-amber-500 text-white' : 'border-2 border-slate-300'
                }`}>
                  {(!isCodEligible || selectedPayMode === 'ONLINE') && <Check className="w-3.5 h-3.5" />}
                </div>
              </button>

              {/* Cash on Delivery (Retail Products Only) */}
              {isCodEligible && (
                <button
                  type="button"
                  onClick={() => setSelectedPayMode('COD')}
                  className={`w-full text-left p-4 rounded-2xl border shadow-xs flex items-start justify-between transition-all ${
                    selectedPayMode === 'COD'
                      ? 'border-emerald-500 bg-emerald-50/50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      selectedPayMode === 'COD' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}>
                      <span className="text-lg">💵</span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900">Cash on Delivery (COD)</span>
                        <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                          Products Only
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Pay cash directly to the Delivery Captain when your order arrives
                      </p>
                    </div>
                  </div>
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                    selectedPayMode === 'COD' ? 'bg-emerald-600 text-white' : 'border-2 border-slate-300'
                  }`}>
                    {selectedPayMode === 'COD' && <Check className="w-3.5 h-3.5" />}
                  </div>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Order Summary & Place Order CTA */}
        <div className="lg:col-span-5 space-y-4 sticky top-28">
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
            <h4 className="font-heading font-extrabold text-sm text-slate-800 uppercase tracking-wider pb-3 border-b border-slate-100">
              Order Review ({items.length} items)
            </h4>

            {/* Quick item list */}
            <div className="space-y-3 max-h-48 overflow-y-auto pr-1">
              {items.map((it) => (
                <div key={`${it.id}-${it.selectedSize}`} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 truncate">
                    <img src={it.image} alt="" className="w-8 h-8 rounded-lg object-contain bg-slate-50" />
                    <span className="truncate max-w-[170px] font-medium text-slate-800">
                      {it.name} (x{it.quantity})
                    </span>
                  </div>
                  <span className="font-bold text-slate-900">₹{it.price * it.quantity}</span>
                </div>
              ))}
            </div>

            {/* Delivery Partner Tip Section */}
            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center gap-1.5 mb-1.5">
                <span className="text-red-500">❤️</span>
                <span className="text-xs font-bold text-slate-800">Tip Your Delivery Partner</span>
              </div>
              <p className="text-[11px] text-slate-400 mb-2">100% of your tip goes directly to your rider for fast 15-min delivery.</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTipAmount(0)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all border shrink-0 ${
                    tipAmount === 0
                      ? 'bg-red-50 border-red-400 text-red-600 shadow-xs'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  No Tip
                </button>
                <div className="flex-1 flex items-center bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 focus-within:border-red-400">
                  <span className="text-xs font-black text-slate-700 mr-1.5">₹</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="Enter tip amount"
                    value={tipAmount > 0 ? tipAmount : ''}
                    onChange={(e) => {
                      const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                      setTipAmount(val);
                    }}
                    className="w-full bg-transparent text-xs font-bold text-slate-900 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Pricing Breakdown */}
            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Items Subtotal (MRP)</span>
                <span>₹{mrpTotal}</span>
              </div>
              {mrpTotal > itemsTotal && (
                <div className="flex justify-between text-emerald-600 font-bold">
                  <span>Discount on MRP</span>
                  <span>- ₹{mrpTotal - itemsTotal}</span>
                </div>
              )}
              {couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-600 font-bold">
                  <span>Coupon Discount</span>
                  <span>- ₹{couponDiscount}</span>
                </div>
              )}
              {vendorBillingBreakdown.length > 1 ? (
                vendorBillingBreakdown.map((vb) => (
                  <React.Fragment key={vb.vendorKey}>
                    {vb.gstAmount > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>{vb.storeName} GST ({vb.gstRate}%)</span>
                        <span>₹{vb.gstAmount}</span>
                      </div>
                    )}
                    {vb.deliveryFee > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>{vb.storeName} Delivery</span>
                        <span>₹{vb.deliveryFee}</span>
                      </div>
                    )}
                  </React.Fragment>
                ))
              ) : (
                <>
                  {gstAmount > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>GST ({gstRate}% on Products)</span>
                      <span>₹{gstAmount}</span>
                    </div>
                  )}
                  {deliveryFee > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Delivery Amount</span>
                      <span>₹{deliveryFee}</span>
                    </div>
                  )}
                </>
              )}
              {tipAmount > 0 && (
                <div className="flex justify-between text-red-600 font-bold">
                  <span>Rider Tip ❤️</span>
                  <span>+ ₹{tipAmount}</span>
                </div>
              )}
              {walletUsedAmount > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Wallet Applied</span>
                  <span>- ₹{walletUsedAmount}</span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline">
                <span className="font-extrabold text-slate-900 text-sm">{walletUsedAmount > 0 ? 'Remaining To Pay' : 'To Pay'}</span>
                <span className="text-2xl font-black text-slate-900">₹{remainingPayable}</span>
              </div>
            </div>

            {/* Place Order CTA */}
            <button
              type="submit"
              disabled={isProcessing}
              className="w-full py-4 bg-amber-500 hover:bg-amber-600 active:scale-98 disabled:opacity-50 text-white font-extrabold text-base rounded-2xl shadow-lg hover:shadow-amber-500/25 transition-all flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>
                {isProcessing 
                  ? (isCodEligible && selectedPayMode === 'COD' ? 'Placing COD Order...' : 'Connecting to Payment...')
                  : remainingPayable <= 0 && walletUsedAmount > 0
                    ? `Pay ₹${walletUsedAmount} via Wallet`
                    : isCodEligible && selectedPayMode === 'COD'
                      ? `Place COD Order (₹${remainingPayable})`
                      : `Pay Online (₹${remainingPayable})`
                }
              </span>
            </button>

            <div className="flex items-center justify-center gap-2 text-[11px] text-slate-400 text-center">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>100% Safe Payments • Instant Live Tracking</span>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
