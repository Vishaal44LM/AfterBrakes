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
      <div className="flex items-center gap-2 pt-0.5">
        {showPayButton && (
          <button
            type="button"
            onClick={onPay}
            className="flex-1 h-9 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold flex items-center justify-center transition-colors"
          >
            Pay ₹{booking.totalAmount}
          </button>
        )}
        {phone && (
          <a
            href={`tel:${phone.replace(/\s+/g, '')}`}
            className="flex-1 h-9 rounded-xl bg-[#1A1A1E] hover:bg-[#24242A] border border-gray-800 text-xs font-semibold text-gray-200 hover:text-white flex items-center justify-center transition-colors"
          >
            Call
          </a>
        )}
        <button
          type="button"
          onClick={onChat}
          className={`flex-1 h-9 rounded-xl text-xs font-bold flex items-center justify-center transition-colors ${
            showPayButton
              ? 'bg-[#1A1A1E] hover:bg-[#24242A] border border-gray-800 text-white'
              : 'bg-[#2B5CE0] hover:bg-[#2550C0] text-white'
          }`}
        >
          Chat
        </button>
      </div>
    </div>
  );
}
