import { useState, useEffect, useRef } from 'react';
import CatalogPhoto from '../../components/common/CatalogPhoto';
import { knownCustomerBookings, loadCustomerBookings, notifyBookingChange, readCachedBookings, sameReservation, subscribeToBookings, type Booking } from '../../services/customerBookings';
import {
  canCancelPoolingBooking,
  cancelPoolingBookingOptimistic,
  getCancelWindowRemainingMinutes,
  getCustomerPoolingBookings,
  isPoolingRideExpired,
  readCachedCustomerPoolingBookings,
  type PoolingBooking,
} from '../../services/poolingService';
import PoolingBookingCard from '../../components/pooling/PoolingBookingCard';
import PoolingPayModal from '../../components/pooling/PoolingPayModal';
import { useNavigate } from 'react-router-dom';
import { MapPin, Calendar, ExternalLink, Star, Mail, Check, Loader2, Phone, Trash2 } from 'lucide-react';
import axios from 'axios';
import { formatCompactPlace, getGmapsDirectionsUrl, getGmapsLocationUrl } from '../../utils/maps';
import TripRatingModal, { isBookingTripEnded, deduplicateBookings } from '../../components/customer/TripRatingModal';
import { PrintableInvoiceCard } from '../../components/common/PrintableInvoiceCard';
import { generateInvoicePdfBase64 } from '../../utils/invoicePdf';
import { fetchAuthenticatedCustomerEmail } from '../../utils/authEmail';
import { computeAccurateBookingStatus } from '../../services/dealerService';
import { formatDateDDMMYYYY, formatBookingId } from '../../utils/dateUtils';
import { formatDisplayPhoneNumber } from '../../utils/countryPhoneUtils';
import RcPlateBadge from '../../components/common/RcPlateBadge';
import PullToRefresh from '../../components/common/PullToRefresh';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

function formatPlateNumber(plate?: string): string {
  if (!plate) return '';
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
  const navigate = useNavigate();
  const [bookings, setBookings] = useState(readCachedBookings);
  const [poolingBookings, setPoolingBookings] = useState<PoolingBooking[]>(readCachedCustomerPoolingBookings);
  const [bookingFilter, setBookingFilter] = useState<'all' | 'upcoming' | 'completed'>('all');
  const [payBooking, setPayBooking] = useState<PoolingBooking | null>(null);
  const [payRentalBooking, setPayRentalBooking] = useState<Booking | null>(null);
  const [loadingBookings, setLoadingBookings] = useState(() => !knownCustomerBookings());
  const [syncError, setSyncError] = useState('');
  const active = useRef(false);
  const [selectedRatingBooking, setSelectedRatingBooking] = useState<Booking | null>(null);
  
  // 1-Click Send Invoice via Email states (No modals inside app)
  const [sendingInvoiceId, setSendingInvoiceId] = useState<string | null>(null);
  const [sentInvoiceId, setSentInvoiceId] = useState<string | null>(null);
  const [toastEmail, setToastEmail] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [bookingToDelete, setBookingToDelete] = useState<Booking | null>(null);
  const [poolingBookingToCancel, setPoolingBookingToCancel] = useState<PoolingBooking | null>(null);
  const [activeOffscreenBooking, setActiveOffscreenBooking] = useState<Booking | null>(null);
  const offscreenInvoiceRef = useRef<HTMLDivElement>(null);

  const refreshBookings = async (force = false) => {
    setSyncError('');
    if (!knownCustomerBookings()) setLoadingBookings(true);
    try {
      const [, pBookings] = await Promise.all([
        loadCustomerBookings(force),
        getCustomerPoolingBookings().catch(() => readCachedCustomerPoolingBookings()),
      ]);
      if (active.current) {
        setBookings(readCachedBookings());
        setPoolingBookings(pBookings);
      }
    } catch {
      if (active.current) setSyncError('Could not load the latest bookings.');
    } finally {
      if (active.current) setLoadingBookings(false);
    }
  };

  const handleConfirmDeleteBooking = () => {
    if (!bookingToDelete) return;
    const targetBooking = bookingToDelete;
    const previousBookings = bookings;
    const updated = bookings.filter(booking => booking.id !== targetBooking.id);
    setBookings(updated);
    setBookingToDelete(null);
    setToastMessage('Booking cancelled successfully');
    setTimeout(() => {
      if (active.current) setToastMessage(null);
    }, 3000);
    let previousSavedRaw: string | null = null;
    try {
      previousSavedRaw = localStorage.getItem('ab_bookings');
      const saved: Booking[] = JSON.parse(previousSavedRaw || '[]');
      localStorage.setItem('ab_bookings', JSON.stringify(saved.filter(booking => !sameReservation(booking, targetBooking))));
    } catch {}
    notifyBookingChange();

    const token = localStorage.getItem('token');
    void axios
      .delete(`${API_URL}/dealer/bookings/${encodeURIComponent(targetBooking.id)}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .catch(() => {
        if (!active.current) return;
        setBookings(previousBookings);
        try {
          if (previousSavedRaw !== null) localStorage.setItem('ab_bookings', previousSavedRaw);
        } catch {}
        notifyBookingChange();
        setToastMessage('Could not cancel the booking. Please try again.');
        setTimeout(() => {
          if (active.current) setToastMessage(null);
        }, 3000);
      });
  };

  const handleConfirmCancelPoolingBooking = () => {
    if (!poolingBookingToCancel) return;
    const target = poolingBookingToCancel;
    setPoolingBookingToCancel(null);
    if (!canCancelPoolingBooking(target)) {
      setSyncError('Pool bookings can only be cancelled within 1 hour of booking.');
      return;
    }
    const { cancelledBooking } = cancelPoolingBookingOptimistic(target);
    setPoolingBookings(prev => prev.map(b => (b.id === target.id ? cancelledBooking : b)));
    setToastMessage('Booking cancelled successfully');
    setTimeout(() => {
      if (active.current) setToastMessage(null);
    }, 3000);
  };

  useEffect(() => {
    active.current = true;
    try {
      const pendingErr = sessionStorage.getItem('ab_pooling_booking_error');
      if (pendingErr) {
        sessionStorage.removeItem('ab_pooling_booking_error');
        setSyncError(pendingErr);
      }
    } catch {}
    void refreshBookings(true);
    const refreshOnFocus = () => {
      if (document.visibilityState === 'visible') void refreshBookings(true);
    };
    const refreshNow = () => {
      setPoolingBookings(readCachedCustomerPoolingBookings());
      try {
        const pendingErr = sessionStorage.getItem('ab_pooling_booking_error');
        if (pendingErr) {
          sessionStorage.removeItem('ab_pooling_booking_error');
          setSyncError(pendingErr);
        }
      } catch {}
      void refreshBookings(true);
    };
    const update = () => {
      setBookings(readCachedBookings());
      setLoadingBookings(!knownCustomerBookings());
    };
    const unsubscribe = subscribeToBookings(update);
    document.addEventListener('visibilitychange', refreshOnFocus);
    window.addEventListener('focus', refreshNow);
    window.addEventListener('ab_pooling_updated', refreshNow);
    window.addEventListener('ab_dealer_rated', update);
    return () => {
      active.current = false;
      unsubscribe();
      document.removeEventListener('visibilitychange', refreshOnFocus);
      window.removeEventListener('focus', refreshNow);
      window.removeEventListener('ab_pooling_updated', refreshNow);
      window.removeEventListener('ab_dealer_rated', update);
    };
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
      const invoiceNum = b.bookingReference || formatBookingId(b.id);

      const token = localStorage.getItem('token');
      await axios.post(
        `${API_URL}/dealer/send-invoice`,
        {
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
        },
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );

      setSentInvoiceId(b.id);
      setToastEmail(customerEmail);
      setTimeout(() => {
        if (active.current) setSentInvoiceId(null);
      }, 5000);
      setTimeout(() => {
        if (active.current) setToastEmail(null);
      }, 4500);
    } catch (err) {
      console.error('Send invoice error:', err);
      if (active.current) {
        setToastMessage('Could not email invoice. Please try again.');
        setTimeout(() => {
          if (active.current) setToastMessage(null);
        }, 3500);
      }
    } finally {
      setSendingInvoiceId(null);
      setActiveOffscreenBooking(null);
    }
  };

  return (
    <PullToRefresh
      onRefresh={() => refreshBookings(true)}
      disabled={Boolean(selectedRatingBooking || bookingToDelete || payBooking || payRentalBooking)}
    >
    <div 
      className="px-4 pt-6 pb-20 min-h-screen bg-[#1E1E1E] text-white max-w-md mx-auto w-full font-sans"
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)' }}
    >
      <div className="w-full mb-5">
        <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Bookings</h1>
      </div>

      {(bookings.length > 0 || poolingBookings.length > 0) && (
        <div className="flex gap-2 overflow-x-auto pb-1 mb-4 scrollbar-none">
          {(['all', 'upcoming', 'completed'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setBookingFilter(f)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold capitalize whitespace-nowrap transition-colors ${
                bookingFilter === f
                  ? 'bg-[#2B5CE0] text-white'
                  : 'bg-[#181818] border border-gray-800 text-gray-400 hover:text-white'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      )}
      
      {syncError && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-2 text-xs text-gray-300">
          {syncError}
          <button type="button" onClick={() => void refreshBookings(true)} className="font-semibold text-blue-400">Retry</button>
        </div>
      )}
      {loadingBookings && bookings.length === 0 && poolingBookings.length === 0 ? (
        <div role="status" className="flex justify-center gap-2 py-16 text-sm text-gray-400">
          <Loader2 size={16} className="animate-spin" /> Loading bookings…
        </div>
      ) : bookings.length === 0 && poolingBookings.length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center mt-20">
          <div className="w-16 h-16 bg-gray-800 rounded-full flex items-center justify-center mb-4">
            <Calendar className="text-gray-400" size={32} />
          </div>
          <h2 className="text-xl font-bold mb-2 text-white">No bookings yet</h2>
          <p className="text-gray-400 text-sm">You don't have any upcoming trips.</p>
        </div>
      ) : (() => {
        const filteredPooling = poolingBookings.filter((pb) => {
          const isPast = isPoolingRideExpired(pb.date, pb.time) || pb.status === 'CANCELLED';
          if (bookingFilter === 'all') return true;
          if (bookingFilter === 'upcoming') return !isPast;
          return isPast;
        });
        const filteredRentals = bookings.filter((b) => {
          const st = computeAccurateBookingStatus(b.startDate, b.endDate, b.startTime, b.endTime, b.status);
          const isPast = st === 'COMPLETED' || st === 'CANCELLED';
          if (bookingFilter === 'all') return true;
          if (bookingFilter === 'upcoming') return !isPast;
          return isPast;
        });
        if (filteredPooling.length === 0 && filteredRentals.length === 0) {
          return (
            <div className="bg-[#121212] rounded-2xl p-8 border border-gray-800/90 text-center space-y-2 mt-4">
              <Calendar className="mx-auto text-gray-600" size={32} />
              <h3 className="text-base font-bold text-white">No {bookingFilter} bookings</h3>
              <p className="text-xs text-gray-400">Your {bookingFilter} rides and rentals will appear here.</p>
            </div>
          );
        }
        return (
        <div className="space-y-3.5">
          {filteredPooling.map((pb) => (
            <PoolingBookingCard
              key={pb.id}
              variant="passenger"
              booking={pb}
              onPay={() => setPayBooking(pb)}
              onChat={() => navigate(`/chat?rideId=${encodeURIComponent(pb.rideId)}`)}
              onCancel={() => setPoolingBookingToCancel(pb)}
            />
          ))}
          {filteredRentals.map(b => {
            const rawPlate = (b.car as any)?.rcNumber || (b.car as any)?.plateNumber || '';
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

            const coordinates = b.car.dealerCoordinates;
            const dealerAddress = b.car.dealerAddress || b.dealerAddress;
            const dealerDirectionsUrl = coordinates || dealerAddress
              ? getGmapsDirectionsUrl(coordinates?.lat, coordinates?.lng, dealerAddress)
              : '';
            const cardDealerPhone = b.car.dealerPhone || b.dealerPhone || (b.car as { phone?: string }).phone;

            return (
              <div key={b.id} className="bg-[#121212] rounded-2xl p-3 shadow-sm border border-gray-800/90 flex flex-col gap-2">
                
                {/* 1. Header: Thumbnail, Title, Dealer & Status Badge */}
                <div className="flex justify-between items-center gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl overflow-hidden bg-gray-800 shrink-0 border border-gray-700/60">
                      <CatalogPhoto
                        src={b.car.photos?.[0]}
                        alt={b.car.model}
                        imageWidth={128}
                        className="w-full h-full object-cover transition-opacity duration-150"
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-white leading-tight truncate">{b.car.manufacturer} {b.car.model}</h3>
                      <p className="text-gray-400 text-xs flex items-center gap-1 truncate mt-0.5">
                        <MapPin size={10} className="text-white shrink-0" /> <span className="truncate">{b.car.dealerName}</span>
                      </p>
                      {/* Laptop / PC layout: phone number shown as text */}
                      {cardDealerPhone && (
                        <a 
                          href={`tel:${cardDealerPhone.replace(/\s+/g, '')}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hidden sm:inline-flex items-center gap-1.5 mt-1 text-white hover:text-[#608afa] text-[11px] font-mono tracking-tight transition-colors group"
                          title={`Call Host (${formatDisplayPhoneNumber(cardDealerPhone)})`}
                        >
                          <Phone size={10} className="text-white group-hover:scale-110 transition-transform shrink-0" />
                          <span className="font-mono tracking-tight text-white group-hover:text-[#608afa]">{formatDisplayPhoneNumber(cardDealerPhone)}</span>
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Mobile layout: visible compact phone Lucide icon button that triggers call */}
                    {cardDealerPhone && (
                      <a
                        href={`tel:${cardDealerPhone.replace(/\s+/g, '')}`}
                        onClick={(e) => e.stopPropagation()}
                        className="sm:hidden w-7 h-7 rounded-lg bg-[#1C1C22] hover:bg-[#2B5CE0] border border-gray-700/80 flex items-center justify-center text-white transition-colors"
                        title={`Call Host (${formatDisplayPhoneNumber(cardDealerPhone)})`}
                        aria-label="Call Host"
                      >
                        <Phone size={12} className="text-white" />
                      </a>
                    )}
                    {(() => {
                      const status = computeAccurateBookingStatus(b.startDate, b.endDate, b.startTime, b.endTime, b.status);
                      return (
                        <div className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider font-sans shrink-0 ${
                          status === 'IN PROGRESS'
                            ? 'bg-[#2B5CE0] text-white shadow-sm'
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
                    {/* Trash icon matching Your Rides grey button + white icon */}
                    <button
                      type="button"
                      onClick={() => setBookingToDelete(b)}
                      className="p-1.5 rounded-xl bg-[#1A1A1E] hover:bg-[#26262C] text-white border border-gray-800 active:scale-95 transition-all"
                      title="Cancel booking"
                      aria-label="Cancel booking"
                    >
                      <Trash2 size={13} className="text-white" />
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
                  {displayPlate && (
                    <div className="flex justify-between items-center pt-1 border-t border-gray-800/60">
                      <span className="text-[9px] text-gray-500 uppercase font-bold tracking-wider">Plate Number</span>
                      <RcPlateBadge plateNumber={displayPlate} size="sm" />
                    </div>
                  )}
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
                      <span className="text-[9px] text-gray-500 font-bold uppercase tracking-wider block">{b.paymentStatus === 'PENDING' ? 'Due at handover' : 'Total Rental'}</span>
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
                  {computeAccurateBookingStatus(b.startDate, b.endDate, b.startTime, b.endTime, b.status) !== 'CANCELLED' && (
                    <div className="flex justify-start">
                      <button
                        type="button"
                        onClick={() => setPayRentalBooking(b)}
                        className="bg-[#2b5ce0] hover:bg-[#2550c0] text-white text-sm font-extrabold tracking-wide py-2 px-5 rounded-xl transition-colors active:scale-95 whitespace-nowrap cursor-pointer"
                      >
                        PAY ₹{Math.max(1, Math.round(b.estimatedTotal)).toLocaleString('en-IN')}
                      </button>
                    </div>
                  )}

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

                    {dealerDirectionsUrl && (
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
                    )}
                  </div>
                </div>
                
              </div>
            );
          })}
        </div>
        );
      })()}

      {/* Floating 1-Click Toast Confirmation */}
      {toastEmail && (
        <div 
          className="fixed left-1/2 -translate-x-1/2 z-[9999] bg-[#161616] text-white border border-gray-700 shadow-2xl px-4 py-2.5 rounded-2xl flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-top-3 max-w-[90vw]"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)' }}
        >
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
              const isMatch = sameReservation(item, selectedRatingBooking);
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
        <div 
          className="fixed left-1/2 -translate-x-1/2 z-[9999] bg-[#161616] text-white border border-gray-700 shadow-2xl px-4 py-2.5 rounded-2xl flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-top-3 max-w-[90vw]"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)' }}
        >
          <div className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center shrink-0 border border-white/20">
            <Check size={12} className="text-white" />
          </div>
          <span className="truncate">{toastMessage}</span>
        </div>
      )}

      {/* Two-Step Cancel Booking Confirmation Modal */}
      {bookingToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <div className="bg-[#18181C] border border-gray-800 rounded-2xl p-5 max-w-[340px] w-full space-y-3.5 text-center shadow-2xl">

            <div>
              <h3 className="text-base font-bold text-white">Cancel Booking?</h3>
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                Are you sure you want to cancel your booking for <span className="text-white font-semibold">{bookingToDelete.car?.manufacturer} {bookingToDelete.car?.model}</span>? This action cannot be undone.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBookingToDelete(null)}
                className="w-full py-2.5 rounded-xl border border-gray-700 bg-transparent hover:bg-gray-800 text-xs font-semibold text-gray-300 transition-colors"
              >
                Keep Booking
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteBooking}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-xs font-bold text-white transition-all shadow-md shadow-red-900/30 flex items-center justify-center gap-1.5"
              >
                <span>Cancel Booking</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Two-Step Cancel Pooling Booking Confirmation Modal */}
      {poolingBookingToCancel && (() => {
        const minsLeft = getCancelWindowRemainingMinutes(poolingBookingToCancel);
        const fromShort = formatCompactPlace(poolingBookingToCancel.pickupLocation || poolingBookingToCancel.from) || poolingBookingToCancel.from;
        const toShort = formatCompactPlace(poolingBookingToCancel.dropLocation || poolingBookingToCancel.to) || poolingBookingToCancel.to;
        const seatText = `${poolingBookingToCancel.seatsBooked} ${poolingBookingToCancel.seatsBooked === 1 ? 'seat' : 'seats'}`;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
            <div className="bg-[#18181C] border border-gray-800 rounded-2xl p-5 max-w-[360px] w-full space-y-3.5 shadow-2xl">
              <div className="text-center">
                <h3 className="text-base font-bold text-white">Cancel Booking?</h3>
                <p className="text-xs text-gray-400 mt-1 leading-relaxed">
                  Are you sure you want to cancel your pool ride with{' '}
                  <span className="text-white font-semibold">{poolingBookingToCancel.hostName || 'the host'}</span>?
                </p>
              </div>

              <div className="bg-[#121215] border border-gray-800 rounded-xl p-3 space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-gray-400 shrink-0">Route</span>
                  <span className="text-white font-semibold text-right leading-snug">
                    {fromShort} &rarr; {toShort}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-gray-400">Schedule</span>
                  <span className="text-gray-200 font-medium">
                    {formatDateDDMMYYYY(poolingBookingToCancel.date)} &bull; {poolingBookingToCancel.time}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-gray-400">Seats &amp; Fare</span>
                  <span className="text-white font-semibold">
                    {seatText} &bull; ₹{poolingBookingToCancel.totalAmount}
                  </span>
                </div>
                {minsLeft > 0 && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-gray-800/80">
                    <span className="text-gray-400">Cancel window</span>
                    <span className="text-amber-400 font-semibold">{minsLeft} min left</span>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-gray-400 text-center leading-relaxed">
                Your {seatText} will be released back to the ride. This action cannot be undone.
              </p>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setPoolingBookingToCancel(null)}
                  className="w-full py-2.5 rounded-xl border border-gray-700 bg-transparent hover:bg-gray-800 text-xs font-semibold text-gray-300 transition-colors cursor-pointer"
                >
                  Keep Booking
                </button>
                <button
                  type="button"
                  onClick={handleConfirmCancelPoolingBooking}
                  className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-xs font-bold text-white transition-all shadow-md shadow-red-900/30 cursor-pointer"
                >
                  Cancel Booking
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <PoolingPayModal
        booking={payBooking}
        rentalBooking={payRentalBooking}
        onClose={() => {
          setPayBooking(null);
          setPayRentalBooking(null);
        }}
      />
    </div>
    </PullToRefresh>
  );
}
