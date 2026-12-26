import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import { SlidersHorizontal, Search, Calendar } from 'lucide-react';
import SearchModal from '../../components/explore/SearchModal';
import FilterModal from '../../components/explore/FilterModal';
import DealerCard from '../../components/explore/DealerCard';
import DealerView from '../../components/explore/DealerView';
import CarDetailModal from '../../components/explore/CarDetailModal';
import RcPlateBadge from '../../components/common/RcPlateBadge';
import PoolingRouteMap, { clampPointOnWay, resolveDefaultLivePickup, type MapPinPoint } from '../../components/pooling/PoolingRouteMap';
import PassengerCollegeFields from '../../components/pooling/PassengerCollegeFields';
import { findAreas, findInstantCuratedArea } from '../../services/areaSearch';
import type { Car } from '../../components/explore/CarCard';
import type { Dealer } from '../../services/exploreService';
import { resolveFastAreaCoords, searchDealers } from '../../services/exploreService';
import {
  bookPoolingRideOptimistic,
  getExploreMode,
  getSavedAccountPhone,
  getSavedStudentCollegeDetails,
  getSavedUniversityEmail,
  isPoolingRideExpired,
  isValidUniversityEmail,
  saveStudentCollegeDetailsLocally,
  searchPoolingRides,
  setExploreMode,
  syncSavedAccountPhone,
  syncSavedUniversityEmail,
  type PoolingRide,
} from '../../services/poolingService';
import PhoneInput from '../../components/common/PhoneInput';
import { normalizeIndianPhoneNumber } from '../../utils/countryPhoneUtils';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import { isSignedIn, rememberPostAuthPath } from '../../utils/authRedirect';
import {
  DEFAULT_MILEAGE_KMPL,
  calculateFuelShareInr,
  calculateRoadAdjustedHaversineKm,
  resolveIndianCityFuelInstant,
} from '../../utils/fuelPricing';
import { ExploreResultsSkeleton, useDelayedLoading } from '../../components/common/Skeletons';
import PullToRefresh from '../../components/common/PullToRefresh';
import heroArtwork from '../../assets/explore-truck-1080p.jpg?inline';
import poolCarImg from '../../assets/pool-car.jpg?inline';
import poolBikeImg from '../../assets/pool-bike.jpg?inline';
import poolScootyImg from '../../assets/pool-scooty.jpg?inline';

function compactPlaceLabel(place: string): string {
  const parts = String(place || '')
    .split(',')
    .map(p => p.trim())
    .filter(p => p && !/^\d{6}$/.test(p) && p.toLowerCase() !== 'india');
  if (parts.length === 0) return place;
  return parts.slice(0, 2).join(', ');
}

function formatShortPoolDate(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

function formatPoolDateBox(isoDate: string): { weekday: string; dayMonth: string } | null {
  if (!isoDate) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(y, m - 1, d);
  return {
    weekday: dt.toLocaleDateString('en-GB', { weekday: 'short' }),
    dayMonth: dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
  };
}

const BookingModal = lazy(() => import('../../components/explore/BookingModal'));

// Keep the current tab's catalog and exact search criteria available across route changes without refreshing.
function readExplorePref(key: string): string {
  try {
    return sessionStorage.getItem(key) ?? localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writeExplorePref(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
    localStorage.setItem(key, value);
  } catch {}
}

function readJsonPref<T>(key: string, fallback: T): T {
  try {
    const raw = readExplorePref(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function getLocalTodayDateStr(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

let recentDealers: Dealer[] | undefined;
let recentRentalsKey = '';
let recentPoolRides: PoolingRide[] | undefined;
let recentPoolKey = '';

const EXPLORE_REQUEST_TIMEOUT_MS = 5_500;

function clearDailyExploreSearchState() {
  try {
    const keysToRemove = [
      'explore_hasSearched',
      'explore_hasSearchedPooling',
      'explore_location',
      'explore_startDate',
      'explore_endDate',
      'explore_startTime',
      'explore_endTime',
      'explore_filters',
      'explore_pool_from',
      'explore_pool_to',
      'explore_pool_date',
      'explore_pool_from_coords',
      'explore_pool_to_coords',
      'explore_cached_dealers',
      'explore_cached_pool_rides',
    ];
    for (const key of keysToRemove) {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    }
  } catch {}
  recentDealers = undefined;
  recentRentalsKey = '';
  recentPoolRides = undefined;
  recentPoolKey = '';
}

function ensureFreshExploreDay(): boolean {
  const today = getLocalTodayDateStr();
  const recordedDay = readExplorePref('explore_active_day');
  if (recordedDay !== today) {
    clearDailyExploreSearchState();
    writeExplorePref('explore_active_day', today);
    return true;
  }
  return false;
}

function buildRentalsKey(
  loc: string,
  start: string,
  end: string,
  activeFilters: Record<string, unknown>,
  vType: 'cars' | 'bikes',
  sTime: string,
  eTime: string,
): string {
  const f = (activeFilters || {}) as Record<string, unknown>;
  return JSON.stringify({
    loc: loc.trim().toLowerCase(),
    start,
    end,
    vType,
    sTime: sTime || '',
    eTime: eTime || '',
    seats: f.seats || '',
    manufacturer: f.manufacturer || '',
    model: f.model || '',
    transmission: f.transmission || '',
    deliveryType: f.deliveryType || '',
    maxPrice: f.maxPrice ?? '',
    maxDistance: f.maxDistance ?? '',
  });
}

function buildPoolKey(from: string, to: string, date: string): string {
  return `${from.trim().toLowerCase()}|${to.trim().toLowerCase()}|${date}`;
}

function writeExploreCache<T>(keyName: string, searchKey: string, items: T[]) {
  const payload = JSON.stringify({ key: searchKey, items });
  try {
    sessionStorage.setItem(keyName, payload);
  } catch {}
  try {
    localStorage.setItem(keyName, payload);
  } catch {}
}

function readExploreCache<T>(keyName: string, expectedKey: string): T[] | undefined {
  if (!expectedKey) return undefined;
  for (const storage of [sessionStorage, localStorage]) {
    try {
      const raw = storage.getItem(keyName);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { key?: string; items?: T[] };
      if (parsed?.key === expectedKey && Array.isArray(parsed.items)) {
        return parsed.items;
      }
    } catch {}
  }
  return undefined;
}

export default function Explore() {
  ensureFreshExploreDay();
  const navigate = useNavigate();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const openSearch = () => setIsSearchOpen(true);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [searchMode, setSearchMode] = useState<'rentals' | 'pooling'>(() => getExploreMode());

  useEffect(() => {
    const warmModal = setTimeout(() => {
      void import('../../components/explore/BookingModal').catch(() => {});
    }, 80);
    return () => clearTimeout(warmModal);
  }, []);

  useEffect(() => {
    const sync = () => setSearchMode(getExploreMode());
    const checkDailyReset = () => {
      if (!ensureFreshExploreDay()) return;
      requestSeqRef.current++;
      searchRequest.current?.abort();
      searchRequest.current = null;
      setHasSearched(false);
      setHasSearchedPooling(false);
      setLocation('');
      setStartDate('');
      setEndDate('');
      setStartTime('');
      setEndTime('');
      setFilters({});
      setDealers([]);
      setPoolFrom('');
      setPoolTo('');
      setPoolDate('');
      setPoolFromCoords(undefined);
      setPoolToCoords(undefined);
      setPoolRides([]);
      setSelectedDealer(null);
      setBookingRide(null);
      setLoading(false);
      setPoolLoading(false);
      setSearchError(false);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkDailyReset();
      }
    };
    window.addEventListener('ab_explore_mode_sync', sync);
    window.addEventListener('storage', sync);
    window.addEventListener('focus', checkDailyReset);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('ab_explore_mode_sync', sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', checkDailyReset);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  
  const [location, setLocation] = useState(() => readExplorePref('explore_location'));
  const [startDate, setStartDate] = useState(() => readExplorePref('explore_startDate'));
  const [endDate, setEndDate] = useState(() => readExplorePref('explore_endDate'));
  const [startTime, setStartTime] = useState(() => readExplorePref('explore_startTime'));
  const [endTime, setEndTime] = useState(() => readExplorePref('explore_endTime'));
  const [vehicleType, setVehicleType] = useState<'cars' | 'bikes'>(() => {
    return (readExplorePref('explore_vehicle_type') as 'cars' | 'bikes') || 
           (localStorage.getItem('ab_search_vehicle_type') as 'cars' | 'bikes') || 
           'cars';
  });
  const [filters, setFilters] = useState<any>(() => readJsonPref('explore_filters', {}));
  
  const [dealers, setDealers] = useState<Dealer[]>(() => {
    if (recentDealers !== undefined) return recentDealers;
    const initFilters = readJsonPref('explore_filters', {});
    const initVType =
      (readExplorePref('explore_vehicle_type') as 'cars' | 'bikes') ||
      (localStorage.getItem('ab_search_vehicle_type') as 'cars' | 'bikes') ||
      'cars';
    const initKey = buildRentalsKey(
      readExplorePref('explore_location'),
      readExplorePref('explore_startDate'),
      readExplorePref('explore_endDate'),
      initFilters,
      initVType,
      readExplorePref('explore_startTime'),
      readExplorePref('explore_endTime'),
    );
    const cached = readExploreCache<Dealer>('explore_cached_dealers', initKey);
    if (cached !== undefined) {
      recentDealers = cached;
      recentRentalsKey = initKey;
      return cached;
    }
    return [];
  });
  const [loading, setLoading] = useState(false);
  const searchRequest = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const lastFocusSyncRef = useRef(0);
  const isFirstModeRenderRef = useRef(true);
  const [searchError, setSearchError] = useState(false);
  const showSkeleton = useDelayedLoading(loading && dealers.length === 0, 180);
  const [hasSearched, setHasSearched] = useState(() => readExplorePref('explore_hasSearched') === 'true');

  // Pooling search state
  const [poolFrom, setPoolFrom] = useState(() => readExplorePref('explore_pool_from'));
  const [poolTo, setPoolTo] = useState(() => readExplorePref('explore_pool_to'));
  const [poolDate, setPoolDate] = useState(() => readExplorePref('explore_pool_date'));
  const [poolFromCoords, setPoolFromCoords] = useState<{ lat: number; lng: number } | undefined>(() =>
    readJsonPref<{ lat: number; lng: number } | undefined>('explore_pool_from_coords', undefined)
  );
  const [poolToCoords, setPoolToCoords] = useState<{ lat: number; lng: number } | undefined>(() =>
    readJsonPref<{ lat: number; lng: number } | undefined>('explore_pool_to_coords', undefined)
  );
  const [poolRides, setPoolRides] = useState<PoolingRide[]>(() => {
    let source = recentPoolRides;
    if (source === undefined) {
      const initKey = buildPoolKey(
        readExplorePref('explore_pool_from'),
        readExplorePref('explore_pool_to'),
        readExplorePref('explore_pool_date'),
      );
      const cached = readExploreCache<PoolingRide>('explore_cached_pool_rides', initKey);
      if (cached !== undefined) {
        recentPoolRides = cached;
        recentPoolKey = initKey;
        source = cached;
      }
    }
    return (source ?? []).filter(
      r => r.status === 'ACTIVE' && r.availableSeats > 0 && !isPoolingRideExpired(r.date, r.time),
    );
  });
  const [poolLoading, setPoolLoading] = useState(false);
  const showPoolSkeleton = useDelayedLoading(poolLoading && poolRides.length === 0, 180);
  const [hasSearchedPooling, setHasSearchedPooling] = useState(() => readExplorePref('explore_hasSearchedPooling') === 'true');
  const [bookingRide, setBookingRide] = useState<PoolingRide | null>(null);
  const [routeFromPin, setRouteFromPin] = useState<MapPinPoint | null>(null);
  const [routeToPin, setRouteToPin] = useState<MapPinPoint | null>(null);
  const [routePinLoading, setRoutePinLoading] = useState(false);
  const [passengerPickup, setPassengerPickup] = useState<MapPinPoint | null>(null);
  const hasTouchedPickupRef = useRef(false);
  const [passengerDrop, setPassengerDrop] = useState<MapPinPoint | null>(null);
  const hasTouchedDropRef = useRef(false);
  const [passengerPinTarget, setPassengerPinTarget] = useState<'pickup' | 'drop'>('pickup');
  const [seatCount, setSeatCount] = useState(1);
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
  const [bookingSeatError, setBookingSeatError] = useState('');

  const signInThen = (path: string) => {
    rememberPostAuthPath(path);
    navigate('/auth');
  };

  const openRideModal = (ride: PoolingRide) => {
    if (!isSignedIn()) {
      signInThen(`/pooling/ride/${encodeURIComponent(ride.id)}`);
      return;
    }
    hasTouchedPickupRef.current = false;
    hasTouchedDropRef.current = false;
    setBookingRide(ride);
    setSeatCount(1);
    setBookingSeatError('');
    setIsUploadingPassengerId(false);
    const cachedPhone = getSavedAccountPhone();
    const cachedUniEmail = getSavedUniversityEmail();
    const cachedStudent = getSavedStudentCollegeDetails();
    setBookingSeatPhone(cachedPhone);
    setNeedsBookingPhone(!cachedPhone);
    setBookingSeatUniversityEmail(cachedUniEmail);
    setNeedsBookingUniversityEmail(!cachedUniEmail);
    setBookingSeatCollegeName(cachedStudent.collegeName);
    setNeedsBookingCollegeName(!cachedStudent.collegeName);
    setBookingSeatCollegeIdFront(cachedStudent.collegeIdFrontUrl);
    setNeedsBookingCollegeIdFront(!cachedStudent.collegeIdFrontUrl);
    setBookingSeatCollegeIdBack(cachedStudent.collegeIdBackUrl);
    setNeedsBookingCollegeIdBack(!cachedStudent.collegeIdBackUrl);
    const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
    void fetch(`${apiBase}/health`).catch(() => {});
    const missingAny =
      !cachedPhone ||
      !cachedUniEmail ||
      !cachedStudent.collegeName ||
      !cachedStudent.collegeIdFrontUrl ||
      !cachedStudent.collegeIdBackUrl;
    if (missingAny && localStorage.getItem('token')) {
      fetch(`${apiBase}/auth/me`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      })
        .then(r => (r.ok ? r.json() : null))
        .then(data => {
          const remotePhone = normalizeIndianPhoneNumber(data?.phone || '');
          if (remotePhone) {
            setBookingSeatPhone(remotePhone);
            setNeedsBookingPhone(false);
            void syncSavedAccountPhone(remotePhone, data?.name);
          }
          const remoteUniEmail = String(data?.universityEmail || '').trim().toLowerCase();
          if (isValidUniversityEmail(remoteUniEmail)) {
            setBookingSeatUniversityEmail(remoteUniEmail);
            setNeedsBookingUniversityEmail(false);
            void syncSavedUniversityEmail(remoteUniEmail, data?.name);
          }
          const remoteCollege = String(data?.collegeName || '').trim();
          const remoteFront = String(data?.collegeIdFrontUrl || '').trim();
          const remoteBack = String(data?.collegeIdBackUrl || '').trim();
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
    setPassengerPickup(null);
    setPassengerDrop(null);
    setPassengerPinTarget('pickup');

    const hasFrom = Number.isFinite(ride.fromLat) && Number.isFinite(ride.fromLng);
    const hasTo = Number.isFinite(ride.toLat) && Number.isFinite(ride.toLng);
    const initialFrom = hasFrom ? { lat: ride.fromLat!, lng: ride.fromLng!, address: compactPlaceLabel(ride.from) } : null;
    const initialTo = hasTo ? { lat: ride.toLat!, lng: ride.toLng!, address: compactPlaceLabel(ride.to) } : null;
    setRouteFromPin(initialFrom);
    setRouteToPin(initialTo);

    if (!initialFrom || !initialTo) {
      setRoutePinLoading(true);
      void (async () => {
        try {
          const [fRes, tRes] = await Promise.all([
            !initialFrom ? findAreas(ride.from).catch(() => []) : Promise.resolve([]),
            !initialTo ? findAreas(ride.to).catch(() => []) : Promise.resolve([]),
          ]);
          if (!initialFrom && fRes[0]) {
            setRouteFromPin({ lat: fRes[0].lat, lng: fRes[0].lng, address: compactPlaceLabel(ride.from) });
          }
          if (!initialTo && tRes[0]) {
            setRouteToPin({ lat: tRes[0].lat, lng: tRes[0].lng, address: compactPlaceLabel(ride.to) });
          }
        } finally {
          setRoutePinLoading(false);
        }
      })();
    } else {
      setRoutePinLoading(false);
    }
  };

  useEffect(() => {
    if (!bookingRide || !routeFromPin || !routeToPin) return;
    let cancelled = false;

    const cleanSearchFrom = poolFrom.trim();
    const cleanSearchTo = poolTo.trim();

    const pinFromCoords = (coords: { lat: number; lng: number }, label: string) => {
      const checked = clampPointOnWay(coords.lat, coords.lng, routeFromPin, routeToPin);
      return {
        lat: checked.lat,
        lng: checked.lng,
        address: compactPlaceLabel(label) || label,
      };
    };

    // Auto-pin Pickup from the pool hailer's searched "From" (Where field), clamped onto the ride route
    if (!hasTouchedPickupRef.current) {
      if (poolFromCoords && Number.isFinite(poolFromCoords.lat) && Number.isFinite(poolFromCoords.lng)) {
        setPassengerPickup(pinFromCoords(poolFromCoords, cleanSearchFrom || bookingRide.from));
      } else if (cleanSearchFrom) {
        const instantFrom = findInstantCuratedArea(cleanSearchFrom);
        if (instantFrom) {
          setPassengerPickup(pinFromCoords(instantFrom, cleanSearchFrom));
        } else {
          void findAreas(cleanSearchFrom)
            .then((res) => {
              if (!cancelled && !hasTouchedPickupRef.current && res[0]) {
                setPassengerPickup(pinFromCoords(res[0], cleanSearchFrom));
              } else if (!cancelled && !hasTouchedPickupRef.current) {
                void resolveDefaultLivePickup(
                  routeFromPin,
                  routeToPin,
                  (pin) => setPassengerPickup(pin),
                  () => cancelled || hasTouchedPickupRef.current,
                );
              }
            })
            .catch(() => {
              if (!cancelled && !hasTouchedPickupRef.current) {
                void resolveDefaultLivePickup(
                  routeFromPin,
                  routeToPin,
                  (pin) => setPassengerPickup(pin),
                  () => cancelled || hasTouchedPickupRef.current,
                );
              }
            });
        }
      } else {
        void resolveDefaultLivePickup(
          routeFromPin,
          routeToPin,
          (pin) => setPassengerPickup(pin),
          () => cancelled || hasTouchedPickupRef.current,
        );
      }
    }

    // Auto-pin Drop from the pool hailer's searched "To" (Where field), clamped onto the ride route
    if (!hasTouchedDropRef.current) {
      if (poolToCoords && Number.isFinite(poolToCoords.lat) && Number.isFinite(poolToCoords.lng)) {
        setPassengerDrop(pinFromCoords(poolToCoords, cleanSearchTo || bookingRide.to));
      } else if (cleanSearchTo) {
        const instantTo = findInstantCuratedArea(cleanSearchTo);
        if (instantTo) {
          setPassengerDrop(pinFromCoords(instantTo, cleanSearchTo));
        } else {
          void findAreas(cleanSearchTo)
            .then((res) => {
              if (!cancelled && !hasTouchedDropRef.current && res[0]) {
                setPassengerDrop(pinFromCoords(res[0], cleanSearchTo));
              }
            })
            .catch(() => {});
        }
      }
    }

    return () => {
      cancelled = true;
    };
  }, [
    bookingRide?.id,
    routeFromPin?.lat,
    routeFromPin?.lng,
    routeToPin?.lat,
    routeToPin?.lng,
    poolFrom,
    poolTo,
    poolFromCoords?.lat,
    poolFromCoords?.lng,
    poolToCoords?.lat,
    poolToCoords?.lng,
  ]);

  // Synchronize vehicleType from sessionStorage/localStorage when modals change
  useEffect(() => {
    const stored = (sessionStorage.getItem('explore_vehicle_type') as 'cars' | 'bikes') || 
                   (localStorage.getItem('ab_search_vehicle_type') as 'cars' | 'bikes') || 
                   'cars';
    if (stored !== vehicleType) {
      setVehicleType(stored);
    }
  }, [isSearchOpen, isFilterOpen]);

  async function loadResults(
    loc: string,
    start: string,
    end: string,
    activeFilters: Record<string, unknown>,
    coords?: { lat: number; lng: number },
    background = false,
    forceRefresh = false,
  ) {
    searchRequest.current?.abort();
    const request = new AbortController();
    searchRequest.current = request;
    const seq = ++requestSeqRef.current;
    const timeoutId = setTimeout(() => request.abort(), EXPLORE_REQUEST_TIMEOUT_MS);
    const activeVType = ((activeFilters?.vehicleType as 'cars' | 'bikes') || vehicleType);
    const activeSTime = String(activeFilters?.startTime ?? startTime ?? '');
    const activeETime = String(activeFilters?.endTime ?? endTime ?? '');
    const key = buildRentalsKey(loc, start, end, activeFilters, activeVType, activeSTime, activeETime);
    if (!background) setLoading(true);
    setSearchError(false);
    try {
      const results = await searchDealers(loc, start, end, activeFilters, coords, request.signal, forceRefresh);
      if (request.signal.aborted || seq !== requestSeqRef.current) return;
      recentDealers = results;
      recentRentalsKey = key;
      writeExploreCache('explore_cached_dealers', key, results);
      setDealers(results);
    } catch {
      if (!request.signal.aborted && seq === requestSeqRef.current && !background && recentDealers === undefined) {
        setSearchError(true);
      }
    } finally {
      clearTimeout(timeoutId);
      if (seq === requestSeqRef.current || searchRequest.current === request) {
        if (searchRequest.current === request) searchRequest.current = null;
        setLoading(false);
      }
    }
  }

  const latestSyncRef = useRef<() => void>(() => {});

  const syncActiveExplore = (forceRefresh = true) => {
    const mode = getExploreMode();
    if (mode === 'pooling') {
      if (!poolFrom || !poolTo || !poolDate || !hasSearchedPooling) return;
      const poolKey = buildPoolKey(poolFrom, poolTo, poolDate);
      const cached =
        recentPoolRides !== undefined && recentPoolKey === poolKey
          ? recentPoolRides
          : readExploreCache<PoolingRide>('explore_cached_pool_rides', poolKey);
      if (cached !== undefined) {
        recentPoolRides = cached;
        recentPoolKey = poolKey;
        setPoolRides(
          cached.filter(r => r.status === 'ACTIVE' && r.availableSeats > 0 && !isPoolingRideExpired(r.date, r.time))
        );
      }
      void loadPoolingResults(poolFrom, poolTo, poolDate, poolFromCoords, poolToCoords, cached !== undefined, forceRefresh);
      return;
    }
    if (!location || !startDate || !endDate || !hasSearched) return;
    const rentalsKey = buildRentalsKey(location, startDate, endDate, filters, vehicleType, startTime, endTime);
    const cached =
      recentDealers !== undefined && recentRentalsKey === rentalsKey
        ? recentDealers
        : readExploreCache<Dealer>('explore_cached_dealers', rentalsKey);
    if (cached !== undefined) {
      recentDealers = cached;
      recentRentalsKey = rentalsKey;
      setDealers(cached);
    }
    void loadResults(
      location,
      startDate,
      endDate,
      { ...filters, vehicleType, startTime, endTime },
      undefined,
      cached !== undefined,
      forceRefresh
    );
  };
  latestSyncRef.current = () => syncActiveExplore(true);

  useEffect(() => {
    if (isFirstModeRenderRef.current) {
      isFirstModeRenderRef.current = false;
      return;
    }
    latestSyncRef.current();
  }, [searchMode]);

  useEffect(() => {
    lastFocusSyncRef.current = Date.now();
    latestSyncRef.current();
    const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
    void fetch(`${apiBase}/health`).catch(() => {});
    void import('./Bookings').catch(() => {});

    const triggerLiveSync = (bypassThrottle = false) => {
      const now = Date.now();
      if (!bypassThrottle && now - lastFocusSyncRef.current < 900) return;
      lastFocusSyncRef.current = now;
      latestSyncRef.current();
    };
    const handleFocus = () => triggerLiveSync(false);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') triggerLiveSync(false);
    };
    const handleUpdated = () => triggerLiveSync(true);
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'ab_pooling_sync_ts') triggerLiveSync(true);
    };
    const pollId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && getExploreMode() === 'pooling') {
        triggerLiveSync(false);
      }
    }, 8000);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('ab_pooling_updated', handleUpdated);
    window.addEventListener('ab_rentals_updated', handleUpdated);
    window.addEventListener('ab_dealer_rated', handleUpdated);
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(pollId);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('ab_pooling_updated', handleUpdated);
      window.removeEventListener('ab_rentals_updated', handleUpdated);
      window.removeEventListener('ab_dealer_rated', handleUpdated);
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibility);
      requestSeqRef.current++;
      const pending = searchRequest.current;
      searchRequest.current = null;
      pending?.abort();
      setLoading(false);
      setPoolLoading(false);
    };
  }, []);

  useEffect(() => {
    writeExplorePref('explore_location', location);
    writeExplorePref('explore_startDate', startDate);
    writeExplorePref('explore_endDate', endDate);
    writeExplorePref('explore_startTime', startTime);
    writeExplorePref('explore_endTime', endTime);
    writeExplorePref('explore_filters', JSON.stringify(filters));
    writeExplorePref('explore_hasSearched', hasSearched.toString());
  }, [location, startDate, endDate, startTime, endTime, filters, hasSearched]);

  useEffect(() => {
    writeExplorePref('explore_pool_from', poolFrom);
    writeExplorePref('explore_pool_to', poolTo);
    writeExplorePref('explore_pool_date', poolDate);
    writeExplorePref('explore_pool_from_coords', poolFromCoords ? JSON.stringify(poolFromCoords) : '');
    writeExplorePref('explore_pool_to_coords', poolToCoords ? JSON.stringify(poolToCoords) : '');
    writeExplorePref('explore_hasSearchedPooling', hasSearchedPooling.toString());
  }, [poolFrom, poolTo, poolDate, poolFromCoords, poolToCoords, hasSearchedPooling]);

  async function loadPoolingResults(
    from: string,
    to: string,
    date: string,
    fromCoords?: { lat: number; lng: number },
    toCoords?: { lat: number; lng: number },
    background = false,
    forceRefresh = false,
  ) {
    searchRequest.current?.abort();
    const request = new AbortController();
    searchRequest.current = request;
    const seq = ++requestSeqRef.current;
    const timeoutId = setTimeout(() => request.abort(), EXPLORE_REQUEST_TIMEOUT_MS);
    if (!background) setPoolLoading(true);
    const key = buildPoolKey(from, to, date);
    try {
      const instantFrom = fromCoords || (from ? findInstantCuratedArea(from) : undefined);
      const instantTo = toCoords || (to ? findInstantCuratedArea(to) : undefined);
      const raceFastCoords = (place: string, known?: { lat: number; lng: number }) =>
        known
          ? Promise.resolve(known)
          : Promise.race([
              resolveFastAreaCoords(place, undefined, request.signal),
              new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), 350)),
            ]);
      const [resolvedFrom, resolvedTo] = await Promise.all([
        from ? raceFastCoords(from, instantFrom) : Promise.resolve(fromCoords),
        to ? raceFastCoords(to, instantTo) : Promise.resolve(toCoords),
      ]);
      if (resolvedFrom && (!fromCoords || fromCoords.lat !== resolvedFrom.lat)) {
        setPoolFromCoords(resolvedFrom);
      }
      if (resolvedTo && (!toCoords || toCoords.lat !== resolvedTo.lat)) {
        setPoolToCoords(resolvedTo);
      }

      if (request.signal.aborted || seq !== requestSeqRef.current) return;

      const rides = await searchPoolingRides(
        {
          from,
          to,
          date,
          fromLat: resolvedFrom?.lat,
          fromLng: resolvedFrom?.lng,
          toLat: resolvedTo?.lat,
          toLng: resolvedTo?.lng,
        },
        request.signal,
        forceRefresh,
      );
      if (!request.signal.aborted && seq === requestSeqRef.current) {
        recentPoolRides = rides;
        recentPoolKey = key;
        writeExploreCache('explore_cached_pool_rides', key, rides);
        setPoolRides(rides);
      }
    } catch {
      // Keep any previously visible/cached rides intact on transient errors
    } finally {
      clearTimeout(timeoutId);
      if (seq === requestSeqRef.current || searchRequest.current === request) {
        if (searchRequest.current === request) searchRequest.current = null;
        setPoolLoading(false);
      }
    }
  }

  const handleConfirmPoolingSeatBook = () => {
    if (!bookingRide) return;
    let resolvedPhone = getSavedAccountPhone();
    if (!resolvedPhone) {
      const normalized = normalizeIndianPhoneNumber(bookingSeatPhone);
      if (!normalized) {
        setBookingSeatError('Enter a valid 10-digit Indian mobile number.');
        return;
      }
      resolvedPhone = normalized;
    }
    let resolvedUniEmail = getSavedUniversityEmail();
    if (!resolvedUniEmail) {
      const candidateUniEmail = bookingSeatUniversityEmail.trim().toLowerCase();
      if (!isValidUniversityEmail(candidateUniEmail)) {
        setBookingSeatError('Enter university mail id.');
        return;
      }
      resolvedUniEmail = candidateUniEmail;
    }
    const savedStudent = getSavedStudentCollegeDetails();
    const resolvedCollegeName = (savedStudent.collegeName || bookingSeatCollegeName).trim();
    const resolvedCollegeIdFront = (savedStudent.collegeIdFrontUrl || bookingSeatCollegeIdFront).trim();
    const resolvedCollegeIdBack = (savedStudent.collegeIdBackUrl || bookingSeatCollegeIdBack).trim();
    if (isUploadingPassengerId) {
      setBookingSeatError('Please wait for College ID verification to finish.');
      return;
    }
    if (!resolvedCollegeName) {
      setBookingSeatError('Enter your college or university name.');
      return;
    }
    if (!resolvedCollegeIdFront || !resolvedCollegeIdBack) {
      setBookingSeatError('Upload original front & back photos of your College ID card.');
      return;
    }
    setBookingSeatError('');
    const resolvedPickup = passengerPickup || routeFromPin;
    const resolvedDrop = passengerDrop || routeToPin;
    const activeMileage =
      typeof bookingRide.mileageKmpl === 'number' && bookingRide.mileageKmpl >= 4
        ? bookingRide.mileageKmpl
        : DEFAULT_MILEAGE_KMPL[bookingRide.vehicleType];
    const activeFuelPrice =
      typeof bookingRide.fuelPricePerLitre === 'number' && bookingRide.fuelPricePerLitre > 0
        ? bookingRide.fuelPricePerLitre
        : resolveIndianCityFuelInstant({ fromText: bookingRide.from }).pricePerLitre;
    const liveFarePerSeat =
      resolvedPickup && resolvedDrop
        ? calculateFuelShareInr(
            calculateRoadAdjustedHaversineKm(resolvedPickup.lat, resolvedPickup.lng, resolvedDrop.lat, resolvedDrop.lng),
            activeMileage,
            activeFuelPrice,
            bookingRide.totalSeats
          )
        : bookingRide.pricePerSeat;
    const { updatedRide } = bookPoolingRideOptimistic(
      bookingRide,
      seatCount,
      {
        passengerPhone: resolvedPhone,
        passengerUniversityEmail: resolvedUniEmail,
        passengerCollegeName: resolvedCollegeName,
        passengerCollegeIdFrontUrl: resolvedCollegeIdFront,
        passengerCollegeIdBackUrl: resolvedCollegeIdBack,
        pricePerSeatOverride: liveFarePerSeat,
        ...(resolvedPickup
          ? {
              pickupLocation: resolvedPickup.address || compactPlaceLabel(bookingRide.from),
              pickupLat: resolvedPickup.lat,
              pickupLng: resolvedPickup.lng,
            }
          : { pickupLocation: compactPlaceLabel(bookingRide.from) }),
        ...(resolvedDrop
          ? {
              dropLocation: resolvedDrop.address || compactPlaceLabel(bookingRide.to),
              dropLat: resolvedDrop.lat,
              dropLng: resolvedDrop.lng,
            }
          : { dropLocation: compactPlaceLabel(bookingRide.to) }),
      }
    );
    setNeedsBookingPhone(false);
    setNeedsBookingUniversityEmail(false);
    setNeedsBookingCollegeName(false);
    setNeedsBookingCollegeIdFront(false);
    setNeedsBookingCollegeIdBack(false);
    setPoolRides(prev => {
      const next = prev.map(r => (r.id === updatedRide.id ? updatedRide : r)).filter(r => r.availableSeats > 0);
      recentPoolRides = next;
      return next;
    });
    setBookingRide(null);
    navigate('/bookings');
  };

  const [selectedDealer, setSelectedDealer] = useState<Dealer | null>(null);
  const [detailCar, setDetailCar] = useState<Car | null>(null);
  const [bookingCar, setBookingCar] = useState<Car | null>(null);

  const performSearch = async (
    loc: string, 
    start: string, 
    end: string, 
    sTime: string = startTime, 
    eTime: string = endTime, 
    activeFilters: any = filters,
    userCoords?: { lat: number; lng: number },
    vType: 'cars' | 'bikes' = vehicleType
  ) => {
    setLocation(loc);
    if (loc) {
      const previousLocation = localStorage.getItem('ab_search_location');
      if (previousLocation?.trim().toLowerCase() !== loc.trim().toLowerCase()) {
        localStorage.removeItem('ab_search_lat');
        localStorage.removeItem('ab_search_lng');
      }
      localStorage.setItem('ab_search_location', loc);
      localStorage.setItem('userLocation', loc);
    }
    if (userCoords) {
      localStorage.setItem('ab_search_lat', userCoords.lat.toString());
      localStorage.setItem('ab_search_lng', userCoords.lng.toString());
    }
    setStartDate(start);
    setEndDate(end);
    setStartTime(sTime);
    setEndTime(eTime);
    setHasSearched(true);
    setVehicleType(vType);
    sessionStorage.setItem('explore_vehicle_type', vType);
    
    if (!loc || !start || !end) {
      return; // Wait for full criteria
    }

    const nextKey = buildRentalsKey(loc, start, end, activeFilters, vType, sTime, eTime);
    const cached = readExploreCache<Dealer>('explore_cached_dealers', nextKey);
    if (cached !== undefined) {
      recentDealers = cached;
      recentRentalsKey = nextKey;
      setDealers(cached);
    }
    await loadResults(loc, start, end, { ...activeFilters, vehicleType: vType, startTime: sTime, endTime: eTime }, userCoords, cached !== undefined, true);
  };

  const handleApplyFilters = (newFilters: any) => {
    setFilters(newFilters);
    setIsFilterOpen(false);
    if (location && startDate && endDate) {
      performSearch(location, startDate, endDate, startTime, endTime, newFilters, undefined, vehicleType);
    }
  };

  const formatDateDisplay = () => {
    if (!startDate) return 'Select dates';
    if (endDate && endDate !== startDate) {
      return `${formatDateDDMMYYYY(startDate)} – ${formatDateDDMMYYYY(endDate)}`;
    }
    return formatDateDDMMYYYY(startDate);
  };

  const formatTimeDisplay = () => {
    if (!startDate || !startTime) return '';
    if (endTime && endTime !== startTime) {
      return `• ${startTime} – ${endTime}`;
    }
    return `• ${startTime}`;
  };

  const getDaysCount = () => {
    if (!startDate || !endDate) return 1;
    const [y1, m1, d1] = startDate.split('-').map(Number);
    const [y2, m2, d2] = endDate.split('-').map(Number);
    const t1 = new Date(y1, m1 - 1, d1).getTime();
    const t2 = new Date(y2, m2 - 1, d2).getTime();
    return Math.max(1, Math.round((t2 - t1) / (1000 * 3600 * 24)));
  };

  const activeHasSearched = searchMode === 'pooling' ? hasSearchedPooling : hasSearched;
  const visiblePoolRides = poolRides.filter(
    r => r.status === 'ACTIVE' && r.availableSeats > 0 && !isPoolingRideExpired(r.date, r.time)
  );

  const resetExploreScroll = () => {
    const snapTop = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      const mainEl = document.querySelector('main');
      if (mainEl) mainEl.scrollTop = 0;
    };
    snapTop();
    requestAnimationFrame(snapTop);
    setTimeout(snapTop, 60);
  };

  const handlePullRefresh = async () => {
    const mode = getExploreMode();
    setSearchMode(mode);
    if (mode === 'pooling') {
      if (poolFrom && poolTo && poolDate && hasSearchedPooling) {
        await loadPoolingResults(poolFrom, poolTo, poolDate, poolFromCoords, poolToCoords, true, true);
      } else {
        await searchPoolingRides({}, undefined, true).catch(() => []);
      }
      return;
    }
    if (location && startDate && endDate && hasSearched) {
      await loadResults(
        location,
        startDate,
        endDate,
        { ...filters, vehicleType, startTime, endTime },
        undefined,
        true,
        true
      );
    } else {
      await searchDealers('', '', '', { vehicleType }, undefined, undefined, true).catch(() => []);
    }
  };

  return (
    <PullToRefresh
      onRefresh={handlePullRefresh}
      disabled={isSearchOpen || isFilterOpen || Boolean(selectedDealer || detailCar || bookingCar || bookingRide)}
    >
    <div className="min-h-screen bg-[#1E1E1E] text-white">
      {/* Sticky Header - only shown when searched */}
      {activeHasSearched && (
        <div 
          className="sticky top-0 z-40 bg-[#1E1E1E] px-5 pb-3 border-b border-gray-800"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <div className="max-w-md mx-auto w-full space-y-2 sm:space-y-0">
            {searchMode === 'pooling' ? (
              /* Boxy Pooling Header Bar showing From, To, and Day Date Month */
              <div className="flex items-center justify-center">
                  <button
                    onClick={openSearch}
                    className="bg-[#2A2A2A] border border-[#343438] rounded-2xl px-3.5 py-2 flex items-center justify-between gap-3 transition-colors duration-75 hover:bg-[#333333] active:scale-[0.985] min-w-0 max-w-md w-full cursor-pointer text-left"
                  >
                  <div className="min-w-0 flex-1">
                    {poolFrom && poolTo ? (
                      <div className="grid grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-0.5 min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 shrink-0">
                          From
                        </span>
                        <span className="text-white font-bold text-xs leading-tight truncate">
                          {compactPlaceLabel(poolFrom)}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 shrink-0">
                          To
                        </span>
                        <span className="text-gray-300 font-semibold text-xs leading-tight truncate">
                          {compactPlaceLabel(poolTo)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-white font-semibold text-xs">Search Pooling</span>
                    )}
                  </div>
                  {(() => {
                    const box = formatPoolDateBox(poolDate);
                    if (!box) return null;
                    return (
                      <div className="px-2.5 py-1 rounded-xl bg-[#2B5CE0] text-white shrink-0 text-center leading-tight">
                        <span className="text-[10px] font-bold uppercase tracking-wider opacity-90 block">
                          {box.weekday}
                        </span>
                        <span className="text-xs font-extrabold whitespace-nowrap block">
                          {box.dayMonth}
                        </span>
                      </div>
                    );
                  })()}
                </button>
              </div>
            ) : !location || !startDate || !endDate ? (
              /* Single Search Bar on Find your ride page */
              <div className="flex justify-center">
                <button 
                  onClick={openSearch}
                  className="bg-[#2A2A2A] border border-[#343438] rounded-full px-6 py-2.5 flex items-center justify-center gap-2.5 hover:bg-[#333333] active:scale-[0.985] transition-colors duration-75 h-11 min-w-[170px] cursor-pointer group"
                >
                  <Search size={18} className="text-white shrink-0" />
                  <span className="text-gray-200 font-semibold text-sm tracking-wide">
                    Search
                  </span>
                </button>
              </div>
            ) : (
              /* Compact Header Bar: Date/Time Pill & Filters Button centered */
              <div className="flex items-center justify-center gap-2">
                <button 
                  onClick={openSearch}
                  className="bg-[#2A2A2A] border border-[#343438] rounded-full px-3.5 py-1.5 flex items-center justify-center gap-2 transition-colors duration-75 hover:bg-[#333333] active:scale-[0.985] h-11 min-w-0 max-w-[310px] group cursor-pointer"
                >
                  <Calendar size={15} className="text-white shrink-0" />
                  <span className="text-gray-200 font-semibold text-xs truncate">
                    {compactPlaceLabel(location)} &bull; {formatDateDisplay()} {formatTimeDisplay()}
                  </span>
                  {startDate && endDate && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#1E1E1E] text-gray-300 border border-gray-700 shrink-0">
                      {getDaysCount()}d
                    </span>
                  )}
                </button>

                {/* Filters Button */}
                <button 
                  onClick={(e) => {
                    (e.currentTarget as HTMLButtonElement).blur();
                    setIsFilterOpen(true);
                  }}
                  className="w-10 h-10 flex items-center justify-center text-gray-300 hover:text-white transition-all active:scale-[0.98] shrink-0 cursor-pointer"
                  aria-label="Filters"
                >
                  <SlidersHorizontal size={18} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      
      {/* Main Content Area */}
      <div 
        className="max-w-md mx-auto w-full px-5 py-4 pb-8"
        style={!activeHasSearched ? { paddingTop: 'calc(env(safe-area-inset-top, 0px) + 2rem)' } : undefined}
      >
        {!activeHasSearched ? (
          <div className="flex flex-col items-center justify-center min-h-[70vh] text-center px-4 select-none">
            {/* 0% Platform Fee 1080p 4x4 Truck Illustration with Ultra-Crisp Vector Overlay */}
            <div className="relative w-full max-w-[320px] sm:max-w-[356px] aspect-video mb-4 select-none">
              <img
                src={heroArtwork}
                alt="Find your ride"
                width={1920}
                height={1080}
                loading="eager"
                decoding="sync"
                className="block w-full h-full object-contain pointer-events-none"
              />
              <svg
                viewBox="0 0 1920 1080"
                className="absolute inset-0 w-full h-full pointer-events-none"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                {/* Symmetric straight metallic vertical rods anchored cleanly onto bed rail and hood */}
                <rect x="516" y="232" width="18" height="278" fill="#7C7E84" />
                <rect x="521" y="232" width="5" height="278" fill="#9FA2A8" />
                <rect x="1376" y="232" width="18" height="278" fill="#7C7E84" />
                <rect x="1381" y="232" width="5" height="278" fill="#9FA2A8" />

                {/* Left spark quotes */}
                <line x1="340" y1="62" x2="412" y2="112" stroke="white" strokeWidth="16" strokeLinecap="round" />
                <line x1="328" y1="152" x2="412" y2="152" stroke="white" strokeWidth="16" strokeLinecap="round" />

                {/* Right spark quotes */}
                <line x1="1570" y1="62" x2="1498" y2="112" stroke="white" strokeWidth="16" strokeLinecap="round" />
                <line x1="1582" y1="152" x2="1498" y2="152" stroke="white" strokeWidth="16" strokeLinecap="round" />

                {/* Vibrant Blue Card with Smooth Rounded Edges */}
                <rect x="455" y="18" width="1000" height="220" rx="56" fill="#2B5CE0" />

                {/* Razor-Sharp Vector Text */}
                <text
                  x="955"
                  y="158"
                  fill="white"
                  fontFamily="Manrope, sans-serif"
                  fontSize="88"
                  fontWeight="800"
                  textAnchor="middle"
                  letterSpacing="-0.01em"
                >
                  ₹0 platform fee
                </text>
              </svg>
            </div>

            {/* Find your ride . Title */}
            <h1 className="text-[32px] sm:text-4xl font-bold mb-7 text-white tracking-tight">
              Find your ride <span className="inline-block">.</span>
            </h1>

            {/* Pill Search Button */}
            <button 
              onClick={openSearch}
              className="bg-[#242424] hover:bg-[#2C2C2C] border border-white/10 rounded-full px-8 py-3.5 flex items-center justify-center gap-3 shadow-2xl active:scale-[0.985] transition-all duration-150 min-w-[210px] cursor-pointer group"
            >
              <Search size={20} className="text-white shrink-0" />
              <span className="text-white font-medium text-base tracking-wide">
                Search
              </span>
            </button>

            {!isSignedIn() && (
              <button
                type="button"
                onClick={() => signInThen('/pooling/onboard')}
                className="mt-3 bg-[#242424] hover:bg-[#2C2C2C] border border-white/10 rounded-full px-8 py-3.5 min-w-[210px] text-white font-medium text-base tracking-wide active:scale-[0.985] transition-all duration-150 cursor-pointer"
              >
                Host a ride
              </button>
            )}
          </div>
        ) : searchMode === 'pooling' ? (
          <div className="space-y-4">
            {showPoolSkeleton ? (
              <ExploreResultsSkeleton />
            ) : poolLoading && visiblePoolRides.length === 0 ? null : visiblePoolRides.length === 0 ? (
              <div className="text-center bg-[#2A2A2A] rounded-2xl py-8 px-6 border border-gray-700 max-w-md mx-auto">
                <h3 className="text-xl font-bold mb-2 text-white">No pooling rides found</h3>
                <p className="text-sm text-gray-400 leading-relaxed">
                  Try another route or travel date to find verified student rides.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5">
                {visiblePoolRides.map((ride) => (
                  <div
                    key={ride.id}
                    className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-4 hover:border-gray-700 transition-colors shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      {/* Crisp route timeline matching rental/ride aesthetic */}
                      <div className="min-w-0 flex-1 flex items-start gap-2.5">
                        <div className="flex flex-col items-center pt-1.5 shrink-0">
                          <span className="w-2 h-2 rounded-full bg-white" />
                          <div className="h-4 border-l-2 border-dashed border-gray-600 my-1" />
                          <svg
                            className="w-3 h-3 text-gray-200"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2.2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <polygon points="3 11 22 2 13 21 11 13 3 11" />
                          </svg>
                        </div>
                        <div className="min-w-0 flex-1 space-y-2.5">
                          <p className="text-[15px] font-bold text-white truncate">
                            {compactPlaceLabel(ride.from)}
                          </p>
                          <p className="text-[15px] font-bold text-white truncate">
                            {compactPlaceLabel(ride.to)}
                          </p>
                        </div>
                      </div>

                      {/* Price */}
                      <div className="text-right shrink-0">
                        <span className="text-xl font-extrabold text-white block leading-tight">
                          ₹{ride.pricePerSeat}
                        </span>
                        <span className="text-[11px] text-gray-400 block">per seat</span>
                      </div>
                    </div>

                    {/* Clearly visible Day, Time & Seats row */}
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-xs font-semibold text-white">
                        {formatShortPoolDate(ride.date)} &bull; {ride.time}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-[#2B5CE0] text-white text-[11px] font-bold shrink-0">
                        {ride.availableSeats} {ride.availableSeats === 1 ? 'seat' : 'seats'} left
                      </span>
                    </div>

                    <div className="h-px bg-gray-800/80" />

                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <span className="text-xs font-semibold text-white truncate block">
                          {ride.hostName}
                        </span>
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={
                              ride.vehicleType === 'scooty'
                                ? poolScootyImg
                                : ride.vehicleType === 'bike'
                                ? poolBikeImg
                                : poolCarImg
                            }
                            alt={ride.vehicleType === 'scooty' ? 'Scooty' : ride.vehicleType === 'bike' ? 'Bike' : 'Car'}
                            loading="eager"
                            decoding="sync"
                            className="h-7 w-11 object-contain mix-blend-screen shrink-0 pointer-events-none select-none"
                          />
                          {(ride.vehicleManufacturer || ride.vehicleModel) && (
                            <div className="flex flex-col justify-center leading-[1.2] min-w-0">
                              {ride.vehicleManufacturer && (
                                <span className="text-[10.5px] font-medium text-gray-300 truncate">
                                  {ride.vehicleManufacturer}
                                </span>
                              )}
                              {ride.vehicleModel && (
                                <span className="text-[10px] text-gray-400 truncate">
                                  {ride.vehicleModel}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        {ride.rcNumber && <RcPlateBadge plateNumber={ride.rcNumber} size="sm" />}
                      </div>
                      <button
                        type="button"
                        onClick={() => openRideModal(ride)}
                        className="px-7 py-2.5 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] text-sm font-extrabold uppercase tracking-wide text-white transition-all shrink-0 shadow-md shadow-black/40 border-b-[3px] border-[#18389A] active:border-b-0 active:translate-y-[2px]"
                      >
                        BOOK
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Search Criteria Validation */}
            {(!location || !startDate || !endDate) ? (
              <div className="text-center pt-20">
                <p className="text-gray-400 text-lg">Please select a location and both pickup and return dates.</p>
                <button 
                  onClick={openSearch}
                  className="mt-4 text-[#2B5CE0] font-bold underline"
                >
                  Complete Search Criteria
                </button>
              </div>
            ) : (
              <>
                {showSkeleton ? (
                  <ExploreResultsSkeleton />
                ) : (
                  <>
                    <div className="mb-4">
                      <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-0.5">Available near</span>
                      <h2 className="text-base sm:text-lg font-bold text-white leading-snug">{location}</h2>
                    </div>
                    
                    {searchError && (
                      <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-gray-700 px-3 py-2 text-sm text-gray-300">
                        Could not load search results.
                        <button type="button" onClick={() => void performSearch(location, startDate, endDate)} className="font-semibold text-blue-400">
                          Retry
                        </button>
                      </div>
                    )}
                    {dealers.length === 0 && (searchError || loading) ? null : dealers.length === 0 ? (
                      <div className="text-center bg-[#2A2A2A] rounded-2xl py-8 px-6 border border-gray-700 max-w-md mx-auto">
                        <h3 className="text-xl font-bold mb-2 text-white">
                          {vehicleType === 'bikes' ? 'No bike rentals found' : 'No car dealers found'}
                        </h3>
                        <p className="text-sm text-gray-400 leading-relaxed">
                          Try changing your location, dates, or filters.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-4">
                        {dealers.map((dealer, index) => (
                          <DealerCard 
                            key={dealer.id} 
                            dealer={dealer}
                            prioritizePhoto={index === 0}
                            onClick={() => setSelectedDealer(dealer)} 
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>

      <SearchModal 
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        initialVehicleType={vehicleType}
        initialSearchMode={
          (searchMode === 'pooling' && hasSearchedPooling) ||
          (searchMode === 'rentals' && hasSearched)
            ? searchMode
            : null
        }
        onPoolingSearch={({ from, to, date, fromCoords, toCoords }) => {
          setExploreMode('pooling');
          setSearchMode('pooling');
          setPoolFrom(from);
          setPoolTo(to);
          setPoolDate(date);
          setPoolFromCoords(fromCoords);
          setPoolToCoords(toCoords);
          setHasSearchedPooling(true);
          resetExploreScroll();
          const poolKey = buildPoolKey(from, to, date);
          const cached = readExploreCache<PoolingRide>('explore_cached_pool_rides', poolKey);
          if (cached !== undefined) {
            recentPoolRides = cached;
            recentPoolKey = poolKey;
            setPoolRides(
              cached.filter(r => r.status === 'ACTIVE' && r.availableSeats > 0 && !isPoolingRideExpired(r.date, r.time))
            );
          }
          void loadPoolingResults(from, to, date, fromCoords, toCoords, cached !== undefined, true);
        }}
        onSearch={(loc, start, end, sTime, eTime, coords, vType) => {
          setExploreMode('rentals');
          setSearchMode('rentals');
          const resolvedType = vType || vehicleType;
          let resolvedFilters = filters;
          if (vType) {
            writeExplorePref('explore_vehicle_type', vType);
            setVehicleType(vType);
            if (vType !== vehicleType) {
              resolvedFilters = {
                ...filters,
                seats: '',
                manufacturer: '',
                model: '',
                maxPrice: vType === 'bikes' ? 5000 : 20000
              };
              setFilters(resolvedFilters);
            }
          }
          resetExploreScroll();
          performSearch(loc, start, end, sTime || '', eTime || '', resolvedFilters, coords, resolvedType);
        }}
      />

      {bookingRide && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4"
          onClick={() => setBookingRide(null)}
        >
          <div
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[#1E1E1E] border border-gray-800 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">Route &amp; Seat Booking</h3>
                <button
                  type="button"
                  onClick={() => setBookingRide(null)}
                  className="px-3 py-1 rounded-full bg-[#2A2A2A] text-xs font-semibold text-gray-300 shrink-0"
                >
                  Close
                </button>
              </div>
              <p className="text-xs text-white/95 font-medium leading-snug break-words">
                {compactPlaceLabel(bookingRide.from)} <span className="text-[#60A5FA] mx-0.5">→</span> {compactPlaceLabel(bookingRide.to)}
              </p>
              <p className="text-[11px] text-gray-400">
                {formatShortPoolDate(bookingRide.date)} &bull; {bookingRide.time}
              </p>
            </div>

            {routePinLoading && (!routeFromPin || !routeToPin) ? (
              <div className="h-48 rounded-2xl border border-gray-800 bg-[#141418] flex items-center justify-center text-xs text-gray-400">
                Loading route map…
              </div>
            ) : (routeFromPin || routeToPin) ? (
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
                  onChangePassengerDropPoint={(pt) => {
                    hasTouchedDropRef.current = true;
                    setPassengerDrop(pt);
                  }}
                  fromLabel={compactPlaceLabel(bookingRide.from)}
                  toLabel={compactPlaceLabel(bookingRide.to)}
                  heightClass="h-48"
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
                          onClick={() => {
                            hasTouchedDropRef.current = true;
                            setPassengerDrop(null);
                          }}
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
            ) : null}

            <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-white block">Seats to book</span>
                <span className="text-[11px] text-gray-400">{bookingRide.availableSeats} available</span>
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
                  disabled={seatCount >= bookingRide.availableSeats}
                  onClick={() => setSeatCount(c => Math.min(bookingRide.availableSeats, c + 1))}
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
                  idPrefix="explore-booking"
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
                    if (bookingSeatError) setBookingSeatError('');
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
                      typeof bookingRide.mileageKmpl === 'number' && bookingRide.mileageKmpl >= 4
                        ? bookingRide.mileageKmpl
                        : DEFAULT_MILEAGE_KMPL[bookingRide.vehicleType];
                    const fuelPrice =
                      typeof bookingRide.fuelPricePerLitre === 'number' && bookingRide.fuelPricePerLitre > 0
                        ? bookingRide.fuelPricePerLitre
                        : resolveIndianCityFuelInstant({ fromText: bookingRide.from }).pricePerLitre;
                    return calculateFuelShareInr(
                      calculateRoadAdjustedHaversineKm(p.lat, p.lng, d.lat, d.lng),
                      mileage,
                      fuelPrice,
                      bookingRide.totalSeats
                    );
                  }
                  return bookingRide.pricePerSeat;
                })()).toLocaleString('en-IN')}
              </span>
            </div>

            {bookingSeatError && (
              <p className="text-xs text-red-400 text-center">{bookingSeatError}</p>
            )}

            <button
              type="button"
              disabled={isUploadingPassengerId}
              onClick={handleConfirmPoolingSeatBook}
              className="w-full py-3 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-sm font-bold transition-colors disabled:opacity-50"
            >
              {isUploadingPassengerId ? 'Verifying ID…' : `Confirm ${seatCount} ${seatCount === 1 ? 'Seat' : 'Seats'}`}
            </button>
          </div>
        </div>
      )}

      <FilterModal 
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        onApply={handleApplyFilters}
        currentFilters={filters}
        vehicleType={vehicleType}
      />

      {selectedDealer && (
        <DealerView 
          dealer={dealers.find(dealer => dealer.id === selectedDealer.id) || selectedDealer}
          onBack={() => setSelectedDealer(null)}
          onCarClick={(car) => setDetailCar(car)}
        />
      )}

      {detailCar && !bookingCar && (
        <CarDetailModal 
          car={detailCar}
          onClose={() => setDetailCar(null)}
          onBook={() => {
            if (!isSignedIn()) {
              signInThen('/explore');
              return;
            }
            setBookingCar(detailCar);
          }}
        />
      )}

      {bookingCar && (
        <Suspense fallback={<div role="status" className="fixed inset-x-0 bottom-0 z-50 bg-[#242424] p-4 text-center text-sm text-gray-200">Loading booking…</div>}>
          <BookingModal car={bookingCar} startDate={startDate} endDate={endDate} startTime={startTime} endTime={endTime} onClose={() => setBookingCar(null)} />
        </Suspense>
      )}
    </div>
    </PullToRefresh>
  );
}
