import { useState } from 'react';
import CatalogPhoto, { resizePhoto } from '../common/CatalogPhoto';
import { X, Heart, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Car } from './CarCard';
import { useDelivery } from '../../context/DeliveryContext';
import { useWishlist } from '../../context/WishlistContext';
import { preloadImage } from '../../utils/imagePreload';
import RcPlateBadge from '../common/RcPlateBadge';
import BookedDates from './BookedDates';

export default function CarDetailModal({ 
  car, 
  onClose,
  onBook
}: { 
  car: Car; 
  onClose: () => void;
  onBook: () => void;
}) {
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);
  const {
    checkDealerEligibility,
    isDeliverySelected,
    setIsDeliverySelected,
    openMapModal
  } = useDelivery();
  const { isCarInWishlist, toggleWishlistCar } = useWishlist();
  const eligibility = checkDealerEligibility(car.dealerCoordinates);

  const photos = car.photos ?? [];

  const handlePrevPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentPhotoIndex(prev => (prev === 0 ? photos.length - 1 : prev - 1));
  };

  const handleNextPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentPhotoIndex(prev => (prev === photos.length - 1 ? 0 : prev + 1));
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/80 animate-in fade-in">
      <div 
        className="w-full sm:max-w-md h-[92dvh] sm:h-auto sm:max-h-[90dvh] bg-[#1E1E1E] sm:rounded-3xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-full sm:zoom-in-95 rounded-t-3xl border border-gray-800 font-sans"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        
        {/* Image Header with Carousel */}
        <div className="relative h-64 sm:h-72 w-full shrink-0 bg-gray-900 group">
          <CatalogPhoto
            src={photos[currentPhotoIndex]}
            alt={car.model}
            loading="eager"
            fetchPriority="high"
            imageWidth={1024}
            onLoad={() => {
              const nextPhoto = photos[(currentPhotoIndex + 1) % photos.length];
              if (photos.length > 1 && nextPhoto) preloadImage(resizePhoto(nextPhoto, 1024));
            }}
            className="w-full h-full object-cover transition-opacity duration-150" 
          />

          {/* Carousel Arrows */}
          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={handlePrevPhoto}
                className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/50 hover:bg-black/80 text-white backdrop-blur-md transition-all active:scale-90 z-20"
                aria-label="Previous image"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                onClick={handleNextPhoto}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/50 hover:bg-black/80 text-white backdrop-blur-md transition-all active:scale-90 z-20"
                aria-label="Next image"
              >
                <ChevronRight size={20} />
              </button>

              {/* Dots */}
              <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5 z-20">
                {photos.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setCurrentPhotoIndex(i)}
                    className={`h-2 rounded-full bg-white transition-all ${
                      i === currentPhotoIndex ? 'w-5 opacity-100' : 'w-2 opacity-50 hover:opacity-80'
                    }`}
                    aria-label={`Photo ${i + 1}`}
                  />
                ))}
              </div>
            </>
          )}

          <button
            type="button"
            onClick={() => toggleWishlistCar(car)}
            className="absolute top-4 right-14 p-2 bg-black/40 hover:bg-black/60 backdrop-blur-md rounded-full transition-colors z-20"
          >
            <Heart 
              size={18} 
              stroke="white" 
              strokeWidth={2.5} 
              className={`stroke-white drop-shadow-sm transition-transform active:scale-90 ${isCarInWishlist(car.id) ? 'fill-[#2B5CE0]' : 'fill-transparent'}`} 
            />
          </button>
          <button 
            onClick={onClose}
            className="absolute top-4 right-4 p-2 bg-black/50 hover:bg-black/80 backdrop-blur-md rounded-full text-white transition-colors z-20"
          >
            <X size={20} />
          </button>
        </div>

        {/* Details Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <div className="flex justify-between items-start mb-4">
            <div>
              <h2 className="text-2xl font-bold text-white leading-tight">{car.manufacturer} {car.model}</h2>
            </div>
          </div>

          {/* Complete Vehicle Specifications Card */}
          <div className="mb-5 rounded-2xl bg-[#111111] border border-gray-800 p-3.5 space-y-2 text-xs shadow-sm">
            <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">Vehicle Specifications</div>
            {(car.rcNumber || car.plateNumber) && (
              <div className="flex justify-between items-center py-1 border-b border-gray-800/60">
                <span className="text-gray-400">RC Plate</span>
                <RcPlateBadge plateNumber={car.rcNumber || car.plateNumber} size="sm" />
              </div>
            )}
            {car.year && (
              <div className="flex justify-between items-center py-1 border-b border-gray-800/60">
                <span className="text-gray-400">Year</span>
                <span className="text-white font-medium">{car.year}</span>
              </div>
            )}
            {car.vehicleType !== 'bike' && (
              <div className="flex justify-between items-center py-1 border-b border-gray-800/60">
                <span className="text-gray-400">Transmission</span>
                <span className="text-white font-medium">{car.transmission}</span>
              </div>
            )}
            <div className="flex justify-between items-center py-1 border-b border-gray-800/60">
              <span className="text-gray-400">Fuel Type</span>
              <span className="text-white font-medium">{car.fuelType}</span>
            </div>
            {car.vehicleType !== 'bike' && (
              <div className="flex justify-between items-center py-1 border-b border-gray-800/60">
                <span className="text-gray-400">Seating Capacity</span>
                <span className="text-white font-medium">{car.seats} Passengers</span>
              </div>
            )}
            {car.vehicleType !== 'bike' && car.variant && (
              <div className="flex justify-between items-center py-1 border-b border-gray-800/60">
                <span className="text-gray-400">Variant</span>
                <span className="text-white font-medium">{car.variant}</span>
              </div>
            )}
            {car.vehicleType !== 'bike' && (
              <div className="flex justify-between items-center py-1">
                <span className="text-gray-400">Air Conditioning</span>
                <span className="text-white font-medium">
                  {(car.hasAc !== false && car.airConditioning !== 'No') ? 'Yes' : 'No'}
                </span>
              </div>
            )}
            {car.depositAmount ? (
              <div className="flex justify-between items-center py-1 border-t border-gray-800/60 pt-1">
                <span className="text-gray-400">Security Deposit</span>
                <span className="text-white font-medium">₹{car.depositAmount.toLocaleString()}</span>
              </div>
            ) : null}
          </div>

          {/* Delivery & Pickup Section: Available for both cars and bikes if dealer opted for delivery & pickup */}
          {car.deliveryOption === 'self_pickup' ? null : (
          <div className="mb-5 rounded-2xl bg-[#2A2A2A] border border-gray-700 overflow-hidden">
            {eligibility.status === 'unavailable' && (
              <div
                onClick={() => openMapModal(car.dealerCoordinates, 'delivery', car.dealerName)}
                className="p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-[#323232] active:scale-[0.99] transition-all cursor-pointer group"
              >
                <div>
                  <h4 className="text-sm font-bold text-white leading-tight">Doorstep Delivery & Pickup</h4>
                  <p className="text-xs text-gray-400 mt-1">Check availability near you</p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openMapModal(car.dealerCoordinates, 'delivery', car.dealerName);
                  }}
                  className="text-xs font-bold text-white bg-[#2B5CE0] group-hover:bg-blue-600 px-4 py-2.5 rounded-xl shrink-0 transition-colors whitespace-nowrap"
                >
                  Choose on map
                </button>
              </div>
            )}

            {eligibility.status === 'eligible' && (
              <div className="p-3.5 sm:p-4 space-y-3">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#2B5CE0]" />
                    <span className="text-xs font-bold text-white">Delivery Available</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openMapModal(car.dealerCoordinates, 'delivery', car.dealerName)}
                    className="text-xs text-white hover:text-gray-300 font-semibold transition-colors"
                  >
                    Change on map
                  </button>
                </div>

                {/* Delivery checkbox */}
                <label 
                  className="pt-1 flex items-center justify-between cursor-pointer select-none"
                >
                  <span className="text-xs font-bold text-white">
                    Add Delivery & Pickup — <span className="text-white">₹350</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={isDeliverySelected}
                    onChange={(e) => setIsDeliverySelected(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-[#2B5CE0] focus:ring-[#2B5CE0] cursor-pointer"
                  />
                </label>
              </div>
            )}

            {eligibility.status === 'ineligible' && (
              <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-bold text-gray-300 block">Out of Delivery Range</span>
                </div>
                <button
                  type="button"
                  onClick={() => openMapModal(car.dealerCoordinates)}
                  className="text-xs font-bold text-white bg-[#2B5CE0] hover:bg-blue-600 px-3.5 py-2 rounded-xl transition-colors shrink-0 whitespace-nowrap"
                >
                  Change on map
                </button>
              </div>
            )}
          </div>
          )}

          {/* Car features list */}
          <ul className="space-y-2.5 mb-4 font-sans">
            <li className="flex items-center gap-2.5 text-xs sm:text-sm text-gray-300">
              <span className="text-[#2B5CE0] font-bold">✓</span> {car.sanitizationPolicy ? car.sanitizationPolicy.replace(/Deep cleaned/gi, 'Cleaned') : 'Cleaned & Safety Checked'}
            </li>
            <li className="flex items-center gap-2.5 text-xs sm:text-sm text-gray-300">
              <span className="text-[#2B5CE0] font-bold">✓</span> Verified RC registration &amp; comprehensive coverage
            </li>
          </ul>
        </div>

        <div className="shrink-0 px-4 sm:px-5"><BookedDates car={car} /></div>

        {/* Sticky Footer */}
        {(() => {
          const hourlyActive = sessionStorage.getItem('explore_is_hourly') === 'true';
          const hoursCount = parseInt(sessionStorage.getItem('explore_hourly_hours') || '1') || 1;
          const isBike = car.vehicleType === 'bike';
          const rate1hr = car.hourlyRates?.[1] || Math.round(car.pricePerDay / (isBike ? 6 : 8));
          const totalPackage = hourlyActive ? (car.hourlyRates?.[hoursCount] || rate1hr * hoursCount) : car.pricePerDay;
          const hasDiscount = !hourlyActive && car.discountedPrice && car.discountedPrice > 0 && car.discountedPrice < car.pricePerDay;
          const displayPrice = hasDiscount ? car.discountedPrice! : (hourlyActive ? rate1hr : car.pricePerDay);
          const discountPct = hasDiscount ? Math.round(100 - (car.discountedPrice! / car.pricePerDay) * 100) : 0;

          return (
            <div className="p-4 sm:p-5 bg-[#1E1E1E]/95 backdrop-blur-md border-t border-gray-800 flex items-center justify-between shrink-0 font-sans">
              <div>
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <p className={`text-2xl font-bold flex items-baseline gap-1 ${hasDiscount ? 'text-[#60A5FA]' : 'text-white'}`}>
                    ₹{displayPrice.toLocaleString()}
                    <span className="text-xs font-normal text-gray-400">{hourlyActive ? '/hr' : '/day'}</span>
                  </p>
                  {hasDiscount && (
                    <span className="text-sm text-gray-500 line-through font-medium">₹{car.pricePerDay.toLocaleString()}</span>
                  )}
                  {hasDiscount && (
                    <span className="text-[10px] font-bold text-white bg-[#2B5CE0] px-2 py-0.5 rounded-full shadow-sm">
                      {discountPct}% OFF
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-400">
                  {hourlyActive
                    ? `₹${totalPackage.toLocaleString()} for ${hoursCount} hrs • ${car.deliveryOption !== 'self_pickup' && isDeliverySelected && eligibility.eligible ? '+ ₹350 Delivery & Pickup' : 'self-pickup'}`
                    : (car.deliveryOption !== 'self_pickup' && isDeliverySelected && eligibility.eligible ? '+ ₹350 Delivery & Pickup' : 'per day • self-pickup')}
                </p>
              </div>
              <button 
                onClick={onBook}
                className="bg-[#2B5CE0] hover:bg-blue-700 text-white font-bold py-2.5 px-6 rounded-xl transition-colors text-sm font-sans shrink-0"
              >
                {car.isBooked ? 'Check times' : 'Book Now'}
              </button>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
