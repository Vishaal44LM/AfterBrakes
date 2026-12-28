import { useState } from 'react';
import { Star } from 'lucide-react';
import { rateDealer } from '../../services/dealerService';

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
}

interface TripRatingModalProps {
  booking: RatingBooking;
  isOpen: boolean;
  /** The star already tapped on the booking card. */
  initialRating?: number;
  onClose: () => void;
  onRated?: (rating: number) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Not great',
  3: 'Okay',
  4: 'Good',
  5: 'Excellent'
};

const QUICK_TAGS = [
  'Clean vehicle',
  'Well maintained',
  'On time',
  'Easy handover',
  'Polite'
];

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

export default function TripRatingModal({
  booking,
  isOpen,
  initialRating = 0,
  onClose,
  onRated
}: TripRatingModalProps) {
  const [rating, setRating] = useState<number>(initialRating);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  if (!isOpen || !booking) return null;

  const dealerName = booking.car?.dealerName || 'After Brakes';
  const dealerId = booking.car?.dealerId || 'dealer-main';
  const carName = booking.car ? `${booking.car.manufacturer || ''} ${booking.car.model || ''}`.trim() : 'Vehicle';
  const displayRating = hoverRating || rating;

  const toggleTag = (tag: string) => {
    setSelectedTags(prev => 
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async () => {
    if (rating === 0) {
      setErrorMsg('Please tap a star to select a rating');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const feedback = rating >= 4 ? selectedTags.join(', ') : '';
      await rateDealer(dealerId, rating, booking.id, feedback);

      // Update local storage bookings with deduplication
      try {
        const savedRaw = localStorage.getItem('ab_bookings');
        if (savedRaw) {
          const list = JSON.parse(savedRaw);
          const updated = list.map((b: any) => {
            const isMatch = b.id === booking.id ||
              (b.car?.id === booking.car?.id && 
               (b.startDate || '').slice(0, 10) === (booking.startDate || '').slice(0, 10) &&
               (b.endDate || '').slice(0, 10) === (booking.endDate || '').slice(0, 10));
            if (isMatch) {
              return { ...b, rated: true, rating };
            }
            return b;
          });
          const deduped = deduplicateBookings(updated);
          localStorage.setItem('ab_bookings', JSON.stringify(deduped));
        }
      } catch {}

      setSubmitted(true);
      if (onRated) onRated(rating);

      setTimeout(() => {
        onClose();
      }, 1400);
    } catch (err: any) {
      console.error('Failed to submit rating:', err);
      setErrorMsg(err?.response?.data?.message || err?.message || 'Could not submit rating. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem(`ab_dismissed_rate_${booking.id}`, 'true');
    sessionStorage.setItem(`ab_dismissed_rate_${booking.id}`, 'true');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-black/80" onClick={handleDismiss}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Rate ${dealerName}`}
        className="w-full max-w-md bg-[#1E1E1E] border border-gray-800 rounded-t-3xl sm:rounded-3xl px-5 pt-3 shadow-2xl animate-in slide-in-from-bottom-8 duration-200"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-gray-600 mx-auto" />

        {submitted ? (
          <div className="py-10 text-center" role="status">
            <h3 className="text-xl font-bold text-white tracking-tight">Thanks for rating</h3>
            <p className="text-sm text-gray-400 mt-1">It helps other riders choose {dealerName}.</p>
          </div>
        ) : (
          <>
            <div className="mt-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-xl font-bold text-white tracking-tight">Rate {dealerName}</h3>
                <p className="text-sm text-gray-400 mt-1 truncate">{carName}</p>
              </div>
              <button
                type="button"
                onClick={handleDismiss}
                className="shrink-0 px-3 py-1.5 rounded-full bg-[#2A2A2A] hover:bg-[#333333] text-xs font-semibold text-gray-300 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="mt-6 flex justify-center" onMouseLeave={() => setHoverRating(0)}>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => { setRating(star); setErrorMsg(''); }}
                  onMouseEnter={() => setHoverRating(star)}
                  aria-label={`Rate ${star} out of 5`}
                  aria-pressed={rating === star}
                  className="w-14 h-14 flex items-center justify-center active:scale-90 transition-transform cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-xl"
                >
                  <Star size={36} strokeWidth={1.4} className={`transition-colors duration-150 ${displayRating >= star ? 'fill-[#F5CD47] text-[#F5CD47]' : 'text-gray-600'}`} />
                </button>
              ))}
            </div>
            <p className="mt-1 h-5 text-center text-sm font-semibold text-white">{RATING_LABELS[displayRating] || ''}</p>

            {/* Always takes its space, so the sheet does not jump when a star is tapped. */}
            <div className={`mt-5 flex flex-wrap gap-2 justify-center ${rating >= 4 ? '' : 'invisible'}`}>
              {QUICK_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={selectedTags.includes(tag)}
                  onClick={() => toggleTag(tag)}
                  className={`text-xs font-semibold px-3 py-2 rounded-full border transition-colors cursor-pointer ${
                    selectedTags.includes(tag)
                      ? 'bg-white border-white text-[#111111]'
                      : 'bg-[#181818] border-gray-800 text-gray-300 hover:border-gray-600'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>

            {errorMsg && <p role="alert" className="mt-4 text-center text-xs text-red-300">{errorMsg}</p>}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || rating === 0}
              className="mt-6 w-full h-12 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm transition-all active:scale-[0.99] flex items-center justify-center cursor-pointer"
            >
              {isSubmitting ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" aria-label="Sending" /> : 'Submit'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
