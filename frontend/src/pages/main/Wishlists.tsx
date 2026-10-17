import { useState } from 'react';
import { useWishlist } from '../../context/WishlistContext';
import DealerCard from '../../components/explore/DealerCard';
import DealerView from '../../components/explore/DealerView';
import CarDetailModal from '../../components/explore/CarDetailModal';
import BookingModal from '../../components/explore/BookingModal';
import type { Dealer } from '../../services/exploreService';
import type { Car } from '../../components/explore/CarCard';
import { Heart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function Wishlists() {
  const { wishlistCars, wishlistDealers, toggleWishlistCar } = useWishlist();
  const navigate = useNavigate();

  const [selectedDealer, setSelectedDealer] = useState<Dealer | null>(null);
  const [detailCar, setDetailCar] = useState<Car | null>(null);
  const [bookingCar, setBookingCar] = useState<Car | null>(null);

  // Default to today if they haven't searched yet
  const fallbackDate = new Date().toISOString().slice(0, 10);
  const startDate = sessionStorage.getItem('explore_startDate') || fallbackDate;
  const endDate = sessionStorage.getItem('explore_endDate') || fallbackDate;

  return (
    <div className="px-5 pt-8 pb-24 min-h-screen bg-[#1E1E1E] text-white max-w-md mx-auto w-full">
      <div className="w-full mb-6">
        <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Your Wishlist</h1>
        <p className="text-xs text-gray-400 mt-1">Saved vehicles and favorite partner dealerships</p>
      </div>
      
      {wishlistDealers.length === 0 && wishlistCars.length === 0 ? (
        <div className="flex flex-col items-center justify-center pt-20 text-center">
          <div className="w-16 h-16 bg-[#2A2A2A] rounded-full flex items-center justify-center mb-4">
            <Heart size={28} className="text-gray-500" />
          </div>
          <h2 className="text-xl font-bold mb-2">No saved items</h2>
          <p className="text-gray-400 mb-6">Explore the map and tap the heart icon to save your favorite cars and dealers.</p>
          <button 
            onClick={() => navigate('/explore')}
            className="bg-[#2B5CE0] hover:bg-blue-700 text-white font-bold py-2.5 px-6 rounded-full transition-colors"
          >
            Start Exploring
          </button>
        </div>
      ) : (
        <div className="space-y-10">
          {wishlistDealers.length > 0 && (
            <div>
              <h2 className="text-xl font-bold mb-4">Saved Dealers</h2>
              <div className="grid grid-cols-1 gap-4">
                {wishlistDealers.map(dealer => (
                  <DealerCard 
                    key={dealer.id} 
                    dealer={dealer} 
                    onClick={() => setSelectedDealer(dealer)} 
                  />
                ))}
              </div>
            </div>
          )}

          {wishlistCars.length > 0 && (
            <div>
              <h2 className="text-xl font-bold mb-4">Saved Cars</h2>
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                {wishlistCars.map(car => (
                  <div 
                    key={car.id} 
                    className="bg-[#2A2A2A] rounded-2xl overflow-hidden border border-gray-800 flex flex-col cursor-pointer transition-transform hover:-translate-y-1"
                    onClick={() => setDetailCar(car)}
                  >
                    <div className="aspect-square w-full bg-gray-800 overflow-hidden relative">
                      <img src={car.photos[0]} alt={car.model} className="w-full h-full object-cover" />
                      <div className="absolute top-2 left-2 bg-white/90 px-2 py-1 rounded text-[10px] font-bold text-black uppercase tracking-wider shadow-sm">
                        {car.fuelType}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleWishlistCar(car);
                        }}
                        className="absolute top-2 right-2 p-1.5 bg-black/40 hover:bg-black/60 rounded-full transition-colors backdrop-blur-md"
                      >
                        <Heart 
                          size={18} 
                          stroke="white" 
                          strokeWidth={2.5} 
                          className="stroke-white fill-[#2B5CE0] drop-shadow-sm transition-transform active:scale-90" 
                        />
                      </button>
                    </div>
                    <div className="p-3 flex-1 flex flex-col">
                      <h3 className="font-bold text-[15px] text-white leading-tight mb-1">{car.manufacturer} {car.model}</h3>
                      <p className="text-xs text-gray-400 mb-2">{car.dealerName} • {car.transmission}</p>
                      <div className="mt-auto pt-2">
                        <p className="font-bold text-base text-white">₹{car.pricePerDay} <span className="text-xs font-normal text-gray-400">/day</span></p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {selectedDealer && (
        <DealerView 
          dealer={selectedDealer}
          onBack={() => setSelectedDealer(null)}
          onCarClick={(car) => setDetailCar(car)}
        />
      )}

      {detailCar && (
        <CarDetailModal 
          car={detailCar}
          onClose={() => setDetailCar(null)}
          onBook={() => {
            setBookingCar(detailCar);
          }}
        />
      )}

      {bookingCar && (
        <BookingModal 
          car={bookingCar}
          startDate={startDate}
          endDate={endDate}
          onClose={() => setBookingCar(null)}
        />
      )}
    </div>
  );
}
