import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MessageSquare, Phone } from 'lucide-react';
import AfterBrakesWordmark from '../../components/common/AfterBrakesWordmark';
import StarScore from '../../components/common/StarScore';
import RcPlateBadge from '../../components/common/RcPlateBadge';
import PhoneInput from '../../components/common/PhoneInput';
import PoolingRouteMap, { resolveDefaultLivePickup, type MapPinPoint } from '../../components/pooling/PoolingRouteMap';
import PassengerCollegeFields from '../../components/pooling/PassengerCollegeFields';
import { findAreas } from '../../services/areaSearch';
import {
  bookPoolingRideOptimistic,
  getPoolingRideById,
  getSavedAccountPhone,
  getSavedStudentCollegeDetails,
  getSavedUniversityEmail,
  isValidUniversityEmail,
  readCachedCustomerPoolingBookings,
  saveStudentCollegeDetailsLocally,
  setExploreMode,
  syncSavedAccountPhone,
  syncSavedUniversityEmail,
  type PoolingRide,
} from '../../services/poolingService';
import { normalizeIndianPhoneNumber } from '../../utils/countryPhoneUtils';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import { SeoHead } from '../../utils/seo';
import {
  DEFAULT_MILEAGE_KMPL,
  calculateFuelShareInr,
  calculateRoadAdjustedHaversineKm,
  resolveIndianCityFuelInstant,
} from '../../utils/fuelPricing';

function formatShortDate(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export default function SharedPoolingRide() {
  const { rideId } = useParams<{ rideId: string }>();
  const navigate = useNavigate();

  const [ride, setRide] = useState<PoolingRide | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [seatCount, setSeatCount] = useState(1);
  const [showBookModal, setShowBookModal] = useState(false);
  const [bookingSeatPhone, setBookingSeatPhone] = useState(() => getSavedAccountPhone());
  const [needsBookingPhone, setNeedsBookingPhone] = useState(() => !getSavedAccountPhone());
  const [bookingSeatUniversityEmail, setBookingSeatUniversityEmail] = useState(() => getSavedUniversityEmail());
  const [needsBookingUniversityEmail, setNeedsBookingUniversityEmail] = useState(() => !getSavedUniversityEmail());
  const [bookingSeatCollegeName, setBookingSeatCollegeName] = useState(() => getSavedStudentCollegeDetails().collegeName);
  const [needsBookingCollegeName, setNeedsBookingCollegeName] = useState(() => !getSavedStudentCollegeDetails().collegeName);
  const [bookingSeatCollegeIdFront, setBookingSeatCollegeIdFront] = useState(() => getSavedStudentCollegeDetails().collegeIdFrontUrl);
  const [needsBookingCollegeIdFront, setNeedsBookingCollegeIdFront] = useState(() => !getSavedStudentCollegeDetails().collegeIdFrontUrl);
  const [bookingSeatCollegeIdBack, setBookingSeatCollegeIdBack] = useState(() => getSavedStudentCollegeDetails().collegeIdBackUrl);
  const [needsBookingCollegeIdBack, setNeedsBookingCollegeIdBack] = useState(() => !getSavedStudentCollegeDetails().collegeIdBackUrl);
  const [isUploadingPassengerId, setIsUploadingPassengerId] = useState(false);

  const openBookModal = () => {
    const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
    void fetch(`${apiBase}/health`).catch(() => {});
    void import('../main/Bookings').catch(() => {});
    const savedPhone = getSavedAccountPhone();
    const savedUniEmail = getSavedUniversityEmail();
    const savedStudent = getSavedStudentCollegeDetails();
    setBookingSeatPhone(savedPhone);
    setNeedsBookingPhone(!savedPhone);
    setBookingSeatUniversityEmail(savedUniEmail);
    setNeedsBookingUniversityEmail(!savedUniEmail);
    setBookingSeatCollegeName(savedStudent.collegeName);
    setNeedsBookingCollegeName(!savedStudent.collegeName);
    setBookingSeatCollegeIdFront(savedStudent.collegeIdFrontUrl);
    setNeedsBookingCollegeIdFront(!savedStudent.collegeIdFrontUrl);
    setBookingSeatCollegeIdBack(savedStudent.collegeIdBackUrl);
    setNeedsBookingCollegeIdBack(!savedStudent.collegeIdBackUrl);
    setIsUploadingPassengerId(false);
    const missingAny =
      !savedPhone ||
      !savedUniEmail ||
      !savedStudent.collegeName ||
      !savedStudent.collegeIdFrontUrl ||
      !savedStudent.collegeIdBackUrl;
    if (missingAny && localStorage.getItem('token')) {
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
      fetch(`${apiBase}/auth/me`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      })
        .then(r => (r.ok ? r.json() : null))
        .then(d => {
          const remotePhone = normalizeIndianPhoneNumber(d?.phone || '');
          if (remotePhone) {
            setBookingSeatPhone(remotePhone);
            setNeedsBookingPhone(false);
            void syncSavedAccountPhone(remotePhone, d?.name);
          }
          const remoteUniEmail = String(d?.universityEmail || '').trim().toLowerCase();
          if (isValidUniversityEmail(remoteUniEmail)) {
            setBookingSeatUniversityEmail(remoteUniEmail);
            setNeedsBookingUniversityEmail(false);
            void syncSavedUniversityEmail(remoteUniEmail, d?.name);
          }
          const remoteCollege = String(d?.collegeName || '').trim();
          const remoteFront = String(d?.collegeIdFrontUrl || '').trim();
          const remoteBack = String(d?.collegeIdBackUrl || '').trim();
          if (remoteCollege) {
            setBookingSeatCollegeName(remoteCollege);
            setNeedsBookingCollegeName(false);
          }
          if (remoteFront) {
            setBookingSeatCollegeIdFront(remoteFront);
            setNeedsBookingCollegeIdFront(false);
          }
          if (remoteBack) {
            setBookingSeatCollegeIdBack(remoteBack);
            setNeedsBookingCollegeIdBack(false);
          }
          if (remoteCollege || remoteFront || remoteBack) {
            saveStudentCollegeDetailsLocally({
              ...(remoteCollege ? { collegeName: remoteCollege } : {}),
              ...(remoteFront ? { collegeIdFrontUrl: remoteFront } : {}),
              ...(remoteBack ? { collegeIdBackUrl: remoteBack } : {}),
            });
          }
        })
        .catch(() => {});
    }
    setSeatCount(1);
    setBookingError('');
    setShowBookModal(true);
  };
  const [bookingError, setBookingError] = useState('');
  const [routeFromPin, setRouteFromPin] = useState<MapPinPoint | null>(null);
  const [routeToPin, setRouteToPin] = useState<MapPinPoint | null>(null);
  const [passengerPickup, setPassengerPickup] = useState<MapPinPoint | null>(null);
  const hasTouchedPickupRef = useRef(false);
  const [passengerDrop, setPassengerDrop] = useState<MapPinPoint | null>(null);
  const [passengerPinTarget, setPassengerPinTarget] = useState<'pickup' | 'drop'>('pickup');

  useEffect(() => {
    hasTouchedPickupRef.current = false;
    setPassengerPickup(null);
    if (!rideId) {
      setError('Invalid ride link.');
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    getPoolingRideById(rideId)
      .then((found) => {
        if (!active) return;
        if (!found || found.status !== 'ACTIVE') {
          setError('This pooling ride is no longer available.');
        } else {
          setRide(found);
          const initFrom = Number.isFinite(found.fromLat) && Number.isFinite(found.fromLng)
            ? { lat: found.fromLat!, lng: found.fromLng!, address: found.from }
            : null;
          const initTo = Number.isFinite(found.toLat) && Number.isFinite(found.toLng)
            ? { lat: found.toLat!, lng: found.toLng!, address: found.to }
            : null;
          setRouteFromPin(initFrom);
          setRouteToPin(initTo);
          if (!initFrom || !initTo) {
            void (async () => {
              const [fRes, tRes] = await Promise.all([
                !initFrom ? findAreas(found.from).catch(() => []) : Promise.resolve([]),
                !initTo ? findAreas(found.to).catch(() => []) : Promise.resolve([]),
              ]);
              if (active && !initFrom && fRes[0]) {
                setRouteFromPin({ lat: fRes[0].lat, lng: fRes[0].lng, address: found.from });
              }
              if (active && !initTo && tRes[0]) {
                setRouteToPin({ lat: tRes[0].lat, lng: tRes[0].lng, address: found.to });
              }
            })();
          }
        }
      })
      .catch(() => {
        if (active) setError('Could not load ride details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [rideId]);

  useEffect(() => {
    if (!routeFromPin || !routeToPin || hasTouchedPickupRef.current) return;
    let cancelled = false;
    void resolveDefaultLivePickup(
      routeFromPin,
      routeToPin,
      (pin) => setPassengerPickup(pin),
      () => cancelled || hasTouchedPickupRef.current,
    );
    return () => {
      cancelled = true;
    };
  }, [routeFromPin?.lat, routeFromPin?.lng, routeToPin?.lat, routeToPin?.lng]);

  const requireAuthOrRun = (action: () => void) => {
    if (!localStorage.getItem('token')) {
      try {
        sessionStorage.setItem('ab_post_auth_redirect', `/pooling/ride/${encodeURIComponent(rideId || '')}`);
      } catch {}
      navigate('/auth');
      return;
    }
    action();
  };

  const handleChat = () => {
    if (!ride) return;
    requireAuthOrRun(() => {
      setExploreMode('pooling');
      navigate(`/chat?rideId=${encodeURIComponent(ride.id)}`);
    });
  };

  const handleConfirmBook = () => {
    if (!ride) return;
    let resolvedPhone = getSavedAccountPhone();
    if (!resolvedPhone) {
      const normalized = normalizeIndianPhoneNumber(bookingSeatPhone);
      if (!normalized) {
        setBookingError('Enter a valid 10-digit Indian mobile number.');
        return;
      }
      resolvedPhone = normalized;
    }
    let resolvedUniEmail = getSavedUniversityEmail();
    if (!resolvedUniEmail) {
      const candidateUniEmail = bookingSeatUniversityEmail.trim().toLowerCase();
      if (!isValidUniversityEmail(candidateUniEmail)) {
        setBookingError('Enter university mail id.');
        return;
      }
      resolvedUniEmail = candidateUniEmail;
    }
    const savedStudent = getSavedStudentCollegeDetails();
    const resolvedCollegeName = (savedStudent.collegeName || bookingSeatCollegeName).trim();
    const resolvedCollegeIdFront = (savedStudent.collegeIdFrontUrl || bookingSeatCollegeIdFront).trim();
    const resolvedCollegeIdBack = (savedStudent.collegeIdBackUrl || bookingSeatCollegeIdBack).trim();
    if (isUploadingPassengerId) {
      setBookingError('Please wait for College ID verification to finish.');
      return;
    }
    if (!resolvedCollegeName) {
      setBookingError('Enter your college or university name.');
      return;
    }
    if (!resolvedCollegeIdFront || !resolvedCollegeIdBack) {
      setBookingError('Upload original front & back photos of your College ID card.');
      return;
    }
    setBookingError('');
    const resolvedPickup = passengerPickup || routeFromPin;
    const resolvedDrop = passengerDrop || routeToPin;
    const activeMileage =
      typeof ride.mileageKmpl === 'number' && ride.mileageKmpl >= 4
        ? ride.mileageKmpl
        : DEFAULT_MILEAGE_KMPL[ride.vehicleType];
    const activeFuelPrice =
      typeof ride.fuelPricePerLitre === 'number' && ride.fuelPricePerLitre > 0
        ? ride.fuelPricePerLitre
        : resolveIndianCityFuelInstant({ fromText: ride.from }).pricePerLitre;
    const liveFarePerSeat =
      resolvedPickup && resolvedDrop
        ? calculateFuelShareInr(
            calculateRoadAdjustedHaversineKm(resolvedPickup.lat, resolvedPickup.lng, resolvedDrop.lat, resolvedDrop.lng),
            activeMileage,
            activeFuelPrice,
            ride.totalSeats
          )
        : ride.pricePerSeat;
    const { updatedRide } = bookPoolingRideOptimistic(ride, seatCount, {
      passengerPhone: resolvedPhone,
      passengerUniversityEmail: resolvedUniEmail,
      passengerCollegeName: resolvedCollegeName,
      passengerCollegeIdFrontUrl: resolvedCollegeIdFront,
      passengerCollegeIdBackUrl: resolvedCollegeIdBack,
      pricePerSeatOverride: liveFarePerSeat,
      ...(resolvedPickup
        ? {
            pickupLocation: resolvedPickup.address || ride.from,
            pickupLat: resolvedPickup.lat,
            pickupLng: resolvedPickup.lng,
          }
        : { pickupLocation: ride.from }),
      ...(resolvedDrop
        ? {
            dropLocation: resolvedDrop.address || ride.to,
            dropLat: resolvedDrop.lat,
            dropLng: resolvedDrop.lng,
          }
        : { dropLocation: ride.to }),
    });
    setNeedsBookingPhone(false);
    setNeedsBookingUniversityEmail(false);
    setNeedsBookingCollegeName(false);
    setNeedsBookingCollegeIdFront(false);
    setNeedsBookingCollegeIdBack(false);
    setRide(updatedRide);
    setShowBookModal(false);
    navigate('/bookings');
  };

  const rideSeoTitle = ride
    ? `${ride.from.split(',')[0]} to ${ride.to.split(',')[0]} Pool | After Brakes`.slice(0, 60)
    : 'Shared Student Pool Ride | After Brakes';

  return (
    <div className="min-h-[100dvh] bg-[#1E1E1E] text-white flex flex-col max-w-md mx-auto w-full font-sans">
      <SeoHead
        title={rideSeoTitle}
        description={
          ride
            ? `Student pool from ${ride.from} to ${ride.to} on ${formatDateDDMMYYYY(ride.date)} at ${ride.time}. ₹${ride.pricePerSeat}/seat.`
            : 'View student pool route, seat availability, and fuel split details on After Brakes.'
        }
        canonicalPath={rideId ? `/pooling/ride/${encodeURIComponent(rideId)}` : '/explore'}
      />
      <div
        className="px-5 pb-3.5 flex items-center justify-between border-b border-gray-800/80 bg-[#1E1E1E] sticky top-0 z-40"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.85rem)' }}
      >
        <button
          type="button"
          onClick={() => navigate(localStorage.getItem('token') ? '/explore' : '/auth')}
          className="px-4 py-1.5 rounded-full border border-gray-700 bg-[#2A2A2A] hover:bg-[#333333] text-xs font-semibold text-white transition-colors"
        >
          ← Back
        </button>
        <AfterBrakesWordmark className="text-lg text-white" />
      </div>

      <div className="flex-1 px-5 py-6">
        {loading ? (
          <div className="py-16 flex flex-col items-center gap-3 text-xs text-gray-400">
            <div className="w-6 h-6 border-2 border-[#2B5CE0] border-t-transparent rounded-full animate-spin" />
            <span>Loading ride…</span>
          </div>
        ) : error || !ride ? (
          <div className="bg-[#111111] border border-gray-800 rounded-2xl p-6 text-center space-y-3 mt-6">
            <h1 className="text-lg font-bold text-white">Ride unavailable</h1>
            <p className="text-xs text-gray-400">{error || 'This ride link has expired or been removed.'}</p>
            <button
              type="button"
              onClick={() => navigate(localStorage.getItem('token') ? '/explore' : '/auth')}
              className="px-5 py-2.5 rounded-xl bg-[#2B5CE0] text-white text-xs font-bold"
            >
              Explore Rides
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <h1 className="text-2xl font-bold text-white tracking-tight">Student Pool Ride</h1>

            <div className="bg-[#111111] border border-gray-800 rounded-2xl p-5 space-y-4 shadow-lg">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-white shrink-0" />
                    <span className="text-base font-bold text-white truncate">{ride.from}</span>
                  </div>
                  <div className="ml-[4px] h-4 border-l-2 border-dashed border-gray-600" />
                  <div className="flex items-center gap-2.5">
                    <svg
                      className="w-3.5 h-3.5 text-gray-200 shrink-0 -ml-0.5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polygon points="3 11 22 2 13 21 11 13 3 11" />
                    </svg>
                    <span className="text-base font-bold text-white truncate">{ride.to}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-2xl font-extrabold text-white block">₹{ride.pricePerSeat}</span>
                  <span className="text-[11px] text-gray-400">per seat</span>
                </div>
              </div>

              <div className="h-px bg-gray-800" />

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-gray-400 block">Departure</span>
                  <span className="text-white font-semibold">{formatShortDate(ride.date)} · {ride.time}</span>
                </div>
                <div>
                  <span className="text-gray-400 block">Seats Left</span>
                  <span className="text-white font-semibold">{ride.availableSeats} of {ride.totalSeats} ({ride.vehicleType})</span>
                </div>
                <div className="col-span-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-gray-400 flex items-center gap-2">Student Host <StarScore rating={ride.hostRating} count={ride.hostRatingCount} /></span>
                    <span className="text-white font-semibold truncate block">{ride.hostName} • {ride.collegeName}</span>
                  </div>
                  {ride.rcNumber && <RcPlateBadge plateNumber={ride.rcNumber} size="sm" />}
                </div>
              </div>
            </div>

            {(() => {
              const myBooking = readCachedCustomerPoolingBookings().find(
                b => b.rideId === ride.id && b.status === 'CONFIRMED'
              );
              return myBooking ? (
                <div className="space-y-2.5 pt-1">
                  <div className="flex gap-2.5 pb-0.5">
                    {myBooking.hostPhone && (
                      <a
                        href={`tel:${myBooking.hostPhone.replace(/\s+/g, '')}`}
                        className="flex-1 py-3 rounded-xl bg-[#24242C] hover:bg-[#2C2C36] border border-white/15 active:scale-95 text-white text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Phone size={14} className="shrink-0 text-white" />
                        <span>Call Host</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleChat}
                      className="flex-1 py-3 rounded-xl bg-[#24242C] hover:bg-[#2C2C36] border border-white/15 active:scale-95 text-white text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessageSquare size={14} className="shrink-0 text-white" />
                      <span>Chat Host</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={ride.availableSeats <= 0}
                    onClick={() => requireAuthOrRun(openBookModal)}
                    className="w-full py-3.5 rounded-2xl bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-sm font-bold transition-colors disabled:opacity-40"
                  >
                    {ride.availableSeats > 0 ? 'Book Seat' : 'Full'}
                  </button>
                </div>
              ) : (
                <div className="pt-1">
                  <button
                    type="button"
                    disabled={ride.availableSeats <= 0}
                    onClick={() => requireAuthOrRun(openBookModal)}
                    className="w-full py-3.5 rounded-2xl bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-sm font-bold transition-colors disabled:opacity-40"
                  >
                    {ride.availableSeats > 0 ? 'Book Seat' : 'Full'}
                  </button>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {showBookModal && ride && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4"
          onClick={() => setShowBookModal(false)}
        >
            <div
              className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[#1E1E1E] border border-gray-800 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl"
              style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">Confirm Pooling Seat</h3>
                  <button
                    type="button"
                    onClick={() => setShowBookModal(false)}
                    className="px-3 py-1 rounded-full bg-[#2A2A2A] text-xs font-semibold text-gray-300 shrink-0"
                  >
                    Close
                  </button>
                </div>
                <p className="text-xs text-white/95 font-medium leading-snug break-words">
                  {ride.from} <span className="text-[#60A5FA] mx-0.5">→</span> {ride.to}
                </p>
                <p className="text-[11px] text-gray-400">
                  {formatDateDDMMYYYY(ride.date)} &bull; {ride.time}
                </p>
              </div>

              {routeFromPin && routeToPin && (
                <div className="space-y-2">
                  <PoolingRouteMap
                    mode="passenger"
                    fromPoint={routeFromPin}
                    toPoint={routeToPin}
                    activePassengerTarget={passengerPinTarget}
                    onSelectPassengerTarget={setPassengerPinTarget}
                    passengerPoint={passengerPickup}
                    onChangePassengerPoint={(pt) => {
                      hasTouchedPickupRef.current = true;
                      setPassengerPickup(pt);
                    }}
                    passengerDropPoint={passengerDrop}
                    onChangePassengerDropPoint={(pt) => setPassengerDrop(pt)}
                    fromLabel={ride.from}
                    toLabel={ride.to}
                    heightClass="h-44"
                  />
                  {(passengerPickup || passengerDrop) ? (
                    <div className="bg-[#111111] border border-gray-800 rounded-xl px-3 py-2 text-xs space-y-1">
                      {passengerPickup && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-300 truncate">
                            Pickup: <span className="text-white font-semibold">{passengerPickup.address || 'Pinned on route'}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              hasTouchedPickupRef.current = true;
                              setPassengerPickup(null);
                            }}
                            className="text-[11px] font-semibold text-gray-400 hover:text-white shrink-0"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                      {passengerDrop && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-300 truncate">
                            Drop: <span className="text-white font-semibold">{passengerDrop.address || 'Pinned on route'}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setPassengerDrop(null)}
                            className="text-[11px] font-semibold text-gray-400 hover:text-white shrink-0"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-gray-400 px-0.5">
                      Tap route between From and To to mark your Pickup &amp; Drop pins.
                    </p>
                  )}
                </div>
              )}

            <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-white block">Seats to book</span>
                <span className="text-[11px] text-gray-400">{ride.availableSeats} available</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={seatCount <= 1}
                  onClick={() => setSeatCount(c => Math.max(1, c - 1))}
                  className="w-8 h-8 rounded-full bg-[#2B5CE0] text-white font-bold disabled:opacity-30"
                >
                  −
                </button>
                <span className="text-lg font-extrabold text-white w-5 text-center">{seatCount}</span>
                <button
                  type="button"
                  disabled={seatCount >= ride.availableSeats}
                  onClick={() => setSeatCount(c => Math.min(ride.availableSeats, c + 1))}
                  className="w-8 h-8 rounded-full bg-[#2B5CE0] text-white font-bold disabled:opacity-30"
                >
                  +
                </button>
              </div>
            </div>

            {(needsBookingPhone || needsBookingUniversityEmail || needsBookingCollegeName || needsBookingCollegeIdFront || needsBookingCollegeIdBack) && (
              <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 space-y-3">
                {needsBookingPhone && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-white block">
                        Phone Number <span className="text-gray-400">*</span>
                      </label>
                      <span className="text-[10px] text-gray-400">One-time setup for rider calls</span>
                    </div>
                    <PhoneInput
                      value={bookingSeatPhone}
                      onChange={setBookingSeatPhone}
                    />
                  </div>
                )}
                <PassengerCollegeFields
                  idPrefix="shared-booking"
                  showUniversityEmail={needsBookingUniversityEmail}
                  showCollegeName={needsBookingCollegeName}
                  showCollegeIdFront={needsBookingCollegeIdFront}
                  showCollegeIdBack={needsBookingCollegeIdBack}
                  universityEmail={bookingSeatUniversityEmail}
                  onChangeUniversityEmail={setBookingSeatUniversityEmail}
                  collegeName={bookingSeatCollegeName}
                  onChangeCollegeName={setBookingSeatCollegeName}
                  collegeIdFrontUrl={bookingSeatCollegeIdFront}
                  onChangeCollegeIdFrontUrl={setBookingSeatCollegeIdFront}
                  collegeIdBackUrl={bookingSeatCollegeIdBack}
                  onChangeCollegeIdBackUrl={setBookingSeatCollegeIdBack}
                  onUploadingChange={setIsUploadingPassengerId}
                  onClearError={() => {
                    if (bookingError) setBookingError('');
                  }}
                />
              </div>
            )}

            <div className="flex items-center justify-between px-1 text-sm">
              <span className="text-gray-400 font-medium">Total Fare</span>
              <span className="text-xl font-extrabold text-white">
                ₹{(seatCount * (() => {
                  const p = passengerPickup || routeFromPin;
                  const d = passengerDrop || routeToPin;
                  if (p && d) {
                    const mileage =
                      typeof ride.mileageKmpl === 'number' && ride.mileageKmpl >= 4
                        ? ride.mileageKmpl
                        : DEFAULT_MILEAGE_KMPL[ride.vehicleType];
                    const fuelPrice =
                      typeof ride.fuelPricePerLitre === 'number' && ride.fuelPricePerLitre > 0
                        ? ride.fuelPricePerLitre
                        : resolveIndianCityFuelInstant({ fromText: ride.from }).pricePerLitre;
                    return calculateFuelShareInr(
                      calculateRoadAdjustedHaversineKm(p.lat, p.lng, d.lat, d.lng),
                      mileage,
                      fuelPrice,
                      ride.totalSeats
                    );
                  }
                  return ride.pricePerSeat;
                })()).toLocaleString('en-IN')}
              </span>
            </div>

            {bookingError && <p className="text-xs text-red-400 text-center">{bookingError}</p>}

            <button
              type="button"
              disabled={isUploadingPassengerId}
              onClick={handleConfirmBook}
              className="w-full py-3 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-sm font-bold transition-colors disabled:opacity-50"
            >
              {isUploadingPassengerId ? 'Verifying ID…' : `Confirm ${seatCount} ${seatCount === 1 ? 'Seat' : 'Seats'}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
