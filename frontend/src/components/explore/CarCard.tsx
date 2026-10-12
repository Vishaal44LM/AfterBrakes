import { useState } from 'react';
import { Heart } from 'lucide-react';
import { useWishlist } from '../../context/WishlistContext';

export interface Car {
  id: string;
  manufacturer: string;
  model: string;
  fuelType: string;
  transmission: string;
  year: number;
  seats: number;
  odometer: number;
  pricePerDay: number;
  photos: string[];
  dealerName: string;
  dealerId?: string;
  dealerCoordinates?: { lat: number; lng: number };
}

export default function CarCard({ car, onBook }: { car: Car; onBook: (car: Car) => void }) {
  const [currentImage] = useState(0);
  const { isCarInWishlist, toggleWishlistCar } = useWishlist();

  return (
    <div className="flex flex-col group cursor-pointer relative bg-white rounded-2xl p-3 shadow-sm border border-gray-100">
      {/* Heart Wishlist Overlay */}
      <button 
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          toggleWishlistCar(car);
        }}
        className="absolute top-5 right-5 z-10 p-2 bg-black/40 hover:bg-black/60 rounded-full transition-colors backdrop-blur-md"
      >
        <Heart 
          size={18} 
          stroke="white" 
          strokeWidth={2.5} 
          className={`stroke-white drop-shadow-sm transition-transform active:scale-90 ${isCarInWishlist(car.id) ? 'fill-[#2B5CE0]' : 'fill-transparent'}`} 
        />
      </button>

      {/* Image Carousel (Simplified for now with horizontal scroll or absolute positioning) */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl mb-3 bg-gray-200">
        <img 
          src={car.photos[currentImage] || "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&q=80&w=600"} 
          alt={`${car.manufacturer} ${car.model}`}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        {/* Simple pagination dots if multiple photos */}
        {car.photos.length > 1 && (
          <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5 z-10">
            {car.photos.map((_, i) => (
              <div 
                key={i} 
                className={`h-1.5 rounded-full bg-white transition-all ${i === currentImage ? 'w-4 opacity-100' : 'w-1.5 opacity-60'}`} 
              />
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-between items-start mb-1">
        <div>
          <h3 className="font-bold text-gray-900 text-lg leading-tight">{car.manufacturer} {car.model}</h3>
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between pt-3 border-t border-gray-100">
        <div>
          <span className="text-[20px] font-bold text-gray-900">₹{car.pricePerDay.toLocaleString()}</span>
          <span className="text-xs font-medium text-gray-500"> / day</span>
        </div>
        <button 
          type="button"
          onClick={() => onBook(car)}
          className="bg-white hover:bg-[#2B5CE0] text-black hover:text-white border border-gray-300 hover:border-[#2B5CE0] text-sm font-bold py-1.5 px-5 rounded-lg transition-colors"
        >
          View
        </button>
      </div>
    </div>
  );
}
