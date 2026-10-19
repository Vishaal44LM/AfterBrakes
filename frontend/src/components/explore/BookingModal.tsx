import { useState, useEffect } from 'react';
import type { Car } from './CarCard';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Loader2 } from 'lucide-react';
import Tesseract from 'tesseract.js';
import { useDelivery } from '../../context/DeliveryContext';
import { validateDeliveryEligibility, formatCrispArea } from '../../services/deliveryService';
import DeliveryMap from './DeliveryMap';

export default function BookingModal({
  car,
  startDate,
  endDate,
  startTime = '9:00 AM',
  endTime = '6:00 PM',
  onClose
}: {
  car: Car;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [dlFile, setDlFile] = useState<File | null>(null);
  const [aadhaarFile, setAadhaarFile] = useState<File | null>(null);
  const [dlError, setDlError] = useState('');
  const [aadhaarError, setAadhaarError] = useState('');
  const [isDlVerifying, setIsDlVerifying] = useState(false);
  const [isAadhaarVerifying, setIsAadhaarVerifying] = useState(false);
  const [isValidatingDelivery, setIsValidatingDelivery] = useState(false);
  const [isMapExpanded, setIsMapExpanded] = useState(false);

  const {
    deliveryLocation,
    pickupLocation,
    sameAsDelivery,
    isDeliverySelected,
    setIsDeliverySelected,
    locationAlert,
    dismissLocationAlert,
    checkDealerEligibility,
    openMapModal
  } = useDelivery();

  const eligibility = checkDealerEligibility(car.dealerCoordinates);
  const effectivePickup = sameAsDelivery ? deliveryLocation : (pickupLocation || deliveryLocation);

  useEffect(() => {
    const savedProfile = localStorage.getItem('ab_user_profile');
    if (savedProfile) {
      try {
        const profile = JSON.parse(savedProfile);
        if (profile.name) setName(profile.name);
        if (profile.phone) setPhone(profile.phone);
        if (profile.docsUploaded) {
          setDlFile(new File([''], 'Saved_Driving_Licence.jpg', { type: 'image/jpeg' }));
          setAadhaarFile(new File([''], 'Saved_Aadhaar_Card.jpg', { type: 'image/jpeg' }));
        }
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  // Document upload handlers with Tesseract OCR verification
  const handleDlChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDlError('');
    setIsDlVerifying(true);
    try {
      const result = await Tesseract.recognize(file, 'eng');
      const text = result.data.text.toUpperCase();
      const isDL = text.includes('DRIVING') || text.includes('LICENCE') || text.includes('LICENSE') || text.includes('DL-') || text.includes('D.L');
      if (!isDL) {
        setDlError('This does not appear to be a Driving Licence. Please upload the correct document.');
        return;
      }
      setDlFile(file);
    } catch {
      setDlFile(file); // Accept on OCR failure
    } finally {
      setIsDlVerifying(false);
    }
  };

  const handleAadhaarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAadhaarError('');
    setIsAadhaarVerifying(true);
    try {
      const result = await Tesseract.recognize(file, 'eng');
      const text = result.data.text.toUpperCase();
      const isAadhaar = text.includes('AADHAAR') || text.includes('AADHAR') || text.includes('UNIQUE IDENTIFICATION') || text.includes('UIDAI') || /\d{4}\s\d{4}\s\d{4}/.test(text);
      if (!isAadhaar) {
        setAadhaarError('This does not appear to be an Aadhaar Card. Please upload the correct document.');
        return;
      }
      setAadhaarFile(file);
    } catch {
      setAadhaarFile(file); // Accept on OCR failure
    } finally {
      setIsAadhaarVerifying(false);
    }
  };

  // Duration and transparent price calculation — guard against empty/invalid dates
  const isBike = car.vehicleType === 'bike';
  const isSelfPickupOnly = car.deliveryOption === 'self_pickup';
  const start = startDate ? new Date(startDate) : new Date();
  const end = endDate ? new Date(endDate) : new Date(Date.now() + 86400000);
  const rawDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600 * 24));
  const durationDays = isNaN(rawDays) || rawDays < 1 ? 1 : rawDays;
  const rentalPrice = durationDays * car.pricePerDay;
  const isDeliveryActive = !isBike && !isSelfPickupOnly && isDeliverySelected && eligibility.eligible;
  const deliveryFee = isDeliveryActive ? 350 : 0;
  const estimatedTotal = rentalPrice + deliveryFee;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !phone || !dlFile || !aadhaarFile) {
      alert("Please fill in all details and upload the required original documents.");
      return;
    }

    // Check date availability
    const clientBookings = JSON.parse(localStorage.getItem('ab_bookings') || '[]');
    const s1 = (startDate || '').slice(0, 10);
    const e1 = (endDate || '').slice(0, 10);
    if (s1 && e1) {
      const isConflicted = clientBookings.some((b: any) => {
        if (b.status === 'CANCELLED' || b.status === 'cancelled') return false;
        const matchesCar = b.vehicleId === car.id || b.car?.id === car.id;
        if (!matchesCar) return false;
        const s2 = (b.startDate || '').slice(0, 10);
        const e2 = (b.endDate || '').slice(0, 10);
        if (!s2 || !e2) return false;
        return (s1 <= e2 && e1 >= s2);
      });

      if (isConflicted) {
        alert("This vehicle has already been reserved for the selected dates. Please choose different dates.");
        return;
      }
    }

    // Revalidate customer delivery & pickup locations & distance before proceeding (only for cars)
    if (!isBike && !isSelfPickupOnly && isDeliverySelected) {
      if (!deliveryLocation || !effectivePickup) {
        alert("Please select delivery and pickup locations on the map to proceed with delivery.");
        return;
      }

      setIsValidatingDelivery(true);
      try {
        const validation = await validateDeliveryEligibility(
          deliveryLocation.lat,
          deliveryLocation.lng,
          effectivePickup.lat,
          effectivePickup.lng,
          car.dealerId,
          car.dealerCoordinates?.lat,
          car.dealerCoordinates?.lng
        );

        if (!validation.eligible) {
          alert(`${validation.message || 'Location exceeds 5 km limit'}. Delivery & Pickup has been removed.`);
          setIsDeliverySelected(false);
          setIsValidatingDelivery(false);
          return;
        }
      } catch (err) {
        console.error("Delivery revalidation error:", err);
      } finally {
        setIsValidatingDelivery(false);
      }
    }
    
    // Save profile to local storage for future auto-fill
    localStorage.setItem('ab_user_profile', JSON.stringify({
      name,
      phone,
      docsUploaded: true
    }));
    
    // Move to payment placeholder with full transparent breakdown
    navigate('/payment', {
      state: {
        car,
        startDate,
        endDate,
        startTime,
        endTime,
        durationDays,
        rentalPrice,
        hasDelivery: isDeliveryActive,
        deliveryFee,
        deliveryLocation: isDeliveryActive ? deliveryLocation : null,
        pickupLocation: isDeliveryActive ? effectivePickup : null,
        sameAsDelivery,
        deliveryDistanceKm: isDeliveryActive ? eligibility.deliveryDistanceKm : null,
        pickupDistanceKm: isDeliveryActive ? eligibility.pickupDistanceKm : null,
        estimatedTotal,
        renterName: name,
        renterPhone: phone
      }
    });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/85 p-0 sm:p-4 animate-in fade-in">
      <div className="w-full sm:max-w-lg bg-[#1E1E1E] rounded-t-3xl sm:rounded-2xl flex flex-col max-h-[92vh] sm:max-h-[88vh] overflow-hidden animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 border border-gray-700 shadow-2xl">
        <div className="px-4 py-3 sm:px-5 flex items-center justify-between border-b border-gray-700 bg-[#2A2A2A]">
          <button onClick={onClose} className="px-3 py-1 text-xs font-semibold bg-gray-800 rounded-full hover:bg-gray-700 text-white transition-colors">
            Close
          </button>
          <h2 className="text-base font-bold text-white">Booking Details</h2>
          <div className="w-8"></div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          
          {/* Location change notification banner */}
          {locationAlert && (
            <div className="p-3 bg-amber-500/15 border border-amber-500/30 rounded-xl text-xs text-amber-200 flex justify-between items-center animate-in fade-in">
              <span>{locationAlert}</span>
              <button 
                type="button" 
                onClick={dismissLocationAlert} 
                className="text-amber-300 font-bold ml-2 hover:text-white"
              >
                ✕
              </button>
            </div>
          )}

          {/* Delivery & Pickup Section: Hidden for Bikes or if dealer opted for Self-Pickup */}
          {isBike || isSelfPickupOnly ? null : (
            <div className="bg-[#242424] p-4 rounded-2xl border border-gray-700/80 shadow-md">
              <DeliveryMap
                dealerCoords={car.dealerCoordinates}
                dealerName={car.dealerName}
                isExpanded={isMapExpanded}
                onToggleExpand={() => setIsMapExpanded(!isMapExpanded)}
              />

              {/* Delivery & Pickup Selection Card */}
              <div className="mt-4 pt-3.5 border-t border-gray-700/80">
                {eligibility.status === 'eligible' && (
                  <div className="bg-[#1C1C1C] p-3 rounded-xl border border-gray-700 flex flex-col gap-1.5">
                    <label className="flex items-start justify-between cursor-pointer select-none">
                      <div className="pr-2">
                        <span className="font-bold text-sm text-white block">
                          Add Delivery & Pickup — ₹350
                        </span>
                        <span className="text-xs text-gray-400 block mt-0.5 leading-snug">
                          ₹350 covers combined doorstep delivery and return pickup service
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={isDeliverySelected}
                        onChange={(e) => setIsDeliverySelected(e.target.checked)}
                        className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-[#2B5CE0] focus:ring-[#2B5CE0] shrink-0 mt-0.5 cursor-pointer"
                      />
                    </label>
                    <p className="text-[11px] text-gray-400">
                      Optional; you can uncheck to continue with standard self-pickup for free.
                    </p>
                  </div>
                )}

                {eligibility.status === 'ineligible' && (
                  <div className="bg-[#1C1C1C] p-3 rounded-xl border border-gray-700 text-xs text-gray-300">
                    <span className="font-bold text-amber-400 block mb-0.5">
                      Beyond 5 km delivery range
                    </span>
                    <span className="text-gray-400 leading-snug block">
                      {eligibility.distanceKm} km from dealer. Free self-pickup is available at {car.dealerName}.
                    </span>
                  </div>
                )}

                {eligibility.status === 'unavailable' && (
                  <div className="bg-[#1C1C1C] p-3 rounded-xl border border-gray-700 text-xs text-gray-300 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-bold text-white block">
                        Doorstep Delivery & Pickup
                      </span>
                      <span className="text-gray-400 text-[11px] block mt-0.5">
                        Check availability near you
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openMapModal(car.dealerCoordinates, 'delivery', car.dealerName)}
                      className="text-xs font-bold text-white bg-[#2B5CE0] hover:bg-blue-600 px-3 py-1.5 rounded-lg transition-colors shrink-0"
                    >
                      Choose on map
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Booking Summary */}
          <div className="bg-[#2A2A2A] p-3.5 sm:p-4 rounded-xl border border-gray-700 space-y-2">
            <div>
              <h3 className="font-bold text-base text-white">{car.manufacturer} {car.model}</h3>
              <p className="text-xs text-gray-400">from {car.dealerName}</p>
            </div>
            
            <div className="pt-1 space-y-1.5 text-xs sm:text-sm">
              <div className="flex justify-between items-center text-gray-300">
                <span className="text-gray-400">Schedule:</span>
                <span className="text-white font-medium">{startDate} ({startTime}) — {endDate} ({endTime})</span>
              </div>
              <div className="flex justify-between items-center text-gray-300">
                <span className="text-gray-400">Duration:</span>
                <span className="text-white font-medium">{durationDays} days</span>
              </div>
              <div className="flex justify-between items-center text-gray-300">
                <span className="text-gray-400">{isBike ? 'Bike rental' : 'Car rental'} ({durationDays}d × ₹{car.pricePerDay}):</span>
                <span className="text-white font-medium">₹{rentalPrice.toLocaleString()}</span>
              </div>
              {!isSelfPickupOnly && !isBike && (
                <div className="flex justify-between items-center text-gray-300">
                  <span className="text-gray-400">Delivery & Pickup:</span>
                  <span className={`font-medium ${isDeliveryActive ? 'text-blue-400' : 'text-gray-400'}`}>
                    {isDeliveryActive ? '₹350 (Doorstep & Return)' : 'Self-Pickup (Free)'}
                  </span>
                </div>
              )}
              {isDeliveryActive && deliveryLocation && (
                <div className="pl-2 border-l border-gray-700 text-[11px] text-gray-400 space-y-0.5">
                  <div className="truncate">Dropoff: <span className="text-gray-300">{formatCrispArea(deliveryLocation.address)}</span> ({eligibility.deliveryDistanceKm} km)</div>
                  <div className="truncate">Return: <span className="text-gray-300">{sameAsDelivery ? 'Same as dropoff' : `${formatCrispArea(pickupLocation?.address)}`}</span> ({eligibility.pickupDistanceKm} km)</div>
                </div>
              )}
            </div>

            <div className="flex justify-between items-center border-t border-gray-700 pt-2.5 mt-2">
              <span className="font-semibold text-sm text-gray-200">Estimated Total</span>
              <span className="font-bold text-white text-lg sm:text-xl">₹{estimatedTotal.toLocaleString()}</span>
            </div>
          </div>

          <form id="booking-form" onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">Full Name</label>
              <input 
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#2A2A2A] border border-gray-700 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-[#2B5CE0] text-sm font-medium transition-colors"
                placeholder="As per your ID"
              />
            </div>
            
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">Phone Number</label>
              <input 
                type="tel"
                required
                value={phone}
                onChange={e => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#2A2A2A] border border-gray-700 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-[#2B5CE0] text-sm font-medium transition-colors"
                placeholder="10-digit mobile number"
              />
            </div>

            <div className="bg-[#2A2A2A] p-2.5 sm:p-3 rounded-xl border border-amber-500/20 text-xs text-amber-200/80 font-normal leading-relaxed">
              Original physical document required for identity verification. Do not upload screenshots or soft copies.
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-gray-200 flex items-center gap-1.5">
                  Driving Licence (Original)
                  {dlFile && <CheckCircle2 size={15} className="text-[#2B5CE0]" />}
                </label>
                {dlFile && (
                  <button type="button" onClick={() => setDlFile(null)} className="text-xs font-semibold text-[#2B5CE0] hover:text-blue-400 underline">
                    Change
                  </button>
                )}
              </div>
              
              {!dlFile && (
                <div className={`border border-dashed ${dlError ? 'border-gray-600 bg-[#252525]' : 'border-gray-700 bg-[#2A2A2A] hover:border-gray-600'} rounded-xl p-3.5 sm:p-4 flex flex-col items-center justify-center text-center relative overflow-hidden transition-colors`}>
                  <input 
                    type="file" 
                    accept="image/png, image/jpeg, application/pdf"
                    capture="environment"
                    onChange={handleDlChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    required
                  />
                  {isDlVerifying ? (
                    <>
                      <Loader2 size={24} className="text-[#2B5CE0] animate-spin mb-1.5" />
                      <span className="text-xs sm:text-sm font-semibold text-white">Verifying Document...</span>
                      <span className="text-[11px] text-gray-400">Extracting text via AI</span>
                    </>
                  ) : dlError ? (
                    <div className="py-1 text-center">
                      <p className="text-xs sm:text-sm font-medium text-white mb-0.5">{dlError}</p>
                      <span className="text-[11px] text-gray-400">Tap to upload again</span>
                    </div>
                  ) : (
                    <>
                      <span className="text-xs font-semibold text-white bg-gray-800 border border-gray-700 px-3 py-1.5 rounded-lg mb-1 shadow-sm">Browse Files</span>
                      <span className="text-xs text-gray-400">Tap to upload your Driving Licence</span>
                    </>
                  )}
                </div>
              )}
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-gray-200 flex items-center gap-1.5">
                  Aadhaar Card (Original)
                  {aadhaarFile && <CheckCircle2 size={15} className="text-[#2B5CE0]" />}
                </label>
                {aadhaarFile && (
                  <button type="button" onClick={() => setAadhaarFile(null)} className="text-xs font-semibold text-[#2B5CE0] hover:text-blue-400 underline">
                    Change
                  </button>
                )}
              </div>
              
              {!aadhaarFile && (
                <div className={`border border-dashed ${aadhaarError ? 'border-gray-600 bg-[#252525]' : 'border-gray-700 bg-[#2A2A2A] hover:border-gray-600'} rounded-xl p-3.5 sm:p-4 flex flex-col items-center justify-center text-center relative overflow-hidden transition-colors`}>
                  <input 
                    type="file" 
                    accept="image/png, image/jpeg, application/pdf"
                    capture="environment"
                    onChange={handleAadhaarChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    required
                  />
                  {isAadhaarVerifying ? (
                    <>
                      <Loader2 size={24} className="text-[#2B5CE0] animate-spin mb-1.5" />
                      <span className="text-xs sm:text-sm font-semibold text-white">Verifying Document...</span>
                      <span className="text-[11px] text-gray-400">Extracting text via AI</span>
                    </>
                  ) : aadhaarError ? (
                    <div className="py-1 text-center">
                      <p className="text-xs sm:text-sm font-medium text-white mb-0.5">{aadhaarError}</p>
                      <span className="text-[11px] text-gray-400">Tap to upload again</span>
                    </div>
                  ) : (
                    <>
                      <span className="text-xs font-semibold text-white bg-gray-800 border border-gray-700 px-3 py-1.5 rounded-lg mb-1 shadow-sm">Browse Files</span>
                      <span className="text-xs text-gray-400">Tap to upload your Aadhaar Card</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </form>
        </div>
        
        <div className="p-3 sm:p-4 border-t border-gray-700 flex justify-between items-center bg-[#2A2A2A]">
          <button 
            type="submit"
            form="booking-form"
            disabled={isValidatingDelivery || isDlVerifying || isAadhaarVerifying}
            className="w-full bg-[#2B5CE0] hover:bg-blue-600 disabled:opacity-50 text-white font-semibold py-3 sm:py-3.5 px-6 rounded-xl transition-colors text-base cursor-pointer disabled:cursor-not-allowed"
          >
            {isValidatingDelivery ? 'Validating Delivery...' : 'Continue to Payment'}
          </button>
        </div>
      </div>
    </div>
  );
}
