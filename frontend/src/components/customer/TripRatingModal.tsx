import RatingSheet from '../common/RatingSheet';
import { rateDealer, skipRentalRating } from '../../services/dealerService';
import { formatShortDay } from '../../utils/dateUtils';

export interface RatingBooking {
  id: string;
  car?: {
    id?: string;
    manufacturer?: string;
    model?: string;
    photos?: string[];
    dealerId?: string;
    dealerName?: string;
    dealerAddress?: string;
    rcNumber?: string;
    plateNumber?: string;
  };
  startDate?: string;
  endDate?: string;
  status?: string;
  rated?: boolean;
  rating?: number;
  ratingSkipped?: boolean;
}

interface TripRatingModalProps {
  booking: RatingBooking;
  /** The star already tapped on the booking card. */
  initialRating?: number;
  onClose: () => void;
  /** The booking now carries the rating, or the note that the trip never happened. */
  onSaved?: (change: Pick<RatingBooking, 'rated' | 'rating' | 'ratingSkipped'>) => void;
}

const DEMO_BOOKING_IDS = new Set(['bk-1792175055497', 'bk-1792230668610', 'bk-1792000000001']);
const DEMO_VEHICLE_IDS = new Set(['veh-1792168210730-71', 'veh-bike-101', 'veh-bike-102']);

export function deduplicateBookings(bookingsList: any[]): any[] {
  if (!Array.isArray(bookingsList)) return [];

  const map = new Map<string, any>();

  for (const b of bookingsList) {
    if (!b) continue;
    if (DEMO_BOOKING_IDS.has(b.id) || DEMO_VEHICLE_IDS.has(b.vehicleId) || DEMO_VEHICLE_IDS.has(b.car?.id)) continue;
    const vehicleKey = b.car?.id || b.vehicleId || `${b.car?.manufacturer || ''}_${b.car?.model || ''}`;
    const sDate = (b.startDate || '').slice(0, 10);
    const eDate = (b.endDate || '').slice(0, 10);
    const tripKey = vehicleKey && sDate ? `${vehicleKey}_${sDate}_${b.startTime || ""}_${eDate}_${b.endTime || ""}` : (b.id || Math.random().toString());

    if (!map.has(tripKey)) {
      map.set(tripKey, b);
    } else {
      const existing = map.get(tripKey);
      // Prioritize rated item
      if (b.rated && !existing.rated) {
        map.set(tripKey, { ...existing, ...b, rated: true, rating: b.rating });
      } else if (existing.rated && !b.rated) {
        map.set(tripKey, { ...b, ...existing, rated: true, rating: existing.rating });
      } else {
        map.set(tripKey, { ...existing, ...b });
      }
    }
  }

  return Array.from(map.values());
}

export function isBookingTripEnded(booking: any): boolean {
  if (!booking) return false;
  if (booking.status === 'completed') return true;
  if (!booking.endDate) return false;

  try {
    const datePart = String(booking.endDate).slice(0, 10);
    const timeStr = booking.endTime || '11:59 PM';
    
    let hours = 23;
    let minutes = 59;
    const timeMatch = timeStr.match(/(\d+)(?::(\d+))?\s*(AM|PM)?/i);
    if (timeMatch) {
      hours = parseInt(timeMatch[1], 10);
      minutes = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
      const meridiem = timeMatch[3]?.toUpperCase();
      if (meridiem === 'PM' && hours < 12) hours += 12;
      if (meridiem === 'AM' && hours === 12) hours = 0;
    }

    const endDateTime = new Date(`${datePart}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00`);
    if (isNaN(endDateTime.getTime())) {
      const endD = new Date(datePart);
      endD.setHours(23, 59, 59, 999);
      return Date.now() >= endD.getTime();
    }
    return Date.now() >= endDateTime.getTime();
  } catch {
    return false;
  }
}

function saveLocally(booking: RatingBooking, change: Pick<RatingBooking, 'rated' | 'rating' | 'ratingSkipped'>) {
  try {
    const list = JSON.parse(localStorage.getItem('ab_bookings') || '[]');
    const updated = list.map((b: any) => {
      const isMatch = b.id === booking.id ||
        (b.car?.id === booking.car?.id &&
          (b.startDate || '').slice(0, 10) === (booking.startDate || '').slice(0, 10) &&
          (b.endDate || '').slice(0, 10) === (booking.endDate || '').slice(0, 10));
      return isMatch ? { ...b, ...change } : b;
    });
    localStorage.setItem('ab_bookings', JSON.stringify(deduplicateBookings(updated)));
  } catch {}
}

/** Stops the app from asking about this trip again. It can still be rated from Bookings. */
export function dismissRating(bookingId: string) {
  try {
    localStorage.setItem(`ab_dismissed_rate_${bookingId}`, 'true');
  } catch {}
}

export default function TripRatingModal({ booking, initialRating = 0, onClose, onSaved }: TripRatingModalProps) {
  const dealerName = booking.car?.dealerName || 'your rental';
  const vehicle = `${booking.car?.manufacturer || ''} ${booking.car?.model || ''}`.trim();
  const save = (change: Pick<RatingBooking, 'rated' | 'rating' | 'ratingSkipped'>) => {
    saveLocally(booking, change);
    onSaved?.(change);
  };

  return (
    <RatingSheet
      title={`How was ${dealerName}?`}
      subtitle={[vehicle, booking.endDate && `returned ${formatShortDay(booking.endDate)}`].filter(Boolean).join(', ')}
      initialRating={initialRating}
      skipLabel="This trip didn't happen"
      onSubmit={async (rating) => {
        const saved = await rateDealer(booking.car?.dealerId || 'dealer-main', rating, booking.id);
        save({ rated: true, rating: saved, ratingSkipped: false });
      }}
      onSkip={async () => {
        await skipRentalRating(booking.id);
        save({ ratingSkipped: true });
      }}
      onLater={() => { dismissRating(booking.id); onClose(); }}
      onClose={onClose}
    />
  );
}
