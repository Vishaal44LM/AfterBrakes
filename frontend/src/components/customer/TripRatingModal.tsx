import { useState } from 'react';
import { Star, X, Check, Car, Sparkles } from 'lucide-react';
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

      // Update local storage bookings
      try {
        const savedRaw = localStorage.getItem('ab_bookings');
        if (savedRaw) {
          const list = JSON.parse(savedRaw);
          const updated = list.map((b: any) => {
            if (b.id === booking.id) {
              return { ...b, rated: true, rating };
            }
            return b;
          });
          localStorage.setItem('ab_bookings', JSON.stringify(updated));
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
            if (b.id === booking.id) {
              return { ...b, rated: true, rating };
            }
            return b;
          });
          localStorage.setItem('ab_bookings', JSON.stringify(updated));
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
          <X size={16} />
        </button>

        {submitted ? (
          <div className="py-8 flex flex-col items-center animate-in zoom-in-95 duration-300">
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mb-4 text-emerald-400">
              <Check size={32} strokeWidth={2.5} />
            </div>
            <h3 className="text-xl font-bold text-white tracking-tight">Rating Submitted!</h3>
            <p className="text-xs text-gray-400 mt-1 max-w-[220px]">
              Thank you for sharing your experience with {dealerName}.
            </p>
          </div>
        ) : (
          <>
            {/* Minimal Trip Ended Badge */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-semibold mb-3">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              Drive Ended
            </div>

            {/* Dealer Header */}
            <h3 className="text-xl font-extrabold text-white tracking-tight">
              Rate {dealerName}
            </h3>
            <p className="text-xs text-gray-400 mt-1 flex items-center gap-1">
              <Car size={13} className="text-[#2B5CE0]" />
              <span>{carName}</span>
            </p>

            {/* 5 Yellow Stars Interactive Rating Card */}
            <div className="w-full bg-[#1C1C1C] border border-gray-800 rounded-2xl p-4 my-4 flex flex-col items-center">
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
                      className="p-1 rounded-lg transition-transform hover:scale-115 active:scale-95 focus:outline-none"
                    >
                      <Star
                        size={32}
                        className={`transition-colors duration-150 ${
                          isGold
                            ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.4)]'
                            : 'fill-transparent text-gray-600 hover:text-gray-400'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Rating Description Label */}
              <div className="h-5 mt-2 flex items-center justify-center">
                {displayRating > 0 ? (
                  <span className="text-xs font-bold text-amber-400 animate-in fade-in">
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
                          ? 'bg-[#2B5CE0]/20 border-[#2B5CE0] text-blue-400 font-semibold'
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
                  <>
                    <Sparkles size={15} />
                    <span>Submit Rating</span>
                  </>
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
