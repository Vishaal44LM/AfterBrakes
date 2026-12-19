import { useEffect, useState } from 'react';
import { MessageSquare, Navigation, Phone, Trash2 } from 'lucide-react';
import {
  canCancelPoolingBooking,
  isPoolingRideExpired,
  isWithinPoolingPayWindow,
  type PoolingBooking,
} from '../../services/poolingService';
import { formatCompactPlace, getGmapsLocationUrl } from '../../utils/maps';
import poolCarImg from '../../assets/pool-car.jpg?inline';
import poolBikeImg from '../../assets/pool-bike.jpg?inline';
import poolScootyImg from '../../assets/pool-scooty.jpg?inline';

interface PoolingBookingCardProps {
  variant: 'host' | 'passenger';
  booking: PoolingBooking;
  onChat: () => void;
  onPay?: () => void;
  onCancel?: () => void;
}

function formatShortDate(isoDate?: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  });
}

function sanitizeTelPhone(raw?: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const normalized = clean.replace(/[^\d+]/g, '');
  return normalized.replace(/\D/g, '').length >= 7 ? normalized : '';
}

export default function PoolingBookingCard({
  variant,
  booking,
  onChat,
  onPay,
  onCancel,
}: PoolingBookingCardProps) {
  const [phoneHint, setPhoneHint] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const isCancelled = booking.status === 'CANCELLED';
  const isExpired = isPoolingRideExpired(booking.date, booking.time);
  const showCancelButton =
    variant === 'passenger' &&
    Boolean(onCancel) &&
    canCancelPoolingBooking(booking, nowMs);
  const showPayButton =
    variant === 'passenger' &&
    booking.status === 'CONFIRMED' &&
    Boolean(onPay) &&
    isWithinPoolingPayWindow(booking, nowMs);

  useEffect(() => {
    if (variant !== 'passenger' || booking.status !== 'CONFIRMED' || (!showCancelButton && !showPayButton)) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [variant, booking.status, showCancelButton, showPayButton]);

  const personName =
    variant === 'host'
      ? booking.passengerName || 'Passenger'
      : booking.hostName || 'Host';
  const phone = variant === 'host' ? booking.passengerPhone : booking.hostPhone;

  const pLat = booking.pickupLat ?? booking.fromLat;
  const pLng = booking.pickupLng ?? booking.fromLng;
  const dLat = booking.dropLat ?? booking.toLat;
  const dLng = booking.dropLng ?? booking.toLng;

  const rawPickup = booking.pickupLocation || booking.from;
  const rawDrop = booking.dropLocation || booking.to;
  const pickupLabel = formatCompactPlace(rawPickup) || rawPickup;
  const dropLabel = formatCompactPlace(rawDrop) || rawDrop;

  const pickupUrl = getGmapsLocationUrl(pLat, pLng, rawPickup);
  const dropUrl = getGmapsLocationUrl(dLat, dLng, rawDrop);

  const seatLabel = `${booking.seatsBooked} ${booking.seatsBooked === 1 ? 'seat' : 'seats'}`;
  const vehicleImg =
    booking.vehicleType === 'scooty'
      ? poolScootyImg
      : booking.vehicleType === 'bike'
        ? poolBikeImg
        : poolCarImg;
  const vehicleAlt =
    booking.vehicleType === 'scooty'
      ? 'Scooty'
      : booking.vehicleType === 'bike'
        ? 'Bike'
        : 'Car';

  const statusText = isCancelled
    ? 'Cancelled'
    : isExpired
      ? 'Completed'
      : 'Confirmed';

  const statusColorClass = isCancelled
    ? 'text-red-400'
    : isExpired
      ? 'text-gray-400'
      : 'text-[#608AFA]';

  const telNumber = sanitizeTelPhone(phone);
  const blueIconBtnClass =
    'w-11 h-10 rounded-[10px] bg-[#2B5CE0] hover:bg-[#2550C0] border border-[#4C78EA]/45 border-b-[3px] border-b-[#17399A] shadow-[0_3px_8px_rgba(0,0,0,0.45)] active:border-b active:translate-y-[1px] text-white flex items-center justify-center shrink-0 transition-all cursor-pointer';

  return (
    <div className="bg-[#121212] border border-gray-800/90 rounded-2xl p-4 space-y-3 shadow-sm">
      {/* Header: Name + Date/Time/Seats on left, Price + Status on right */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-bold text-white leading-tight truncate">
            {personName}
          </h3>
          <p className="text-[11px] text-gray-400 font-medium mt-1 truncate">
            {formatShortDate(booking.date)} &bull; {booking.time} &bull; {seatLabel}
          </p>
          {variant === 'passenger' && (
            <div className="flex items-center gap-2 mt-1.5 min-w-0">
              <img
                src={vehicleImg}
                alt={vehicleAlt}
                loading="eager"
                decoding="sync"
                className="h-6 w-9 object-contain mix-blend-screen shrink-0 pointer-events-none select-none"
              />
              {(booking.vehicleManufacturer || booking.vehicleModel) && (
                <div className="flex flex-col leading-[1.2] min-w-0">
                  {booking.vehicleManufacturer && (
                    <span className="text-[10.5px] font-medium text-gray-300 truncate">
                      {booking.vehicleManufacturer}
                    </span>
                  )}
                  {booking.vehicleModel && (
                    <span className="text-[10px] text-gray-400 truncate">
                      {booking.vehicleModel}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex flex-col items-end text-right">
            <span className="text-[15px] font-bold text-white leading-tight tabular-nums">
              ₹{booking.totalAmount}
            </span>
            <span className={`text-[10px] font-semibold uppercase tracking-wider mt-1 ${statusColorClass}`}>
              {statusText}
            </span>
          </div>
          {showCancelButton && (
            <button
              type="button"
              onClick={onCancel}
              className="p-1.5 rounded-xl bg-[#1A1A1E] hover:bg-[#26262C] text-white border border-gray-800 active:scale-95 transition-all cursor-pointer"
              title="Cancel booking"
              aria-label="Cancel booking"
            >
              <Trash2 size={13} className="text-white" />
            </button>
          )}
        </div>
      </div>

      <div className="h-px bg-gray-800/70" />

      {/* Minimal Single-Pass Route Stops */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className="w-2 h-2 rounded-full bg-white shrink-0" />
            <span className="text-[13px] font-medium text-gray-100 truncate">
              {pickupLabel}
            </span>
          </div>
          <a
            href={pickupUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 px-2.5 py-1 rounded-lg bg-[#1A1A1E] hover:bg-[#24242A] border border-gray-800 text-[11px] font-semibold text-gray-300 hover:text-white transition-colors"
          >
            Map
          </a>
        </div>

        <div className="ml-[3.5px] h-2.5 border-l border-dashed border-gray-700" />

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Navigation size={13} className="text-white shrink-0 -ml-[2.5px]" strokeWidth={2.2} />
            <span className="text-[13px] font-medium text-gray-100 truncate">
              {dropLabel}
            </span>
          </div>
          <a
            href={dropUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 px-2.5 py-1 rounded-lg bg-[#1A1A1E] hover:bg-[#24242A] border border-gray-800 text-[11px] font-semibold text-gray-300 hover:text-white transition-colors"
          >
            Map
          </a>
        </div>
      </div>

      {/* Compact Footer Actions */}
      <div className="pt-2 border-t border-gray-800/70 space-y-1.5">
        <div className="flex items-center gap-2.5">
          {showPayButton ? (
            <button
              type="button"
              onClick={onPay}
              className="flex-1 h-10 rounded-[10px] bg-[#2B5CE0] hover:bg-[#2550C0] border border-[#4C78EA]/45 border-b-[3px] border-b-[#17399A] shadow-[0_3px_8px_rgba(0,0,0,0.45)] active:border-b active:translate-y-[1px] text-xs font-bold text-white flex items-center justify-center transition-all cursor-pointer"
            >
              Pay ₹{booking.totalAmount}
            </button>
          ) : variant === 'host' ? (
            <div className="flex items-center gap-2 pl-0.5 min-w-0 flex-1">
              <img
                src={vehicleImg}
                alt={vehicleAlt}
                loading="eager"
                decoding="sync"
                className="h-9 w-16 object-contain mix-blend-screen shrink-0 pointer-events-none select-none"
              />
              {(booking.vehicleManufacturer || booking.vehicleModel) && (
                <div className="flex flex-col justify-center leading-[1.2] min-w-0">
                  {booking.vehicleManufacturer && (
                    <span className="text-[10.5px] font-medium text-gray-300 truncate">
                      {booking.vehicleManufacturer}
                    </span>
                  )}
                  {booking.vehicleModel && (
                    <span className="text-[10px] text-gray-400 truncate">
                      {booking.vehicleModel}
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : null}

          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {telNumber ? (
              <a
                href={`tel:${telNumber}`}
                className={blueIconBtnClass}
                aria-label={`Call ${personName}`}
                title={`Call ${personName}`}
              >
                <Phone size={17} className="text-white" />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setPhoneHint((prev) => !prev)}
                className={`${blueIconBtnClass} opacity-65`}
                aria-label={`Phone unavailable for ${personName}`}
                title="Phone number not added yet"
              >
                <Phone size={17} className="text-white" />
              </button>
            )}
            <button
              type="button"
              onClick={onChat}
              className={blueIconBtnClass}
              aria-label={`Chat with ${personName}`}
              title={`Chat with ${personName}`}
            >
              <MessageSquare size={17} className="text-white" />
            </button>
          </div>
        </div>

        {phoneHint && !telNumber && (
          <p className="text-[11px] text-gray-400">
            Phone number not added yet — message directly using Chat.
          </p>
        )}
      </div>
    </div>
  );
}
