import { Star } from 'lucide-react';

interface RateTripRowProps {
  /** "trip" for rentals, "ride" for pooling. */
  noun: 'trip' | 'ride';
  rating?: number;
  rated?: boolean;
  skipped?: boolean;
  /** Set once it is over and not rated yet. Called with the star that was tapped, or 0. */
  onRate?: (stars: number) => void;
}

/** The rating line on a finished booking. Tapping a star opens the dial at that rating. */
export default function RateTripRow({ noun, rating, rated, skipped, onRate }: RateTripRowProps) {
  if (!rated && !onRate) return null;

  if (!rated && skipped) {
    return (
      <div className="flex items-center justify-between gap-2 h-9">
        <span className="text-[13px] font-medium text-gray-400">You said this {noun} didn&apos;t happen</span>
        <button type="button" onClick={() => onRate?.(0)} className="h-9 px-1 text-[13px] font-semibold text-[#608AFA] hover:text-white transition-colors cursor-pointer whitespace-nowrap">
          Rate it
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2 h-9">
      <span className="text-[13px] font-medium text-gray-300 whitespace-nowrap">{rated ? 'You rated' : `Rate your ${noun}`}</span>
      <div className="flex items-center -mr-1.5" role={rated ? 'img' : undefined} aria-label={rated ? `${rating} out of 5` : undefined}>
        {[1, 2, 3, 4, 5].map(star => rated ? (
          <span key={star} className="w-6 flex items-center justify-center">
            <Star size={16} strokeWidth={1.6} className={star <= Math.round(Number(rating || 5)) ? 'fill-[#F5CD47] text-[#F5CD47]' : 'text-gray-600'} />
          </span>
        ) : (
          <button
            key={star}
            type="button"
            onClick={() => onRate?.(star)}
            aria-label={`Rate ${star} out of 5`}
            className="w-9 h-10 max-[359px]:w-8 flex items-center justify-center text-gray-500 hover:text-[#F5CD47] active:scale-90 transition-all cursor-pointer"
          >
            <Star size={23} strokeWidth={1.6} />
          </button>
        ))}
      </div>
    </div>
  );
}
