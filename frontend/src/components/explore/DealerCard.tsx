import { Star, Heart } from 'lucide-react';
import type { Dealer } from '../../services/exploreService';
import { useWishlist } from '../../context/WishlistContext';

export default function DealerCard({ dealer, onClick }: { dealer: Dealer, onClick: () => void }) {
  const { isDealerInWishlist, toggleWishlistDealer } = useWishlist();
  const isWishlisted = isDealerInWishlist(dealer.id);

  return (
    <div onClick={onClick} className="bg-[#252525] rounded-2xl p-3 cursor-pointer group flex flex-col gap-3 transition-all duration-200 hover:bg-[#2C2C2C] hover:-translate-y-0.5 shadow-sm">
      <div className="relative aspect-square sm:aspect-[4/3] overflow-hidden rounded-xl bg-gray-800">
        <img 
          src={dealer.image} 
          alt={dealer.name} 
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute top-3 left-3 bg-white/90 backdrop-blur px-3 py-1.5 rounded-full text-[11px] font-bold text-black shadow-sm uppercase tracking-wider">
          {dealer.cars.length} {dealer.cars.length === 1 ? 'Car' : 'Cars'}
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlistDealer(dealer);
          }}
          className="absolute top-3 right-3 p-2 bg-black/40 hover:bg-black/60 rounded-full transition-colors backdrop-blur-md"
        >
          <Heart 
            size={18} 
            stroke="white" 
            strokeWidth={2.5} 
            className={`stroke-white drop-shadow-sm transition-transform active:scale-90 ${isWishlisted ? 'fill-[#2B5CE0]' : 'fill-transparent'}`} 
          />
        </button>
      </div>
      
      <div className="flex justify-between items-start px-1 pb-1">
        <div>
          <h3 className="font-bold text-[17px] text-white leading-tight">{dealer.name}</h3>
          <p className="text-gray-400 text-sm mt-0.5">
            {dealer.location}
            {dealer.distanceKm !== undefined && (
              <span className="text-gray-400 font-medium"> • {dealer.distanceKm} km away</span>
            )}
          </p>
          <p className="text-gray-400 text-sm mt-1">Starting at <span className="text-white font-semibold">₹{dealer.startingPrice}</span> / day</p>
        </div>
        <div className="flex items-center gap-1.5 text-white">
          <Star size={14} className="fill-white" />
          <span className="text-sm font-semibold">{dealer.rating}</span>
        </div>
      </div>
    </div>
  );
}
