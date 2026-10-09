import { useState } from 'react';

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
}

export default function CarCard({ car, onBook }: { car: Car; onBook: (car: Car) => void }) {
  const [currentImage, setCurrentImage] = useState(0);

  return (
    <div className="flex flex-col group cursor-pointer relative bg-white rounded-2xl p-3 shadow-sm border border-gray-100">
      {/* Save Button Overlay */}
      <button className="absolute top-6 right-6 z-10 bg-black/50 backdrop-blur-sm text-white px-3 py-1 rounded-full text-xs font-bold hover:bg-black/70 transition-colors">
        Save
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
          <p className="text-gray-500 text-sm mt-0.5">{car.year} • {car.transmission} • {car.fuelType}</p>
        </div>
      </div>
      
      <div className="flex flex-wrap gap-2 my-2 text-xs font-semibold text-gray-600">
        <span className="bg-gray-100 px-2 py-1 rounded-md">{car.seats} Seats</span>
        <span className="bg-gray-100 px-2 py-1 rounded-md">{car.odometer.toLocaleString()} km</span>
      </div>

      <div className="mt-2 flex items-center justify-between pt-2 border-t border-gray-100">
        <div>
          <span className="text-[22px] font-bold text-gray-900">₹{car.pricePerDay.toLocaleString()}</span>
          <span className="text-sm font-medium text-gray-500"> / day</span>
        </div>
        <button 
          onClick={() => onBook(car)}
          className="bg-[#2B5CE0] hover:bg-blue-700 text-white text-sm font-bold py-2 px-6 rounded-lg transition-colors"
        >
          Book
        </button>
      </div>
    </div>
  );
}
