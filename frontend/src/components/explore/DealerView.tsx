import { useState, useMemo } from 'react';
import CatalogPhoto from '../common/CatalogPhoto';
import { ArrowLeft, Search, Heart, X, MapPin, ExternalLink, Share2 } from 'lucide-react';
import type { Dealer } from '../../services/exploreService';
import type { Car } from './CarCard';
import DealerShareModal from './DealerShareModal';
import { useWishlist } from '../../context/WishlistContext';
import { getDealerShopMapUrl } from '../../utils/maps';
import { describeUnavailableDates } from '../../utils/dateUtils';
import BookedDates from './BookedDates';
import { EAGER_LISTING_PHOTOS, LISTING_PHOTO_WIDTH } from '../../utils/imagePreload';

const availabilityLabels: Record<NonNullable<Car['availabilityStatus']>, string> = {
  AVAILABLE: 'Available',
  NOT_AVAILABLE: 'Not Available',
  MAINTENANCE: 'Maintenance',
  BOOKED: 'Booked',
};

interface DealerListingsProps {
  dealer: Dealer;
  onBack: () => void;
  onCarClick: (car: Car) => void;
  wishlist?: Pick<ReturnType<typeof useWishlist>, 'isCarInWishlist' | 'toggleWishlistCar'>;
}

export default function DealerView(props: Omit<DealerListingsProps, 'wishlist'>) {
  const wishlist = useWishlist();
  return <DealerListings {...props} wishlist={wishlist} />;
}

export function DealerListings({ dealer, onBack, onCarClick, wishlist }: DealerListingsProps) {
  const preview = !wishlist;
  const [searchQuery, setSearchQuery] = useState('');
  const [shareOpen, setShareOpen] = useState(false);

  const filteredCars = useMemo(() => {
    const allCars = dealer.cars;
    const query = searchQuery.trim().toLowerCase();
    if (!query) return allCars;

    return allCars.filter(car => {
      const fullTitle = `${car.manufacturer} ${car.model}`.toLowerCase();
      const manufacturer = car.manufacturer.toLowerCase();
      const model = car.model.toLowerCase();
      const fuel = (car.fuelType || '').toLowerCase();
      const trans = (car.transmission || '').toLowerCase();
      const year = (car.year || '').toString();
      const seats = `${car.seats || ''} seater`;
      const price = (car.pricePerDay || '').toString();

      return (
        fullTitle.includes(query) ||
        manufacturer.includes(query) ||
        model.includes(query) ||
        fuel.includes(query) ||
        trans.includes(query) ||
        year.includes(query) ||
        seats.includes(query) ||
        price.includes(query)
      );
    });
  }, [dealer.cars, searchQuery]);

  const exactLat = dealer.coordinates?.lat ?? dealer.cars?.[0]?.dealerCoordinates?.lat;
  const exactLng = dealer.coordinates?.lng ?? dealer.cars?.[0]?.dealerCoordinates?.lng;
  const exactAddress = dealer.fullAddress || dealer.address || dealer.cars?.[0]?.dealerAddress || dealer.location;
  const shopMapUrl = getDealerShopMapUrl(exactLat, exactLng, dealer.name, exactAddress);

  return (
    <div 
      className="fixed inset-0 z-50 bg-[#1E1E1E] overflow-y-auto animate-in fade-in slide-in-from-bottom-8 min-h-[100dvh]"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 2rem)' }}
    >
      {/* Sticky Header */}
      <div 
        className="sticky top-0 z-10 bg-[#1E1E1E] px-4 py-3.5 border-b border-gray-800 flex items-center gap-4"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
      >
        <button type="button" onClick={onBack} aria-label="Back" className="p-2 -ml-2 rounded-full hover:bg-gray-800 transition-colors cursor-pointer">
          <ArrowLeft size={24} className="text-white" />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="font-bold text-lg text-white truncate">{dealer.name}</h1>
          <a
            href={shopMapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 mt-0.5"
            title={`View ${dealer.name}'s exact shop location on Google Maps`}
          >
            <MapPin size={11} className="shrink-0" />
            <span className="truncate">{dealer.location}</span>
            <ExternalLink size={10} className="shrink-0 text-gray-400" />
          </a>
        </div>
        {!preview && (
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label={`Share ${dealer.name}`}
            className="p-2 rounded-full bg-black/60 hover:bg-black/80 text-white transition-colors shrink-0"
          >
            <Share2 size={17} stroke="white" strokeWidth={2.2} className="text-white" />
          </button>
        )}
      </div>

      <div className="p-4 sm:p-6 pb-24 max-w-5xl mx-auto">
        {!preview && (
          <div className="mb-6 flex items-center gap-3 bg-[#2A2A2A] rounded-2xl px-4 py-3 border border-gray-700 focus-within:border-gray-500 transition-colors">
            <Search size={20} className="text-gray-400 shrink-0" />
            <input
              type="text"
              aria-label="Search vehicles in this shop"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent border-none text-white focus:outline-none w-full placeholder:text-gray-500 text-sm sm:text-base"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="p-1 rounded-full hover:bg-gray-700 text-gray-400 hover:text-white transition-colors shrink-0"
              >
                <X size={16} />
              </button>
            )}
          </div>
        )}

        {preview && filteredCars.length === 0 ? (
          <p className="rounded-2xl border border-gray-800 p-6 text-center text-sm text-gray-400">This dealership has no published listings.</p>
        ) : filteredCars.length === 0 ? (
          <div className="text-center py-16 px-4">
            <div className="w-14 h-14 rounded-full bg-gray-800 flex items-center justify-center mx-auto mb-4 text-gray-400">
              <Search size={24} />
            </div>
            <h3 className="text-lg font-bold text-white mb-1">No cars found</h3>
            <p className="text-sm text-gray-400 max-w-xs mx-auto mb-4">
              We couldn't find any cars matching "{searchQuery}" at {dealer.name}.
            </p>
            <button
              onClick={() => setSearchQuery('')}
              className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-full text-sm font-medium transition-colors"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {filteredCars.map((car, index) => (
              <div 
                key={car.id} 
                className="bg-[#2A2A2A] rounded-2xl overflow-hidden border border-gray-800 cursor-pointer group flex flex-col"
                onClick={() => onCarClick(car)}
              >
                <div className="aspect-square w-full bg-gray-800 overflow-hidden relative">
                   <CatalogPhoto
                     src={car.photos?.[0]}
                     alt={`${car.manufacturer} ${car.model} rental at ${dealer.name}`}
                     imageWidth={LISTING_PHOTO_WIDTH}
                     loading={index < EAGER_LISTING_PHOTOS ? 'eager' : 'lazy'}
                     className="w-full h-full object-cover transition-opacity duration-150" 
                   />
                   <div className="absolute top-2 left-2 bg-white/90 px-2 py-1 rounded text-[10px] font-bold text-black uppercase tracking-wider shadow-sm">
                     {car.fuelType}
                   </div>
                   {wishlist && <button
                     onClick={(e) => {
                       e.stopPropagation();
                       wishlist.toggleWishlistCar(car);
                     }}
                     className="absolute top-2 right-2 p-1.5 bg-black/40 hover:bg-black/60 rounded-full transition-colors backdrop-blur-md"
                   >
                     <Heart 
                       size={18} 
                       stroke="white" 
                       strokeWidth={2.5} 
                       className={`stroke-white drop-shadow-sm transition-transform active:scale-90 ${wishlist.isCarInWishlist(car.id) ? 'fill-[#2B5CE0]' : 'fill-transparent'}`}
                     />
                   </button>}
                </div>
                <div className="p-3 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-bold text-[15px] text-white leading-tight mb-0.5">{car.manufacturer} {car.model}</h3>
                    {preview && car.availabilityStatus && !describeUnavailableDates(car.availabilityStatus, car.unavailableDates) && (
                      <p className="mb-1 text-xs font-medium text-gray-300">{car.unavailableDates ? 'Available' : availabilityLabels[car.availabilityStatus]}</p>
                    )}
                    <p className="text-[11px] text-gray-400 mb-1">
                      {car.year} • {car.fuelType} • {car.transmission}{car.vehicleType !== 'bike' ? ` • ${(car.hasAc !== false && car.airConditioning !== 'No') ? 'AC' : 'Non-AC'}` : ''}
                    </p>
                    <BookedDates car={car} />
                  </div>

                  <div className="mt-auto pt-2 flex items-center justify-between border-t border-gray-800">
                    {(() => {
                      const hourlyActive = !preview && sessionStorage.getItem('explore_is_hourly') === 'true';
                      const hoursCount = hourlyActive ? parseInt(sessionStorage.getItem('explore_hourly_hours') || '1') || 1 : 1;
                      const isBike = car.vehicleType === 'bike';
                      const rate1hr = car.hourlyRates?.[1] || Math.round(car.pricePerDay / (isBike ? 6 : 8));
                      const hasDiscount = !hourlyActive && car.discountedPrice && car.discountedPrice > 0 && car.discountedPrice < car.pricePerDay;
                      const discountedDisplay = hasDiscount ? car.discountedPrice! : (hourlyActive ? rate1hr : car.pricePerDay);
                      const displayUnit = hourlyActive ? '/hr' : '/day';
                      const discountPct = hasDiscount ? Math.round(100 - (car.discountedPrice! / car.pricePerDay) * 100) : 0;

                      return (
                        <div>
                          <div className="flex items-baseline gap-1 flex-wrap">
                            <p className={`font-bold text-base font-sans ${hasDiscount ? 'text-[#60A5FA]' : 'text-white'}`}>
                              ₹{discountedDisplay.toLocaleString()}
                            </p>
                            {hasDiscount && (
                              <span className="text-[11px] text-gray-500 line-through font-sans">
                                ₹{car.pricePerDay.toLocaleString()}
                              </span>
                            )}
                            <span className="text-[11px] font-normal text-gray-400">{displayUnit}</span>
                          </div>
                          {hasDiscount && (
                            <span className="text-[9px] font-bold text-white bg-[#2B5CE0] px-2 py-0.5 rounded-full uppercase tracking-wide mt-1 inline-block shadow-sm">
                              {discountPct}% OFF
                            </span>
                          )}
                          {hourlyActive && hoursCount > 1 && (
                            <span className="text-[10px] text-gray-400 block font-sans">
                              ₹{(car.hourlyRates?.[hoursCount] || rate1hr * hoursCount).toLocaleString()} for {hoursCount}h
                            </span>
                          )}
                        </div>
                      );
                    })()}
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        onCarClick(car);
                      }}
                      className="px-3 py-1.5 rounded-lg font-bold text-sm bg-white text-black group-hover:bg-[#2B5CE0] group-hover:text-white transition-colors border border-gray-300 group-hover:border-[#2B5CE0]"
                    >
                      View
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {shareOpen && (
        <DealerShareModal dealer={dealer} onClose={() => setShareOpen(false)} />
      )}
    </div>
  );
}
