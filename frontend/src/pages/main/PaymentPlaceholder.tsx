import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock, MapPin } from 'lucide-react';
import confetti from 'canvas-confetti';
import { reverseGeocodeLocation, getClosestLocalityName } from '../../services/deliveryService';
import { getAuthenticatedCustomerEmail } from '../../utils/authEmail';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import { formatDisplayPhoneNumber } from '../../utils/countryPhoneUtils';

const isCoordinateString = (str?: string) => {
  if (!str) return false;
  return /^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$/.test(str.trim());
};

export default function PaymentPlaceholder() {
  const location = useLocation();
  const navigate = useNavigate();
  const [showSuccess, setShowSuccess] = useState(false);
  const { state } = location;

  if (!state) {
    return (
      <div className="min-h-screen bg-[#0D0E12] text-white flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-bold mb-4">No Booking Details Found</h1>
        <button onClick={() => navigate('/explore')} className="bg-[#2B5CE0] py-2 px-6 rounded-lg font-medium">Go back to Explore</button>
      </div>
    );
  }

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
    hasDelivery,
    deliveryFee: passedDeliveryFee,
    deliveryLocation,
    pickupLocation,
    sameAsDelivery,
    deliveryDistanceKm,
    pickupDistanceKm
  } = state;

  const isBike = car.vehicleType === 'bike';
  const effectiveHours = hoursCount || 1;
  const depositAmount = state.depositAmount !== undefined ? Number(state.depositAmount) : (car.depositAmount ? Number(car.depositAmount) : 0);
  const rentalPrice = passedRentalPrice ?? (isHourly ? (car.hourlyRates?.[effectiveHours] || Math.round(car.pricePerDay / (isBike ? 6 : 8)) * effectiveHours) : durationDays * car.pricePerDay);
  const deliveryFee = hasDelivery ? (passedDeliveryFee ?? 350) : 0;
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
    const existing = JSON.parse(localStorage.getItem('ab_bookings') || '[]');
    const finalDeliveryAddress = cleanDropoffAddress || deliveryLocation?.address;
    const finalPickupAddress = sameAsDelivery
      ? finalDeliveryAddress
      : (cleanReturnAddress || pickupLocation?.address || finalDeliveryAddress);

    const customerAuthEmail = getAuthenticatedCustomerEmail(state);

    const identity = JSON.parse(localStorage.getItem('ab_dealer_identity') || '{}');
    const dlDocUrl = state.dlDocUrl || localStorage.getItem('ab_user_dl_doc') || identity.dlFrontUrl || '';
    const aadhaarDocUrl = state.aadhaarDocUrl || localStorage.getItem('ab_user_aadhaar_doc') || identity.aadhaarFrontUrl || '';

    const isVishaal = (state.renterName || '').toLowerCase().includes('vishaal') || (customerAuthEmail || '').toLowerCase().includes('vishaal');
    const defaultDlNum = isVishaal ? 'TN99 20190000999' : 'TN-07-2019-0049182';
    const defaultAadhaarNum = isVishaal ? '5272 1362 8070' : 'XXXX-XXXX-9482';

    const dlNumber = state.dlNumber || identity.dlNumber || defaultDlNum;
    const aadhaarNumber = state.aadhaarNumber || identity.aadhaarNumber || defaultAadhaarNum;

    // Cache to user documents if not yet saved
    if (dlDocUrl) {
      try { localStorage.setItem('ab_user_dl_doc', dlDocUrl); } catch {}
    }
    if (aadhaarDocUrl) {
      try { localStorage.setItem('ab_user_aadhaar_doc', aadhaarDocUrl); } catch {}
    }

    // Resolve genuine dealer phone & email from car, onboarding identity or profile
    let resolvedDealerPhone = car?.dealerPhone || (car as any)?.phone || '';
    let resolvedDealerEmail = car?.dealerEmail || (car as any)?.email || '';
    if (!resolvedDealerPhone || !resolvedDealerEmail) {
      try {
        const idRaw = localStorage.getItem('ab_dealer_identity');
        const profRaw = localStorage.getItem('ab_dealer_profile');
        if (idRaw) {
          const parsed = JSON.parse(idRaw);
          if (!resolvedDealerPhone && parsed.phone) resolvedDealerPhone = parsed.phone;
          if (!resolvedDealerEmail && parsed.email) resolvedDealerEmail = parsed.email;
        }
        if (profRaw) {
          const parsed = JSON.parse(profRaw);
          if (!resolvedDealerPhone && parsed.phone) resolvedDealerPhone = parsed.phone;
          if (!resolvedDealerEmail && parsed.email) resolvedDealerEmail = parsed.email;
        }
      } catch {}
    }

    const newBooking = {
      id: Date.now().toString(),
      ...state,
      dealerPhone: resolvedDealerPhone || '+91 7305260551',
      dealerEmail: resolvedDealerEmail || 'veeeeshaaaal@gmail.com',
      car: {
        ...car,
        dealerPhone: resolvedDealerPhone || car?.dealerPhone || '+91 7305260551',
        dealerEmail: resolvedDealerEmail || car?.dealerEmail || 'veeeeshaaaal@gmail.com'
      },
      customerEmail: customerAuthEmail,
      rentalPrice,
      depositAmount,
      depositConsent: true,
      dlDocUrl,
      aadhaarDocUrl,
      dlNumber,
      aadhaarNumber,
      hasDelivery: Boolean(hasDelivery),
      deliveryFee,
      deliveryLocation: deliveryLocation ? { ...deliveryLocation, address: finalDeliveryAddress } : null,
      pickupLocation: pickupLocation ? { ...pickupLocation, address: finalPickupAddress } : null,
      sameAsDelivery,
      deliveryDistanceKm,
      pickupDistanceKm,
      estimatedTotal,
      status: 'confirmed',
      bookingDate: new Date().toISOString()
    };
    
    // Save to customer bookings localStorage immediately
    localStorage.setItem('ab_bookings', JSON.stringify([newBooking, ...existing]));

    // Sync with dealer backend bookings
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
      await fetch(`${apiUrl}/dealer/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleId: car?.id,
          dealerId: car?.dealerId || 'dealer-main',
          dealerPhone: resolvedDealerPhone || '+91 7305260551',
          dealerEmail: resolvedDealerEmail || 'veeeeshaaaal@gmail.com',
          customerName: state.renterName || 'Verified Customer',
          customerPhone: state.renterPhone ? formatDisplayPhoneNumber(state.renterPhone) : '+91 98401 92831',
          customerEmail: customerAuthEmail,
          startDate,
          endDate,
          startTime,
          endTime,
          durationDays,
          rentalPrice,
          depositAmount,
          hasDelivery: Boolean(hasDelivery),
          deliveryFee,
          deliveryAddress: finalDeliveryAddress,
          pickupAddress: finalPickupAddress,
          deliveryLat: deliveryLocation?.lat,
          deliveryLng: deliveryLocation?.lng,
          pickupLat: sameAsDelivery ? deliveryLocation?.lat : (pickupLocation?.lat || deliveryLocation?.lat),
          pickupLng: sameAsDelivery ? deliveryLocation?.lng : (pickupLocation?.lng || deliveryLocation?.lng),
          sameAsDelivery: Boolean(sameAsDelivery),
          estimatedTotal,
          dlDocUrl,
          aadhaarDocUrl,
          dlNumber,
          aadhaarNumber
        })
      });
    } catch (e) {
      console.warn('Dealer booking sync notice:', e);
    }

    setShowSuccess(true);
  };

  if (showSuccess) {
    return (
      <div className="min-h-screen bg-[#0D0E12] text-white flex flex-col items-center justify-center p-6 text-center animate-in fade-in font-sans relative overflow-hidden">
        {/* White colour tick in a blue #2b5ce0 rounded blue colour circle */}
        <div className="w-20 h-20 bg-[#2B5CE0] rounded-full flex items-center justify-center mb-6 shadow-2xl shadow-[#2B5CE0]/50 ring-4 ring-[#2B5CE0]/30 animate-in zoom-in duration-300">
          <svg className="w-10 h-10 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold mb-2 text-white tracking-tight">Booking Confirmed!</h1>
        <p className="text-gray-300 mb-6 max-w-sm text-xs sm:text-sm leading-relaxed">
          Your booking for <span className="font-bold text-white">{car.manufacturer} {car.model}</span> is confirmed. {hasDelivery ? 'Doorstep delivery and pickup will be coordinated with the host.' : 'The host has received your self-pickup reservation.'}
        </p>

        {/* Transparent summary pill card */}
        <div className="w-full max-w-xs bg-[#161822] border border-gray-800 rounded-2xl p-4 mb-6 text-left space-y-2.5 text-xs shadow-xl">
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
          className="bg-[#2B5CE0] hover:bg-blue-600 active:scale-[0.98] text-white text-xs sm:text-sm font-bold px-7 py-3 rounded-xl transition-all shadow-lg shadow-blue-600/30 cursor-pointer"
        >
          View My Bookings
        </button>
      </div>
    );
  }

  return (
    <div 
      className="min-h-screen min-h-[100dvh] bg-[#0D0E12] text-white font-sans flex flex-col items-center justify-center p-3 sm:p-6 relative overflow-y-auto"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)'
      }}
    >
      {/* Top Header */}
      <div className="w-full max-w-md flex items-center justify-between mb-3 px-1">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#1C1E26] hover:bg-[#252834] rounded-full text-gray-300 hover:text-white border border-gray-700/70 transition-colors shadow-sm cursor-pointer"
        >
          <ArrowLeft size={13} /> Back
        </button>
        <h1 className="text-sm font-bold text-gray-200 tracking-wide uppercase">Review & Pay</h1>
        <div className="w-12"></div>
      </div>

      {/* Main Elevated Compact Card */}
      <div className="w-full max-w-md bg-[#1B1D26] rounded-2xl border border-gray-700/80 shadow-2xl shadow-black/85 overflow-hidden flex flex-col transition-all">
        {/* Card Header */}
        <div className="p-4 px-5 bg-gradient-to-r from-[#222533] to-[#1D202C] border-b border-gray-700/70 flex items-center justify-between">
          <div>
            <h2 className="font-extrabold text-lg text-white tracking-tight">{car.manufacturer} {car.model}</h2>
            <p className="text-xs text-blue-400 font-semibold">{car.dealerName || 'After Brakes Partner'}</p>
          </div>
          <div className="text-right">
            <span className="text-[10px] text-gray-400 block font-medium">Rate</span>
            <span className="text-xs font-bold text-white bg-blue-500/15 border border-blue-500/30 px-2 py-0.5 rounded-md">
              {isHourly
                ? `₹${(car.hourlyRates?.[1] || Math.round(car.pricePerDay / (isBike ? 6 : 8))).toLocaleString()}/hr`
                : `₹${car.pricePerDay?.toLocaleString()}/day`}
            </span>
          </div>
        </div>

        {/* Compact Summary Rows */}
        <div className="p-4 sm:p-5 space-y-3 text-xs sm:text-sm">
          {/* Rental Period */}
          <div className="flex justify-between items-center py-0.5">
            <span className="text-gray-400 font-medium flex items-center gap-1.5">
              <Calendar size={13} className="text-gray-400" /> Rental period
            </span>
            <span className="font-semibold text-gray-200 text-right text-xs">
              {formatDateDDMMYYYY(startDate)} {startTime ? `(${startTime})` : ''} — {formatDateDDMMYYYY(endDate)} {endTime ? `(${endTime})` : ''}
            </span>
          </div>

          {/* Duration */}
          <div className="flex justify-between items-center py-0.5">
            <span className="text-gray-400 font-medium flex items-center gap-1.5">
              <Clock size={13} className="text-gray-400" /> Duration
            </span>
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
            <span className="font-semibold text-white">₹{rentalPrice.toLocaleString()}</span>
          </div>

          {/* Delivery & Pickup Group */}
          <div className="bg-[#13151D] p-3 rounded-xl border border-gray-800 space-y-2 mt-1">
            <div className="flex justify-between items-center">
              <span className="text-gray-300 font-bold flex items-center gap-1.5 text-xs">
                <MapPin size={13} className="text-blue-400" /> Delivery & Pickup
              </span>
              <span className={`font-bold text-xs ${hasDelivery ? 'text-blue-400' : 'text-gray-400'}`}>
                {hasDelivery ? '₹350' : 'Self-Pickup (₹0)'}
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
          <div className="bg-[#242735] p-3.5 rounded-xl border border-gray-700/90 flex justify-between items-center mt-2 shadow-inner">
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
            <div className="bg-[#141620] p-3 rounded-xl border border-gray-800 space-y-1 mt-2">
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

          {/* Book Button */}
          <button
            onClick={handlePay}
            className="w-full mt-2 bg-[#2B5CE0] hover:bg-blue-600 active:scale-[0.99] text-white font-bold py-3.5 px-6 rounded-xl transition-all text-base shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2 cursor-pointer"
          >
            Book Now • ₹{estimatedTotal.toLocaleString()}
          </button>
        </div>
      </div>
    </div>
  );
}
