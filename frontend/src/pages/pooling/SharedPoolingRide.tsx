import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, MessageSquare, Navigation, Phone, Share2 } from 'lucide-react';
import StarScore from '../../components/common/StarScore';
import SeatStepper from '../../components/pooling/SeatStepper';
import RcPlateBadge from '../../components/common/RcPlateBadge';
import RideShareModal from '../../components/pooling/RideShareModal';
import PhoneInput from '../../components/common/PhoneInput';
import PoolingRouteMap, { resolveDefaultLivePickup, type MapPinPoint } from '../../components/pooling/PoolingRouteMap';
import PassengerCollegeFields from '../../components/pooling/PassengerCollegeFields';
import { findAreas } from '../../services/areaSearch';
import {
  bookPoolingRideOptimistic,
  canCancelPoolingBooking,
  changePoolingSeats,
  getCustomerPoolingBookings,
  getPoolingRideById,
  getSavedAccountPhone,
  getSavedStudentCollegeDetails,
  getSavedUniversityEmail,
  isPoolingRideExpired,
  isValidUniversityEmail,
  readCachedCustomerPoolingBookings,
  readCachedMyRides,
  saveStudentCollegeDetailsLocally,
  setExploreMode,
  syncSavedAccountPhone,
  syncSavedUniversityEmail,
  type PoolingRide,
} from '../../services/poolingService';
import { normalizeIndianPhoneNumber } from '../../utils/countryPhoneUtils';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import { formatCompactPlace } from '../../utils/maps';
import { SeoHead } from '../../utils/seo';
import poolCarImg from '../../assets/pool-car.jpg?inline';
import poolBikeImg from '../../assets/pool-bike.jpg?inline';
import poolScootyImg from '../../assets/pool-scooty.jpg?inline';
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

const VEHICLES = {
  car: { name: 'Car', image: poolCarImg },
  bike: { name: 'Bike', image: poolBikeImg },
  scooty: { name: 'Scooty', image: poolScootyImg },
};

const MAX_SEATS = 6;
const seatText = (seats: number) => `${seats} ${seats === 1 ? 'seat' : 'seats'}`;

const OFFLINE = 'Check your internet and try again.';
const GONE = 'It may have left already, or the host removed it.';
const iconButton = 'w-10 h-10 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] active:scale-95 text-white flex items-center justify-center transition-colors';

const shortPlace = (place = '') => (formatCompactPlace(place) || place).split(',')[0].trim();

/** A place on the route: its short name, with the rest of the address under it. */
function Stop({ label, place, full }: { label: string; place: string; full: string }) {
  const rest = full.split(',').map(part => part.trim()).filter(part => part && part.toLowerCase() !== place.toLowerCase()).join(', ');
  return (
    <div className="min-w-0">
      <p className="text-base font-bold text-white leading-6 break-words"><span className="sr-only">{label} </span>{place}</p>
      {rest && <p className="text-xs text-gray-400 mt-0.5 line-clamp-2">{rest}</p>}
    </div>
  );
}

/** One ride, opened from a shared link, a QR code or a ride alert. */
export default function SharedPoolingRide() {
  const { rideId } = useParams<{ rideId: string }>();
  const navigate = useNavigate();

  const [ride, setRide] = useState<PoolingRide | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [seatCount, setSeatCount] = useState(1);
  const [sharing, setSharing] = useState(false);
  const [myBookings, setMyBookings] = useState(readCachedCustomerPoolingBookings);
  /** Seats picked for a ride that is already booked, until they are saved. */
  const [newSeats, setNewSeats] = useState<number | null>(null);
  const [savingSeats, setSavingSeats] = useState(false);
  const seatsInFlightRef = useRef(false);
  const [seatNote, setSeatNote] = useState<{ ok: boolean; text: string } | null>(null);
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

  // A shared link can be opened on a phone that has never loaded this person's bookings.
  useEffect(() => {
    if (!localStorage.getItem('token')) return;
    let active = true;
    getCustomerPoolingBookings().then(list => { if (active) setMyBookings(list); }).catch(() => {});
    return () => { active = false; };
  }, []);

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
          setError(GONE);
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
      .catch((err) => {
        if (active) setError(err?.response?.status === 404 ? GONE : OFFLINE);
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

  const leave = () => navigate(localStorage.getItem('token') ? '/explore' : '/auth');
  const from = shortPlace(ride?.from);
  const to = shortPlace(ride?.to);
  const vehicle = VEHICLES[ride?.vehicleType || 'car'] || VEHICLES.car;
  const isMine = Boolean(ride && readCachedMyRides().some(r => r.id === ride.id));
  const hasLeft = Boolean(ride && isPoolingRideExpired(ride.date, ride.time));
  const myBooking = ride ? myBookings.find(b => b.rideId === ride.id && b.status === 'CONFIRMED') : undefined;
  const booked = myBooking?.seatsBooked || 0;
  const seats = myBooking ? newSeats ?? booked : seatCount;
  const mostSeats = Math.min(MAX_SEATS, booked + (ride?.availableSeats || 0));
  // Giving seats back follows the same one-hour rule as cancelling.
  const canReduce = Boolean(myBooking && canCancelPoolingBooking(myBooking));
  const difference = myBooking ? (seats - booked) * myBooking.pricePerSeat : 0;

  const saveSeats = async () => {
    if (!myBooking || seatsInFlightRef.current || seats === booked) return;
    seatsInFlightRef.current = true;
    setSavingSeats(true);
    setSeatNote(null);
    try {
      const changed = await changePoolingSeats(myBooking, seats);
      setMyBookings(readCachedCustomerPoolingBookings());
      setRide(changed.ride);
      setSeatNote({ ok: true, text: `Saved. You now have ${seatText(changed.booking.seatsBooked)}.` });
    } catch (err) {
      setSeatNote({ ok: false, text: err instanceof Error ? err.message : 'Could not change your seats. Please try again.' });
      // Someone may have taken the last seat meanwhile, so show what is really left.
      const [latest] = await Promise.all([
        getPoolingRideById(myBooking.rideId).catch(() => null),
        getCustomerPoolingBookings().then(setMyBookings).catch(() => {}),
      ]);
      if (latest) setRide(latest);
    }
    setNewSeats(null);
    setSavingSeats(false);
    seatsInFlightRef.current = false;
  };

  const mainButton = !ride ? null
    : isMine ? { label: 'Manage in Your Rides', run: () => navigate('/pooling/dashboard') }
    : hasLeft ? { label: 'This ride has left' }
    : myBooking && seats !== booked ? { label: `Update to ${seatText(seats)}`, run: () => void saveSeats() }
    : myBooking ? { label: 'View in Bookings', run: () => navigate('/bookings') }
    : ride.availableSeats <= 0 ? { label: 'No seats left' }
    : { label: `Book ${seatText(seats)}`, run: () => requireAuthOrRun(openBookModal) };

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
        className="sticky top-0 z-40 bg-[#1E1E1E] px-4 pb-3.5 border-b border-gray-800 flex items-center gap-4"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
      >
        <button type="button" onClick={leave} aria-label="Back" className="p-2 -ml-2 rounded-full hover:bg-gray-800 transition-colors cursor-pointer">
          <ArrowLeft size={24} className="text-white" />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="font-bold text-lg text-white truncate">{ride ? `Ride to ${to}` : 'Ride'}</h1>
          {ride && <p className="text-xs text-gray-400 mt-0.5 truncate">From {from}</p>}
        </div>
        {ride && (
          <button
            type="button"
            onClick={() => setSharing(true)}
            aria-label="Share this ride"
            className="p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white transition-colors shrink-0 cursor-pointer"
          >
            <Share2 size={17} strokeWidth={2.2} />
          </button>
        )}
      </div>

      <div className="flex-1 px-4 py-5">
        {loading ? (
          <div role="status" className="flex justify-center gap-2 py-16 text-sm text-gray-400">
            <Loader2 size={16} className="animate-spin" /> Loading ride…
          </div>
        ) : error || !ride ? (
          <div className="flex flex-col items-center text-center mt-20 px-4">
            <h2 className="text-xl font-bold text-white">{error === OFFLINE ? 'Could not load this ride' : 'This ride isn\u2019t available'}</h2>
            <p className="mt-2 text-sm text-gray-400">{error || GONE}</p>
            <button
              type="button"
              onClick={() => (error === OFFLINE ? window.location.reload() : leave())}
              className="mt-6 bg-[#2B5CE0] hover:bg-[#2550C0] text-white font-bold py-3 px-6 rounded-full active:scale-95 transition-all cursor-pointer"
            >
              {error === OFFLINE ? 'Try again' : 'Find a ride'}
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 space-y-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <ol className="min-w-0 flex-1">
                  <li className="relative flex gap-3 pb-5">
                    <span aria-hidden="true" className="absolute left-[5px] top-5 bottom-0 border-l-2 border-dashed border-gray-600" />
                    <span aria-hidden="true" className="w-3 h-3 mt-1.5 flex items-center justify-center shrink-0"><span className="w-2.5 h-2.5 rounded-full bg-white" /></span>
                    <Stop label="From" place={from} full={ride.from} />
                  </li>
                  <li className="flex gap-3">
                    <Navigation size={14} strokeWidth={2.2} aria-hidden="true" className="mt-1.5 -mx-px text-white shrink-0" />
                    <Stop label="To" place={to} full={ride.to} />
                  </li>
                </ol>
                <div className="text-right shrink-0">
                  <span className="text-2xl font-extrabold text-white block leading-tight">₹{ride.pricePerSeat}</span>
                  <span className="text-[11px] text-gray-400 block">per seat</span>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-3.5 border-t border-gray-800">
                <span className="text-[13px] font-semibold text-white">{formatShortDate(ride.date)} &bull; {ride.time}</span>
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 text-white ${ride.availableSeats > 0 ? 'bg-[#2B5CE0]' : 'bg-[#2A2A2A]'}`}>
                  {ride.availableSeats > 0 ? `${ride.availableSeats} ${ride.availableSeats === 1 ? 'seat' : 'seats'} left` : 'Full'}
                </span>
              </div>
            </div>

            <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-bold text-white truncate">{ride.hostName}</p>
                  <p className="text-xs text-gray-400 mt-0.5 line-clamp-2">{ride.collegeName}</p>
                </div>
                <StarScore rating={ride.hostRating} count={ride.hostRatingCount} />
              </div>
              <div className="mt-4 pt-3.5 border-t border-gray-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img src={vehicle.image} alt="" className="h-9 w-14 object-contain mix-blend-screen shrink-0 select-none" />
                  <span className="text-[13px] font-medium text-gray-200 leading-tight line-clamp-2">
                    {[ride.vehicleManufacturer, ride.vehicleModel].filter(Boolean).join(' ') || vehicle.name}
                  </span>
                </div>
                {ride.rcNumber && <RcPlateBadge plateNumber={ride.rcNumber} size="sm" />}
              </div>
            </div>

            {isMine && <p className="px-1 text-[13px] text-gray-400">This is your ride. Share it so classmates can book.</p>}

            {!isMine && !hasLeft && mostSeats > 0 && (
              <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-white">{myBooking ? 'Your seats' : 'Seats'}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {myBooking ? '' : 'About '}₹{(seats * (myBooking?.pricePerSeat ?? ride.pricePerSeat)).toLocaleString('en-IN')} for {seatText(seats)}
                    </p>
                  </div>
                  {mostSeats > 1 && (
                    <SeatStepper
                      value={Math.min(seats, mostSeats)}
                      min={myBooking && !canReduce ? booked : 1}
                      max={mostSeats}
                      disabled={savingSeats}
                      onChange={(next) => {
                        setSeatNote(null);
                        if (myBooking) setNewSeats(next);
                        else setSeatCount(next);
                      }}
                    />
                  )}
                </div>
                {seatNote ? (
                  <p role="status" className={`mt-3 text-xs leading-relaxed ${seatNote.ok ? 'text-white' : 'text-[#FF8A8A]'}`}>{seatNote.text}</p>
                ) : difference > 0 ? (
                  <p className="mt-3 text-xs leading-relaxed text-gray-400">Already paid the host? Pay only the extra ₹{difference.toLocaleString('en-IN')}.</p>
                ) : difference < 0 ? (
                  <p className="mt-3 text-xs leading-relaxed text-gray-400">Already paid the host? Ask them to return ₹{Math.abs(difference).toLocaleString('en-IN')}.</p>
                ) : myBooking && !canReduce && booked > 1 ? (
                  <p className="mt-3 text-xs leading-relaxed text-gray-400">Seats can be reduced only within 1 hour of booking.</p>
                ) : null}
              </div>
            )}

            {myBooking && (
              <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-sm">
                <p className="text-[13px] font-semibold text-white">You&apos;re on this ride</p>
                <div className="flex gap-2 shrink-0">
                  {myBooking.hostPhone && (
                    <a href={`tel:${myBooking.hostPhone.replace(/\s+/g, '')}`} aria-label={`Call ${ride.hostName}`} className={iconButton}>
                      <Phone size={17} />
                    </a>
                  )}
                  <button type="button" onClick={handleChat} aria-label={`Chat with ${ride.hostName}`} className={`${iconButton} cursor-pointer`}>
                    <MessageSquare size={17} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {ride && !loading && !error && (
        <div
          className="sticky bottom-0 z-30 px-4 pt-3 border-t border-gray-800 bg-[#1E1E1E]"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.9rem)' }}
        >
          <button
            type="button"
            disabled={!mainButton?.run || savingSeats}
            onClick={mainButton?.run}
            className="w-full h-[52px] rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] disabled:bg-[#2A2A2D] disabled:text-gray-500 text-white text-[15px] font-bold transition-colors cursor-pointer disabled:cursor-default"
          >
            {savingSeats ? <Loader2 size={18} className="animate-spin mx-auto" aria-label="Saving" /> : mainButton?.label}
          </button>
        </div>
      )}

      {sharing && ride && <RideShareModal ride={ride} onClose={() => setSharing(false)} />}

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
              <SeatStepper value={seatCount} max={Math.min(6, ride.availableSeats)} onChange={setSeatCount} />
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
