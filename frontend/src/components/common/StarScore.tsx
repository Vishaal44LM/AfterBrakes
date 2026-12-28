import { Star } from 'lucide-react';

/** A rating beside a name: a star, the average and how many people rated. */
export default function StarScore({ rating, count }: { rating?: number; count?: number }) {
  if (!rating) return null;
  return (
    <span className="inline-flex items-center gap-1 shrink-0 text-[11px] font-bold text-white" aria-label={`Rated ${rating.toFixed(1)} out of 5${count ? ` by ${count}` : ''}`}>
      <Star size={11} className="fill-amber-400 text-amber-400" aria-hidden="true" />
      <span aria-hidden="true">{rating.toFixed(1)}{count ? <span className="font-medium text-gray-400"> ({count})</span> : null}</span>
    </span>
  );
}
