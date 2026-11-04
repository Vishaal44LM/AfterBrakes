import { useEffect } from 'react';
import { Star, Heart } from 'lucide-react';
import type { Dealer } from '../../services/exploreService';
import { useWishlist } from '../../context/WishlistContext';
import { preloadImages } from '../../utils/imagePreload';

export default function DealerCard({ 
  dealer, 
  onClick,
  isHourly
}: { 
  dealer: Dealer; 
  onClick: () => void;
  isHourly?: boolean;
  selectedHours?: number;
}) {
  const { isDealerInWishlist, toggleWishlistDealer } = useWishlist();
  const isWishlisted = isDealerInWishlist(dealer.id);

  useEffect(() => {
    if (dealer.cars && dealer.cars.length > 0) {
      const photos = dealer.cars.flatMap(c => c.photos || []);
      preloadImages(photos);
    }
  }, [dealer.id]);

  const hourlyActive = isHourly ?? (sessionStorage.getItem('explore_is_hourly') === 'true');
  const computedHourlyRate = dealer.cars && dealer.cars.length > 0
    ? Math.min(...dealer.cars.map(c => c.hourlyRates?.[1] || Math.round(c.pricePerDay / (c.vehicleType === 'bike' ? 6 : 8))))
    : dealer.startingPrice;
  const startingRate = hourlyActive && isFinite(computedHourlyRate) ? computedHourlyRate : dealer.startingPrice;

  // Check if any vehicle in this dealer has a discount
  const hasAnyDiscount = dealer.cars.some(c => c.discountedPrice && c.discountedPrice > 0 && c.discountedPrice < c.pricePerDay);

  // Use discounted price as the effective starting price when daily mode
  const effectiveStartingRate = !hourlyActive && dealer.cars.length > 0
    ? Math.min(...dealer.cars.map(c => (c.discountedPrice && c.discountedPrice > 0 && c.discountedPrice < c.pricePerDay) ? c.discountedPrice : c.pricePerDay))
    : startingRate;

  return (
    <div 
      onClick={onClick} 
      className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-2.5 cursor-pointer group flex flex-col gap-2.5 transition-all duration-200 hover:bg-[#161616] hover:border-gray-700 shadow-sm"
    >
      <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-gray-900">
        <img 
          src={dealer.image} 
          alt={dealer.name} 
          loading="eager"
          decoding="async"
          className="w-full h-full object-cover transition-opacity duration-150"
        />
        {(() => {
          const hasCars = dealer.cars.some(c => c.vehicleType !== 'bike');
          const hasBikes = dealer.cars.some(c => c.vehicleType === 'bike');
          const countLabel = hasCars && hasBikes
            ? `${dealer.cars.length} Vehicles`
            : hasBikes
            ? `${dealer.cars.length} ${dealer.cars.length === 1 ? 'Bike' : 'Bikes'}`
            : `${dealer.cars.length} ${dealer.cars.length === 1 ? 'Car' : 'Cars'}`;
          return (
            <div className="absolute top-2.5 left-2.5 bg-white/95 backdrop-blur px-2.5 py-0.5 rounded-md text-[10px] font-bold text-black shadow-sm uppercase tracking-wider">
              {countLabel}
            </div>
          );
        })()}
        {hasAnyDiscount && !hourlyActive && (
          <div className="absolute bottom-2.5 left-2.5 bg-[#2B5CE0] text-white px-3 py-1 rounded-md text-[11px] font-bold tracking-wider uppercase border border-white/25 shadow-lg shadow-black/60 backdrop-blur-sm">
            Discounts Available
          </div>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlistDealer(dealer);
          }}
          className="absolute top-2.5 right-2.5 p-1.5 bg-black/40 hover:bg-black/60 rounded-full transition-colors backdrop-blur-md"
        >
          <Heart 
            size={16} 
            stroke="white" 
            strokeWidth={2.5} 
            className={`stroke-white drop-shadow-sm transition-transform active:scale-90 ${isWishlisted ? 'fill-[#2B5CE0]' : 'fill-transparent'}`} 
          />
        </button>
      </div>
      
      <div className="flex justify-between items-start px-1 pb-0.5">
        <div>
          <h3 className="font-bold text-[15px] sm:text-base text-white leading-tight">{dealer.name}</h3>
          <p className="text-gray-400 text-[11px] mt-0.5">
            {dealer.location}
            {dealer.distanceKm !== undefined && (
              <span className="text-gray-400 font-medium">
                {' '}• {dealer.distanceKm < 0.5 ? '< 0.5 km away' : `${dealer.distanceKm} km away`}
              </span>
            )}
          </p>
          <div className="mt-1">
            <p className="text-gray-400 text-[11px] font-sans">
              Starting at <span className={`font-bold text-xs ${hasAnyDiscount && !hourlyActive ? 'text-[#60A5FA]' : 'text-white'}`}>₹{effectiveStartingRate.toLocaleString()}</span> {hourlyActive ? '/ hr' : '/ day'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black border border-gray-800 text-white shrink-0">
          <Star size={11} className="fill-amber-400 text-amber-400" />
          <span className="text-[11px] font-bold">{dealer.rating ? dealer.rating.toFixed(1) : '0.0'}</span>
        </div>
      </div>
    </div>
  );
}
