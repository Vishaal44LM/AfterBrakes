import { useState } from 'react';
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
  onClose: () => void;
  onRated?: (rating: number) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Poor experience',
  2: 'Below expectations',
  3: 'Good drive',
  4: 'Great experience',
  5: 'Exceptional service!'
};

const QUICK_TAGS = [
  'Spotless clean car',
  'Smooth handover',
  'Punctual dealer',
  'Well maintained',
  'Polite communication'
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
  onClose,
  onRated
}: TripRatingModalProps) {
  const [rating, setRating] = useState<number>(0);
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
      const feedback = selectedTags.join(', ');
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
      // Even if network fails, save locally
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
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="w-full max-w-sm bg-[#161616] border border-gray-800 rounded-[2rem] p-6 shadow-2xl relative flex flex-col items-center text-center animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={handleDismiss}
          className="absolute top-4 right-4 p-2 rounded-full bg-[#202020] hover:bg-[#282828] text-gray-400 hover:text-white transition-colors"
          aria-label="Close"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {submitted ? (
          <div className="py-8 flex flex-col items-center animate-in zoom-in-95 duration-300">
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mb-4 text-emerald-400">
              <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h3 className="text-xl font-bold text-white tracking-tight">Rating Submitted!</h3>
            <p className="text-xs text-gray-400 mt-1 max-w-[220px]">
              Thank you for sharing your experience with {dealerName}.
            </p>
          </div>
        ) : (
          <>
            {/* Dealer Header */}
            <h3 className="text-xl font-extrabold text-white tracking-tight pt-1">
              Rate {dealerName}
            </h3>
            <p className="text-xs text-gray-400 mt-1">
              {carName}
            </p>

            {/* 5 Subtle Yellow Stars Interactive Rating Card */}
            <div className="w-full bg-black border border-gray-800 rounded-2xl p-4 my-4 flex flex-col items-center">
              <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2.5">
                Tap to rate dealer
              </span>

              <div className="flex items-center gap-2 py-1">
                {[1, 2, 3, 4, 5].map((star) => {
                  const isGold = displayRating >= star;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => {
                        setRating(star);
                        setErrorMsg('');
                      }}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      className="p-1 rounded-lg transition-transform hover:scale-110 active:scale-95 focus:outline-none"
                      aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                    >
                      <svg
                        className={`w-7 h-7 sm:w-8 sm:h-8 transition-colors duration-150 ${
                          isGold
                            ? 'fill-[#F5CD47] text-[#F5CD47]'
                            : 'fill-transparent text-[#383838] hover:text-[#525252]'
                        }`}
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={1.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                      </svg>
                    </button>
                  );
                })}
              </div>

              {/* Rating Description Label */}
              <div className="h-5 mt-2 flex items-center justify-center">
                {displayRating > 0 ? (
                  <span className="text-xs font-semibold text-[#F5CD47] animate-in fade-in">
                    {RATING_LABELS[displayRating] || `${displayRating} Stars`}
                  </span>
                ) : (
                  <span className="text-xs text-gray-500">
                    5-star experience rating
                  </span>
                )}
              </div>
            </div>

            {/* Quick compliments tags */}
            {rating >= 4 && (
              <div className="w-full flex flex-wrap gap-1.5 justify-center mb-4 animate-in fade-in">
                {QUICK_TAGS.map((tag) => {
                  const isSelected = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`text-[10px] px-2.5 py-1 rounded-full border transition-all ${
                        isSelected
                          ? 'bg-white border-white text-black font-semibold'
                          : 'bg-[#1C1C1C] border-gray-800 text-gray-400 hover:border-gray-700'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            )}

            {errorMsg && (
              <p className="text-xs text-rose-400 mb-3 animate-in fade-in">{errorMsg}</p>
            )}

            {/* Action Buttons */}
            <div className="w-full space-y-2 mt-1">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isSubmitting || rating === 0}
                className="w-full py-3 px-4 rounded-full bg-[#2B5CE0] hover:bg-[#2049ba] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm tracking-wide transition-all shadow-md active:scale-[0.98] flex items-center justify-center gap-1.5"
              >
                {isSubmitting ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <span>Submit Rating</span>
                )}
              </button>

              <button
                type="button"
                onClick={handleDismiss}
                className="w-full py-1.5 text-xs text-gray-500 hover:text-gray-300 font-medium transition-colors"
              >
                Maybe later
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
