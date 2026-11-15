import { useState, useEffect } from 'react';
import { Heart, ChevronLeft, ChevronRight } from 'lucide-react';
import { useWishlist } from '../../context/WishlistContext';
import { preloadImages } from '../../utils/imagePreload';

export interface Car {
  id: string;
  manufacturer: string;
  model: string;
  fuelType: string;
  transmission: string;
  year: number;
  seats: number;
  pricePerDay: number;
  discountedPrice?: number;
  depositAmount?: number;
  hourlyRates?: Record<number, number>;
  photos: string[];
  dealerName: string;
  dealerId?: string;
  dealerCoordinates?: { lat: number; lng: number };
  dealerAddress?: string;
  dealerPhone?: string;
  dealerEmail?: string;
  dealerTimingFrom?: string;
  dealerTimingTo?: string;
  dealerShopTimings?: string;
  dealerClosedDates?: string[];
  rcNumber?: string;
  plateNumber?: string;
  variant?: string;
  vehicleType?: 'car' | 'bike';
  cc?: number | string;
  isSanitized?: boolean;
  sanitizationPolicy?: string;
  isBooked?: boolean;
  availabilityStatus?: 'AVAILABLE' | 'BOOKED' | 'MAINTENANCE';
  deliveryOption?: 'self_pickup' | 'delivery_and_pickup';
  airConditioning?: 'Yes' | 'No' | string;
  hasAc?: boolean;
  availableFromDate?: string;
  availableFromTime?: string;
  availableFromText?: string;
}

export default function CarCard({ 
  car, 
  onBook,
  isHourly,
  selectedHours
}: { 
  car: Car; 
  onBook: (car: Car) => void;
  isHourly?: boolean;
  selectedHours?: number;
}) {
  const [currentImage, setCurrentImage] = useState(0);
  const { isCarInWishlist, toggleWishlistCar } = useWishlist();

  const hourlyActive = isHourly ?? (sessionStorage.getItem('explore_is_hourly') === 'true');
  const hoursCount = selectedHours || parseInt(sessionStorage.getItem('explore_hourly_hours') || '1') || 1;
  const isBike = car.vehicleType === 'bike';
  const effectiveHourlyRate = car.hourlyRates?.[1] || Math.round(car.pricePerDay / (isBike ? 6 : 8));
  const totalPackagePrice = hourlyActive 
    ? (car.hourlyRates?.[hoursCount] || effectiveHourlyRate * hoursCount)
    : car.pricePerDay;

  // Discount logic — only apply to daily price (not hourly)
  const hasDiscount = !hourlyActive && car.discountedPrice && car.discountedPrice > 0 && car.discountedPrice < car.pricePerDay;
  const displayedPrice = hasDiscount ? car.discountedPrice! : (hourlyActive ? effectiveHourlyRate : car.pricePerDay);
  const discountPct = hasDiscount ? Math.round(100 - (car.discountedPrice! / car.pricePerDay) * 100) : 0;

  const photos = car.photos && car.photos.length > 0
    ? car.photos
    : ["https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&q=80&w=600"];

  useEffect(() => {
    if (photos.length > 1) {
      preloadImages(photos);
    }
  }, [photos]);

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentImage(prev => (prev === 0 ? photos.length - 1 : prev - 1));
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentImage(prev => (prev === photos.length - 1 ? 0 : prev + 1));
  };

  if (car.availabilityStatus === 'MAINTENANCE') {
    return null;
  }

  return (
    <div 
      onClick={() => onBook(car)}
      className="flex flex-col group cursor-pointer relative bg-white rounded-2xl p-3 shadow-sm border border-gray-100 font-sans"
    >

      {/* Heart Wishlist Overlay */}
      <button 
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          toggleWishlistCar(car);
        }}
        className="absolute top-5 right-5 z-20 p-2 bg-black/40 hover:bg-black/60 rounded-full transition-colors backdrop-blur-md"
      >
        <Heart 
          size={18} 
          stroke="white" 
          strokeWidth={2.5} 
          className={`stroke-white drop-shadow-sm transition-transform active:scale-90 ${isCarInWishlist(car.id) ? 'fill-[#2B5CE0]' : 'fill-transparent'}`} 
        />
      </button>

      {/* Image Carousel */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl mb-3 bg-gray-900">
        <img 
          src={photos[currentImage]} 
          alt={`${car.manufacturer} ${car.model}`}
          loading="eager"
          decoding="async"
          {...({ fetchPriority: 'high' } as any)}
          className="w-full h-full object-cover transition-opacity duration-150"
        />

        {/* Discount badge overlay */}
        {hasDiscount && (
          <div className="absolute top-2 left-2 z-10 bg-[#2B5CE0] text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow">
            {discountPct}% OFF
          </div>
        )}

        {/* Carousel Prev/Next Arrows */}
        {photos.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              className="absolute left-2 top-1/2 -translate-y-1/2 z-10 p-1.5 rounded-full bg-black/40 hover:bg-black/70 text-white backdrop-blur-sm opacity-80 group-hover:opacity-100 transition-all active:scale-90"
              aria-label="Previous image"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="absolute right-2 top-1/2 -translate-y-1/2 z-10 p-1.5 rounded-full bg-black/40 hover:bg-black/70 text-white backdrop-blur-sm opacity-80 group-hover:opacity-100 transition-all active:scale-90"
              aria-label="Next image"
            >
              <ChevronRight size={16} />
            </button>
          </>
        )}

        {/* Pagination dots if multiple photos */}
        {photos.length > 1 && (
          <div className="absolute bottom-2.5 left-0 right-0 flex justify-center gap-1.5 z-10">
            {photos.map((_, i) => (
              <button
                type="button"
                key={i}
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentImage(i);
                }}
                className={`h-1.5 rounded-full bg-white transition-all ${
                  i === currentImage ? 'w-4 opacity-100' : 'w-1.5 opacity-60 hover:opacity-90'
                }`}
                aria-label={`Go to photo ${i + 1}`}
              />
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-between items-start mb-1">
        <div>
          <h3 className="font-bold text-gray-900 text-lg leading-tight">{car.manufacturer} {car.model}</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {car.year} • {car.fuelType} • {car.transmission}{car.vehicleType !== 'bike' ? ` • ${(car.hasAc !== false && car.airConditioning !== 'No') ? 'AC' : 'Non-AC'}` : ''}
          </p>
          {car.isBooked && (
            <div className="flex items-center gap-1.5 mt-1.5">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 border border-amber-500/30 shrink-0">
                Booked
              </span>
              <span className="text-[11px] text-gray-500 font-medium truncate">
                Available on {car.availableFromText || car.availableFromDate}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between pt-3 border-t border-gray-100">
        <div>
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className={`text-[20px] font-bold ${hasDiscount ? 'text-[#60A5FA]' : 'text-gray-900'}`}>
              ₹{displayedPrice.toLocaleString()}
            </span>
            {hasDiscount && (
              <span className="text-[13px] text-gray-400 line-through font-medium">
                ₹{car.pricePerDay.toLocaleString()}
              </span>
            )}
            <span className="text-xs font-medium text-gray-500">
              {hourlyActive ? ' / hr' : ' / day'}
            </span>
          </div>
          {hourlyActive && hoursCount > 1 && (
            <span className="text-[11px] text-gray-400 block font-medium">
              ₹{totalPackagePrice.toLocaleString()} for {hoursCount} hrs
            </span>
          )}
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
