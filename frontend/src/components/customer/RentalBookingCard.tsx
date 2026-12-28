import type { ReactNode } from 'react';
import { Check, Loader2, Mail, Navigation, Phone, Star, Trash2 } from 'lucide-react';
import CatalogPhoto from '../common/CatalogPhoto';
import RcPlateBadge from '../common/RcPlateBadge';
import type { Booking } from '../../services/customerBookings';
import { computeAccurateBookingStatus } from '../../services/dealerService';
import { formatDisplayPhoneNumber } from '../../utils/countryPhoneUtils';
import { formatShortDay } from '../../utils/dateUtils';

interface Stop {
  label: string;
  url: string;
}

interface RentalBookingCardProps {
  booking: Booking;
  plate: string;
  phone?: string;
  directionsUrl: string;
  /** Doorstep delivery: where the vehicle is brought to and collected from. */
  dropoff?: Stop;
  returnPickup?: Stop;
  invoice: 'idle' | 'sending' | 'sent';
  onInvoice: () => void;
  onPay: () => void;
  onCancel: () => void;
  /** Set once the trip is over and not rated yet. Called with the star that was tapped. */
  onRate?: (stars: number) => void;
}

const STATUS = {
  ACTIVE: ['Confirmed', 'text-[#608AFA]'],
  'IN PROGRESS': ['On trip', 'text-emerald-400'],
  COMPLETED: ['Completed', 'text-gray-400'],
  CANCELLED: ['Cancelled', 'text-red-400'],
} as const;

const chip = 'shrink-0 px-2.5 py-1.5 rounded-lg bg-[#1A1A1E] hover:bg-[#24242A] border border-gray-800 text-[11px] font-semibold text-gray-300 hover:text-white transition-colors';

function TripRow({ icon, when, place, action }: { icon: ReactNode; when: string; place: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span className="w-3 flex justify-center shrink-0">{icon}</span>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-gray-100 leading-tight">{when}</p>
          <p className="text-[11px] text-gray-400 mt-0.5 truncate">{place}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

/** A rental in My Bookings. Follows the same layout as the pooling card beside it. */
export default function RentalBookingCard({
  booking: b, plate, phone, directionsUrl, dropoff, returnPickup, invoice, onInvoice, onPay, onCancel, onRate,
}: RentalBookingCardProps) {
  const status = computeAccurateBookingStatus(b.startDate, b.endDate, b.startTime, b.endTime, b.status);
  const [statusText, statusColor] = STATUS[status];
  const deposit = (b as { depositAmount?: number }).depositAmount || b.car.depositAmount;
  const vehicleName = `${b.car.manufacturer} ${b.car.model}`;
  const specs = [b.car.year, b.car.fuelType, b.car.transmission, b.car.seats && `${b.car.seats} seats`].filter(Boolean).join(' • ');
  const mapLink = (url: string, label: string) => url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className={chip} aria-label={`${label} on the map`}>Map</a>
  ) : undefined;

  return (
    <div className="bg-[#121212] border border-gray-800/90 rounded-2xl p-4 space-y-3 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 rounded-xl overflow-hidden bg-gray-800 shrink-0 border border-gray-700/60">
          <CatalogPhoto src={b.car.photos?.[0]} alt={b.car.model} imageWidth={128} className="w-full h-full object-cover" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-bold text-white leading-tight">{vehicleName}</h3>
          <p className="text-xs text-gray-400 font-medium mt-1 truncate">{b.car.dealerName}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex flex-col items-end text-right">
            <span className="text-[15px] font-bold text-white leading-tight tabular-nums">₹{b.estimatedTotal.toLocaleString('en-IN')}</span>
            <span className={`text-[10px] font-semibold uppercase tracking-wider mt-1 ${statusColor}`}>{statusText}</span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-xl bg-[#1A1A1E] hover:bg-[#26262C] text-white border border-gray-800 active:scale-95 transition-all cursor-pointer"
            title="Cancel booking"
            aria-label="Cancel booking"
          >
            <Trash2 size={13} className="text-white" />
          </button>
        </div>
      </div>

      <div className="h-px bg-gray-800/70" />

      <div className="space-y-1">
        <TripRow
          icon={<span className="w-2 h-2 rounded-full bg-white" />}
          when={`${formatShortDay(b.startDate)}, ${b.startTime || '9:00 AM'}`}
          place={dropoff ? `Delivered to ${dropoff.label}` : `Pick up at ${b.car.dealerName}`}
          action={dropoff ? mapLink(dropoff.url, 'Delivery address') : mapLink(directionsUrl, `Directions to ${b.car.dealerName}`)}
        />
        <div className="ml-[5.5px] h-3 border-l border-dashed border-gray-700" />
        <TripRow
          icon={<Navigation size={13} className="text-white" strokeWidth={2.2} />}
          when={`${formatShortDay(b.endDate)}, ${b.endTime || '6:00 PM'}`}
          place={returnPickup ? `Collected from ${returnPickup.label}` : dropoff ? 'Collected from the same address' : `Return after ${b.durationDays} ${b.durationDays === 1 ? 'day' : 'days'}`}
          action={returnPickup && mapLink(returnPickup.url, 'Return pickup address')}
        />
      </div>

      <div className="h-px bg-gray-800/70" />

      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 text-[11px] leading-[1.5] text-gray-400">
          <p className="truncate">{specs}</p>
          {deposit ? <p><span className="max-[359px]:hidden">Refundable deposit</span><span className="min-[360px]:hidden">Deposit</span> <span className="font-semibold text-gray-200">₹{Number(deposit).toLocaleString('en-IN')}</span></p> : null}
        </div>
        {plate && <RcPlateBadge plateNumber={plate} size="sm" />}
      </div>

      {(onRate || b.rated) && (
        <div className="flex items-center justify-between gap-2 h-9">
          <span className="text-[13px] font-medium text-gray-300 whitespace-nowrap">{onRate ? 'Rate your trip' : 'You rated'}</span>
          <div className="flex items-center -mr-1.5">
            {[1, 2, 3, 4, 5].map(star => onRate ? (
              <button
                key={star}
                type="button"
                onClick={() => onRate(star)}
                aria-label={`Rate ${star} out of 5`}
                className="w-9 h-10 max-[359px]:w-8 flex items-center justify-center text-gray-500 hover:text-[#F5CD47] active:scale-90 transition-all cursor-pointer"
              >
                <Star size={23} strokeWidth={1.6} />
              </button>
            ) : (
              <span key={star} className="w-6 flex items-center justify-center">
                <Star size={16} strokeWidth={1.6} className={star <= Math.round(Number(b.rating || 5)) ? 'fill-[#F5CD47] text-[#F5CD47]' : 'text-gray-600'} />
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 pt-0.5">
        {status !== 'CANCELLED' && (
          <button
            type="button"
            onClick={onPay}
            className="h-10 px-5 max-[359px]:px-4 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] text-sm font-extrabold tracking-wide text-white inline-flex items-center justify-center shrink-0 transition-all cursor-pointer whitespace-nowrap shadow-md shadow-black/40 border-b-[3px] border-[#18389A] active:border-b-0 active:translate-y-[2px]"
          >
            PAY ₹{Math.max(1, Math.round(b.estimatedTotal)).toLocaleString('en-IN')}
          </button>
        )}
        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            disabled={invoice === 'sending'}
            onClick={onInvoice}
            title="Send invoice via email"
            aria-label={invoice === 'sent' ? 'Invoice sent' : 'Send invoice via email'}
            className="h-10 px-3 rounded-xl bg-[#1A1A1E] hover:bg-[#24242A] border border-gray-800 text-xs font-semibold text-gray-200 inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer disabled:opacity-75"
          >
            {invoice === 'sending' ? <Loader2 size={14} className="animate-spin" /> : invoice === 'sent' ? <Check size={14} /> : <Mail size={14} />}
            <span className="max-[359px]:hidden">{invoice === 'sent' ? 'Sent' : 'Invoice'}</span>
          </button>
          {phone && (
            <a
              href={`tel:${phone.replace(/\s+/g, '')}`}
              title={`Call ${b.car.dealerName} (${formatDisplayPhoneNumber(phone)})`}
              aria-label={`Call ${b.car.dealerName}`}
              className="w-10 h-10 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] active:scale-95 text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <Phone size={17} />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
