import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User,
  Phone,
  Mail,
  Power,
  Banknote,
  Package,
  CheckCircle2,
  Navigation,
  FileText,
  ShieldCheck,
  LogOut,
  ChevronRight,
  Bike
} from 'lucide-react';
import { useDelivery } from '../../context/DeliveryContext';

export default function DeliveryProfilePage() {
  const { rider, assignments = [], toggleOnlineStatus } = useDelivery();
  const navigate = useNavigate();

  const deliveredCount = assignments.filter((a) => {
    const st = String(a?.dbStatus || a?.status || '').toLowerCase();
    return st === 'delivered' || st === 'completed';
  }).length;
  const activeCount = assignments.filter((a) => {
    const st = String(a?.dbStatus || a?.status || '').toLowerCase();
    return st !== 'delivered' && st !== 'completed' && st !== 'cancelled';
  }).length;

  const handleSignOut = () => {
    localStorage.removeItem('paw_rider_token');
    localStorage.removeItem('paw_delivery_token');
    localStorage.removeItem('paw_delivery_rider');
    localStorage.removeItem('paw_token');
    navigate('/delivery/login', { replace: true });
    window.location.reload();
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4 pb-20 lg:pb-8">
      {/* Captain Profile Hero Card */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-slate-900 to-slate-700 text-amber-400 flex items-center justify-center font-black text-2xl shadow-sm shrink-0">
            {(rider?.name || 'C').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-heading font-black text-lg sm:text-xl text-slate-900 truncate">
                {rider?.name || 'Delivery Captain'}
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black uppercase">
                <Bike className="w-3 h-3" /> Captain
              </span>
            </div>
            {rider?.phone && (
              <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                <Phone className="w-3 h-3" /> {rider.phone}
              </p>
            )}
            {rider?.email && (
              <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5 truncate">
                <Mail className="w-3 h-3" /> {rider.email}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={toggleOnlineStatus}
          className={`px-4 py-2 rounded-full text-xs font-black flex items-center gap-1.5 border transition-all active:scale-95 ${
            rider?.onlineStatus
              ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
              : 'bg-rose-50 text-rose-700 border-rose-300'
          }`}
        >
          <Power className="w-3.5 h-3.5" />
          <span>{rider?.onlineStatus ? 'On Duty' : 'Off Duty'}</span>
        </button>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 text-center">
          <div className="text-lg sm:text-xl font-black text-slate-900">{activeCount}</div>
          <div className="text-[10.5px] font-bold text-slate-500 mt-0.5">Active</div>
        </div>
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 text-center">
          <div className="text-lg sm:text-xl font-black text-emerald-700">{deliveredCount}</div>
          <div className="text-[10.5px] font-bold text-slate-500 mt-0.5">Delivered</div>
        </div>
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 text-center">
          <div className="text-lg sm:text-xl font-black text-amber-700">₹{rider?.cashInHand || 0}</div>
          <div className="text-[10.5px] font-bold text-slate-500 mt-0.5">Cash in Hand</div>
        </div>
      </div>

      {/* Menu Links matching Partner App DeliveryProfileScreen */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden divide-y divide-slate-100">
        <Link to="/delivery/dashboard" className="px-4 py-3.5 flex items-center justify-between hover:bg-slate-50">
          <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
            <Package className="w-4 h-4 text-amber-600" />
            <span>Assigned Deliveries</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
        <Link to="/delivery/history" className="px-4 py-3.5 flex items-center justify-between hover:bg-slate-50">
          <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Delivered Orders</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
        <Link to="/delivery/navigation" className="px-4 py-3.5 flex items-center justify-between hover:bg-slate-50">
          <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
            <Navigation className="w-4 h-4 text-blue-600" />
            <span>Live GPS Navigation</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
        <Link to="/delivery/cod" className="px-4 py-3.5 flex items-center justify-between hover:bg-slate-50">
          <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
            <Banknote className="w-4 h-4 text-amber-700" />
            <span>Wallet &amp; COD Settlements</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
        <Link to="/terms" className="px-4 py-3.5 flex items-center justify-between hover:bg-slate-50">
          <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
            <FileText className="w-4 h-4 text-slate-600" />
            <span>Terms &amp; Conditions</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
        <Link to="/privacy" className="px-4 py-3.5 flex items-center justify-between hover:bg-slate-50">
          <div className="flex items-center gap-3 text-xs font-bold text-slate-800">
            <ShieldCheck className="w-4 h-4 text-slate-600" />
            <span>Privacy Policy</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-rose-50 transition-colors"
        >
          <div className="flex items-center gap-3 text-xs font-bold text-rose-600">
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </div>
          <ChevronRight className="w-4 h-4 text-rose-400" />
        </button>
      </div>
    </div>
  );
}
