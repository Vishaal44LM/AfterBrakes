import { canDeliverRental, deliveryTerms } from '../../utils/handover';
import { useState, useEffect, useRef } from 'react';
import { Loader2, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { reverseGeocodeLocation, getClosestLocalityName } from '../../services/deliveryService';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import { formatDisplayPhoneNumber } from '../../utils/countryPhoneUtils';
import { getVehicleHourlyPrice } from '../../utils/pricing';
import { notifyBookingChange } from '../../services/customerBookings';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

const isCoordinateString = (str?: string) => {
  if (!str) return false;
  return /^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$/.test(str.trim());
};

export default function PaymentPlaceholder() {
  const location = useLocation();
  const navigate = useNavigate();
  const { state } = location;

  if (!state) {
    return (
      <div className="min-h-screen bg-[#0D0E12] text-white flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-bold mb-4">No Booking Details Found</h1>
        <button onClick={() => navigate('/explore')} className="bg-[#2B5CE0] py-2 px-6 rounded-lg font-medium">Go back to Explore</button>
      </div>
    );
  }

  return <BookingReview state={state} />;
}

function BookingReview({ state }: { state: NonNullable<ReturnType<typeof useLocation>['state']> }) {
  const navigate = useNavigate();
  const [showSuccess, setShowSuccess] = useState(false);
  const [isBooking, setIsBooking] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const submitting = useRef(false);
  const bookingId = useRef<string | null>(null);

  const {
    car,
    startDate,
    endDate,
    startTime,
    endTime,
    durationDays,
    isHourly,
    hoursCount,
    rentalPrice: passedRentalPrice,
    hasDelivery: requestedDelivery,
    deliveryLocation,
    pickupLocation,
    sameAsDelivery,
    deliveryDistanceKm,
    pickupDistanceKm
  } = state;

  const isBike = car.vehicleType === 'bike';
  const effectiveHours = hoursCount || 1;
  const depositAmount = state.depositAmount !== undefined ? Number(state.depositAmount) : (car.depositAmount ? Number(car.depositAmount) : 0);
  const standardRental = isHourly ? getVehicleHourlyPrice(car, effectiveHours) : durationDays * car.pricePerDay;
  const discountedRate = !isHourly && car.discountedPrice > 0 && car.discountedPrice < car.pricePerDay
    ? car.discountedPrice
    : car.pricePerDay;
  const rentalPrice = passedRentalPrice ?? (isHourly ? standardRental : durationDays * discountedRate);
  const discount = Math.max(0, standardRental - rentalPrice);
  const discountPercent = discount > 0 ? Math.round(discount / standardRental * 100) : 0;
  const hasDelivery = requestedDelivery && canDeliverRental(car, { startDate, endDate, startTime, endTime }, isHourly);
  const deliveryFee = hasDelivery ? deliveryTerms(car.vehicleType).fee : 0;
  const estimatedTotal = rentalPrice + deliveryFee;

  // Clean exact place name for return pickup (never show raw coordinates)
  const [cleanReturnAddress, setCleanReturnAddress] = useState<string>(() => {
    if (sameAsDelivery && deliveryLocation?.address && !isCoordinateString(deliveryLocation.address)) {
      return deliveryLocation.address;
    }
    if (pickupLocation?.address && !isCoordinateString(pickupLocation.address)) {
      return pickupLocation.address;
    }
    const pickLoc = sameAsDelivery ? deliveryLocation : (pickupLocation || deliveryLocation);
    if (pickLoc && typeof pickLoc.lat === 'number' && typeof pickLoc.lng === 'number') {
      return getClosestLocalityName(pickLoc.lat, pickLoc.lng);
    }
    return 'Return pickup location';
  });

  // Clean exact place name for dropoff
  const [cleanDropoffAddress, setCleanDropoffAddress] = useState<string>(() => {
    if (deliveryLocation?.address && !isCoordinateString(deliveryLocation.address)) {
      return deliveryLocation.address;
    }
    if (deliveryLocation && typeof deliveryLocation.lat === 'number' && typeof deliveryLocation.lng === 'number') {
      return getClosestLocalityName(deliveryLocation.lat, deliveryLocation.lng);
    }
    return 'Delivery dropoff location';
  });

  // Asynchronously verify/resolve exact place name via geocoder
  useEffect(() => {
    const pickLoc = sameAsDelivery ? deliveryLocation : (pickupLocation || deliveryLocation);
    if (pickLoc) {
      if (!cleanReturnAddress || isCoordinateString(cleanReturnAddress) || cleanReturnAddress === 'Return pickup location') {
        reverseGeocodeLocation(pickLoc.lat, pickLoc.lng).then(name => {
          if (name && !isCoordinateString(name)) {
            setCleanReturnAddress(name);
          } else {
            setCleanReturnAddress(getClosestLocalityName(pickLoc.lat, pickLoc.lng));
          }
        }).catch(() => {
          setCleanReturnAddress(getClosestLocalityName(pickLoc.lat, pickLoc.lng));
        });
      }
    }

    if (deliveryLocation) {
      if (!cleanDropoffAddress || isCoordinateString(cleanDropoffAddress) || cleanDropoffAddress === 'Delivery dropoff location') {
        reverseGeocodeLocation(deliveryLocation.lat, deliveryLocation.lng).then(name => {
          if (name && !isCoordinateString(name)) {
            setCleanDropoffAddress(name);
          } else {
            setCleanDropoffAddress(getClosestLocalityName(deliveryLocation.lat, deliveryLocation.lng));
          }
        }).catch(() => {
          setCleanDropoffAddress(getClosestLocalityName(deliveryLocation.lat, deliveryLocation.lng));
        });
      }
    }
  }, [pickupLocation, deliveryLocation, sameAsDelivery]);

  // Celebratory greeting paper shower effect when payment/booking confirmation is reached
  useEffect(() => {
    if (!showSuccess) return;

    const end = Date.now() + 3800;

    // Initial festive burst from top center
    confetti({
      disableForReducedMotion: true,
      particleCount: 70,
      spread: 90,
      origin: { y: 0.15 },
      colors: ['#2B5CE0', '#3B82F6', '#60A5FA', '#F59E0B', '#10B981', '#EC4899', '#FFFFFF'],
      ticks: 240,
      gravity: 0.85,
      scalar: 1.1,
    });

    // Continuous streaming paper rain from left and right
    const showerInterval = setInterval(() => {
      if (Date.now() > end) {
        clearInterval(showerInterval);
        return;
      }

      confetti({
        disableForReducedMotion: true,
        particleCount: 20,
        angle: 60,
        spread: 60,
        origin: { x: 0, y: 0.1 },
        colors: ['#2B5CE0', '#60A5FA', '#F59E0B', '#10B981', '#FFFFFF'],
        ticks: 200,
        gravity: 0.85,
        scalar: 1.0,
      });

      confetti({
        disableForReducedMotion: true,
        particleCount: 20,
        angle: 120,
        spread: 60,
        origin: { x: 1, y: 0.1 },
        colors: ['#2B5CE0', '#3B82F6', '#EC4899', '#F59E0B', '#FFFFFF'],
        ticks: 200,
        gravity: 0.85,
        scalar: 1.0,
      });
    }, 250);

    const redirectTimer = setTimeout(() => {
      navigate('/bookings');
    }, 4500);

    return () => {
      clearInterval(showerInterval);
      clearTimeout(redirectTimer);
    };
  }, [showSuccess, navigate]);

  const handlePay = async () => {
    if (submitting.current) return;
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/auth');
      return;
    }

    submitting.current = true;
    setIsBooking(true);
    setBookingError('');
    try {
      // Give the pending button a paint before serializing the reservation and documents.
      await new Promise<void>(resolve => {
        const fallback = window.setTimeout(resolve, 48);
        requestAnimationFrame(() => window.setTimeout(() => {
          clearTimeout(fallback);
          resolve();
        }, 0));
      });
      bookingId.current ??= crypto.randomUUID();
      const deliveryAddress = cleanDropoffAddress || deliveryLocation?.address;
      const pickupAddress = sameAsDelivery ? deliveryAddress : cleanReturnAddress || pickupLocation?.address || deliveryAddress;
      const response = await fetch(`${API_URL}/dealer/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(90_000),
        body: JSON.stringify({
          id: bookingId.current,
          vehicleId: car.id,
          dealerId: car.dealerId,
          customerName: state.renterName,
          customerPhone: state.renterPhone ? formatDisplayPhoneNumber(state.renterPhone) : '',
          startDate,
          endDate,
          startTime,
          endTime,
          durationDays,
          isHourly,
          hoursCount,
          rentalPrice,
          depositAmount,
          hasDelivery,
          deliveryFee,
          deliveryAddress,
          pickupAddress,
          deliveryLat: deliveryLocation?.lat,
          deliveryLng: deliveryLocation?.lng,
          pickupLat: sameAsDelivery ? deliveryLocation?.lat : pickupLocation?.lat,
          pickupLng: sameAsDelivery ? deliveryLocation?.lng : pickupLocation?.lng,
          sameAsDelivery,
          estimatedTotal,
          dlDocUrl: state.dlDocUrl,
          dlBackDocUrl: state.dlBackDocUrl,
          aadhaarDocUrl: state.aadhaarDocUrl,
          dlNumber: state.dlNumber,
          aadhaarNumber: state.aadhaarNumber,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.booking) {
        throw new Error(result?.message || 'Could not confirm your booking. Please try again.');
      }

      setShowSuccess(true);
      notifyBookingChange();
      try {
        const saved = JSON.parse(localStorage.getItem('ab_bookings') || '[]');
        const booking = {
          ...result.booking,
          car,
          renterName: state.renterName,
          bookingDate: result.booking.createdAt,
          deliveryLocation: deliveryLocation ? { ...deliveryLocation, address: deliveryAddress } : null,
          pickupLocation: pickupLocation ? { ...pickupLocation, address: pickupAddress } : null,
        };
        localStorage.setItem('ab_bookings', JSON.stringify([booking, ...saved.filter((item: { id: string }) => item.id !== booking.id)]));
      } catch {
        // The reservation is available from the server if the local cache cannot be written.
      }
    } catch (error) {
      setBookingError(error instanceof Error && error.name === 'Error'
        ? error.message
        : 'Could not confirm your booking. Please try again.');
    } finally {
      submitting.current = false;
      setIsBooking(false);
    }
  };

  if (showSuccess) {
    return (
      <div className="min-h-screen bg-[#0D0E12] text-white flex flex-col items-center justify-center p-6 text-center animate-in fade-in font-sans relative overflow-hidden">
        {/* White colour tick in a blue #2b5ce0 rounded blue colour circle */}
        <div className="w-20 h-20 bg-[#2B5CE0] rounded-full flex items-center justify-center mb-6 shadow-xl shadow-black/40 animate-in zoom-in duration-300">
          <svg className="w-10 h-10 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold mb-2 text-white tracking-tight">Booking Confirmed!</h1>
        <p className="text-gray-300 mb-6 max-w-sm text-xs sm:text-sm leading-relaxed">
          Your booking for <span className="font-bold text-white">{car.manufacturer} {car.model}</span> is confirmed. {hasDelivery ? 'Doorstep delivery and pickup will be coordinated with the host.' : 'The host has received your self-pickup reservation.'}
        </p>

        {/* Transparent summary pill card */}
        <div className="w-full max-w-xs bg-[#181818] border border-gray-800 rounded-2xl p-4 mb-6 text-left space-y-2.5 text-xs shadow-xl">
          <div className="flex justify-between items-center text-gray-300">
            <span className="font-medium text-gray-400">Total Rental:</span>
            <span className="font-bold text-white font-mono text-sm">₹{estimatedTotal.toLocaleString()}</span>
          </div>
          {depositAmount > 0 && (
            <div className="flex justify-between items-center text-gray-300 pt-2 border-t border-gray-800">
              <div>
                <span className="block text-gray-200 font-semibold">Refundable Security Deposit:</span>
                <span className="text-[10px] text-gray-400">100% refunded upon vehicle return</span>
              </div>
              <span className="font-bold text-white font-mono text-sm">₹{depositAmount.toLocaleString()}</span>
            </div>
          )}
        </div>

        <button
          onClick={() => navigate('/bookings')}
          className="bg-[#2B5CE0] hover:bg-blue-600 active:scale-[0.98] text-white text-xs sm:text-sm font-bold px-7 py-3 rounded-xl transition-all shadow-md shadow-black/40 cursor-pointer"
        >
          View My Bookings
        </button>
      </div>
    );
  }

  return (
    <div 
      className="min-h-screen min-h-[100dvh] bg-[#0f0f11] text-white font-sans flex flex-col items-center justify-center p-3 sm:p-6 relative overflow-y-auto"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)'
      }}
    >
      <div className="w-full max-w-md bg-[#161616] rounded-2xl border border-gray-800 shadow-2xl shadow-black/85 overflow-hidden flex flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-gray-800 px-5 py-3">
          <h1 className="text-sm font-bold text-gray-200 tracking-wide uppercase">Review &amp; Pay</h1>
          <button
            type="button"
            aria-label="Close review"
            disabled={isBooking}
            onClick={() => navigate(-1)}
            className="rounded-full border border-gray-700 p-2 text-gray-300 hover:bg-[#222222] hover:text-white disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>
        {/* Card Header */}
        <div className="p-4 px-5 bg-gradient-to-r from-[#202020] to-[#181818] border-b border-gray-800 flex items-center justify-between">
          <div>
            <h2 className="font-extrabold text-lg text-white tracking-tight">{car.manufacturer} {car.model}</h2>
            <p className="text-xs text-blue-400 font-semibold">{car.dealerName || 'After Brakes Partner'}</p>
          </div>
          <div className="text-right">
            <span className="text-[10px] text-gray-400 block font-medium">Rate</span>
            <span className="text-xs font-bold text-white bg-white/10 border border-white/15 px-2 py-0.5 rounded-md">
              {isHourly
                ? `₹${(car.hourlyRates?.[1] || Math.round(car.pricePerDay / (isBike ? 6 : 8))).toLocaleString()}/hr`
                : `₹${car.pricePerDay?.toLocaleString()}/day`}
            </span>
          </div>
        </div>

        {/* Compact Summary Rows */}
        <div className="p-4 sm:p-5 space-y-3 text-xs sm:text-sm">
          {/* Rental Period */}
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 py-0.5">
            <span className="text-gray-400 font-medium">Rental period</span>
            <span className="font-semibold text-gray-200 text-xs sm:text-right">
              {formatDateDDMMYYYY(startDate)} {startTime ? `(${startTime})` : ''} — {formatDateDDMMYYYY(endDate)} {endTime ? `(${endTime})` : ''}
            </span>
          </div>

          {/* Duration */}
          <div className="flex justify-between items-center py-0.5">
            <span className="text-gray-400 font-medium">Duration</span>
            <span className="font-semibold text-white">
              {isHourly ? `${effectiveHours} hrs` : `${durationDays} ${durationDays === 1 ? 'day' : 'days'}`}
            </span>
          </div>

          {/* Vehicle rental fee */}
          <div className="flex justify-between items-center py-0.5">
            <span className="text-gray-400 font-medium">
              {isBike ? 'Bike rental' : 'Car rental'}{' '}
              {isHourly ? `(${effectiveHours} hrs)` : `(${durationDays}d × ₹${car.pricePerDay.toLocaleString()})`}
            </span>
            <span className="font-semibold text-white">₹{standardRental.toLocaleString()}</span>
          </div>

          {discount > 0 && (
            <div className="flex justify-between items-center gap-2 py-0.5 text-emerald-400">
              <span className="font-semibold">Discount ({discountPercent}%)</span>
              <span className="font-bold">−₹{discount.toLocaleString()}</span>
            </div>
          )}

          {/* Delivery & Pickup Group */}
          <div className="bg-[#181818] p-3 rounded-xl border border-gray-800 space-y-2 mt-1">
            <div className="flex justify-between items-center">
              <span className="text-gray-300 font-bold text-xs">Delivery & Pickup</span>
              <span className={`font-bold text-xs ${hasDelivery ? 'text-blue-400' : 'text-gray-400'}`}>
                {hasDelivery ? `₹${deliveryFee.toLocaleString()}` : 'Self-Pickup (₹0)'}
              </span>
            </div>

            {hasDelivery && (
              <div className="space-y-1.5 text-[11px] pt-1.5 border-t border-gray-800/80">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-gray-400 shrink-0 font-medium">Dropoff:</span>
                  <span className="text-gray-200 text-right font-medium truncate max-w-[240px]" title={cleanDropoffAddress}>
                    {cleanDropoffAddress} {deliveryDistanceKm !== null && deliveryDistanceKm !== undefined ? `(${deliveryDistanceKm} km)` : ''}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-gray-400 shrink-0 font-medium">Return:</span>
                  <span className="text-gray-200 text-right font-medium truncate max-w-[240px]" title={cleanReturnAddress}>
                    {cleanReturnAddress} {pickupDistanceKm !== null && pickupDistanceKm !== undefined ? `(${pickupDistanceKm} km)` : ''}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Total Rental Amount */}
          <div className="bg-[#202020] p-3.5 rounded-xl border border-gray-800 flex justify-between items-center mt-2 shadow-inner">
            <div>
              <span className="font-bold text-gray-200 text-xs sm:text-sm block">Total Rental</span>
              <span className="text-[10px] text-gray-400">
                {hasDelivery ? 'Vehicle rental + Doorstep delivery & pickup' : 'Vehicle rental package'}
              </span>
            </div>
            <span className="font-extrabold text-white text-xl sm:text-2xl tracking-tight font-mono">
              ₹{estimatedTotal.toLocaleString()}
            </span>
          </div>

          {/* Refundable Security Deposit — added separately on a field BELOW the total amount, NOT added to total */}
          {depositAmount > 0 && (
            <div className="bg-[#181818] p-3 rounded-xl border border-gray-800 space-y-1 mt-2">
              <div className="flex justify-between items-center text-xs">
                <div>
                  <span className="text-gray-200 font-bold block">Refundable Security Deposit</span>
                  <span className="text-[10px] text-gray-400 leading-normal">
                    100% refundable upon vehicle return • Separate from total
                  </span>
                </div>
                <span className="font-mono font-bold text-white text-base">₹{depositAmount.toLocaleString()}</span>
              </div>
            </div>
          )}
          <p className="text-[10px] text-gray-500 text-right mt-1">* Final amount subject to confirmation by dealer</p>

          {bookingError && <p role="alert" className="text-sm text-red-300">{bookingError}</p>}
          <button
            type="button"
            onClick={handlePay}
            disabled={isBooking}
            aria-busy={isBooking}
            className="w-full mt-2 bg-[#2B5CE0] hover:bg-blue-600 active:scale-[0.99] text-white font-bold py-3 px-6 rounded-xl transition-all text-sm sm:text-base shadow-md flex items-center justify-center gap-2 disabled:opacity-80"
          >
            {isBooking ? <><Loader2 size={16} className="animate-spin" /> Confirming booking…</> : `Book Now • ₹${estimatedTotal.toLocaleString()}`}
          </button>
        </div>
      </div>
    </div>
  );
}
