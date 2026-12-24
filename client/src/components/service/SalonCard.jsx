import React from 'react';
import { Star, MapPin, CheckCircle2 } from 'lucide-react';

export default function SalonCard({ salon, onBook }) {
  const service = salon.services?.[0];
  const serviceVars = Array.isArray(service?.variants)
    ? service.variants.filter((v) => v && v.label && Number(v.price) > 0)
    : [];
  const isBoarding = salon.type === 'boarding';
  const isVet = salon.type === 'clinic';

  const boardingPricing = service?.boardingConfig?.pricing;
  const acDay = Number(boardingPricing?.ac?.day || 0);
  const nonAcDay = Number(boardingPricing?.nonAc?.day || 0);
  const acHour = Number(boardingPricing?.ac?.hour || 0);
  const nonAcHour = Number(boardingPricing?.nonAc?.hour || 0);
  const bCap = service?.boardingConfig?.capacity;
  const bOcc = service?.boardingConfig?.occupied;
  const hasCap = bCap && (Number(bCap.nonAc) > 0 || Number(bCap.ac) > 0);
  const totalSlots = hasCap
    ? Math.max(0, Math.floor(Number(bCap.nonAc) || 0)) + Math.max(0, Math.floor(Number(bCap.ac) || 0))
    : (Array.isArray(service?.boardingConfig?.slots) ? service.boardingConfig.slots.length : 0);
  const occupiedSlots = hasCap
    ? Math.max(0, Math.floor(Number(bOcc?.nonAc) || 0)) + Math.max(0, Math.floor(Number(bOcc?.ac) || 0))
    : (Array.isArray(service?.boardingConfig?.slots) ? service.boardingConfig.slots.filter((s) => s.isOccupied).length : 0);
  const freeSlots = Math.max(0, totalSlots - occupiedSlots);

  const minPrice =
    isBoarding && boardingPricing
      ? Number(nonAcDay || acDay || service?.price || 0)
      : serviceVars.length > 0
        ? Math.min(...serviceVars.map((v) => Number(v.price)))
        : Math.min(...(salon.services || []).map((s) => s.price));

  const isUnavailable = Boolean(
    salon.isPaused ||
    service?.isPaused ||
    salon.isAcceptingBookings === false ||
    service?.isAcceptingBookings === false
  );

  const ctaLabel = isUnavailable
    ? 'Not Available'
    : isBoarding
      ? 'Check Slots & Book →'
      : isVet
        ? 'Book Appointment →'
        : 'View & Book →';

  const priceLabel = isBoarding
    ? 'Starting per day'
    : isVet
      ? 'Slot / Consultation Fee'
      : serviceVars.length > 0
        ? 'Starting from'
        : 'Package Price';

  const slotsCount = Array.isArray(service?.availableSlots) ? service.availableSlots.length : 0;

  return (
    <div
      onClick={() => {
        if (!isUnavailable) onBook(salon);
      }}
      className={`bg-white rounded-2xl p-4 border transition-all duration-200 flex flex-col justify-between gap-3 ${
        isUnavailable
          ? 'border-rose-200 bg-rose-50/20 cursor-not-allowed'
          : 'border-slate-200/90 hover:border-[#E5A015] hover:shadow-md cursor-pointer'
      }`}
    >
      {/* Top Row matching User App ServiceCategoryScreen */}
      <div className="flex items-start gap-3">
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl relative overflow-hidden bg-slate-50 shrink-0 border border-slate-100 flex items-center justify-center">
          <img
            src={salon.image}
            alt={salon.name}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-extrabold text-amber-700 truncate">{salon.name}</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          </div>
          <h3 className="font-heading font-black text-slate-900 text-sm sm:text-base leading-snug line-clamp-2 mt-0.5">
            {service?.name || salon.name}
          </h3>
          <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-1">
            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
            <span className="truncate">{salon.address}</span>
            {salon.distance && <span className="text-slate-700 font-bold shrink-0">• {salon.distance}</span>}
          </div>
        </div>

        <div className="flex items-center gap-1 font-extrabold text-slate-900 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200/60 text-xs shrink-0">
          <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
          <span>{salon.rating}</span>
        </div>
      </div>

      {/* Category-specific Meta Chips matching User App */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {isBoarding ? (
          <>
            {nonAcDay > 0 && (
              <span className="bg-slate-100 text-slate-700 text-[10px] font-bold px-2.5 py-1 rounded-full border border-slate-200">
                Non-AC ₹{nonAcDay}/day
              </span>
            )}
            {acDay > 0 && (
              <span className="bg-amber-50 text-amber-800 text-[10px] font-bold px-2.5 py-1 rounded-full border border-amber-200">
                AC ₹{acDay}/day
              </span>
            )}
            {nonAcDay === 0 && acDay === 0 && (nonAcHour > 0 || acHour > 0) && (
              <span className="bg-slate-100 text-slate-700 text-[10px] font-bold px-2.5 py-1 rounded-full border border-slate-200">
                From ₹{nonAcHour || acHour}/hr
              </span>
            )}
            {totalSlots > 0 && (
              <span
                className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                  freeSlots > 0
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                {freeSlots > 0 ? `${freeSlots} slots free` : 'Booking Filled'}
              </span>
            )}
          </>
        ) : isVet ? (
          <>
            <span className="bg-amber-50 text-amber-800 text-[10px] font-bold px-2.5 py-1 rounded-full border border-amber-200">
              {slotsCount > 0 ? `${slotsCount} Appointment Slots` : 'Appointment Booking'}
            </span>
            <span className="bg-slate-100 text-slate-700 text-[10px] font-bold px-2.5 py-1 rounded-full border border-slate-200">
              In-Clinic
            </span>
          </>
        ) : (
          <>
            <span className="bg-amber-50 text-amber-800 text-[10px] font-bold px-2.5 py-1 rounded-full border border-amber-200">
              {salon.homeServiceEnabled && salon.clinicVisitEnabled
                ? 'At-Home & Salon'
                : salon.homeServiceEnabled
                  ? 'At-Home Doorstep'
                  : 'Grooming Store'}
            </span>
            <span className="bg-slate-100 text-slate-700 text-[10px] font-bold px-2.5 py-1 rounded-full border border-slate-200">
              {service?.petType || 'Dogs & Cats'}
            </span>
            {serviceVars.map((v, i) => (
              <span key={i} className="bg-amber-50 text-amber-900 text-[10px] font-bold px-2.5 py-1 rounded-full border border-amber-200">
                {v.label}: ₹{v.price}
              </span>
            ))}
          </>
        )}
      </div>

      {salon.tagline && (
        <p className="text-xs text-slate-500 line-clamp-2">{salon.tagline}</p>
      )}

      {isUnavailable && (
        <div className="px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-extrabold text-rose-700">
          Appointments are currently not available
        </div>
      )}

      {/* Footer matching User App */}
      <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 gap-2">
        <div>
          <span className="text-[10px] text-slate-400 font-semibold block">{priceLabel}</span>
          <div className="flex items-baseline gap-1.5">
            <span className={`font-heading font-black text-base sm:text-lg ${isUnavailable ? 'text-slate-400' : 'text-[#023047]'}`}>
              ₹{minPrice}
            </span>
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
          className={`px-4 py-2 font-black text-xs rounded-xl shadow-xs transition-all ${
            isUnavailable
              ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
              : 'bg-[#023047] hover:bg-[#034060] text-white active:scale-95'
          }`}
        >
          {ctaLabel}
        </button>
      </div>
    </div>
  );
}

