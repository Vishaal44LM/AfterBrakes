import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, ArrowLeft, Calendar, Clock, MapPin } from 'lucide-react';
import { reverseGeocodeLocation, getClosestLocalityName } from '../../services/deliveryService';
import { getAuthenticatedCustomerEmail } from '../../utils/authEmail';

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
    rentalPrice: passedRentalPrice,
    hasDelivery,
    deliveryFee: passedDeliveryFee,
    deliveryLocation,
    pickupLocation,
    sameAsDelivery,
    deliveryDistanceKm,
    pickupDistanceKm
  } = state;

  const rentalPrice = passedRentalPrice ?? (durationDays * car.pricePerDay);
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

  const handlePay = async () => {
    const existing = JSON.parse(localStorage.getItem('ab_bookings') || '[]');
    const finalDeliveryAddress = cleanDropoffAddress || deliveryLocation?.address;
    const finalPickupAddress = sameAsDelivery
      ? finalDeliveryAddress
      : (cleanReturnAddress || pickupLocation?.address || finalDeliveryAddress);

    const customerAuthEmail = getAuthenticatedCustomerEmail(state);

    const newBooking = {
      id: Date.now().toString(),
      ...state,
      customerEmail: customerAuthEmail,
      rentalPrice,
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
          customerName: state.renterName || 'Verified Customer',
          customerPhone: state.renterPhone || '+91 98401 92831',
          customerEmail: customerAuthEmail,
          startDate,
          endDate,
          startTime,
          endTime,
          durationDays,
          rentalPrice,
          hasDelivery: Boolean(hasDelivery),
          deliveryFee,
          deliveryAddress: finalDeliveryAddress,
          pickupAddress: finalPickupAddress,
          deliveryLat: deliveryLocation?.lat,
          deliveryLng: deliveryLocation?.lng,
          pickupLat: sameAsDelivery ? deliveryLocation?.lat : (pickupLocation?.lat || deliveryLocation?.lat),
          pickupLng: sameAsDelivery ? deliveryLocation?.lng : (pickupLocation?.lng || deliveryLocation?.lng),
          sameAsDelivery: Boolean(sameAsDelivery),
          estimatedTotal
        })
      });
    } catch (e) {
      console.warn('Dealer booking sync notice:', e);
    }

    setShowSuccess(true);
    setTimeout(() => {
      navigate('/bookings');
    }, 2000);
  };

  if (showSuccess) {
    return (
      <div className="min-h-screen bg-[#0D0E12] text-white flex flex-col items-center justify-center p-6 text-center animate-in fade-in">
        <div className="w-20 h-20 bg-green-500/20 text-green-400 rounded-full flex items-center justify-center mb-6">
          <CheckCircle2 size={48} />
        </div>
        <h1 className="text-3xl font-bold mb-2">Booking Confirmed!</h1>
        <p className="text-gray-400 mb-8 max-w-sm">
          Your payment of ₹{estimatedTotal.toLocaleString()} was successful. {hasDelivery ? 'Doorstep delivery and return pickup will be coordinated with the dealer.' : 'The dealer has received your self-pickup request.'}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0D0E12] text-white font-sans flex flex-col items-center justify-center p-3 sm:p-6 relative">
      {/* Top Header */}
      <div className="w-full max-w-md flex items-center justify-between mb-3 px-1">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#1C1E26] hover:bg-[#252834] rounded-full text-gray-300 hover:text-white border border-gray-700/70 transition-colors shadow-sm"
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
              ₹{car.pricePerDay?.toLocaleString()}/day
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
              {startDate} {startTime ? `(${startTime})` : ''} — {endDate} {endTime ? `(${endTime})` : ''}
            </span>
          </div>

          {/* Duration */}
          <div className="flex justify-between items-center py-0.5">
            <span className="text-gray-400 font-medium flex items-center gap-1.5">
              <Clock size={13} className="text-gray-400" /> Duration
            </span>
            <span className="font-semibold text-white">{durationDays} days</span>
          </div>

          {/* Car rental fee */}
          <div className="flex justify-between items-center py-0.5">
            <span className="text-gray-400 font-medium">Car rental ({durationDays}d × ₹{car.pricePerDay.toLocaleString()})</span>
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

          {/* Other fees */}
          <div className="flex justify-between items-center py-0.5">
            <span className="text-gray-400 font-medium">Other fees / deposit</span>
            <span className="font-medium text-emerald-400">₹0</span>
          </div>

          {/* Estimated Total */}
          <div className="bg-[#242735] p-3 rounded-xl border border-gray-700/90 flex justify-between items-center mt-2 shadow-inner">
            <span className="font-bold text-gray-200 text-xs sm:text-sm">Estimated Total</span>
            <span className="font-extrabold text-white text-xl sm:text-2xl tracking-tight">
              ₹{estimatedTotal.toLocaleString()}
            </span>
          </div>
          <p className="text-[10px] text-gray-500 text-right">* Final amount subject to confirmation by dealer</p>

          {/* Pay Button */}
          <button
            onClick={handlePay}
            className="w-full mt-2 bg-[#2B5CE0] hover:bg-blue-600 active:scale-[0.99] text-white font-bold py-3 px-6 rounded-xl transition-all text-base shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2"
          >
            Pay ₹{estimatedTotal.toLocaleString()}
          </button>
        </div>
      </div>
    </div>
  );
}
