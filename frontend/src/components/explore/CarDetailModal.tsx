import { X, Check, Heart } from 'lucide-react';
import type { Car } from './CarCard';
import { useDelivery } from '../../context/DeliveryContext';
import { useWishlist } from '../../context/WishlistContext';

export default function CarDetailModal({ 
  car, 
  onClose,
  onBook
}: { 
  car: Car; 
  onClose: () => void;
  onBook: () => void;
}) {
  const {
    deliveryLocation,
    pickupLocation,
    sameAsDelivery,
    checkDealerEligibility,
    isDeliverySelected,
    setIsDeliverySelected,
    openMapModal
  } = useDelivery();
  const { isCarInWishlist, toggleWishlistCar } = useWishlist();
  const eligibility = checkDealerEligibility(car.dealerCoordinates);

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/80 animate-in fade-in">
      <div className="w-full sm:max-w-md h-[90vh] sm:h-auto sm:max-h-[90vh] bg-[#1E1E1E] sm:rounded-3xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-full sm:zoom-in-95 rounded-t-3xl border border-gray-800 font-sans">
        
        {/* Image Header */}
        <div className="relative h-64 sm:h-72 w-full shrink-0 bg-gray-800">
          <img src={car.photos[0]} alt={car.model} className="w-full h-full object-cover" />
          <button
            type="button"
            onClick={() => toggleWishlistCar(car)}
            className="absolute top-4 right-14 p-2 bg-black/40 hover:bg-black/60 backdrop-blur-md rounded-full transition-colors"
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
            className="absolute top-4 right-4 p-2 bg-black/50 hover:bg-black/80 backdrop-blur-md rounded-full text-white transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Details Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <div className="flex justify-between items-start mb-4">
            <div>
              <h2 className="text-2xl font-bold text-white mb-1">{car.manufacturer} {car.model}</h2>
              <p className="text-gray-400">{car.dealerName}</p>
            </div>
          </div>
          
          <div className="flex gap-2 flex-wrap mb-6">
            <span className="px-3 py-1 bg-[#2A2A2A] rounded-full text-xs font-semibold text-gray-300 border border-gray-700">{car.transmission}</span>
            <span className="px-3 py-1 bg-[#2A2A2A] rounded-full text-xs font-semibold text-gray-300 border border-gray-700">{car.fuelType}</span>
            <span className="px-3 py-1 bg-[#2A2A2A] rounded-full text-xs font-semibold text-gray-300 border border-gray-700">{car.seats} Seats</span>
            <span className="px-3 py-1 bg-[#2A2A2A] rounded-full text-xs font-semibold text-gray-300 border border-gray-700">{car.year}</span>
          </div>

          {/* Delivery & Pickup Section */}
          <div className="mb-6 rounded-2xl bg-[#2A2A2A] border border-gray-700 overflow-hidden">
            {eligibility.status === 'unavailable' && (
              <div
                onClick={() => openMapModal(car.dealerCoordinates)}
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
                    openMapModal(car.dealerCoordinates);
                  }}
                  className="text-xs font-bold text-white bg-[#2B5CE0] group-hover:bg-blue-600 px-4 py-2.5 rounded-xl shrink-0 transition-colors shadow-md shadow-blue-900/30 whitespace-nowrap"
                >
                  Choose on map
                </button>
              </div>
            )}

            {eligibility.status === 'eligible' && (
              <div className="p-3.5 sm:p-4 space-y-3">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span className="text-xs font-bold text-emerald-400">Delivery Available (Within 5 km)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openMapModal(car.dealerCoordinates)}
                    className="text-xs text-[#2B5CE0] hover:underline font-semibold"
                  >
                    Change on map
                  </button>
                </div>

                {/* Locations preview */}
                <div className="p-2.5 bg-[#1C1C1C] rounded-xl border border-gray-750 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-gray-400 shrink-0">Dropoff:</span>
                    <span className="text-white font-medium truncate text-right">
                      {deliveryLocation?.address} ({eligibility.deliveryDistanceKm} km)
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-gray-400 shrink-0">Return:</span>
                    <span className="text-white font-medium truncate text-right">
                      {sameAsDelivery ? 'Same as dropoff' : `${pickupLocation?.address} (${eligibility.pickupDistanceKm} km)`}
                    </span>
                  </div>
                </div>

                <label 
                  className="pt-2 border-t border-gray-700/80 flex items-center justify-between cursor-pointer select-none"
                >
                  <span className="text-xs font-bold text-white">
                    Add Delivery & Pickup — <span className="text-[#2B5CE0]">₹350</span>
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
                  <span className="text-xs font-bold text-amber-400 block">Out of Delivery Range</span>
                  <p className="text-[11px] text-gray-400 mt-0.5 leading-snug">
                    {eligibility.message || 'Exceeds 5 km limit'} • Self-pickup only
                  </p>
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

          {/* Car features list */}
          <ul className="space-y-3 mb-4">
            <li className="flex items-center gap-3 text-sm text-gray-300">
              <Check size={18} className="text-[#2B5CE0] shrink-0" /> Regularly serviced & sanitized
            </li>
            <li className="flex items-center gap-3 text-sm text-gray-300">
              <Check size={18} className="text-[#2B5CE0] shrink-0" /> Unlimited kilometers
            </li>
          </ul>
        </div>

        {/* Sticky Footer */}
        <div className="p-4 sm:p-5 bg-[#1E1E1E]/95 backdrop-blur-md border-t border-gray-800 flex items-center justify-between shrink-0">
          <div>
            <p className="text-2xl font-bold text-white">₹{car.pricePerDay}</p>
            <p className="text-xs text-gray-400">
              {isDeliverySelected && eligibility.eligible ? '+ ₹350 Delivery & Pickup' : 'per day • self-pickup'}
            </p>
          </div>
          <button 
            onClick={onBook}
            className="bg-[#2B5CE0] hover:bg-blue-700 text-white font-bold py-3.5 px-10 rounded-2xl transition-colors shadow-lg shadow-blue-900/20"
          >
            Book Now
          </button>
        </div>
      </div>
    </div>
  );
}
