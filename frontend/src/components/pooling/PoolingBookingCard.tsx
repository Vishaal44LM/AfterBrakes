import { MessageSquare, Phone } from 'lucide-react';
import { isPoolingRideExpired, type PoolingBooking } from '../../services/poolingService';
import { formatCompactPlace, getGmapsLocationUrl } from '../../utils/maps';

interface PoolingBookingCardProps {
  variant: 'host' | 'passenger';
  booking: PoolingBooking;
  onChat: () => void;
  onPay?: () => void;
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

export default function PoolingBookingCard({
  variant,
  booking,
  onChat,
  onPay,
}: PoolingBookingCardProps) {
  const isCancelled = booking.status === 'CANCELLED';
  const isExpired = isPoolingRideExpired(booking.date, booking.time);
  const isPast = isCancelled || isExpired;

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
  const vehicleLabel =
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

  const showPayButton =
    variant === 'passenger' &&
    !isPast &&
    booking.status === 'CONFIRMED' &&
    Boolean(onPay);

  const cleanPhone = (phone || '').trim();
  const secondaryProjectedBtn =
    'flex-1 h-10 rounded-[8px] bg-[#24242C] hover:bg-[#2C2C36] border border-white/15 border-b-[3px] border-b-[#08080B] shadow-[0_4px_8px_rgba(0,0,0,0.55)] active:border-b active:translate-y-[1px] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-all';
  const primaryProjectedBtn =
    'flex-1 h-10 rounded-[8px] bg-[#2B5CE0] hover:bg-[#2550C0] border border-[#4C78EA]/40 border-b-[3px] border-b-[#17399A] shadow-[0_4px_8px_rgba(0,0,0,0.55)] active:border-b active:translate-y-[1px] text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-all';

  return (
    <div className="bg-[#121212] border border-gray-800/90 rounded-2xl p-4 space-y-3.5 shadow-sm">
      {/* Header: Name + Date/Time/Seats on left, Price + Status on right */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-bold text-white leading-tight truncate">
            {personName}
          </h3>
          <p className="text-[11px] text-gray-400 font-medium mt-1 truncate">
            {variant === 'passenger' ? `${vehicleLabel} • ` : ''}
            {formatShortDate(booking.date)} &bull; {booking.time} &bull; {seatLabel}
          </p>
        </div>

        <div className="flex flex-col items-end shrink-0 text-right">
          <span className="text-[15px] font-bold text-white leading-tight tabular-nums">
            ₹{booking.totalAmount}
          </span>
          <span className={`text-[10px] font-semibold uppercase tracking-wider mt-1 ${statusColorClass}`}>
            {statusText}
          </span>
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
            <span className="w-2 h-2 rounded-[2px] bg-[#2B5CE0] shrink-0" />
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

      {/* Footer Actions */}
      <div className="flex items-center gap-2 pt-0.5 pb-1">
        {showPayButton && (
          <button
            type="button"
            onClick={onPay}
            className={primaryProjectedBtn}
          >
            Pay ₹{booking.totalAmount}
          </button>
        )}
        {cleanPhone ? (
          <a
            href={`tel:${cleanPhone.replace(/\s+/g, '')}`}
            className={secondaryProjectedBtn}
            aria-label={`Call ${personName}`}
          >
            <Phone size={14} className="shrink-0 text-white" />
            <span>Call</span>
          </a>
        ) : (
          <button
            type="button"
            disabled
            title="Phone number not added in Account Details yet"
            className="flex-1 h-10 rounded-[8px] bg-[#1E1E24] border border-white/10 border-b-[3px] border-b-[#08080B] shadow-[0_3px_6px_rgba(0,0,0,0.45)] text-xs font-semibold text-gray-500 opacity-60 cursor-not-allowed flex items-center justify-center gap-1.5"
          >
            <Phone size={14} className="shrink-0" />
            <span>Call</span>
          </button>
        )}
        <button
          type="button"
          onClick={onChat}
          className={showPayButton ? secondaryProjectedBtn : primaryProjectedBtn}
        >
          <MessageSquare size={14} className="shrink-0 text-white" />
          <span>Chat</span>
        </button>
      </div>
    </div>
  );
}
