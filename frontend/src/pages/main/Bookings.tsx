import { useState, useEffect } from 'react';
import type { Car } from '../../components/explore/CarCard';
import { MapPin, Calendar, CheckCircle2, Truck, ExternalLink, Star } from 'lucide-react';
import axios from 'axios';
import { getGmapsDirectionsUrl, getGmapsLocationUrl } from '../../utils/maps';
import TripRatingModal, { isBookingTripEnded } from '../../components/customer/TripRatingModal';

interface Booking {
  id: string;
  car: Car;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  durationDays: number;
  estimatedTotal: number;
  status: string;
  bookingDate: string;
  rated?: boolean;
  rating?: number;
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

function formatPlateNumber(plate?: string): string {
  if (!plate) return 'TN 01 AW 8472';
  const clean = plate.trim().toUpperCase();
  const m = clean.replace(/\s+/g, '').match(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{4})$/);
  if (m) {
    return `${m[1]} ${m[2].padStart(2, '0')} ${m[3]} ${m[4]}`;
  }
  return clean;
}

function formatCrispAddress(raw?: string): string {
  if (!raw) return '';
  if (/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(raw.trim())) return 'Saved Location';
  const parts = raw.split(',').map(p => p.trim()).filter(Boolean);
  const uniqueParts: string[] = [];
  for (const part of parts) {
    const lower = part.toLowerCase();
    const isDup = uniqueParts.some(u => {
      const uLower = u.toLowerCase();
      return uLower === lower || (uLower.length > 3 && lower.includes(uLower)) || (lower.length > 3 && uLower.includes(lower));
    });
    if (!isDup) uniqueParts.push(part);
  }
  if (uniqueParts.length === 0 && parts.length > 0) return parts[0];
  return uniqueParts.slice(0, 2).join(', ');
}

export default function Bookings() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedRatingBooking, setSelectedRatingBooking] = useState<Booking | null>(null);

  useEffect(() => {
    const saved: Booking[] = JSON.parse(localStorage.getItem('ab_bookings') || '[]');

    const refreshWithDealerVehicles = async () => {
      let liveVehicles: any[] = [];

      // 1. Try local cache from dealer
      try {
        const cached = localStorage.getItem('ab_dealer_vehicles');
        if (cached) {
          liveVehicles = JSON.parse(cached);
        }
      } catch {}

      // 2. Fetch live approved vehicles from dealer API
      try {
        const res = await axios.get(`${API_URL}/dealer/public/approved-dealers`);
        if (res.data?.success && Array.isArray(res.data.dealers)) {
          const apiCars = res.data.dealers.flatMap((d: any) => d.cars || []);
          if (apiCars.length > 0) {
            liveVehicles = apiCars;
          }
        }
      } catch (err) {
        console.warn('Could not fetch live dealer vehicles:', err);
      }

      if (saved.length > 0 && liveVehicles.length > 0) {
        const updated = saved.map(b => {
          // Find matching live vehicle
          const match = liveVehicles.find(v => 
            v.id === b.car?.id || 
            (v.manufacturer?.toLowerCase() === b.car?.manufacturer?.toLowerCase() && 
             v.model?.toLowerCase() === b.car?.model?.toLowerCase())
          ) || (liveVehicles.length === 1 ? liveVehicles[0] : null);

          if (match) {
            return {
              ...b,
              car: {
                ...b.car,
                manufacturer: match.manufacturer || b.car.manufacturer,
                model: match.model || b.car.model,
                fuelType: match.fuelType || b.car.fuelType,
                transmission: match.transmission || b.car.transmission,
                seats: match.seats || b.car.seats,
                year: match.year || b.car.year,
                plateNumber: match.rcNumber || match.plateNumber || (b.car as any).plateNumber,
                rcNumber: match.rcNumber || (b.car as any).rcNumber,
                photos: match.photos && match.photos.length > 0 ? match.photos : b.car.photos
              }
            };
          }
          return b;
        });

        setBookings(updated);
        localStorage.setItem('ab_bookings', JSON.stringify(updated));
      } else {
        setBookings(saved);
      }
    };

    refreshWithDealerVehicles();
  }, []);

  return (
    <div className="px-5 pt-8 pb-24 h-full bg-[#1E1E1E] min-h-screen text-white overflow-y-auto max-w-md mx-auto w-full">
      <div className="w-full mb-6">
        <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Your Bookings</h1>
        <p className="text-xs text-gray-400 mt-1">Track and manage your vehicle reservations</p>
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
          {bookings.map((b) => {
            const rawPlate = (b.car as any).rcNumber || (b.car as any).plateNumber || 'PY05M7626';
            const displayPlate = formatPlateNumber(rawPlate);

            // Dropoff coordinates and address
            const dropoffAddr = (b as any).deliveryLocation?.address || (b as any).deliveryAddress;
            const dropoffLat = (b as any).deliveryLocation?.lat ?? (b as any).deliveryLat;
            const dropoffLng = (b as any).deliveryLocation?.lng ?? (b as any).deliveryLng;
            const dropoffGmapsUrl = getGmapsLocationUrl(dropoffLat, dropoffLng, dropoffAddr);

            // Return coordinates and address
            const isSameLoc = (b as any).sameAsDelivery !== false;
            const returnAddr = (b as any).pickupLocation?.address || (b as any).pickupAddress;
            const returnLat = (b as any).pickupLocation?.lat ?? (b as any).pickupLat;
            const returnLng = (b as any).pickupLocation?.lng ?? (b as any).pickupLng;
            const returnGmapsUrl = getGmapsLocationUrl(returnLat, returnLng, returnAddr);

            // Dealer exact directions URL
            const dealerCoords = b.car?.dealerCoordinates || { lat: 12.8534106, lng: 80.0680474 };
            const dealerDirectionsUrl = getGmapsDirectionsUrl(
              dealerCoords.lat,
              dealerCoords.lng,
              b.car?.dealerAddress || (b.car?.dealerName ? `${b.car.dealerName}, Nandhivaram, Guduvancheri` : undefined)
            );

            return (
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
                  {isBookingTripEnded(b) ? (
                    <div className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-sm shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                      Completed
                    </div>
                  ) : (
                    <div className="bg-white text-black text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-sm shrink-0">
                      <CheckCircle2 size={10} />
                      Confirmed
                    </div>
                  )}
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
                        <span className="text-xs text-white font-mono tracking-widest font-bold">{displayPlate}</span>
                      </div>
                    </div>
                  </div>
                </div>
                
                <div className="flex justify-between items-end border-t border-gray-800 pt-3">
                  <div className="flex flex-col flex-1 mr-3 min-w-0">
                    <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-0.5">Trip Details</span>
                    <span className="font-medium text-xs text-gray-300">{b.startDate} to {b.endDate} &bull; {b.durationDays} Days</span>
                    {(b as any).hasDelivery && (
                      <div className="mt-2.5 flex flex-col gap-1.5 bg-[#181818] p-2.5 rounded-xl border border-gray-800">
                        <div className="inline-flex items-center gap-1.5 text-blue-400 text-[11px] font-semibold">
                          <Truck size={12} className="shrink-0" />
                          <span>Doorstep Delivery & Pickup</span>
                        </div>

                        <div className="space-y-1.5 pt-1 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-gray-400 text-[11px] shrink-0">
                              {isSameLoc ? 'Delivery & Pickup:' : 'Dropoff:'}
                            </span>
                            <a
                              href={dropoffGmapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-white hover:text-blue-400 font-medium truncate flex items-center gap-1 text-[11px] underline decoration-gray-600 hover:decoration-blue-400"
                              title="Open exact dropoff on Google Maps"
                            >
                              <span className="truncate max-w-[170px]">{formatCrispAddress(dropoffAddr) || 'View Dropoff Map'}</span>
                              <ExternalLink size={10} className="text-gray-400 shrink-0" />
                            </a>
                          </div>

                          {!isSameLoc && returnAddr && returnAddr !== dropoffAddr && (
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-gray-800/60">
                              <span className="text-gray-400 text-[11px] shrink-0">Return Pickup:</span>
                              <a
                                href={returnGmapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-white hover:text-blue-400 font-medium truncate flex items-center gap-1 text-[11px] underline decoration-gray-600 hover:decoration-blue-400"
                                title="Open exact return pickup on Google Maps"
                              >
                                <span className="truncate max-w-[170px]">{formatCrispAddress(returnAddr) || 'View Return Map'}</span>
                                <ExternalLink size={10} className="text-gray-400 shrink-0" />
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end shrink-0">
                    <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-0.5">Total</span>
                    <span className="font-bold text-white text-lg leading-none">₹{b.estimatedTotal.toLocaleString()}</span>
                  </div>
                </div>

                <a 
                  href={dealerDirectionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full bg-[#1A1A1A] hover:bg-[#222222] text-gray-200 hover:text-white text-xs font-semibold py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 mt-1 border border-gray-800 active:scale-[0.99]"
                >
                  <MapPin size={14} className="text-[#2B5CE0]" />
                  <span>Directions to Dealer</span>
                  <ExternalLink size={12} className="text-gray-500" />
                </a>

                {/* Rating Action or Display if trip ended */}
                {isBookingTripEnded(b) && (
                  b.rated ? (
                    <div className="w-full bg-[#161616] border border-gray-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between mt-1">
                      <span className="text-xs text-gray-400 font-medium">Your Dealer Rating</span>
                      <div className="flex items-center gap-1 bg-amber-400/10 border border-amber-400/20 px-2.5 py-0.5 rounded-full">
                        <Star size={12} className="fill-amber-400 text-amber-400" />
                        <span className="text-xs font-bold text-amber-400">{b.rating || 5}.0</span>
                        <span className="text-[10px] text-gray-400 ml-1">Rated</span>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => setSelectedRatingBooking(b)}
                      className="w-full bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/30 text-amber-400 text-xs font-bold py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 mt-1 active:scale-[0.99] shadow-sm"
                    >
                      <Star size={14} className="fill-amber-400 text-amber-400" />
                      <span>Rate {b.car.dealerName || 'Dealer'} Experience</span>
                    </button>
                  )
                )}

                {/* Convenient simulation button for testing if trip hasn't ended yet */}
                {!isBookingTripEnded(b) && (
                  <button
                    onClick={() => {
                      const updated = bookings.map(item => item.id === b.id ? { ...item, status: 'completed' } : item);
                      setBookings(updated);
                      localStorage.setItem('ab_bookings', JSON.stringify(updated));
                      setSelectedRatingBooking({ ...b, status: 'completed' });
                    }}
                    className="text-[10px] text-gray-500 hover:text-gray-300 py-1 text-center w-full transition-colors"
                  >
                    Simulate trip end &amp; rate
                  </button>
                )}
                
              </div>
            );
          })}
        </div>
      )}

      {/* Trip Rating Modal */}
      {selectedRatingBooking && (
        <TripRatingModal
          isOpen={Boolean(selectedRatingBooking)}
          booking={selectedRatingBooking}
          onClose={() => setSelectedRatingBooking(null)}
          onRated={(rating) => {
            const updated = bookings.map(item => item.id === selectedRatingBooking.id ? { ...item, rated: true, rating } : item);
            setBookings(updated);
            localStorage.setItem('ab_bookings', JSON.stringify(updated));
            setSelectedRatingBooking(null);
            window.dispatchEvent(new CustomEvent('ab_dealer_rated'));
          }}
        />
      )}
    </div>
  );
}
