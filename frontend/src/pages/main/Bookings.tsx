import { useState, useEffect } from 'react';
import type { Car } from '../../components/explore/CarCard';
import { MapPin, Calendar, CheckCircle2 } from 'lucide-react';

interface Booking {
  id: string;
  car: Car;
  startDate: string;
  endDate: string;
  durationDays: number;
  estimatedTotal: number;
  status: string;
  bookingDate: string;
}

export default function Bookings() {
  const [bookings, setBookings] = useState<Booking[]>([]);

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem('ab_bookings') || '[]');
    setBookings(saved);
  }, []);

  return (
    <div className="p-4 sm:p-6 pt-16 pb-24 h-full bg-[#1E1E1E] min-h-screen text-white overflow-y-auto max-w-md mx-auto w-full">
      <div className="w-full mb-8">
        <h1 className="text-3xl font-bold text-white tracking-tight">Your Bookings</h1>
      </div>
      
      {bookings.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center mt-20">
            <div className="w-16 h-16 bg-gray-800 rounded-full flex items-center justify-center mb-4">
              <Calendar className="text-gray-400" size={32} />
            </div>
            <h2 className="text-xl font-bold mb-2 text-white">No bookings yet</h2>
            <p className="text-gray-400">You don't have any upcoming trips.</p>
          </div>
        ) : (
          <div className="space-y-4">
          {bookings.map((b) => (
            <div key={b.id} className="bg-[#111111] rounded-2xl p-4 shadow-sm border border-gray-800 flex flex-col gap-3">
              
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-xl overflow-hidden bg-gray-800 shrink-0">
                    <img 
                      src={b.car.photos?.[0] || "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&q=80&w=600"} 
                      alt={b.car.model} 
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-white leading-tight mb-0.5">{b.car.manufacturer} {b.car.model}</h3>
                    <p className="text-gray-400 text-xs flex items-center gap-1">
                      <MapPin size={10} /> {b.car.dealerName}
                    </p>
                  </div>
                </div>
                <div className="bg-white text-black text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-sm shrink-0">
                  <CheckCircle2 size={10} />
                  Confirmed
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 bg-[#1A1A1A] p-3 rounded-xl border border-gray-800 mt-1 mb-1 shadow-inner">
                <div className="flex flex-col">
                  <span className="text-[9px] text-gray-500 uppercase font-bold tracking-wider">Fuel</span>
                  <span className="text-[11px] text-gray-300 font-semibold">{b.car.fuelType}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[9px] text-gray-500 uppercase font-bold tracking-wider">Trans</span>
                  <span className="text-[11px] text-gray-300 font-semibold">{b.car.transmission}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[9px] text-gray-500 uppercase font-bold tracking-wider">Seats</span>
                  <span className="text-[11px] text-gray-300 font-semibold">{b.car.seats}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[9px] text-gray-500 uppercase font-bold tracking-wider">Year</span>
                  <span className="text-[11px] text-gray-300 font-semibold">{b.car.year}</span>
                </div>
                <div className="flex flex-col col-span-4 border-t border-gray-800/60 pt-2.5 mt-0.5">
                  <div className="flex justify-between items-center">
                    <span className="text-[9px] text-gray-500 uppercase font-bold tracking-wider">Plate Number</span>
                    <div className="flex items-center gap-1.5 bg-[#2A2A2A] px-2 py-0.5 rounded border border-gray-700 shadow-sm">
                      <div className="w-1.5 h-1.5 rounded-full bg-blue-500"></div>
                      <span className="text-xs text-white font-mono tracking-widest font-bold">{(b.car as any).plateNumber || 'TN 01 AW 8472'}</span>
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="flex justify-between items-end border-t border-gray-800 pt-3">
                <div className="flex flex-col">
                  <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-0.5">Trip Details</span>
                  <span className="font-medium text-xs text-gray-300">{b.startDate} to {b.endDate} &bull; {b.durationDays} Days</span>
                  {(b as any).hasDelivery && (
                    <span className="text-[11px] text-blue-400 font-semibold mt-1">
                      Delivery & Pickup included (₹350) • {(b as any).deliveryLocation?.address}
                    </span>
                  )}
                </div>
                <div className="flex flex-col items-end">
                  <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-0.5">Total</span>
                  <span className="font-bold text-[#2B5CE0] text-lg leading-none">₹{b.estimatedTotal.toLocaleString()}</span>
                </div>
              </div>

              <a 
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.car.dealerName + ' car rental')}`}
                target="_blank"
                rel="noreferrer"
                className="w-full bg-[#1A1A1A] hover:bg-[#222222] text-gray-300 text-xs font-semibold py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 mt-1 border border-gray-800"
              >
                <MapPin size={14} className="text-gray-400" />
                Directions to Dealer
              </a>
              
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
