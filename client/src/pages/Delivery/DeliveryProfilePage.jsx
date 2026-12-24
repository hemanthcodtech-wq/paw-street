import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Phone,
  Mail,
  Wallet,
  User,
  Store,
  Bike,
  LogOut,
  ChevronRight,
  Camera
} from 'lucide-react';
import { useDelivery } from '../../context/DeliveryContext';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export default function DeliveryProfilePage() {
  const { rider, setRider } = useDelivery();
  const navigate = useNavigate();
  const [tipBalance, setTipBalance] = useState(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const handleAvatarUpload = (e) => {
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
      setUploadingAvatar(true);
      try {
        const tok = localStorage.getItem('paw_rider_token') || localStorage.getItem('paw_token');
        const res = await fetch(`${API_BASE_URL}/auth/profile`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(tok ? { Authorization: `Bearer ${tok}` } : {})
          },
          body: JSON.stringify({ avatar: dataUri })
        });
        const data = await res.json().catch(() => null);
        const savedAvatar = data?.user?.avatar || dataUri;
        setRider((prev) => ({ ...prev, avatar: savedAvatar }));
        try {
          const cachedUser = JSON.parse(localStorage.getItem('paw_user') || '{}');
          localStorage.setItem('paw_user', JSON.stringify({ ...cachedUser, avatar: savedAvatar }));
        } catch (_) {}
      } catch (_) {
        alert('Could not upload profile photo. Please try again.');
      } finally {
        setUploadingAvatar(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const fetchTipWallet = useCallback(async () => {
    const tok = localStorage.getItem('paw_rider_token') || localStorage.getItem('paw_token');
    if (!tok) return;
    try {
      const res = await fetch(`${API_BASE_URL}/wallets/delivery`, {
        headers: { Authorization: `Bearer ${tok}` }
      });
      const data = await res.json().catch(() => null);
      if (data?.success) {
        setTipBalance(Number(data.availableBalance || 0));
      }
    } catch (_) {}
  }, []);

  useEffect(() => {
    fetchTipWallet();
  }, [fetchTipWallet]);

  const handleSignOut = () => {
    localStorage.removeItem('paw_rider_token');
    localStorage.removeItem('paw_delivery_token');
    localStorage.removeItem('paw_delivery_rider');
    localStorage.removeItem('paw_token');
    navigate('/delivery/login', { replace: true });
    window.location.reload();
  };

  return (
    <div className="max-w-xl mx-auto space-y-4 pb-20 lg:pb-8">
      {/* Header Band matching Partner App DeliveryProfileScreen */}
      <div className="bg-gradient-to-r from-[#FFCC33] via-[#FFD84D] to-[#FFE066] rounded-3xl px-5 py-4 shadow-xs">
        <h1 className="font-heading font-black text-xl text-slate-950">Captain Profile</h1>
        <p className="text-xs font-semibold text-slate-800 mt-0.5">
          Account details, store &amp; tip wallet
        </p>
      </div>

      {/* Profile Header Card */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs flex items-center gap-4">
        <div className="relative shrink-0">
          {rider?.avatar && !String(rider.avatar).includes('promo_puppy') ? (
            <img
              src={rider.avatar}
              alt={rider?.name || 'Captain'}
              className="w-16 h-16 rounded-full object-cover border-2 border-amber-400"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-slate-900 text-white flex items-center justify-center font-black text-2xl">
              <User className="w-7 h-7" />
            </div>
          )}
          <label
            className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-amber-500 hover:bg-amber-600 text-white border-2 border-white shadow flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            title="Upload profile photo"
          >
            <Camera className="w-3.5 h-3.5" />
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={uploadingAvatar}
              onChange={handleAvatarUpload}
            />
          </label>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading font-black text-lg text-slate-900 truncate">
            {rider?.name || 'Delivery Captain'}
          </h2>
          <p className="text-xs font-bold text-amber-700">Delivery Captain</p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {uploadingAvatar ? 'Uploading photo...' : 'Tap camera icon to upload profile photo'}
          </p>
        </div>
      </div>

      {/* Account Details Card (Vendor-Added Captain Details Only) */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-1">
        <h3 className="text-sm font-black text-slate-900 pb-2">Account Details</h3>

        {rider?.storeName && (
          <div className="flex items-center gap-3 py-3 border-b border-slate-100">
            <Store className="w-4 h-4 text-amber-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-400">Assigned Vendor Store</p>
              <p className="text-sm font-black text-amber-700 truncate">{rider.storeName}</p>
            </div>
          </div>
        )}

        <div className="flex items-center gap-3 py-3 border-b border-slate-100">
          <User className="w-4 h-4 text-slate-600 shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-400">Full Name</p>
            <p className="text-sm font-bold text-slate-900 truncate">{rider?.name || '-'}</p>
          </div>
        </div>

        {rider?.phone && (
          <div className="flex items-center gap-3 py-3 border-b border-slate-100">
            <Phone className="w-4 h-4 text-slate-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-400">Mobile Number</p>
              <p className="text-sm font-bold text-slate-900 truncate">{rider.phone}</p>
            </div>
          </div>
        )}

        {rider?.email && (
          <div className="flex items-center gap-3 py-3 border-b border-slate-100">
            <Mail className="w-4 h-4 text-slate-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-400">Email Address</p>
              <p className="text-sm font-bold text-slate-900 truncate">{rider.email}</p>
            </div>
          </div>
        )}

        {rider?.vehicleNumber && (
          <div className="flex items-center gap-3 py-3">
            <Bike className="w-4 h-4 text-slate-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-400">Vehicle Number</p>
              <p className="text-sm font-bold text-slate-900 truncate">{rider.vehicleNumber}</p>
            </div>
          </div>
        )}
      </div>

      {/* My Tip Wallet & Payouts Entry */}
      <button
        type="button"
        onClick={() => navigate('/delivery/cod')}
        className="w-full text-left bg-amber-50 hover:bg-amber-100/80 border border-amber-300 rounded-3xl p-4 shadow-xs flex items-center gap-3.5 transition-colors active:scale-[0.99]"
      >
        <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0">
          <Wallet className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-black text-slate-900">My Tip Wallet &amp; Payouts</p>
          <p className="text-xs font-semibold text-amber-900/80 truncate mt-0.5">
            {tipBalance !== null
              ? `Available Tip Balance: ₹${tipBalance.toLocaleString('en-IN')} • Tap to withdraw`
              : 'View tip credits by Order ID, withdraw & check proof'}
          </p>
        </div>
        <ChevronRight className="w-5 h-5 text-amber-700 shrink-0" />
      </button>

      {/* Sign Out Button */}
      <button
        type="button"
        onClick={handleSignOut}
        className="w-full py-3.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition-colors active:scale-[0.99]"
      >
        <LogOut className="w-4 h-4" />
        <span>Sign Out</span>
      </button>
    </div>
  );
}
