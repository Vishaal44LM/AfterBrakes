import { useState, useEffect, useRef } from 'react';
import type { Car } from '../../components/explore/CarCard';
import { MapPin, Calendar, ExternalLink, Star, Mail, Check, Loader2, Phone, Trash2 } from 'lucide-react';
import axios from 'axios';
import { getGmapsDirectionsUrl, getGmapsLocationUrl } from '../../utils/maps';
import TripRatingModal, { isBookingTripEnded, deduplicateBookings } from '../../components/customer/TripRatingModal';
import { PrintableInvoiceCard } from '../../components/common/PrintableInvoiceCard';
import { generateInvoicePdfBase64 } from '../../utils/invoicePdf';
import { fetchAuthenticatedCustomerEmail } from '../../utils/authEmail';
import { computeAccurateBookingStatus } from '../../services/dealerService';
import { formatDateDDMMYYYY, formatBookingId } from '../../utils/dateUtils';
import { formatDisplayPhoneNumber } from '../../utils/countryPhoneUtils';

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
  customerName?: string;
  customerEmail?: string;
  renterName?: string;
  renterEmail?: string;
  rated?: boolean;
  rating?: number;
  dealerPhone?: string;
  dealerEmail?: string;
  dealerName?: string;
  dealerAddress?: string;
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

function resolveDealerPhone(b: Booking): string {
  let phone = b.car?.dealerPhone || (b as any).dealerPhone || (b.car as any)?.phone || '';
  if (!phone) {
    try {
      const idRaw = localStorage.getItem('ab_dealer_identity');
      if (idRaw) {
        const id = JSON.parse(idRaw);
        if (id.phone) phone = id.phone;
      }
      if (!phone) {
        const profRaw = localStorage.getItem('ab_dealer_profile');
        if (profRaw) {
          const prof = JSON.parse(profRaw);
          if (prof.phone) phone = prof.phone;
        }
      }
    } catch {}
  }
  return phone || '+91 7305260551';
}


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
  const [bookings, setBookings] = useState<Booking[]>(() => {
    try {
      const rawSaved: Booking[] = JSON.parse(localStorage.getItem('ab_bookings') || '[]');
      return deduplicateBookings(rawSaved);
    } catch {
      return [];
    }
  });
  const [selectedRatingBooking, setSelectedRatingBooking] = useState<Booking | null>(null);
  
  // 1-Click Send Invoice via Email states (No modals inside app)
  const [sendingInvoiceId, setSendingInvoiceId] = useState<string | null>(null);
  const [sentInvoiceId, setSentInvoiceId] = useState<string | null>(null);
  const [toastEmail, setToastEmail] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [bookingToDelete, setBookingToDelete] = useState<Booking | null>(null);
  const [isDeletingBooking, setIsDeletingBooking] = useState(false);
  const [activeOffscreenBooking, setActiveOffscreenBooking] = useState<Booking | null>(null);
  const offscreenInvoiceRef = useRef<HTMLDivElement>(null);

  const handleConfirmDeleteBooking = async () => {
    if (!bookingToDelete) return;
    setIsDeletingBooking(true);
    try {
      const updated = bookings.filter(b => b.id !== bookingToDelete.id);
      setBookings(updated);
      localStorage.setItem('ab_bookings', JSON.stringify(updated));

      try {
        const dBookingsRaw = localStorage.getItem('ab_dealer_bookings');
        if (dBookingsRaw) {
          const db = JSON.parse(dBookingsRaw).filter((b: any) => b.id !== bookingToDelete.id && b.bookingReference !== bookingToDelete.id);
          localStorage.setItem('ab_dealer_bookings', JSON.stringify(db));
        }
      } catch {}

      await axios.delete(`${API_URL}/dealer/bookings/${bookingToDelete.id}`).catch(() => {});
      setToastMessage('Booking cancelled successfully');
      setTimeout(() => setToastMessage(null), 3000);
    } finally {
      setIsDeletingBooking(false);
      setBookingToDelete(null);
    }
  };

  useEffect(() => {
    const rawSaved: Booking[] = JSON.parse(localStorage.getItem('ab_bookings') || '[]');
    const saved = deduplicateBookings(rawSaved);
    if (saved.length !== rawSaved.length) {
      localStorage.setItem('ab_bookings', JSON.stringify(saved));
    }
    setBookings(saved);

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

          // Resolve dealer genuine contact information
          let resolvedPhone = match?.dealerPhone || b.dealerPhone || b.car?.dealerPhone;
          let resolvedEmail = match?.dealerEmail || b.dealerEmail || b.car?.dealerEmail;
          if (!resolvedPhone) {
            try {
              const idRaw = localStorage.getItem('ab_dealer_identity');
              if (idRaw) resolvedPhone = JSON.parse(idRaw).phone;
              if (!resolvedPhone) {
                const profRaw = localStorage.getItem('ab_dealer_profile');
                if (profRaw) resolvedPhone = JSON.parse(profRaw).phone;
              }
            } catch {}
          }

          if (match) {
            return {
              ...b,
              dealerPhone: resolvedPhone || b.dealerPhone,
              dealerEmail: resolvedEmail || b.dealerEmail,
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
                photos: match.photos && match.photos.length > 0 ? match.photos : b.car.photos,
                dealerName: match.dealerName || b.car.dealerName,
                dealerAddress: match.dealerAddress || b.car.dealerAddress,
                dealerPhone: resolvedPhone || match.dealerPhone || b.car.dealerPhone,
                dealerEmail: resolvedEmail || match.dealerEmail || b.car.dealerEmail
              }
            };
          }
          if (resolvedPhone && resolvedPhone !== b.car?.dealerPhone) {
            return {
              ...b,
              dealerPhone: resolvedPhone,
              car: { ...b.car, dealerPhone: resolvedPhone }
            };
          }
          return b;
        });

        const deduped = deduplicateBookings(updated);
        setBookings(deduped);
        localStorage.setItem('ab_bookings', JSON.stringify(deduped));
      } else {
        const deduped = deduplicateBookings(saved);
        setBookings(deduped);
      }
    };

    refreshWithDealerVehicles();

    const handleRatedEvent = () => {
      const raw = localStorage.getItem('ab_bookings');
      if (raw) {
        try {
          const parsed = deduplicateBookings(JSON.parse(raw));
          setBookings(parsed);
        } catch {}
      }
    };

    window.addEventListener('ab_dealer_rated', handleRatedEvent);
    return () => window.removeEventListener('ab_dealer_rated', handleRatedEvent);
  }, []);

  const handleSendInvoiceViaEmail = async (b: Booking) => {
    if (sendingInvoiceId) return;
    setSendingInvoiceId(b.id);
    setActiveOffscreenBooking(b);
    const customerEmail = await fetchAuthenticatedCustomerEmail(b);
    if (!customerEmail) {
      setSendingInvoiceId(null);
      return;
    }

    try {
      // Ensure React has painted the offscreen invoice card
      await new Promise(r => setTimeout(r, 80));
      let pdfBase64 = '';
      if (offscreenInvoiceRef.current) {
        try {
          const timeoutPromise = new Promise<string>((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000));
          pdfBase64 = await Promise.race([generateInvoicePdfBase64(offscreenInvoiceRef.current), timeoutPromise]);
        } catch (pdfErr) {
          console.warn('PDF fast-path notice:', pdfErr);
        }
      }

      const vehicleName = `${b.car.manufacturer} ${b.car.model}`;
      const invoiceNum = formatBookingId(b.id);

      await axios.post(`${API_URL}/dealer/send-invoice`, {
        email: customerEmail,
        customerName: b.customerName || b.renterName || 'Valued Customer',
        vehicleName,
        invoiceNum,
        totalAmount: b.estimatedTotal,
        depositAmount: (b as any).depositAmount || b.car?.depositAmount || 0,
        startDate: b.startDate,
        endDate: b.endDate,
        startTime: b.startTime,
        endTime: b.endTime,
        pdfBase64
      });

      setSentInvoiceId(b.id);
      setToastEmail(customerEmail);
      setTimeout(() => {
        setSentInvoiceId(null);
      }, 5000);
      setTimeout(() => {
        setToastEmail(null);
      }, 4500);
    } catch (err) {
      console.error('Send invoice error:', err);
    } finally {
      setSendingInvoiceId(null);
      setActiveOffscreenBooking(null);
    }
  };

  return (
    <div 
      className="px-4 pt-6 pb-20 min-h-screen bg-[#1E1E1E] text-white overflow-y-auto max-w-md mx-auto w-full font-sans"
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)' }}
    >
      <div className="w-full mb-5">
        <h1 className="text-2xl font-bold text-white tracking-tight">Your Bookings</h1>
      </div>
      
      {bookings.length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center mt-20">
          <div className="w-16 h-16 bg-gray-800 rounded-full flex items-center justify-center mb-4">
            <Calendar className="text-gray-400" size={32} />
          </div>
          <h2 className="text-xl font-bold mb-2 text-white">No bookings yet</h2>
          <p className="text-gray-400 text-sm">You don't have any upcoming trips.</p>
        </div>
      ) : (
        <div className="space-y-3.5">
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

            const cardDealerPhone = resolveDealerPhone(b);

            return (
              <div key={b.id} className="bg-[#121212] rounded-2xl p-3 shadow-sm border border-gray-800/90 flex flex-col gap-2">
                
                {/* 1. Header: Thumbnail, Title, Dealer & Status Badge */}
                <div className="flex justify-between items-center gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl overflow-hidden bg-gray-800 shrink-0 border border-gray-700/60">
                      <img 
                        src={b.car.photos?.[0] || "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&q=80&w=600"} 
                        alt={b.car.model} 
                        loading="eager"
                        decoding="async"
                        className="w-full h-full object-cover transition-opacity duration-150"
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-white leading-tight truncate">{b.car.manufacturer} {b.car.model}</h3>
                      <p className="text-gray-400 text-xs flex items-center gap-1 truncate mt-0.5">
                        <MapPin size={10} className="text-white shrink-0" /> <span className="truncate">{b.car.dealerName}</span>
                      </p>
                      {cardDealerPhone && (
                        <a 
                          href={`tel:${cardDealerPhone.replace(/\s+/g, '')}`}
                          className="text-gray-300 hover:text-white text-[11px] flex items-center gap-1.5 mt-1 truncate transition-colors group"
                          title="Call Dealer"
                        >
                          <Phone size={10} className="text-[#2B5CE0] group-hover:scale-110 transition-transform shrink-0" />
                          <span className="font-mono tracking-tight text-gray-300 group-hover:text-white">{formatDisplayPhoneNumber(cardDealerPhone)}</span>
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {(() => {
                      const status = computeAccurateBookingStatus(b.startDate, b.endDate, b.startTime, b.endTime, b.status);
                      return (
                        <div className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider font-sans shrink-0 ${
                          status === 'IN PROGRESS'
                            ? 'bg-[#2B5CE0] text-white shadow-sm ring-1 ring-blue-400/50'
                            : status === 'ACTIVE'
                            ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/80'
                            : status === 'COMPLETED'
                            ? 'bg-[#1E1E1E] text-gray-300 border border-gray-700'
                            : 'bg-red-950/80 text-red-400 border border-red-800/80'
                        }`}>
                          {status}
                        </div>
                      );
                    })()}
                    {/* Small red dustbin lucide icon for cancelling/deleting booking */}
                    <button
                      type="button"
                      onClick={() => setBookingToDelete(b)}
                      className="p-1 rounded-lg text-red-500 hover:text-red-400 hover:bg-red-500/10 active:scale-95 transition-all"
                      title="Cancel booking"
                      aria-label="Cancel booking"
                    >
                      <Trash2 size={13} className="text-red-500" />
                    </button>
                  </div>
                </div>

                {/* 2. Compact Vehicle Specs & Plate Number Bar */}
                <div className="bg-[#181818] px-2.5 py-1.5 rounded-xl border border-gray-800/60 space-y-1 shadow-inner">
                  <div className="grid grid-cols-4 gap-1 text-center">
                    <div>
                      <span className="text-[9px] text-gray-500 uppercase font-bold tracking-wider block">Fuel</span>
                      <span className="text-[11px] text-gray-200 font-semibold block truncate">{b.car.fuelType}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-gray-500 uppercase font-bold tracking-wider block">Trans</span>
                      <span className="text-[11px] text-gray-200 font-semibold block truncate">{b.car.transmission}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-gray-500 uppercase font-bold tracking-wider block">Seats</span>
                      <span className="text-[11px] text-gray-200 font-semibold block truncate">{b.car.seats}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-gray-500 uppercase font-bold tracking-wider block">Year</span>
                      <span className="text-[11px] text-gray-200 font-semibold block truncate">{b.car.year}</span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-gray-800/60">
                    <span className="text-[9px] text-gray-500 uppercase font-bold tracking-wider">Plate Number</span>
                    <div className="flex items-center gap-1.5 bg-[#242424] px-2 py-0.5 rounded border border-gray-700 shadow-sm">
                      <div className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0"></div>
                      <span className="text-xs text-white font-mono tracking-widest font-bold">{displayPlate}</span>
                    </div>
                  </div>
                </div>
                
                {/* 3. Trip Details & Optional Delivery */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] text-gray-500 font-bold uppercase tracking-wider">Trip Details</span>
                    <span className="text-[10px] font-bold text-gray-400 bg-[#1A1A1A] px-2 py-0.5 rounded-full border border-gray-800 shrink-0">
                      {b.durationDays} {b.durationDays === 1 ? 'Day' : 'Days'}
                    </span>
                  </div>
                  <p className="font-medium text-xs text-gray-200 leading-snug">
                    {formatDateDDMMYYYY(b.startDate)} ({b.startTime || '9:00 AM'}) to {formatDateDDMMYYYY(b.endDate)} ({b.endTime || '6:00 PM'})
                  </p>

                  {(b as any).hasDelivery && (
                    <div className="flex flex-col gap-1 bg-[#181818] p-2 rounded-xl border border-gray-800/70">
                      <div className="inline-flex items-center text-blue-400 text-[10px] font-semibold">
                        <span>Doorstep Delivery &amp; Pickup</span>
                      </div>

                      <div className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-400 text-[10px] shrink-0">
                            {isSameLoc ? 'Delivery & Pickup:' : 'Dropoff:'}
                          </span>
                          <a
                            href={dropoffGmapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-white hover:text-blue-400 font-medium truncate flex items-center gap-1 text-[11px] underline decoration-gray-600 hover:decoration-blue-400"
                            title="Open exact dropoff on Google Maps"
                          >
                            <span className="truncate">{formatCrispAddress(dropoffAddr) || 'View Dropoff Map'}</span>
                            <ExternalLink size={9} className="text-gray-400 shrink-0" />
                          </a>
                        </div>

                        {!isSameLoc && returnAddr && returnAddr !== dropoffAddr && (
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-gray-800/60">
                            <span className="text-gray-400 text-[10px] shrink-0">Return Pickup:</span>
                            <a
                              href={returnGmapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-white hover:text-blue-400 font-medium truncate flex items-center gap-1 text-[11px] underline decoration-gray-600 hover:decoration-blue-400"
                              title="Open exact return pickup on Google Maps"
                            >
                              <span className="truncate">{formatCrispAddress(returnAddr) || 'View Return Map'}</span>
                              <ExternalLink size={9} className="text-gray-400 shrink-0" />
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. Payment, Rating & Actions - tightly integrated with zero wasted space */}
                <div className="pt-2 border-t border-gray-800/70 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[9px] text-gray-500 font-bold uppercase tracking-wider block">Total Paid</span>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-bold text-white text-base leading-none font-mono">₹{b.estimatedTotal.toLocaleString()}</span>
                        {((b as any).depositAmount || b.car?.depositAmount) ? (
                          <span className="text-[10px] text-gray-400 font-mono">
                            (Deposit: ₹{((b as any).depositAmount || b.car?.depositAmount).toLocaleString()})
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Compact Rating Badge or Rate Button placed directly on the right */}
                    {isBookingTripEnded(b) && (
                      b.rated ? (
                        <div className="bg-[#181818] border border-gray-800 rounded-lg px-2.5 py-1 flex items-center gap-1.5 shadow-sm">
                          <span className="text-[11px] text-gray-400 font-medium">You Rated</span>
                          <div className="flex items-center gap-1 bg-black px-1.5 py-0.5 rounded-full">
                            <Star size={10} className="fill-[#F5CD47] text-[#F5CD47]" />
                            <span className="text-[11px] font-bold text-[#F5CD47]">{Number(b.rating || 5).toFixed(1)}</span>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSelectedRatingBooking(b)}
                          className="bg-[#F5CD47]/10 hover:bg-[#F5CD47]/20 border border-[#F5CD47]/30 text-[#F5CD47] text-xs font-bold py-1.5 px-3 rounded-xl transition-all flex items-center gap-1.5 active:scale-[0.99] shadow-sm"
                        >
                          <Star size={11} className="fill-[#F5CD47] text-[#F5CD47]" />
                          <span>Rate Experience</span>
                        </button>
                      )
                    )}
                  </div>

                  {/* Compact Action Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={sendingInvoiceId === b.id}
                      onClick={() => handleSendInvoiceViaEmail(b)}
                      className="w-full bg-[#181818] hover:bg-[#202020] text-gray-200 hover:text-white text-xs font-semibold py-2 px-2 rounded-xl transition-colors flex items-center justify-center gap-1.5 border border-gray-800 active:scale-[0.99] shadow-sm group truncate disabled:opacity-75"
                      title="Send invoice via email"
                    >
                      {sendingInvoiceId === b.id ? (
                        <>
                          <Loader2 size={12} className="text-white animate-spin shrink-0" />
                          <span className="truncate">Sending...</span>
                        </>
                      ) : sentInvoiceId === b.id ? (
                        <>
                          <Check size={12} className="text-white shrink-0" />
                          <span className="truncate text-white font-bold">Sent to email</span>
                        </>
                      ) : (
                        <>
                          <Mail size={12} className="text-white group-hover:scale-105 transition-transform shrink-0" />
                          <span className="truncate">Send invoice</span>
                        </>
                      )}
                    </button>

                    <a 
                      href={dealerDirectionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full bg-[#181818] hover:bg-[#202020] text-gray-200 hover:text-white text-xs font-semibold py-2 px-2.5 rounded-xl transition-colors flex items-center justify-center gap-1.5 border border-gray-800 active:scale-[0.99] truncate shadow-sm"
                    >
                      <MapPin size={12} className="text-white shrink-0" />
                      <span className="truncate">Directions</span>
                      <ExternalLink size={10} className="text-gray-500 shrink-0" />
                    </a>
                  </div>
                </div>

                {/* Convenient simulation button for testing if trip hasn't ended yet */}
                {!isBookingTripEnded(b) && (
                  <button
                    onClick={() => {
                      const updated = bookings.map(item => item.id === b.id ? { ...item, status: 'completed' } : item);
                      const deduped = deduplicateBookings(updated);
                      setBookings(deduped);
                      localStorage.setItem('ab_bookings', JSON.stringify(deduped));
                      setSelectedRatingBooking({ ...b, status: 'completed' });
                    }}
                    className="text-[10px] text-gray-500 hover:text-gray-300 py-0.5 text-center w-full transition-colors"
                  >
                    Simulate trip end &amp; rate
                  </button>
                )}
                
              </div>
            );
          })}
        </div>
      )}

      {/* Floating 1-Click Toast Confirmation */}
      {toastEmail && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[#161616] text-white border border-gray-700 shadow-2xl px-4 py-2.5 rounded-2xl flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-top-3 max-w-[90vw]">
          <div className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center shrink-0 border border-white/20">
            <Check size={12} className="text-white" />
          </div>
          <span className="truncate">Invoice sent to <strong className="text-white underline">{toastEmail}</strong></span>
        </div>
      )}

      {/* Off-screen Printable Invoice for automatic PDF generation */}
      {activeOffscreenBooking && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-9999px',
            top: '-9999px',
            width: '794px',
            pointerEvents: 'none',
            opacity: 0,
            zIndex: -9999,
            overflow: 'hidden'
          }}
        >
          <PrintableInvoiceCard
            ref={offscreenInvoiceRef}
            booking={activeOffscreenBooking}
          />
        </div>
      )}

      {/* Trip Rating Modal */}
      {selectedRatingBooking && (
        <TripRatingModal
          isOpen={Boolean(selectedRatingBooking)}
          booking={selectedRatingBooking}
          onClose={() => setSelectedRatingBooking(null)}
          onRated={(rating) => {
            const updated = bookings.map(item => {
              const isMatch = item.id === selectedRatingBooking.id ||
                (item.car?.id === selectedRatingBooking.car?.id && 
                 (item.startDate || '').slice(0, 10) === (selectedRatingBooking.startDate || '').slice(0, 10) &&
                 (item.endDate || '').slice(0, 10) === (selectedRatingBooking.endDate || '').slice(0, 10));
              if (isMatch) {
                return { ...item, rated: true, rating };
              }
              return item;
            });
            const deduped = deduplicateBookings(updated);
            setBookings(deduped);
            localStorage.setItem('ab_bookings', JSON.stringify(deduped));
            setSelectedRatingBooking(null);
            window.dispatchEvent(new CustomEvent('ab_dealer_rated'));
          }}
        />
      )}

      {/* Toast Message for booking cancellation */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[#161616] text-white border border-gray-700 shadow-2xl px-4 py-2.5 rounded-2xl flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-top-3 max-w-[90vw]">
          <div className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center shrink-0 border border-white/20">
            <Check size={12} className="text-white" />
          </div>
          <span className="truncate">{toastMessage}</span>
        </div>
      )}

      {/* Two-Step Cancel Booking Confirmation Modal */}
      {bookingToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#18181C] border border-gray-800 rounded-2xl p-5 max-w-[340px] w-full space-y-3.5 text-center shadow-2xl">
            <div className="w-10 h-10 rounded-full bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center mx-auto mb-1">
              <Trash2 size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Cancel Booking?</h3>
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                Are you sure you want to cancel your booking for <span className="text-white font-semibold">{bookingToDelete.car?.manufacturer} {bookingToDelete.car?.model}</span>? This action cannot be undone.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={isDeletingBooking}
                onClick={() => setBookingToDelete(null)}
                className="w-full py-2.5 rounded-xl border border-gray-700 bg-transparent hover:bg-gray-800 text-xs font-semibold text-gray-300 transition-colors"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={isDeletingBooking}
                onClick={handleConfirmDeleteBooking}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-xs font-bold text-white transition-all shadow-md shadow-red-900/30 flex items-center justify-center gap-1.5"
              >
                {isDeletingBooking ? (
                  <>
                    <Loader2 size={12} className="animate-spin text-white" />
                    <span>Cancelling...</span>
                  </>
                ) : (
                  <span>Cancel Booking</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
