import discountArtwork from '../../../public/assets/discount-tag.webp?inline';

export default function DiscountTagBadge({ className = '' }: { className?: string }) {
  return (
    <div className={`relative inline-flex items-center shrink-0 select-none ${className}`}>
      <img
        src={discountArtwork}
        width="320"
        height="84"
        alt="Discount"
        className="h-[22px] sm:h-[24px] w-auto object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] pointer-events-none"
        loading="lazy"
        decoding="async"
      />
    </div>
  );
}
