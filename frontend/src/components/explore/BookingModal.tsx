import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import type { Car } from './CarCard';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useDelivery } from '../../context/DeliveryContext';
import { canDeliverRental, deliveryTerms, offersDelivery } from '../../utils/handover';
import { validateDeliveryEligibility, formatCrispArea } from '../../services/deliveryService';
import DeliveryMap from './DeliveryMap';
import { calculatePricingDuration, getVehicleHourlyPrice } from '../../utils/pricing';
import { formatDateDDMMYYYY, rentalDatesOverlap, unavailableForRental } from '../../utils/dateUtils';
import BookedDates from './BookedDates';
import PhoneInput from '../common/PhoneInput';
import { normalizeIndianPhoneNumber } from '../../utils/countryPhoneUtils';
import { uploadPrivateDocument } from '../../utils/storageService';
import { verifyDocumentDetailed } from '../../utils/documentOcr';

function parseTimeToMinutes(t?: string): number {
  if (!t) return 0;
  const match = t.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return 0;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const period = match[3].toUpperCase();
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

function formatMinutesToTime(totalMinutes: number): string {
  const hours24 = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const mm = minutes.toString().padStart(2, '0');
  return `${hours12}:${mm} ${period}`;
}

function getDealerTimeSlots(fromStr: string = '9:00 AM', toStr: string = '9:00 PM'): string[] {
  const startMin = parseTimeToMinutes(fromStr);
  const endMin = parseTimeToMinutes(toStr);
  if (endMin <= startMin) {
    return [
      '8:00 AM', '9:00 AM', '10:00 AM', '11:00 AM', '12:00 PM',
      '1:00 PM', '2:00 PM', '3:00 PM', '4:00 PM', '5:00 PM',
      '6:00 PM', '7:00 PM', '8:00 PM', '9:00 PM', '10:00 PM'
    ];
  }
  const slots: string[] = [];
  for (let m = startMin; m <= endMin; m += 30) {
    slots.push(formatMinutesToTime(m));
  }
  return slots;
}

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
  const [dlBackFile, setDlBackFile] = useState<File | null>(null);
  const [aadhaarFile, setAadhaarFile] = useState<File | null>(null);
  const [dlError, setDlError] = useState('');
  const [dlBackError, setDlBackError] = useState('');
  const [aadhaarError, setAadhaarError] = useState('');
  const [isDlVerifying, setIsDlVerifying] = useState(false);
  const [isDlBackVerifying, setIsDlBackVerifying] = useState(false);
  const [isAadhaarVerifying, setIsAadhaarVerifying] = useState(false);
  const docUploadSeqRef = useRef<Record<string, number>>({});
  const [isContinuing, setIsContinuing] = useState(false);
  const continuing = useRef(false);

  useEffect(() => {
    void import('../../pages/main/PaymentPlaceholder').catch(() => {});
  }, []);
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  const [depositConsent, setDepositConsent] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [invalidFields, setInvalidFields] = useState<Set<string>>(new Set());

  const clearInvalidField = (field: string) => {
    setInvalidFields(prev => {
      if (!prev.has(field)) return prev;
      const next = new Set(prev);
      next.delete(field);
      return next;
    });
    if (errorMessage) setErrorMessage('');
  };
  const [dlUrl, setDlUrl] = useState<string>(() => {
    try {
      const fromDoc = localStorage.getItem('ab_user_dl_doc');
      if (fromDoc) return fromDoc;
      const idRaw = localStorage.getItem('ab_dealer_identity');
      if (idRaw) {
        const idData = JSON.parse(idRaw);
        return idData.dlFrontUrl || '';
      }
      return '';
    } catch { return ''; }
  });
  const [dlBackUrl, setDlBackUrl] = useState<string>(() => {
    try {
      const fromDoc = localStorage.getItem('ab_user_dl_back_doc');
      if (fromDoc) return fromDoc;
      const idRaw = localStorage.getItem('ab_dealer_identity');
      if (idRaw) {
        const idData = JSON.parse(idRaw);
        return idData.dlBackUrl || '';
      }
      return '';
    } catch { return ''; }
  });
  const [aadhaarUrl, setAadhaarUrl] = useState<string>(() => {
    try {
      const fromDoc = localStorage.getItem('ab_user_aadhaar_doc');
      if (fromDoc) return fromDoc;
      const idRaw = localStorage.getItem('ab_dealer_identity');
      if (idRaw) {
        const idData = JSON.parse(idRaw);
        return idData.aadhaarFrontUrl || '';
      }
      return '';
    } catch { return ''; }
  });

  const depositAmount = car.depositAmount || 0;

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

  const { radiusKm, fee } = deliveryTerms(car.vehicleType);
  const eligibility = checkDealerEligibility(car.dealerCoordinates, radiusKm);
  const effectivePickup = sameAsDelivery ? deliveryLocation : (pickupLocation || deliveryLocation);

  useEffect(() => {
    const savedProfile = localStorage.getItem('ab_user_profile');
    if (savedProfile) {
      try {
        const profile = JSON.parse(savedProfile);
        if (profile.name) setName(profile.name);
        if (profile.phone) setPhone(profile.phone);
        if (profile.docsUploaded) {
          const identityObj = JSON.parse(localStorage.getItem('ab_dealer_identity') || '{}');
          const storedDl = localStorage.getItem('ab_user_dl_doc') || identityObj.dlFrontUrl;
          const storedDlBack = localStorage.getItem('ab_user_dl_back_doc') || identityObj.dlBackUrl;
          const storedAadhaar = localStorage.getItem('ab_user_aadhaar_doc') || identityObj.aadhaarFrontUrl;
          if (storedDl && !dlUrl) setDlUrl(storedDl);
          if (storedDlBack && !dlBackUrl) setDlBackUrl(storedDlBack);
          if (storedAadhaar && !aadhaarUrl) setAadhaarUrl(storedAadhaar);
          if (storedDl) {
            setDlFile(new File([''], storedDl.includes('pdf') ? 'Saved_Driving_Licence_Front.pdf' : 'Saved_Driving_Licence_Front.jpg', { type: storedDl.includes('pdf') ? 'application/pdf' : 'image/jpeg' }));
          }
          if (storedDlBack) {
            setDlBackFile(new File([''], storedDlBack.includes('pdf') ? 'Saved_Driving_Licence_Back.pdf' : 'Saved_Driving_Licence_Back.jpg', { type: storedDlBack.includes('pdf') ? 'application/pdf' : 'image/jpeg' }));
          }
          if (storedAadhaar) {
            setAadhaarFile(new File([''], storedAadhaar.includes('pdf') ? 'Saved_Aadhaar_Card.pdf' : 'Saved_Aadhaar_Card.jpg', { type: storedAadhaar.includes('pdf') ? 'application/pdf' : 'image/jpeg' }));
          }
        }
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  // Shared document verification & upload handler (Driving Licence front/back & Aadhaar)
  const runDocumentUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    config: {
      seqKey: string;
      docType: 'DRIVING_LICENCE' | 'DRIVING_LICENCE_BACK' | 'AADHAAR';
      storageKey: string;
      invalidField: string;
      setVerifying: (v: boolean) => void;
      setErr: (v: string) => void;
      setUrl: (v: string) => void;
      setFile: (f: File | null) => void;
    }
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      config.setErr('File size exceeds 25MB limit.');
      return;
    }

    const seq = (docUploadSeqRef.current[config.seqKey] || 0) + 1;
    docUploadSeqRef.current[config.seqKey] = seq;
    config.setErr('');
    config.setVerifying(true);
    clearInvalidField(config.invalidField);

    const safetyTimer = setTimeout(() => {
      if (docUploadSeqRef.current[config.seqKey] === seq) {
        config.setVerifying(false);
      }
    }, 25000);

    try {
      const verification = await verifyDocumentDetailed(file, config.docType);
      if (docUploadSeqRef.current[config.seqKey] !== seq) return;
      if (!verification.valid) {
        config.setErr(verification.message);
        config.setUrl('');
        config.setFile(null);
        return;
      }
      const publicUrl = await uploadPrivateDocument(file);
      if (docUploadSeqRef.current[config.seqKey] !== seq) return;
      config.setUrl(publicUrl);
      config.setFile(file);
      try { localStorage.setItem(config.storageKey, publicUrl); } catch {}
    } catch {
      if (docUploadSeqRef.current[config.seqKey] !== seq) return;
      config.setErr('Could not upload document. Please try again.');
      config.setUrl('');
      config.setFile(null);
    } finally {
      clearTimeout(safetyTimer);
      if (docUploadSeqRef.current[config.seqKey] === seq) {
        config.setVerifying(false);
      }
    }
  };

  const handleDlSideChange = (side: 'front' | 'back', e: React.ChangeEvent<HTMLInputElement>) =>
    runDocumentUpload(e, side === 'front'
      ? {
          seqKey: 'dl_front',
          docType: 'DRIVING_LICENCE',
          storageKey: 'ab_user_dl_doc',
          invalidField: 'dlFile',
          setVerifying: setIsDlVerifying,
          setErr: setDlError,
          setUrl: setDlUrl,
          setFile: setDlFile,
        }
      : {
          seqKey: 'dl_back',
          docType: 'DRIVING_LICENCE_BACK',
          storageKey: 'ab_user_dl_back_doc',
          invalidField: 'dlBackFile',
          setVerifying: setIsDlBackVerifying,
          setErr: setDlBackError,
          setUrl: setDlBackUrl,
          setFile: setDlBackFile,
        });

  const handleAadhaarChange = (e: React.ChangeEvent<HTMLInputElement>) =>
    runDocumentUpload(e, {
      seqKey: 'aadhaar_front',
      docType: 'AADHAAR',
      storageKey: 'ab_user_aadhaar_doc',
      invalidField: 'aadhaarFile',
      setVerifying: setIsAadhaarVerifying,
      setErr: setAadhaarError,
      setUrl: setAadhaarUrl,
      setFile: setAadhaarFile,
    });

  // Dealer shop timings resolution
  const dealerTimingFrom = car.dealerTimingFrom || (() => {
    try {
      const dp = localStorage.getItem('ab_dealer_profile');
      if (dp) {
        const parsed = JSON.parse(dp);
        if (parsed.timingFrom) return parsed.timingFrom;
      }
    } catch {}
    return '9:00 AM';
  })();

  const dealerTimingTo = car.dealerTimingTo || (() => {
    try {
      const dp = localStorage.getItem('ab_dealer_profile');
      if (dp) {
        const parsed = JSON.parse(dp);
        if (parsed.timingTo) return parsed.timingTo;
      }
    } catch {}
    return '9:00 PM';
  })();

  const dealerShopTimings = car.dealerShopTimings || `${dealerTimingFrom} – ${dealerTimingTo}`;
  const availableSlots = getDealerTimeSlots(dealerTimingFrom, dealerTimingTo);

  const [pickupTime, setPickupTime] = useState<string>(() => {
    if (startTime && availableSlots.includes(startTime)) return startTime;
    return availableSlots[0] || '9:00 AM';
  });

  const [returnTime, setReturnTime] = useState<string>(() => {
    if (endTime && availableSlots.includes(endTime)) return endTime;
    return availableSlots[availableSlots.length - 1] || '9:00 PM';
  });

  // Duration and transparent price calculation — handles hourly vs daily limits
  const isBike = car.vehicleType === 'bike';

  const pricingResult = calculatePricingDuration(
    startDate,
    endDate || startDate,
    pickupTime,
    returnTime,
    car.vehicleType || 'car'
  );

  const isSelfPickupOnly = !canDeliverRental(car, { startDate, endDate: endDate || startDate, startTime: pickupTime, endTime: returnTime }, pricingResult.isHourly);
  const durationDays = pricingResult.durationDays;
  const isHourlyActive = pricingResult.isHourly;
  const hoursCount = pricingResult.hours;

  const hasDiscount = !isHourlyActive && car.discountedPrice && car.discountedPrice > 0 && car.discountedPrice < car.pricePerDay;
  const effectiveDailyPrice = hasDiscount ? car.discountedPrice! : car.pricePerDay;

  const rentalPrice = isHourlyActive
    ? getVehicleHourlyPrice(car, hoursCount)
    : durationDays * effectiveDailyPrice;

  // Doorstep delivery and return pickup available for both cars and bikes (unless dealer marked as self-pickup only)
  const isDeliveryActive = !isSelfPickupOnly && isDeliverySelected && eligibility.eligible;
  const deliveryFee = isDeliveryActive ? fee : 0;
  const estimatedTotal = rentalPrice + deliveryFee;

  const selectedDates = { startDate, endDate: endDate || startDate, startTime: pickupTime, endTime: returnTime };
  const unavailable = unavailableForRental(car, selectedDates);
  const bookingConflict = car.bookedDates?.some(dates => rentalDatesOverlap(selectedDates, dates)) ?? false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (continuing.current) return;
    const missing = new Set<string>();
    if (!name || !name.trim()) missing.add('name');
    const bookingPhone = normalizeIndianPhoneNumber(phone);
    if (!bookingPhone) missing.add('phone');
    if (!dlFile) missing.add('dlFile');
    if (!dlBackFile) missing.add('dlBackFile');
    if (!aadhaarFile) missing.add('aadhaarFile');
    if (!depositConsent) missing.add('depositConsent');

    if (missing.size > 0) {
      const stillNeeded = [
        missing.has('name') && 'your name',
        missing.has('phone') && 'phone number',
        (missing.has('dlFile') || missing.has('dlBackFile')) && 'driving licence',
        missing.has('aadhaarFile') && 'Aadhaar card',
        missing.has('depositConsent') && 'your OK on the terms',
      ].filter(Boolean);
      setInvalidFields(missing);
      setErrorMessage(missing.has('phone') && phone.trim()
        ? 'Enter a valid 10-digit Indian phone number.'
        : `Still needed: ${stillNeeded.join(', ')}.`);
      const form = e.currentTarget;
      requestAnimationFrame(() => form.querySelector('.border-red-500\\/80')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      return;
    }

    if (unavailable) {
      setErrorMessage('This vehicle is unavailable during the selected dates.');
      return;
    }
    if (bookingConflict) {
      setErrorMessage('This vehicle is booked during the selected time. Choose another time or date.');
      return;
    }

    const needsDeliveryCheck = !isSelfPickupOnly && isDeliverySelected;
    if (needsDeliveryCheck && (!deliveryLocation || !effectivePickup)) {
      setErrorMessage('Select delivery and pickup locations on the map.');
      return;
    }

    continuing.current = true;
    setIsContinuing(true);
    setErrorMessage('');
    try {
      if (needsDeliveryCheck && deliveryLocation && effectivePickup) {
        const validation = await validateDeliveryEligibility(
          deliveryLocation.lat,
          deliveryLocation.lng,
          effectivePickup.lat,
          effectivePickup.lng,
          car.dealerId,
          car.dealerCoordinates?.lat,
          car.dealerCoordinates?.lng, car.vehicleType, selectedDates, isHourlyActive
        );
        if (!validation.eligible) {
          setIsDeliverySelected(false);
          setErrorMessage(`${validation.message || `Location exceeds ${radiusKm} km limit`}. Delivery & Pickup has been removed.`);
          return;
        }
      }

      await import('../../pages/main/PaymentPlaceholder');
      // Save profile to local storage for future auto-fill and profile display
      const trimmedName = name.trim();
      const existingRaw = localStorage.getItem('ab_user_profile');
      try {
        const existingObj = existingRaw ? JSON.parse(existingRaw) : {};
        localStorage.setItem('ab_user_profile', JSON.stringify({
          ...existingObj,
          name: trimmedName,
          phone: bookingPhone,
          docsUploaded: true
        }));
      } catch {}

      // Also update cached user object if present
      try {
        const uRaw = localStorage.getItem('user');
        if (uRaw) {
          const u = JSON.parse(uRaw);
          localStorage.setItem('user', JSON.stringify({ ...u, name: trimmedName }));
        }
      } catch {}

      // Persist to backend so it's tied to this customer account across logins
      const authToken = localStorage.getItem('token');
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
      if (authToken && (trimmedName || bookingPhone)) {
        axios.put(`${apiBase}/auth/me`, { name: trimmedName, phone: bookingPhone }, {
          headers: { Authorization: `Bearer ${authToken}` }
        }).catch((e: any) => console.warn('Sync profile to backend notice:', e?.message || e));
      }

      // Move to payment placeholder with full transparent breakdown
      const thumbnail = car.photos?.[0];
      navigate('/payment', {
        state: {
          car: { ...car, photos: thumbnail && !thumbnail.startsWith('data:') ? [thumbnail] : [] },
          startDate,
          endDate: endDate || startDate,
          startTime: pickupTime,
          endTime: returnTime,
          durationDays,
          isHourly: isHourlyActive,
          hoursCount: isHourlyActive ? hoursCount : undefined,
          rentalPrice,
          hasDelivery: isDeliveryActive,
          deliveryFee,
          deliveryLocation: isDeliveryActive ? deliveryLocation : null,
          pickupLocation: isDeliveryActive ? effectivePickup : null,
          sameAsDelivery,
          deliveryDistanceKm: isDeliveryActive ? eligibility.deliveryDistanceKm : null,
          pickupDistanceKm: isDeliveryActive ? eligibility.pickupDistanceKm : null,
          estimatedTotal,
          depositAmount,
          depositConsent: true,
          renterName: name,
          renterPhone: bookingPhone,
          dlDocUrl: dlUrl || localStorage.getItem('ab_user_dl_doc') || '',
          dlBackDocUrl: dlBackUrl || localStorage.getItem('ab_user_dl_back_doc') || '',
          aadhaarDocUrl: aadhaarUrl || localStorage.getItem('ab_user_aadhaar_doc') || ''
        }
      });
    } catch {
      setErrorMessage('Could not open the booking review. Please try again.');
    } finally {
      continuing.current = false;
      setIsContinuing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/85 p-0 sm:p-4 animate-in fade-in">
      <div 
        className="w-full sm:max-w-lg bg-[#1E1E1E] rounded-t-3xl sm:rounded-2xl flex flex-col max-h-[92dvh] sm:max-h-[88dvh] overflow-hidden animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 border border-gray-700 shadow-2xl"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="px-4 py-3 sm:px-5 flex items-center justify-between border-b border-gray-700 bg-[#2A2A2A]">
          <button onClick={onClose} className="px-3 py-1 text-xs font-semibold bg-gray-800 rounded-full hover:bg-gray-700 text-white transition-colors cursor-pointer">
            Close
          </button>
          <h2 className="text-base font-bold text-white">Booking Details</h2>
          <div className="w-8"></div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          
          {/* Location change notification banner */}
          {locationAlert && (
            <div className="p-3 bg-white/10 border border-white/20 rounded-xl text-xs text-gray-200 flex justify-between items-center animate-in fade-in">
              <span>{locationAlert}</span>
              <button 
                type="button" 
                onClick={dismissLocationAlert} 
                className="text-white font-bold ml-2 hover:text-gray-300"
              >
                ✕
              </button>
            </div>
          )}

          {/* Delivery & Pickup Section: Available for both cars and bikes if dealer opted for delivery & pickup */}
          {isBike && offersDelivery(car) && isSelfPickupOnly && <p className="text-xs text-gray-400">Bike delivery is available for rentals of at least 24 hours.</p>}
          {isSelfPickupOnly ? null : (
            <div className="bg-[#242424] p-4 rounded-2xl border border-gray-700/80 shadow-md">
              <DeliveryMap
                radiusKm={radiusKm}
                dealerCoords={car.dealerCoordinates}
                dealerName={car.dealerName}
                showStatusDots={false}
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
                          Add Delivery & Pickup — ₹{fee}
                        </span>
                        <span className="text-xs text-gray-400 block mt-0.5 leading-snug">
                          ₹{fee} covers combined doorstep delivery and return pickup service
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
                    <span className="font-bold text-white block mb-0.5">
                      Beyond {radiusKm} km delivery range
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
                      onClick={() => openMapModal(car.dealerCoordinates, 'delivery', car.dealerName, radiusKm)}
                      className="text-xs font-bold text-white bg-[#2B5CE0] hover:bg-blue-600 px-3 py-1.5 rounded-lg transition-colors shrink-0"
                    >
                      Choose on map
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Shop Timings & Rental Time Selection */}
          <div className="bg-[#242424] p-4 rounded-2xl border border-gray-700/80 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-gray-200 uppercase tracking-wider block">
                  Select Rental Timings
                </span>
                <span className="text-[11px] text-gray-400 block mt-0.5">
                  Dealer shop hours: <strong className="text-blue-400 font-semibold">{dealerShopTimings}</strong>
                </span>
              </div>
            </div>

            <BookedDates car={car} blocked={bookingConflict} />
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {/* Pickup Time */}
              <div className="bg-[#1A1A1A] p-2.5 px-3 rounded-xl border border-gray-700 hover:border-gray-600 focus-within:border-[#2B5CE0] transition-all">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                  Pickup Time
                </span>
                <div className="relative flex items-center">
                  <select
                    value={pickupTime}
                    onChange={(e) => {
                      const newPickup = e.target.value;
                      setPickupTime(newPickup);
                      if ((!endDate || endDate === startDate) && parseTimeToMinutes(returnTime) <= parseTimeToMinutes(newPickup)) {
                        const laterSlots = availableSlots.filter(s => parseTimeToMinutes(s) > parseTimeToMinutes(newPickup));
                        if (laterSlots.length > 0) {
                          setReturnTime(laterSlots[laterSlots.length - 1]);
                        }
                      }
                    }}
                    className="w-full bg-transparent text-sm font-bold text-white focus:outline-none cursor-pointer appearance-none pr-5 py-0.5"
                  >
                    {availableSlots.map((t) => (
                      <option key={t} value={t} className="bg-[#1E1E1E] text-white">
                        {t}
                      </option>
                    ))}
                  </select>
                  <div className="absolute right-0 pointer-events-none text-gray-400 text-xs">
                    ▾
                  </div>
                </div>
              </div>

              {/* Return Time */}
              <div className="bg-[#1A1A1A] p-2.5 px-3 rounded-xl border border-gray-700 hover:border-gray-600 focus-within:border-[#2B5CE0] transition-all">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                  Return Time
                </span>
                <div className="relative flex items-center">
                  <select
                    value={returnTime}
                    onChange={(e) => setReturnTime(e.target.value)}
                    className="w-full bg-transparent text-sm font-bold text-white focus:outline-none cursor-pointer appearance-none pr-5 py-0.5"
                  >
                    {availableSlots.map((t) => (
                      <option key={t} value={t} className="bg-[#1E1E1E] text-white">
                        {t}
                      </option>
                    ))}
                  </select>
                  <div className="absolute right-0 pointer-events-none text-gray-400 text-xs">
                    ▾
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-gray-400 pt-1 border-t border-gray-800">
              <span>
                {pricingResult.isHourly
                  ? `${pricingResult.hours} hr${pricingResult.hours > 1 ? 's' : ''} rental (Hourly rate applies)`
                  : `${pricingResult.durationDays} day${pricingResult.durationDays > 1 ? 's' : ''} rental`}
              </span>
              <span className="text-gray-300 font-medium">
                {formatDateDDMMYYYY(startDate)} {pickupTime} → {formatDateDDMMYYYY(endDate || startDate)} {returnTime}
              </span>
            </div>
          </div>

          {/* Booking Summary */}
          <div className="bg-[#2A2A2A] p-3.5 sm:p-4 rounded-xl border border-gray-700 space-y-2">
            <div>
              <h3 className="font-bold text-base text-white">{car.manufacturer} {car.model}</h3>
              <p className="text-xs text-gray-400">from {car.dealerName}</p>
            </div>
            
            <div className="pt-1 space-y-1.5 text-xs sm:text-sm">
              <div className="flex justify-between items-center text-gray-300">
                <span className="text-gray-400">Schedule:</span>
                <span className="text-white font-medium">{formatDateDDMMYYYY(startDate)} ({pickupTime}) — {formatDateDDMMYYYY(endDate || startDate)} ({returnTime})</span>
              </div>
              <div className="flex justify-between items-center text-gray-300">
                <span className="text-gray-400">Duration:</span>
                <span className="text-white font-medium">
                  {isHourlyActive ? `${hoursCount} hrs` : `${durationDays} ${durationDays === 1 ? 'day' : 'days'}`}
                </span>
              </div>
              <div className="flex justify-between items-center text-gray-300">
                <span className="text-gray-400">
                  {isBike ? 'Bike rental' : 'Car rental'}{' '}
                  {isHourlyActive 
                    ? `(${hoursCount} hrs)` 
                    : hasDiscount 
                    ? `(${durationDays}d × ₹${effectiveDailyPrice})` 
                    : `(${durationDays}d × ₹${car.pricePerDay})`}:
                </span>
                <span className="text-white font-medium">₹{rentalPrice.toLocaleString()}</span>
              </div>
              {pricingResult.exceededLimit && (
                <div className="text-[11px] text-gray-400 pl-2 border-l border-gray-600">
                  Duration exceeds {pricingResult.maxHourlyHours}h hourly limit — standard day fee applied.
                </div>
              )}
              {!isSelfPickupOnly && (
                <div className="flex justify-between items-center text-gray-300">
                  <span className="text-gray-400">Delivery & Pickup:</span>
                  <span className={`font-medium ${isDeliveryActive ? 'text-blue-400' : 'text-gray-400'}`}>
                    {isDeliveryActive ? `₹${fee} (Doorstep & Return)` : 'Self-Pickup (Free)'}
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
              <span className="font-semibold text-sm text-gray-200">Total Rental</span>
              <span className="font-bold text-white text-lg sm:text-xl">₹{estimatedTotal.toLocaleString()}</span>
            </div>

            {depositAmount > 0 && (
              <div className="flex justify-between items-center border-t border-gray-700/70 pt-2 text-xs bg-[#222222] p-2.5 rounded-lg mt-2">
                <div>
                  <span className="font-semibold text-white block">Refundable Security Deposit</span>
                  <span className="text-[11px] text-gray-400">100% refundable upon vehicle return • Separate from total</span>
                </div>
                <span className="font-bold text-white font-mono text-sm">₹{depositAmount.toLocaleString()}</span>
              </div>
            )}
          </div>

          <form id="booking-form" onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">Full Name</label>
              <input 
                type="text"
                value={name}
                onChange={e => {
                  setName(e.target.value);
                  if (e.target.value.trim()) clearInvalidField('name');
                }}
                className={`w-full px-3.5 py-2.5 bg-[#2A2A2A] rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-[#2B5CE0] text-sm font-medium transition-colors ${
                  invalidFields.has('name')
                    ? 'border border-red-500/80 ring-1 ring-red-500/30'
                    : 'border border-gray-700'
                }`}
              />
            </div>
            
            <div>
              <label htmlFor="booking-phone" className="block text-xs font-semibold text-gray-300 mb-1">Phone Number</label>
              <PhoneInput
                id="booking-phone"
                value={phone}
                hasError={invalidFields.has('phone')}
                onChange={(val) => {
                  setPhone(val);
                  if (val.trim()) clearInvalidField('phone');
                }}
              />
            </div>

            <div className="bg-[#2A2A2A] p-2.5 sm:p-3 rounded-xl border border-gray-700 text-xs text-gray-300 font-normal leading-relaxed">
              Original physical document required for identity verification. Do not upload screenshots or soft copies.
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-gray-200 flex items-center gap-1.5">
                  Driving Licence (Original) — Front &amp; Back
                  {dlFile && dlBackFile && (
                    <span className="w-4 h-4 rounded bg-white flex items-center justify-center shrink-0">
                      <svg className="w-2.5 h-2.5 text-[#2B5CE0]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={4}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    </span>
                  )}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {(['front', 'back'] as const).map((side) => {
                  const isFront = side === 'front';
                  const file = isFront ? dlFile : dlBackFile;
                  const verifying = isFront ? isDlVerifying : isDlBackVerifying;
                  const err = isFront ? dlError : dlBackError;
                  const fieldKey = isFront ? 'dlFile' : 'dlBackFile';
                  const resetSide = () => {
                    if (isFront) {
                      setDlFile(null);
                      setDlUrl('');
                    } else {
                      setDlBackFile(null);
                      setDlBackUrl('');
                    }
                  };

                  return (
                    <div key={side} className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-medium text-gray-300">
                          {isFront ? 'Front Side *' : 'Back Side *'}
                        </span>
                        {file && (
                          <button type="button" onClick={resetSide} className="text-[11px] font-semibold text-[#2B5CE0] hover:text-blue-400 underline">
                            Change
                          </button>
                        )}
                      </div>
                      {file ? (
                        <div className="border border-gray-700 bg-[#2A2A2A] rounded-xl p-3 flex flex-col items-center justify-center text-center min-h-[78px]">
                          <span className="w-5 h-5 rounded bg-white flex items-center justify-center mb-1">
                            <svg className="w-3 h-3 text-[#2B5CE0]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={4}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </svg>
                          </span>
                          <span className="text-[11px] font-semibold text-white truncate max-w-full">
                            {isFront ? 'DL Front Verified' : 'DL Back Verified'}
                          </span>
                        </div>
                      ) : (
                        <div className={`border border-dashed ${
                          invalidFields.has(fieldKey)
                            ? 'border-red-500/80 ring-1 ring-red-500/30 bg-[#252525]'
                            : err ? 'border-gray-600 bg-[#252525]' : 'border-gray-700 bg-[#2A2A2A] hover:border-gray-600'
                        } rounded-xl p-3 flex flex-col items-center justify-center text-center relative overflow-hidden min-h-[78px] transition-colors`}>
                          <input
                            type="file"
                            aria-label={isFront ? 'Upload Driving Licence Front Side' : 'Upload Driving Licence Back Side'}
                            accept="image/png, image/jpeg, image/webp, application/pdf"
                            onChange={(e) => handleDlSideChange(side, e)}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                          {verifying ? (
                            <>
                              <Loader2 size={20} className="text-[#2B5CE0] animate-spin mb-1" />
                              <span className="text-[11px] font-semibold text-white">Verifying...</span>
                            </>
                          ) : err ? (
                            <div className="text-center">
                              <p className="text-[11px] font-medium text-white leading-tight">{err}</p>
                              <span className="text-[10px] text-gray-400">Tap to retry</span>
                            </div>
                          ) : (
                            <>
                              <span className="text-[11px] font-semibold text-white bg-gray-800 border border-gray-700 px-2.5 py-1 rounded-lg mb-1 shadow-sm">
                                Browse
                              </span>
                              <span className="text-[10px] text-gray-400">
                                {isFront ? 'DL Front' : 'DL Back'}
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-gray-200 flex items-center gap-1.5">
                  Aadhaar Card (Original)
                  {aadhaarFile && (
                    <span className="w-4 h-4 rounded bg-white flex items-center justify-center shrink-0">
                      <svg className="w-2.5 h-2.5 text-[#2B5CE0]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={4}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    </span>
                  )}
                </label>
                {aadhaarFile && (
                  <button type="button" onClick={() => setAadhaarFile(null)} className="text-xs font-semibold text-[#2B5CE0] hover:text-blue-400 underline">
                    Change
                  </button>
                )}
              </div>
              
              {!aadhaarFile && (
                <div className={`border border-dashed ${
                  invalidFields.has('aadhaarFile')
                    ? 'border-red-500/80 ring-1 ring-red-500/30 bg-[#252525]'
                    : aadhaarError ? 'border-gray-600 bg-[#252525]' : 'border-gray-700 bg-[#2A2A2A] hover:border-gray-600'
                } rounded-xl p-3.5 sm:p-4 flex flex-col items-center justify-center text-center relative overflow-hidden transition-colors`}>
                  <input 
                    type="file" 
                    accept="image/png, image/jpeg, image/webp, application/pdf"
                    onChange={(e) => {
                      handleAadhaarChange(e);
                      clearInvalidField('aadhaarFile');
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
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

            {/* Mandatory Accept Terms Checkbox */}
            <div className={`p-3.5 sm:p-4 rounded-xl transition-colors select-none ${
              invalidFields.has('depositConsent')
                ? 'border border-red-500/80 ring-1 ring-red-500/30 bg-[#242424]'
                : 'border border-gray-700 bg-[#242424]'
            }`}>
              <label 
                htmlFor="deposit-consent-checkbox"
                className="flex items-start gap-3 cursor-pointer"
              >
                <div 
                  className={`w-5 h-5 rounded bg-white flex items-center justify-center shrink-0 mt-0.5 transition-all cursor-pointer ${depositConsent ? 'border-2 border-[#2B5CE0]' : 'border border-gray-300'}`}
                  onClick={(e) => {
                    e.preventDefault();
                    setDepositConsent(!depositConsent);
                    if (!depositConsent) clearInvalidField('depositConsent');
                  }}
                >
                  {depositConsent && (
                    <svg className="w-3.5 h-3.5 text-[#2B5CE0]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </div>
                <input
                  id="deposit-consent-checkbox"
                  type="checkbox"
                  checked={depositConsent}
                  onChange={(e) => {
                    setDepositConsent(e.target.checked);
                    if (e.target.checked) clearInvalidField('depositConsent');
                  }}
                  className="sr-only"
                />
                <div className="text-xs text-gray-300 leading-relaxed font-sans">
                  <span className="font-bold text-white block mb-0.5">
                    Accept Terms
                  </span>
                  I consent and agree to pay total amount and the refundable security deposit of <span className="font-bold text-white font-mono">₹{depositAmount.toLocaleString()}</span>.
                </div>
              </label>
            </div>
          </form>
        </div>
        
        <div className="p-3 sm:p-4 border-t border-gray-700 bg-[#2A2A2A]">
          {errorMessage && <p role="alert" className="mb-2.5 px-1 text-xs leading-relaxed text-red-300">{errorMessage}</p>}
          <button 
            type="submit"
            form="booking-form"
            disabled={unavailable || bookingConflict || isContinuing || isDlVerifying || isDlBackVerifying || isAadhaarVerifying}
            className="w-full bg-[#2B5CE0] hover:bg-blue-600 disabled:opacity-50 text-white font-semibold py-3 sm:py-3.5 px-6 rounded-xl transition-colors text-base cursor-pointer disabled:cursor-not-allowed font-sans"
          >
            {unavailable ? 'Selected dates are unavailable' : bookingConflict ? 'Selected time is booked' : isContinuing ? 'Opening booking review…' : 'Continue to Payment'}
          </button>
        </div>
      </div>
    </div>
  );
}
