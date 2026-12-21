import React from 'react';
import { Star, MapPin, Sparkles, ChevronRight, Home, Building, Calendar, ArrowRight } from 'lucide-react';

export default function SalonCard({ salon, onBook }) {
  const service = salon.services?.[0];
  const serviceVars = Array.isArray(service?.variants)
    ? service.variants.filter((v) => v && v.label && Number(v.price) > 0)
    : [];
  const minPrice = serviceVars.length > 0
    ? Math.min(...serviceVars.map((v) => Number(v.price)))
    : Math.min(...(salon.services || []).map(s => s.price));
  const isUnavailable = Boolean(
    salon.isPaused ||
    service?.isPaused ||
    salon.isAcceptingBookings === false ||
    service?.isAcceptingBookings === false
  );

  return (
    <div
      onClick={() => {
        if (!isUnavailable) onBook(salon);
      }}
      className={`bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 group ${
        isUnavailable
          ? 'border-rose-200 bg-rose-50/20 cursor-not-allowed'
          : 'border-slate-200/90 hover:border-[#E5A015] hover:shadow-md cursor-pointer'
      }`}
    >
      <div className="flex items-center gap-3.5 sm:gap-4 flex-1 min-w-0">
        {/* Salon / Clinic Photo Thumbnail */}
        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl relative overflow-hidden bg-slate-50 shrink-0 border border-slate-100 flex items-center justify-center p-1">
          <img
            src={salon.image}
            alt={salon.name}
            className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
          />
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-heading font-black text-slate-900 text-sm sm:text-base group-hover:text-amber-600 transition-colors truncate">
              {service?.name || salon.name}
            </h3>
            {salon.type === 'clinic' && (
              <span className="bg-amber-50 text-amber-900 text-[10px] font-black px-2 py-0.5 rounded-full border border-amber-200/70">
                🩺 Vet Clinic
              </span>
            )}
            {salon.type === 'boarding' && (
              <span className="bg-amber-50 text-amber-900 text-[10px] font-black px-2 py-0.5 rounded-full border border-amber-200/70">
                🏠 Pet Boarding
              </span>
            )}
            {salon.type === 'grooming' && (
              <span className="bg-amber-50 text-amber-900 text-[10px] font-black px-2 py-0.5 rounded-full border border-amber-200/70">
                ✂️ Pet Grooming
              </span>
            )}
          </div>

          <p className="text-xs text-slate-500 line-clamp-1">
            {salon.name}{salon.tagline ? ` • ${salon.tagline}` : ''}
          </p>

          {/* Rating and Distance */}
          <div className="flex items-center gap-3 text-xs text-slate-600 pt-0.5">
            <div className="flex items-center gap-1 font-extrabold text-slate-900 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200/60">
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
              <span>{salon.rating}</span>
              <span className="text-slate-400 font-normal text-[11px]">({salon.reviewsCount})</span>
            </div>
            <span className="text-slate-300">•</span>
            <span className="text-[11px] text-slate-500 flex items-center gap-0.5">
              <MapPin className="w-3 h-3 text-slate-400" />
              <span>{salon.distance}</span>
            </span>
          </div>

          {/* Channel badges: At-Home Doorstep vs In-Clinic */}
          <div className="flex items-center gap-1.5 pt-1 flex-wrap">
            {salon.homeServiceEnabled && (
              <span className="bg-amber-100/80 text-amber-900 text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 border border-amber-200">
                <Home className="w-2.5 h-2.5 text-amber-700" />
                <span>🏡 Doorstep Home Visit (+₹{salon.homeVisitingFee ?? 0})</span>
              </span>
            )}
            {salon.clinicVisitEnabled && (
              <span className="bg-amber-50 text-amber-900 text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 border border-amber-200">
                <Building className="w-2.5 h-2.5 text-amber-700" />
                <span>🏥 In-Clinic Appointment</span>
              </span>
            )}
            {serviceVars.map((v, i) => (
              <span key={i} className="bg-amber-50 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded-full border border-amber-200">
                {v.label}: ₹{v.price}
              </span>
            ))}
          </div>
          {isUnavailable && (
            <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-extrabold text-rose-700">
              <span>Appointments are currently not available</span>
            </div>
          )}
        </div>
      </div>

      {/* Pricing & CTA Button */}
      <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 gap-2 shrink-0">
        <div className="text-left sm:text-right">
          <span className="text-[10px] text-slate-400 font-medium block">Starting from</span>
          <div className="flex items-baseline gap-1.5 sm:justify-end">
            <span className="font-heading font-black text-slate-900 text-base sm:text-lg">₹{minPrice}</span>
            {Number(service?.originalPrice) > minPrice && (
              <>
                <span className="text-[11px] text-slate-400 line-through">₹{service.originalPrice}</span>
                <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                  {Math.round(((Number(service.originalPrice) - minPrice) / Number(service.originalPrice)) * 100)}% OFF
                </span>
              </>
            )}
          </div>
        </div>

        <button
          disabled={isUnavailable}
          onClick={(e) => {
            e.stopPropagation();
            if (!isUnavailable) onBook(salon);
          }}
          className={`px-4 py-2 font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1 ${
            isUnavailable
              ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
              : 'bg-[#E5A015] hover:bg-[#D49010] text-slate-950 active:scale-95'
          }`}
        >
          <Calendar className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>{isUnavailable ? 'Unavailable' : 'Book Now'}</span>
        </button>
      </div>
    </div>
  );
}

