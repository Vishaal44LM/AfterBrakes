import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { Navigation } from 'lucide-react';
import AfterBrakesWordmark from '../../components/common/AfterBrakesWordmark';
import PhoneInput from '../../components/common/PhoneInput';
import RcPlateBadge from '../../components/common/RcPlateBadge';
import UpiIdInput from '../../components/common/UpiIdInput';
import PoolingRouteMap from '../../components/pooling/PoolingRouteMap';
import { normalizeIndianPhoneNumber } from '../../utils/countryPhoneUtils';
import { verifyDocumentDetailed } from '../../utils/documentOcr';
import { DocumentUploadError, uploadPrivateDocument } from '../../utils/storageService';
import { getDealerProfile } from '../../services/dealerService';
import { findAreas, findColleges, findInstantCuratedArea, type AreaSuggestion } from '../../services/areaSearch';
import { fetchLiveUserLocation } from '../../services/deliveryService';
import {
  MIN_MILEAGE_KMPL,
  readSavedMileageKmplOrEmpty,
  resolveAccurateCityFuelInfo,
  resolveIndianCityFuelInstant,
  saveMileageKmpl,
  type CityFuelInfo,
} from '../../utils/fuelPricing';
import {
  createPoolingRideOptimistic,
  getMyPoolingRides,
  getPoolingProfile,
  getSavedAccountPhone,
  getSavedStudentCollegeDetails,
  getSavedUniversityEmail,
  isValidUniversityEmail,
  readCachedMyRides,
  readSavedPoolingRcNumber,
  savePoolingProfile,
  savePoolingRcNumber,
} from '../../services/poolingService';
import {
  getPoolingManufacturers,
  getPoolingModels,
} from '../../constants/poolingVehicleData';

const DEFAULT_TIME_OPTIONS = [
  '06:00 AM', '06:30 AM', '07:00 AM', '07:30 AM', '08:00 AM', '08:30 AM',
  '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM',
  '12:00 PM', '12:30 PM', '01:00 PM', '01:30 PM', '02:00 PM', '02:30 PM',
  '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM', '05:00 PM', '05:30 PM',
  '06:00 PM', '06:30 PM', '07:00 PM', '07:30 PM', '08:00 PM', '08:30 PM',
  '09:00 PM', '09:30 PM', '10:00 PM',
];

function getLocalDateIsoOffset(offsetDays = 0): string {
  const now = new Date();
  now.setDate(now.getDate() + offsetDays);
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getLocalTodayIso(): string {
  return getLocalDateIsoOffset(0);
}

function parseTimeOptionMinutes(label: string): number {
  const match = label.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return -1;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const period = match[3].toUpperCase();
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

function getAvailableTimeOptionsForDate(isoDate: string, now: Date = new Date()): string[] {
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (!isoDate || isoDate > todayIso) {
    return DEFAULT_TIME_OPTIONS;
  }
  if (isoDate < todayIso) {
    return [];
  }
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  return DEFAULT_TIME_OPTIONS.filter((t) => parseTimeOptionMinutes(t) > currentMinutes);
}

function getInitialRideSchedule(): { date: string; time: string } {
  const now = new Date();
  const todayIso = getLocalDateIsoOffset(0);
  const todayOptions = getAvailableTimeOptionsForDate(todayIso, now);
  if (todayOptions.length > 0) {
    return {
      date: todayIso,
      time: todayOptions.includes('11:00 AM') ? '11:00 AM' : todayOptions[0],
    };
  }
  return {
    date: getLocalDateIsoOffset(1),
    time: DEFAULT_TIME_OPTIONS[0],
  };
}

function formatRideDateLabel(isoDate: string): string {
  if (!isoDate) return 'Select date';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
}

function readCachedPoolingProfile(): Record<string, string> | null {
  try {
    const raw = localStorage.getItem('ab_pooling_profile');
    return raw ? (JSON.parse(raw) as Record<string, string>) : null;
  } catch {
    return null;
  }
}

export default function PoolingOnboarding() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isAddRideMode = searchParams.get('mode') === 'addRide' || searchParams.get('step') === '2';
  const isAccountDetailsMode = searchParams.get('mode') === 'account';

  const cachedProfile = readCachedPoolingProfile();
  const [step, setStep] = useState<1 | 2>(() => (isAddRideMode && !isAccountDetailsMode ? 2 : 1));
  const [errorMessage, setErrorMessage] = useState('');
  const [invalidFields, setInvalidFields] = useState<Set<string>>(new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Page 1 Verification state (hydrated immediately from local cache)
  const [fullName, setFullName] = useState(() => {
    if (cachedProfile?.name?.trim()) return cachedProfile.name.trim();
    try {
      const p = JSON.parse(localStorage.getItem('ab_user_profile') || '{}');
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      return String(p.name || u.name || '').trim();
    } catch {
      return '';
    }
  });
  const cachedStudent = getSavedStudentCollegeDetails();
  const [phone, setPhone] = useState(() => cachedProfile?.phone || getSavedAccountPhone());
  const [universityEmail, setUniversityEmail] = useState(() => cachedProfile?.universityEmail || getSavedUniversityEmail());
  const [collegeName, setCollegeName] = useState(() => cachedProfile?.collegeName || cachedStudent.collegeName || '');
  const [collegeSuggestions, setCollegeSuggestions] = useState<string[]>([]);
  const [isSearchingCollege, setIsSearchingCollege] = useState(false);
  const [showCollegeSuggestions, setShowCollegeSuggestions] = useState(false);
  const [collegeIdFrontUrl, setCollegeIdFrontUrl] = useState(() => cachedProfile?.collegeIdFrontUrl || cachedStudent.collegeIdFrontUrl || '');
  const [collegeIdBackUrl, setCollegeIdBackUrl] = useState(() => cachedProfile?.collegeIdBackUrl || cachedStudent.collegeIdBackUrl || '');
  const [dlUrl, setDlUrl] = useState(() => cachedProfile?.dlUrl || '');
  const [dlBackUrl, setDlBackUrl] = useState(() => cachedProfile?.dlBackUrl || '');
  const [upiId, setUpiId] = useState(() => cachedProfile?.upiId || '');

  const [isUploadingFront, setIsUploadingFront] = useState(false);
  const [isUploadingBack, setIsUploadingBack] = useState(false);
  const [frontError, setFrontError] = useState('');
  const [backError, setBackError] = useState('');
  const [isDlVerifying, setIsDlVerifying] = useState(false);
  const [isDlBackVerifying, setIsDlBackVerifying] = useState(false);
  const [dlError, setDlError] = useState('');
  const [dlBackError, setDlBackError] = useState('');

  // Page 2 Create Ride state
  const [fromLocation, setFromLocation] = useState('');
  const [toLocation, setToLocation] = useState('');
  const [fromArea, setFromArea] = useState<AreaSuggestion | null>(null);
  const [toArea, setToArea] = useState<AreaSuggestion | null>(null);
  const [activeField, setActiveField] = useState<'from' | 'to' | null>(null);
  const [suggestions, setSuggestions] = useState<AreaSuggestion[]>([]);
  const [isSearchingArea, setIsSearchingArea] = useState(false);
  const [isLocatingFrom, setIsLocatingFrom] = useState(false);

  const [vehicleType, setVehicleType] = useState<'' | 'car' | 'bike' | 'scooty'>('');
  const [vehicleManufacturer, setVehicleManufacturer] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [mileageInput, setMileageInput] = useState<string>('');
  const [rcNumber, setRcNumber] = useState(() => (readSavedPoolingRcNumber() || readCachedMyRides()[0]?.rcNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, ''));
  const [initialSchedule] = useState(() => getInitialRideSchedule());
  const [rideDate, setRideDate] = useState(initialSchedule.date);
  const [rideTime, setRideTime] = useState(initialSchedule.time);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const availableTimeOptions = getAvailableTimeOptionsForDate(rideDate, new Date(nowTick));
  const effectiveRideTime = availableTimeOptions.includes(rideTime)
    ? rideTime
    : (availableTimeOptions[0] || '');

  useEffect(() => {
    if (step !== 2) return;
    const interval = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(interval);
  }, [step]);
  const [fuelInfo, setFuelInfo] = useState<CityFuelInfo>(() =>
    resolveIndianCityFuelInstant({ fromText: '' })
  );
  const [seats, setSeats] = useState<number>(2);
  const [mapPinTarget, setMapPinTarget] = useState<'from' | 'to'>('from');
  const activeVehicleKind: 'car' | 'bike' | 'scooty' = vehicleType || 'car';
  const isTwoWheeler = vehicleType === 'bike' || vehicleType === 'scooty';
  const minMileageKmpl = MIN_MILEAGE_KMPL[activeVehicleKind];
  const parsedMileage = parseFloat(mileageInput);
  const manufacturerOptions = vehicleType ? getPoolingManufacturers(vehicleType) : [];
  const modelOptions = vehicleType && vehicleManufacturer ? getPoolingModels(vehicleType, vehicleManufacturer) : [];
  const dateInputRef = useRef<HTMLInputElement>(null);
  const docUploadSeqRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const resolveCityFuel = async () => {
      let f = fromArea;
      let t = toArea;
      if (!f && fromLocation.trim().length >= 3) {
        const instantF = findInstantCuratedArea(fromLocation.trim());
        if (instantF) f = { name: instantF.name, lat: instantF.lat, lng: instantF.lng };
      }
      if (!t && toLocation.trim().length >= 3) {
        const instantT = findInstantCuratedArea(toLocation.trim());
        if (instantT) t = { name: instantT.name, lat: instantT.lat, lng: instantT.lng };
      }
      const activeCoords = f ? { lat: f.lat, lng: f.lng } : t ? { lat: t.lat, lng: t.lng } : undefined;
      const resolvedFuel = await resolveAccurateCityFuelInfo({
        fromText: fromLocation,
        toText: toLocation,
        coords: activeCoords,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setFuelInfo(resolvedFuel);
      }
    };

    const instantCity = resolveIndianCityFuelInstant({
      fromText: fromLocation,
      toText: toLocation,
      coords: fromArea ? { lat: fromArea.lat, lng: fromArea.lng } : toArea ? { lat: toArea.lat, lng: toArea.lng } : undefined,
    });
    setFuelInfo(instantCity);

    if (fromArea || toArea) {
      void resolveCityFuel();
    } else if (fromLocation.trim().length >= 3 || toLocation.trim().length >= 3) {
      timer = setTimeout(() => {
        void resolveCityFuel();
      }, 350);
    }

    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [fromArea, toArea, fromLocation, toLocation]);

  // Slide to create ride state (Pointer capture + GPU translate3d)
  const sliderTrackRef = useRef<HTMLDivElement>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const slideProgressRef = useRef<number>(0);
  const [slideProgress, setSlideProgress] = useState(0); // 0 to 1
  const [isDraggingSlide, setIsDraggingSlide] = useState(false);
  const [rideCreated, setRideCreated] = useState(false);
  const [isExitingToDashboard, setIsExitingToDashboard] = useState(false);
  const redirectTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  useEffect(() => {
    const timers = redirectTimersRef.current;
    return () => {
      timers.forEach((timerId) => clearTimeout(timerId));
      timers.length = 0;
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    setErrorMessage('');
    setInvalidFields(new Set());
    if (step === 2) {
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
      void fetch(`${apiBase}/health`).catch(() => {});
      void import('./PoolingDashboard').catch(() => {});
    }
  }, [step]);

  useEffect(() => {
    getDealerProfile()
      .then(({ isDealer, isPendingReview }) => {
        if (isDealer || isPendingReview) {
          navigate('/profile', { replace: true });
        }
      })
      .catch(() => {});
  }, [navigate]);

  useEffect(() => {
    getPoolingProfile().then(({ hasProfile, profile, prefill }) => {
      if (profile?.name) setFullName(profile.name);
      else if (prefill?.name) setFullName(prev => prev.trim() || prefill.name!);

      if (profile?.phone) setPhone(profile.phone);
      else if (prefill?.phone) setPhone(prev => prev.trim() || prefill.phone!);

      if (profile?.universityEmail) setUniversityEmail(profile.universityEmail);
      else if (prefill?.universityEmail) setUniversityEmail(prev => prev.trim() || prefill.universityEmail!);

      if (profile?.collegeName) setCollegeName(profile.collegeName);
      else if (prefill?.collegeName) setCollegeName(prev => prev.trim() || prefill.collegeName!);

      if (profile?.collegeIdFrontUrl) setCollegeIdFrontUrl(profile.collegeIdFrontUrl);
      else if (prefill?.collegeIdFrontUrl) setCollegeIdFrontUrl(prev => prev.trim() || prefill.collegeIdFrontUrl!);

      if (profile?.collegeIdBackUrl) setCollegeIdBackUrl(profile.collegeIdBackUrl);
      else if (prefill?.collegeIdBackUrl) setCollegeIdBackUrl(prev => prev.trim() || prefill.collegeIdBackUrl!);

      if (profile) {
        if (profile.dlUrl) setDlUrl(profile.dlUrl);
        if (profile.dlBackUrl) setDlBackUrl(profile.dlBackUrl);
        if (profile.upiId) setUpiId(profile.upiId);
      }
      if (isAddRideMode && !hasProfile) {
        setStep(1);
      }
    }).catch(() => {});

    if (!readSavedPoolingRcNumber()) {
      getMyPoolingRides()
        .then((list) => {
          const latestRc = list.find(r => r.rcNumber?.trim())?.rcNumber?.trim();
          if (latestRc) {
            const cleanLatest = latestRc.toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (cleanLatest) {
              savePoolingRcNumber(cleanLatest);
              setRcNumber((prev) => prev.trim() || cleanLatest);
            }
          }
        })
        .catch(() => {});
    }
  }, [isAddRideMode]);

  // Autocomplete search for College / University Name
  useEffect(() => {
    if (!showCollegeSuggestions || step !== 1) {
      setCollegeSuggestions([]);
      setIsSearchingCollege(false);
      return;
    }
    const query = collegeName.trim();
    if (query.length < 2) {
      setCollegeSuggestions([]);
      setIsSearchingCollege(false);
      return;
    }

    const controller = new AbortController();
    setIsSearchingCollege(true);
    const timer = setTimeout(async () => {
      try {
        const list = await findColleges(query, controller.signal);
        if (!controller.signal.aborted) {
          setCollegeSuggestions(Array.from(new Set(list)));
        }
      } catch {
        if (!controller.signal.aborted) setCollegeSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setIsSearchingCollege(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [collegeName, showCollegeSuggestions, step]);

  // Autocomplete area search for From / To
  useEffect(() => {
    if (!activeField) {
      setSuggestions([]);
      return;
    }
    const query = (activeField === 'from' ? fromLocation : toLocation).trim();
    const selected = activeField === 'from' ? fromArea : toArea;
    if (query.length < 2 || selected?.name === query) {
      setSuggestions([]);
      setIsSearchingArea(false);
      return;
    }

    const controller = new AbortController();
    setIsSearchingArea(true);
    const timer = setTimeout(async () => {
      try {
        const list = await findAreas(query, controller.signal);
        if (!controller.signal.aborted) {
          setSuggestions(
            Array.from(
              new Map(list.map(a => [`${a.name}|${a.lat.toFixed(4)},${a.lng.toFixed(4)}`, a])).values()
            )
          );
        }
      } catch {
        if (!controller.signal.aborted) setSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setIsSearchingArea(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeField, fromLocation, toLocation, fromArea, toArea]);

  const clearInvalid = (field: string) => {
    setInvalidFields(prev => {
      if (!prev.has(field)) return prev;
      const next = new Set(prev);
      next.delete(field);
      if (next.size === 0) setErrorMessage('');
      return next;
    });
  };

  const handleUploadCollegeId = async (side: 'front' | 'back', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setErrorMessage('File size exceeds 25MB limit.');
      return;
    }
    const seqKey = `college_${side}`;
    const seq = (docUploadSeqRef.current[seqKey] || 0) + 1;
    docUploadSeqRef.current[seqKey] = seq;

    if (side === 'front') {
      setFrontError('');
      setIsUploadingFront(true);
    } else {
      setBackError('');
      setIsUploadingBack(true);
    }
    setErrorMessage('');
    const safetyTimer = setTimeout(() => {
      if (docUploadSeqRef.current[seqKey] === seq) {
        if (side === 'front') setIsUploadingFront(false);
        else setIsUploadingBack(false);
      }
    }, 25000);
    try {
      const collegeTokens = collegeName.split(/\s+/).filter(w => w.length >= 3);
      const verification = await verifyDocumentDetailed(
        file,
        side === 'front' ? 'COLLEGE_ID_FRONT' : 'COLLEGE_ID_BACK',
        collegeTokens
      );
      if (docUploadSeqRef.current[seqKey] !== seq) return;
      if (!verification.valid) {
        if (side === 'front') {
          setFrontError(verification.message);
          setCollegeIdFrontUrl('');
        } else {
          setBackError(verification.message);
          setCollegeIdBackUrl('');
        }
        return;
      }

      const url = await uploadPrivateDocument(file);
      if (docUploadSeqRef.current[seqKey] !== seq) return;
      if (side === 'front') {
        setCollegeIdFrontUrl(url);
        setFrontError('');
        clearInvalid('collegeIdFrontUrl');
      } else {
        setCollegeIdBackUrl(url);
        setBackError('');
        clearInvalid('collegeIdBackUrl');
      }
    } catch (err) {
      if (docUploadSeqRef.current[seqKey] !== seq) return;
      if (side === 'front') {
        setFrontError(err instanceof DocumentUploadError ? err.message : 'Image is not clear');
        setCollegeIdFrontUrl('');
      } else {
        setBackError(err instanceof DocumentUploadError ? err.message : 'Image is not clear');
        setCollegeIdBackUrl('');
      }
    } finally {
      clearTimeout(safetyTimer);
      if (docUploadSeqRef.current[seqKey] === seq) {
        if (side === 'front') setIsUploadingFront(false);
        else setIsUploadingBack(false);
      }
    }
  };

  const handleDlUpload = async (side: 'front' | 'back', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setErrorMessage('File size exceeds 25MB limit.');
      return;
    }
    const setVerifying = side === 'front' ? setIsDlVerifying : setIsDlBackVerifying;
    const setUrl = side === 'front' ? setDlUrl : setDlBackUrl;
    const setErr = side === 'front' ? setDlError : setDlBackError;
    const fieldKey = side === 'front' ? 'dlUrl' : 'dlBackUrl';
    const seqKey = `dl_${side}`;
    const seq = (docUploadSeqRef.current[seqKey] || 0) + 1;
    docUploadSeqRef.current[seqKey] = seq;

    setErr('');
    setVerifying(true);
    setErrorMessage('');
    const safetyTimer = setTimeout(() => {
      if (docUploadSeqRef.current[seqKey] === seq) {
        setVerifying(false);
      }
    }, 25000);
    try {
      const verification = await verifyDocumentDetailed(
        file,
        side === 'front' ? 'DRIVING_LICENCE' : 'DRIVING_LICENCE_BACK'
      );
      if (docUploadSeqRef.current[seqKey] !== seq) return;
      if (!verification.valid) {
        setErr(verification.message);
        setUrl('');
      } else {
        const publicUrl = await uploadPrivateDocument(file);
        if (docUploadSeqRef.current[seqKey] !== seq) return;
        setUrl(publicUrl);
        clearInvalid(fieldKey);
      }
    } catch (err) {
      if (docUploadSeqRef.current[seqKey] !== seq) return;
      setErr(err instanceof DocumentUploadError ? err.message : 'Image is not clear');
      setUrl('');
    } finally {
      clearTimeout(safetyTimer);
      if (docUploadSeqRef.current[seqKey] === seq) {
        setVerifying(false);
      }
    }
  };

  const handleStep1Next = async () => {
    const missing = new Set<string>();
    const cleanName = fullName.trim();
    const normalizedPhone = normalizeIndianPhoneNumber(phone);
    const cleanUniEmail = universityEmail.trim().toLowerCase();
    if (!cleanName) missing.add('fullName');
    if (!normalizedPhone) missing.add('phone');
    if (!isValidUniversityEmail(cleanUniEmail)) missing.add('universityEmail');
    if (!collegeName.trim()) missing.add('collegeName');
    if (!collegeIdFrontUrl) missing.add('collegeIdFrontUrl');
    if (!collegeIdBackUrl) missing.add('collegeIdBackUrl');
    if (!dlUrl) missing.add('dlUrl');
    if (!dlBackUrl) missing.add('dlBackUrl');
    if (!upiId.trim() || !upiId.includes('@')) missing.add('upiId');

    if (missing.size > 0) {
      setInvalidFields(missing);
      if (missing.has('phone') && phone.trim()) {
        setErrorMessage('Enter a valid 10-digit Indian mobile number.');
      } else if (missing.has('universityEmail')) {
        setErrorMessage('Enter university mail id.');
      } else if (missing.has('upiId') && upiId.trim()) {
        setErrorMessage('Enter a valid UPI ID (e.g. name@okaxis).');
      } else {
        setErrorMessage('Please enter all of the required fields.');
      }
      return;
    }

    setInvalidFields(new Set());
    setErrorMessage('');
    setIsSubmitting(true);
    try {
      const userName = cleanName;
      await savePoolingProfile({
        phone: normalizedPhone,
        universityEmail: cleanUniEmail,
        collegeName: collegeName.trim(),
        collegeIdFrontUrl,
        collegeIdBackUrl,
        dlUrl,
        dlBackUrl,
        upiId: upiId.trim(),
        name: userName,
      });
      const token = localStorage.getItem('token');
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
      if (token && (normalizedPhone || cleanUniEmail)) {
        void axios.put(
          `${apiBase}/auth/me`,
          {
            ...(userName ? { name: userName } : {}),
            ...(normalizedPhone ? { phone: normalizedPhone } : {}),
            ...(cleanUniEmail ? { universityEmail: cleanUniEmail } : {}),
          },
          { headers: { Authorization: `Bearer ${token}` } }
        ).catch(() => {});
      }
      if (isAccountDetailsMode) {
        navigate('/pooling/dashboard?tab=profile', { replace: true });
      } else {
        setStep(2);
      }
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.message || 'Failed to save verification');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNearbyFrom = async () => {
    setIsLocatingFrom(true);
    try {
      const res = await fetchLiveUserLocation();
      if (res?.locationName) {
        setFromLocation(res.locationName);
        setFromArea({ name: res.locationName, lat: res.lat, lng: res.lng });
        setActiveField(null);
      }
    } catch {
      setErrorMessage('Could not detect current location.');
    } finally {
      setIsLocatingFrom(false);
    }
  };

  const handleSwapFromTo = () => {
    const tempLoc = fromLocation;
    const tempArea = fromArea;
    setFromLocation(toLocation);
    setFromArea(toArea);
    setToLocation(tempLoc);
    setToArea(tempArea);
    setActiveField(null);
  };

  const handleSeatsChange = (nextSeats: number) => {
    if (isTwoWheeler) {
      setSeats(1);
      return;
    }
    setSeats(Math.max(1, Math.min(6, nextSeats)));
  };

  const handleSubmitRide = async () => {
    if (isSubmitting || rideCreated) return;
    if (!fromLocation.trim() || !toLocation.trim()) {
      slideProgressRef.current = 0;
      setSlideProgress(0);
      setErrorMessage('Please enter both From and To locations.');
      return;
    }
    if (!rideDate || !effectiveRideTime) {
      slideProgressRef.current = 0;
      setSlideProgress(0);
      setErrorMessage(
        availableTimeOptions.length === 0
          ? 'No times left today. Please select tomorrow or a later date.'
          : 'Please select departure date and time.'
      );
      return;
    }
    const now = new Date();
    const todayLocal = getLocalTodayIso();
    if (rideDate < todayLocal) {
      slideProgressRef.current = 0;
      setSlideProgress(0);
      setRideDate(todayLocal);
      setErrorMessage('Past dates cannot be selected.');
      return;
    }
    const freshAvailableTimes = getAvailableTimeOptionsForDate(rideDate, now);
    if (!freshAvailableTimes.includes(effectiveRideTime)) {
      setNowTick(now.getTime());
      setRideTime(freshAvailableTimes[0] || '');
      slideProgressRef.current = 0;
      setSlideProgress(0);
      setErrorMessage(
        freshAvailableTimes.length === 0
          ? 'No times left today. Please select tomorrow or a later date.'
          : 'Selected time has already passed. Please choose an upcoming time.'
      );
      return;
    }
    if (!vehicleType) {
      slideProgressRef.current = 0;
      setSlideProgress(0);
      setErrorMessage('Please select a vehicle type.');
      return;
    }
    if (!vehicleManufacturer) {
      slideProgressRef.current = 0;
      setSlideProgress(0);
      setErrorMessage('Please select a vehicle manufacturer.');
      return;
    }
    if (!vehicleModel) {
      slideProgressRef.current = 0;
      setSlideProgress(0);
      setErrorMessage('Please select a vehicle model.');
      return;
    }
    if (!Number.isFinite(parsedMileage) || parsedMileage < minMileageKmpl || parsedMileage > 120) {
      slideProgressRef.current = 0;
      setSlideProgress(0);
      setErrorMessage(
        vehicleType === 'car'
          ? 'Minimum mileage for cars is 8 km/l.'
          : 'Minimum mileage for bikes and scooties is 20 km/l.'
      );
      return;
    }
    const cleanedRc = rcNumber.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanedRc.length < 5 || /[^A-Za-z0-9]/.test(rcNumber)) {
      slideProgressRef.current = 0;
      setSlideProgress(0);
      setErrorMessage('Number plate must contain only letters and numbers (no spaces or special characters).');
      return;
    }

    setErrorMessage('');
    const resolvedFromCoords = fromArea || findInstantCuratedArea(fromLocation.trim()) || null;
    const resolvedToCoords = toArea || findInstantCuratedArea(toLocation.trim()) || null;

    createPoolingRideOptimistic({
      from: fromLocation.trim(),
      to: toLocation.trim(),
      fromLat: resolvedFromCoords?.lat,
      fromLng: resolvedFromCoords?.lng,
      toLat: resolvedToCoords?.lat,
      toLng: resolvedToCoords?.lng,
      date: rideDate,
      time: effectiveRideTime,
      vehicleType,
      vehicleManufacturer,
      vehicleModel,
      mileageKmpl: parsedMileage,
      fuelPricePerLitre: fuelInfo.pricePerLitre,
      rcNumber: cleanedRc,
      totalSeats: isTwoWheeler ? 1 : Math.max(1, Math.min(6, seats)),
    });
    // Blur any focused input (e.g. RC plate/mileage) and play a brief confirmation
    // + smooth fade transition before unmounting so iOS Safari resets visualViewport
    // and renders the dashboard bottom nav cleanly.
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    slideProgressRef.current = 1;
    setSlideProgress(1);
    setRideCreated(true);

    const fadeTimer = setTimeout(() => {
      setIsExitingToDashboard(true);
    }, 380);
    const navTimer = setTimeout(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
      navigate('/pooling/dashboard?tab=listings', { replace: true });
    }, 700);
    redirectTimersRef.current.push(fadeTimer, navTimer);
  };

  const updateSlideFromClientX = (clientX: number) => {
    const track = sliderTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const thumbWidth = 48;
    const horizontalPadding = 12;
    const maxOffset = Math.max(1, rect.width - thumbWidth - horizontalPadding);
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left - horizontalPadding / 2 - thumbWidth / 2) / maxOffset));
    slideProgressRef.current = ratio;
    setSlideProgress(ratio);
  };

  const handleSliderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isSubmitting || rideCreated) return;
    e.preventDefault();
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
    setIsDraggingSlide(true);
    updateSlideFromClientX(e.clientX);
  };

  const handleSliderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSlide || activePointerIdRef.current !== e.pointerId) return;
    updateSlideFromClientX(e.clientX);
  };

  const handleSliderPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    setIsDraggingSlide(false);
    if (slideProgressRef.current >= 0.72) {
      slideProgressRef.current = 1;
      setSlideProgress(1);
      void handleSubmitRide();
    } else {
      slideProgressRef.current = 0;
      setSlideProgress(0);
    }
  };

  const todayMin = getLocalTodayIso();

  return (
    <div
      className={`min-h-[100dvh] bg-[#1E1E1E] text-white flex flex-col max-w-md mx-auto w-full font-sans relative transition-all duration-300 ease-out ${
        isExitingToDashboard ? 'opacity-0 translate-y-2 pointer-events-none' : 'opacity-100 translate-y-0'
      }`}
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 7rem)' }}
    >
      {/* Top Header */}
      <div
        className="px-5 pb-3.5 flex items-center justify-between border-b border-gray-800/80 bg-[#1E1E1E] sticky top-0 z-40"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.85rem)' }}
      >
        <button
          type="button"
          onClick={() =>
            navigate(
              isAccountDetailsMode
                ? '/pooling/dashboard?tab=profile'
                : isAddRideMode
                ? '/pooling/dashboard?tab=listings'
                : '/profile'
            )
          }
          className="px-4 py-1.5 rounded-full border border-gray-700 bg-[#2A2A2A] hover:bg-[#333333] active:scale-95 text-xs font-semibold text-white transition-all shadow-sm"
        >
          Exit
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 px-5 pt-5">
        {errorMessage && (
          <div className="mb-4 p-3 rounded-2xl bg-red-950/30 border border-red-500/40 text-xs text-red-200 font-medium">
            {errorMessage}
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-col gap-4 animate-in fade-in">
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-white tracking-tight">
                {isAccountDetailsMode ? (
                  'Account Details'
                ) : (
                  <>Set up your <AfterBrakesWordmark className="ml-0.5" /> Pooling</>
                )}
              </h1>
              {!isAccountDetailsMode && (
                <p className="text-sm font-semibold text-gray-200 pt-0.5">
                  Complete your Verification
                </p>
              )}
            </div>

            {/* 1) Name, Phone Number, University Email & College Name */}
            <div className="bg-[#111111] border border-gray-800 rounded-2xl p-3.5 space-y-3">
              <div>
                <label htmlFor="pooling-name" className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">
                  Full Name *
                </label>
                <input
                  id="pooling-name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    clearInvalid('fullName');
                  }}
                  placeholder="Enter your full name"
                  className={`w-full bg-[#1A1A1A] rounded-xl px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none transition-colors ${
                    invalidFields.has('fullName')
                      ? 'border border-red-500/80 ring-1 ring-red-500/30'
                      : 'border border-gray-700/80 focus:border-[#2B5CE0]'
                  }`}
                />
              </div>

              <div>
                <label htmlFor="pooling-phone" className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">
                  Phone Number *
                </label>
                <PhoneInput
                  id="pooling-phone"
                  value={phone}
                  onChange={(val) => {
                    setPhone(val);
                    clearInvalid('phone');
                  }}
                  inputClassName="bg-[#1A1A1A] border-gray-700/80"
                  hasError={invalidFields.has('phone')}
                />
              </div>

              <div>
                <label htmlFor="pooling-university-email" className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">
                  University Email *
                </label>
                <input
                  id="pooling-university-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={universityEmail}
                  onChange={(e) => {
                    setUniversityEmail(e.target.value);
                    clearInvalid('universityEmail');
                  }}
                  className={`w-full bg-[#1A1A1A] rounded-xl px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none transition-colors ${
                    invalidFields.has('universityEmail') || (universityEmail.includes('@') && /\.[a-z]{2,}$/i.test(universityEmail.trim()) && !isValidUniversityEmail(universityEmail))
                      ? 'border border-red-500/80 ring-1 ring-red-500/30'
                      : 'border border-gray-700/80 focus:border-[#2B5CE0]'
                  }`}
                />
                {universityEmail.includes('@') && /\.[a-z]{2,}$/i.test(universityEmail.trim()) && !isValidUniversityEmail(universityEmail) && (
                  <p className="text-[11px] text-red-400 mt-1">Enter university mail id.</p>
                )}
              </div>

              <div className="relative">
                <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">
                  College / University Name *
                </label>
                <input
                  type="text"
                  value={collegeName}
                  onChange={(e) => {
                    setCollegeName(e.target.value);
                    setShowCollegeSuggestions(true);
                    clearInvalid('collegeName');
                  }}
                  onFocus={() => setShowCollegeSuggestions(true)}
                  onBlur={() => {
                    setTimeout(() => setShowCollegeSuggestions(false), 160);
                  }}
                  placeholder="Enter your college or university name"
                  className={`w-full bg-[#1A1A1A] rounded-xl px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none transition-colors ${
                    invalidFields.has('collegeName')
                      ? 'border border-red-500/80 ring-1 ring-red-500/30'
                      : 'border border-gray-700/80 focus:border-[#2B5CE0]'
                  }`}
                />
                {showCollegeSuggestions && collegeName.trim().length >= 2 && (isSearchingCollege || collegeSuggestions.length > 0) && (
                  <div className="mt-1 bg-[#111111] border border-gray-800 rounded-xl max-h-44 overflow-y-auto divide-y divide-gray-800/70 shadow-2xl">
                    {isSearchingCollege ? (
                      <div className="px-3 py-2 text-xs text-gray-400">Searching colleges...</div>
                    ) : (
                      collegeSuggestions.map((collegeOption) => (
                        <button
                          key={collegeOption}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setCollegeName(collegeOption);
                            setCollegeSuggestions([]);
                            setShowCollegeSuggestions(false);
                            clearInvalid('collegeName');
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-[#1E1E24] transition-colors"
                        >
                          <div className="text-xs font-semibold text-white truncate">{collegeOption}</div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 3) College ID (Front & Back) */}
            <div
              className={`bg-[#111111] rounded-2xl p-4 space-y-3 transition-colors ${
                invalidFields.has('collegeIdFrontUrl') || invalidFields.has('collegeIdBackUrl')
                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                  : 'border border-gray-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">College ID</h3>
                  <p className="text-[11px] text-gray-400">Original front &amp; back photos (no xerox)</p>
                </div>
                <span className="text-[10px] bg-[#2B5CE0] text-white px-2.5 py-0.5 rounded-full font-bold shadow-sm">
                  Required
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {/* Front */}
                {isUploadingFront ? (
                  <div className="border border-gray-800 rounded-xl h-24 bg-[#141414] flex flex-col items-center justify-center gap-1.5">
                    <div className="w-4 h-4 border-2 border-[#2B5CE0] border-t-transparent rounded-full animate-spin" />
                    <span className="text-[10px] text-gray-400">Verifying...</span>
                  </div>
                ) : collegeIdFrontUrl ? (
                  <div className="relative rounded-xl border border-gray-800 h-24 bg-[#141414] flex flex-col items-center justify-center gap-1">
                    <div className="w-8 h-8 rounded-full bg-[#2B5CE0] flex items-center justify-center">
                      <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>
                    <span className="text-[10px] font-semibold text-gray-300">Front uploaded</span>
                    <button
                      type="button"
                      onClick={() => {
                        setCollegeIdFrontUrl('');
                        setFrontError('');
                      }}
                      className="absolute top-1.5 right-1.5 text-[10px] text-gray-400 hover:text-white px-1.5 py-0.5 rounded bg-[#202020]"
                    >
                      Change
                    </button>
                  </div>
                ) : frontError ? (
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-xl h-24 hover:border-gray-600 cursor-pointer transition-colors bg-[#181818] p-2 text-center">
                    <span className="text-white text-[11px] font-semibold leading-tight">{frontError}</span>
                    <span className="text-[10px] text-gray-400 mt-1 underline">
                      {frontError === 'Image is not clear' ? 'Click to retake closer' : 'Upload original photo'}
                    </span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleUploadCollegeId('front', e)}
                      className="hidden"
                    />
                  </label>
                ) : (
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-xl h-24 hover:border-[#2B5CE0] cursor-pointer transition-colors bg-[#181818] p-2 text-center">
                    <svg className="w-5 h-5 text-gray-400 mb-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                    <span className="text-[11px] text-gray-200 font-semibold">College ID Front</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleUploadCollegeId('front', e)}
                      className="hidden"
                    />
                  </label>
                )}

                {/* Back */}
                {isUploadingBack ? (
                  <div className="border border-gray-800 rounded-xl h-24 bg-[#141414] flex flex-col items-center justify-center gap-1.5">
                    <div className="w-4 h-4 border-2 border-[#2B5CE0] border-t-transparent rounded-full animate-spin" />
                    <span className="text-[10px] text-gray-400">Verifying...</span>
                  </div>
                ) : collegeIdBackUrl ? (
                  <div className="relative rounded-xl border border-gray-800 h-24 bg-[#141414] flex flex-col items-center justify-center gap-1">
                    <div className="w-8 h-8 rounded-full bg-[#2B5CE0] flex items-center justify-center">
                      <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>
                    <span className="text-[10px] font-semibold text-gray-300">Back uploaded</span>
                    <button
                      type="button"
                      onClick={() => {
                        setCollegeIdBackUrl('');
                        setBackError('');
                      }}
                      className="absolute top-1.5 right-1.5 text-[10px] text-gray-400 hover:text-white px-1.5 py-0.5 rounded bg-[#202020]"
                    >
                      Change
                    </button>
                  </div>
                ) : backError ? (
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-xl h-24 hover:border-gray-600 cursor-pointer transition-colors bg-[#181818] p-2 text-center">
                    <span className="text-white text-[11px] font-semibold leading-tight">{backError}</span>
                    <span className="text-[10px] text-gray-400 mt-1 underline">
                      {backError === 'Image is not clear' ? 'Click to retake closer' : 'Upload original photo'}
                    </span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleUploadCollegeId('back', e)}
                      className="hidden"
                    />
                  </label>
                ) : (
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-xl h-24 hover:border-[#2B5CE0] cursor-pointer transition-colors bg-[#181818] p-2 text-center">
                    <svg className="w-5 h-5 text-gray-400 mb-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                    <span className="text-[11px] text-gray-200 font-semibold">College ID Back</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleUploadCollegeId('back', e)}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* 4) Driving Licence Front & Back */}
            <div
              className={`bg-[#111111] rounded-2xl p-4 space-y-3 transition-colors ${
                invalidFields.has('dlUrl') || invalidFields.has('dlBackUrl')
                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                  : 'border border-gray-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Driving Licence</h3>
                  <p className="text-[11px] text-gray-400">Front &amp; back original driving licence photos</p>
                </div>
                <span className="text-[10px] bg-[#2B5CE0] text-white px-2.5 py-0.5 rounded-full font-bold shadow-sm">
                  Required
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {(['front', 'back'] as const).map((side) => {
                  const isVerifying = side === 'front' ? isDlVerifying : isDlBackVerifying;
                  const uploadedUrl = side === 'front' ? dlUrl : dlBackUrl;
                  const sideErr = side === 'front' ? dlError : dlBackError;
                  const resetUrl = side === 'front' ? setDlUrl : setDlBackUrl;
                  const resetErr = side === 'front' ? setDlError : setDlBackError;
                  const label = side === 'front' ? 'DL Front' : 'DL Back';
                  const uploadedText = side === 'front' ? 'Front uploaded' : 'Back uploaded';

                  if (isVerifying) {
                    return (
                      <div key={side} className="border border-gray-800 rounded-xl h-24 bg-[#141414] flex flex-col items-center justify-center gap-1.5">
                        <div className="w-4 h-4 border-2 border-[#2B5CE0] border-t-transparent rounded-full animate-spin" />
                        <span className="text-[10px] text-gray-400">Verifying...</span>
                      </div>
                    );
                  }
                  if (uploadedUrl) {
                    return (
                      <div key={side} className="relative rounded-xl border border-gray-800 h-24 bg-[#141414] flex flex-col items-center justify-center gap-1">
                        <div className="w-8 h-8 rounded-full bg-[#2B5CE0] flex items-center justify-center">
                          <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </div>
                        <span className="text-[10px] font-semibold text-gray-300">{uploadedText}</span>
                        <button
                          type="button"
                          onClick={() => {
                            resetUrl('');
                            resetErr('');
                          }}
                          className="absolute top-1.5 right-1.5 text-[10px] text-gray-400 hover:text-white px-1.5 py-0.5 rounded bg-[#202020]"
                        >
                          Change
                        </button>
                      </div>
                    );
                  }
                  if (sideErr) {
                    return (
                      <label key={side} className="flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-xl h-24 hover:border-gray-600 cursor-pointer transition-colors bg-[#181818] p-2 text-center">
                        <span className="text-white text-[11px] font-semibold leading-tight">{sideErr}</span>
                        <span className="text-[10px] text-gray-400 mt-1 underline">
                          {sideErr === 'Image is not clear' ? 'Click to retake closer' : 'Upload original photo'}
                        </span>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                          onChange={(e) => void handleDlUpload(side, e)}
                          className="hidden"
                        />
                      </label>
                    );
                  }
                  return (
                    <label key={side} className="flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-xl h-24 hover:border-[#2B5CE0] cursor-pointer transition-colors bg-[#181818] p-2 text-center">
                      <svg className="w-5 h-5 text-gray-400 mb-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="17 8 12 3 7 8" />
                        <line x1="12" y1="3" x2="12" y2="15" />
                      </svg>
                      <span className="text-[11px] text-gray-200 font-semibold">{label}</span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                        onChange={(e) => void handleDlUpload(side, e)}
                        className="hidden"
                      />
                    </label>
                  );
                })}
              </div>
            </div>

            {/* 5) UPI ID */}
            <div
              className={`bg-[#111111] rounded-2xl p-3.5 transition-colors ${
                invalidFields.has('upiId') ? 'border border-red-500/80 ring-1 ring-red-500/30' : 'border border-gray-800'
              }`}
            >
              <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">
                UPI ID *
              </label>
              <UpiIdInput
                value={upiId}
                onChange={(val) => {
                  setUpiId(val);
                  clearInvalid('upiId');
                }}
                placeholder="e.g. yourname@okicici"
                hasError={invalidFields.has('upiId')}
                className="w-full bg-[#1A1A1A] border border-gray-700/80 focus:border-[#2B5CE0] rounded-xl px-3 py-2 text-sm text-white placeholder-gray-500 font-mono focus:outline-none"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-4 animate-in fade-in">
            {/* Page 2 Header matching reference image */}
            <div className="flex items-center gap-3">
              {!isAddRideMode && (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="w-9 h-9 rounded-xl bg-[#111111] border border-gray-800 flex items-center justify-center text-white hover:bg-[#1C1C1C]"
                  aria-label="Back to verification"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M19 12H5M12 19l-7-7 7-7" />
                  </svg>
                </button>
              )}
              <h1 className="text-2xl font-bold text-white tracking-tight">Create a Ride</h1>
            </div>

            {/* Vehicle Type Dropdown, Mileage (km/l) & RC Plate Number */}
            <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1.5">
                    Vehicle Type *
                  </label>
                  <div className="relative">
                    <select
                      value={vehicleType}
                      onChange={(e) => {
                        const val = e.target.value;
                        const next: 'car' | 'bike' | 'scooty' =
                          val === 'scooty' ? 'scooty' : val === 'bike' ? 'bike' : 'car';
                        setVehicleType(next);
                        setVehicleManufacturer('');
                        setVehicleModel('');
                        const savedMileage = readSavedMileageKmplOrEmpty(next);
                        setMileageInput(savedMileage !== null ? String(savedMileage) : '');
                        if (next === 'bike' || next === 'scooty') {
                          setSeats(1);
                        } else if (seats <= 1) {
                          setSeats(2);
                        }
                      }}
                      className="w-full h-11 appearance-none bg-[#1A1A1A] border border-gray-700 rounded-xl pl-3.5 pr-9 py-2 leading-normal font-semibold text-white focus:outline-none focus:border-[#2B5CE0] [color-scheme:dark] cursor-pointer"
                    >
                      <option value="" disabled>Select type</option>
                      <option value="car">Car</option>
                      <option value="bike">Bike</option>
                      <option value="scooty">Scooty</option>
                    </select>
                    <svg
                      className="w-3.5 h-3.5 text-white pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="pool-mileage-kmpl"
                    className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1.5"
                  >
                    Mileage (km/l) *
                  </label>
                  <input
                    id="pool-mileage-kmpl"
                    type="number"
                    min={minMileageKmpl}
                    max="120"
                    step="0.5"
                    inputMode="decimal"
                    value={mileageInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setMileageInput(raw);
                      const val = parseFloat(raw);
                      if (Number.isFinite(val) && val >= minMileageKmpl && val <= 120) {
                        saveMileageKmpl(activeVehicleKind, val);
                      }
                    }}
                    className={`w-full h-11 bg-[#1A1A1A] rounded-xl px-3.5 py-2 leading-normal text-white font-semibold focus:outline-none transition-colors ${
                      mileageInput.trim() !== '' && (!Number.isFinite(parsedMileage) || parsedMileage < minMileageKmpl)
                        ? 'border border-red-500/80'
                        : 'border border-gray-700 focus:border-[#2B5CE0]'
                    }`}
                  />
                </div>
              </div>

              {/* Smoothly revealed Indian-market Manufacturer & Model dropdowns after selecting Vehicle Type */}
              <div
                aria-hidden={!vehicleType}
                style={{ gridTemplateRows: vehicleType ? '1fr' : '0fr' }}
                className={`grid transition-[grid-template-rows,opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  vehicleType ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-1 pointer-events-none'
                }`}
              >
                <div className="overflow-hidden">
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label
                        htmlFor="pool-manufacturer"
                        className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1.5"
                      >
                        Manufacturer *
                      </label>
                      <div className="relative">
                        <select
                          id="pool-manufacturer"
                          value={vehicleManufacturer}
                          onChange={(e) => {
                            setVehicleManufacturer(e.target.value);
                            setVehicleModel('');
                          }}
                          className="w-full h-11 appearance-none bg-[#1A1A1A] border border-gray-700 rounded-xl pl-3 pr-8 py-2 leading-normal text-sm font-semibold text-white focus:outline-none focus:border-[#2B5CE0] [color-scheme:dark] cursor-pointer truncate"
                        >
                          <option value=""></option>
                          {manufacturerOptions.map((brand) => (
                            <option key={brand} value={brand}>
                              {brand}
                            </option>
                          ))}
                        </select>
                        <svg
                          className="w-3.5 h-3.5 text-white pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="pool-model"
                        className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1.5"
                      >
                        Model *
                      </label>
                      <div className="relative">
                        <select
                          id="pool-model"
                          disabled={!vehicleManufacturer}
                          value={vehicleModel}
                          onChange={(e) => setVehicleModel(e.target.value)}
                          className="w-full h-11 appearance-none bg-[#1A1A1A] border border-gray-700 rounded-xl pl-3 pr-8 py-2 leading-normal text-sm font-semibold text-white focus:outline-none focus:border-[#2B5CE0] [color-scheme:dark] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed truncate"
                        >
                          <option value=""></option>
                          {modelOptions.map((model) => (
                            <option key={model} value={model}>
                              {model}
                            </option>
                          ))}
                        </select>
                        <svg
                          className="w-3.5 h-3.5 text-white pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5 min-h-[22px]">
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                    Number Plate *
                  </label>
                  {rcNumber.trim().length > 0 && (
                    <RcPlateBadge plateNumber={rcNumber} size="sm" />
                  )}
                </div>
                <input
                  type="text"
                  value={rcNumber}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  pattern="[A-Za-z0-9]*"
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                    setRcNumber(val);
                    if (val.length >= 5) {
                      savePoolingRcNumber(val);
                    }
                    if (errorMessage) setErrorMessage('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key.length === 1 && /[^a-zA-Z0-9]/.test(e.key) && !e.ctrlKey && !e.metaKey) {
                      e.preventDefault();
                    }
                  }}
                  placeholder="TN01AW8472"
                  maxLength={12}
                  className="w-full h-11 bg-[#1A1A1A] border border-gray-700 rounded-xl px-3.5 py-2 leading-normal text-white font-mono uppercase placeholder-gray-500 focus:outline-none focus:border-[#2B5CE0]"
                />
              </div>
            </div>

            {/* Card 1: From, To, Date & Time */}
            <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 space-y-3 relative">
              <div className="relative pr-12 space-y-3">
                {/* From */}
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 w-10 shrink-0">
                    From
                  </span>
                  <input
                    type="text"
                    value={fromLocation}
                    onFocus={() => {
                      setActiveField('from');
                      setMapPinTarget('from');
                    }}
                    onChange={(e) => {
                      setFromLocation(e.target.value);
                      setFromArea(null);
                      setActiveField('from');
                      setMapPinTarget('from');
                    }}
                    placeholder="Pickup location"
                    className="w-full bg-transparent text-sm text-white placeholder-gray-500 font-medium focus:outline-none py-1"
                  />
                  <button
                    type="button"
                    onClick={() => void handleNearbyFrom()}
                    disabled={isLocatingFrom}
                    aria-label="Use current nearby location"
                    title="Nearby location"
                    className="w-8 h-8 rounded-lg bg-[#2B5CE0] hover:bg-[#234ec0] text-white flex items-center justify-center shrink-0 transition-colors disabled:opacity-60 shadow-sm"
                  >
                    {isLocatingFrom ? (
                      <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    ) : (
                      <Navigation size={15} className="text-white" strokeWidth={2.2} />
                    )}
                  </button>
                </div>

                <div className="h-px bg-gray-800" />

                {/* To */}
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 w-10 shrink-0">
                    To
                  </span>
                  <input
                    type="text"
                    value={toLocation}
                    onFocus={() => {
                      setActiveField('to');
                      setMapPinTarget('to');
                    }}
                    onChange={(e) => {
                      setToLocation(e.target.value);
                      setToArea(null);
                      setActiveField('to');
                      setMapPinTarget('to');
                    }}
                    placeholder="Destination"
                    className="w-full bg-transparent text-sm text-white placeholder-gray-500 font-medium focus:outline-none py-1"
                  />
                </div>

                {/* Swap Button */}
                <button
                  type="button"
                  onClick={handleSwapFromTo}
                  aria-label="Swap From and To"
                  className="absolute right-0 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#2B5CE0] hover:bg-[#2550C0] text-white flex items-center justify-center shadow-md active:scale-95 transition-transform"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M7 16V4M7 4L3 8M7 4l4 4" />
                    <path d="M17 8v12m0 0l4-4m-4 4l-4-4" />
                  </svg>
                </button>
              </div>

              {/* Area Dropdown Suggestions */}
              {activeField && (activeField === 'from' ? fromLocation : toLocation).trim().length >= 2 && (isSearchingArea || suggestions.length > 0) && (
                <div className="bg-[#18181C] border border-gray-700 rounded-xl max-h-48 overflow-y-auto divide-y divide-gray-800">
                  {isSearchingArea ? (
                    <div className="px-3 py-2.5 text-xs text-gray-400">Searching locations…</div>
                  ) : (
                    suggestions.map((area) => (
                      <button
                        key={`${area.name}-${area.lat.toFixed(4)}-${area.lng.toFixed(4)}`}
                        type="button"
                        onClick={() => {
                          if (activeField === 'from') {
                            setFromLocation(area.name);
                            setFromArea(area);
                            if (!toArea) setMapPinTarget('to');
                          } else {
                            setToLocation(area.name);
                            setToArea(area);
                          }
                          setActiveField(null);
                          setSuggestions([]);
                        }}
                        className="w-full text-left px-3 py-2.5 hover:bg-[#222226]"
                      >
                        <span className="text-xs font-semibold text-white block truncate">{area.name}</span>
                        {area.address && area.address !== area.name && (
                          <span className="text-[10px] text-gray-400 block truncate">{area.address}</span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              )}

              <div className="h-px bg-gray-800" />

              {/* Date & Time Row */}
              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <svg className="w-4 h-4 text-gray-300 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                  <label
                    onClick={() => dateInputRef.current?.showPicker?.()}
                    className="relative inline-flex items-center cursor-pointer py-1 pr-2"
                  >
                    <span className="text-sm font-bold text-white whitespace-nowrap">
                      {formatRideDateLabel(rideDate)}
                    </span>
                    <input
                      ref={dateInputRef}
                      type="date"
                      min={todayMin}
                      value={rideDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val || val < todayMin) {
                          setRideDate(todayMin);
                          setErrorMessage('Past dates cannot be selected.');
                          return;
                        }
                        setErrorMessage('');
                        setNowTick(Date.now());
                        setRideDate(val);
                        const nextTimes = getAvailableTimeOptionsForDate(val, new Date());
                        setRideTime((prev) => (nextTimes.includes(prev) ? prev : (nextTimes[0] || '')));
                      }}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer [color-scheme:dark]"
                      aria-label="Select departure date"
                    />
                  </label>
                </div>

                <div className="relative shrink-0">
                  <select
                    value={effectiveRideTime}
                    disabled={availableTimeOptions.length === 0}
                    onChange={(e) => {
                      setRideTime(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    className="h-10 appearance-none bg-[#1A1A1A] border border-gray-700 rounded-xl pl-3 pr-8 py-1.5 leading-normal font-semibold text-white focus:outline-none focus:border-[#2B5CE0] [color-scheme:dark] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {availableTimeOptions.length === 0 ? (
                      <option value="">No times left</option>
                    ) : (
                      availableTimeOptions.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))
                    )}
                  </select>
                  <svg
                    className="w-3.5 h-3.5 text-white pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Compact Pin Map for exact From / To */}
            <PoolingRouteMap
              mode="host"
              fromPoint={fromArea ? { lat: fromArea.lat, lng: fromArea.lng, address: fromLocation } : null}
              toPoint={toArea ? { lat: toArea.lat, lng: toArea.lng, address: toLocation } : null}
              activeHostTarget={mapPinTarget}
              onSelectHostTarget={setMapPinTarget}
              onChangeFromPoint={(pt) => {
                setFromArea({ name: pt.address || fromLocation || 'Pinned Pickup', lat: pt.lat, lng: pt.lng });
                if (pt.address) setFromLocation(pt.address);
              }}
              onChangeToPoint={(pt) => {
                setToArea({ name: pt.address || toLocation || 'Pinned Destination', lat: pt.lat, lng: pt.lng });
                if (pt.address) setToLocation(pt.address);
              }}
              heightClass="h-44"
            />

            {/* Card 3: Total seats (1 only for Bike/Scooty, 1 up to 6 for Car) */}
            <div className="space-y-2">
              <div className="flex items-baseline gap-1.5 px-1">
                <span className="text-sm font-bold text-white">Total seats</span>
              </div>

              <div className="bg-[#111111] border border-gray-800 rounded-2xl px-4 py-3 flex items-center justify-between">
                <button
                  type="button"
                  disabled={isTwoWheeler || seats <= 1}
                  onClick={() => handleSeatsChange(seats - 1)}
                  className="w-10 h-10 rounded-full bg-[#2B5CE0] hover:bg-[#2550C0] text-white font-bold text-xl flex items-center justify-center transition-colors disabled:opacity-30 disabled:bg-gray-800"
                  aria-label="Decrease seats"
                >
                  −
                </button>

                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold text-white">{isTwoWheeler ? 1 : seats}</span>
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                    {(isTwoWheeler ? 1 : seats) === 1 ? 'Seat' : 'Seats'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isTwoWheeler || seats >= 6}
                  onClick={() => handleSeatsChange(seats + 1)}
                  className="w-10 h-10 rounded-full bg-[#2B5CE0] hover:bg-[#2550C0] text-white font-bold text-xl flex items-center justify-center transition-colors disabled:opacity-30 disabled:bg-gray-800"
                  aria-label="Increase seats"
                >
                  +
                </button>
              </div>
            </div>

            {/* Slide to create ride */}
            <div className="pt-2">
              <div
                ref={sliderTrackRef}
                onPointerDown={handleSliderPointerDown}
                onPointerMove={handleSliderPointerMove}
                onPointerUp={handleSliderPointerEnd}
                onPointerCancel={handleSliderPointerEnd}
                style={{ touchAction: 'none' }}
                className={`relative h-14 bg-[#111111] border rounded-2xl p-1.5 flex items-center select-none overflow-hidden transition-colors duration-200 ${
                  rideCreated
                    ? 'border-[#2B5CE0] cursor-default'
                    : 'border-gray-700 cursor-grab active:cursor-grabbing'
                }`}
              >
                <div
                  className={`absolute inset-y-0 left-0 bg-[#2B5CE0] ${
                    isDraggingSlide ? 'transition-none' : 'transition-all duration-300 ease-out'
                  }`}
                  style={{ width: `${Math.round(slideProgress * 100)}%` }}
                />

                <div
                  className={`relative z-10 w-12 h-11 rounded-xl bg-[#2B5CE0] text-white flex items-center justify-center shadow-md shrink-0 pointer-events-none ${
                    slideProgress > 0 ? 'border border-white/25' : ''
                  } ${
                    isDraggingSlide ? 'transition-none' : 'transition-transform duration-300 ease-out'
                  }`}
                  style={{
                    transform: sliderTrackRef.current
                      ? `translate3d(${Math.round(slideProgress * Math.max(0, sliderTrackRef.current.clientWidth - 60))}px, 0, 0)`
                      : 'translate3d(0px, 0, 0)',
                  }}
                >
                  {isSubmitting ? (
                    <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  ) : rideCreated ? (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                      <line x1="5" y1="12" x2="19" y2="12" />
                      <polyline points="12 5 19 12 12 19" />
                    </svg>
                  )}
                </div>

                <span
                  className={`${
                    rideCreated ? 'absolute inset-0 flex items-center justify-center pr-8' : 'flex-1 text-center pr-6'
                  } z-10 text-sm font-bold text-white pointer-events-none transition-opacity duration-200`}
                  style={{ opacity: isSubmitting || rideCreated ? 1 : Math.max(0, 1 - slideProgress * 1.45) }}
                >
                  {rideCreated ? 'Ride Created!' : isSubmitting ? 'Creating Ride...' : 'Slide to create ride'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Next/Save Action Bar for Step 1 */}
      {step === 1 && (
        <div
          className="fixed bottom-0 left-0 right-0 z-50 bg-[#111111] border-t border-gray-800 px-5 pt-3 shadow-lg"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.85rem)' }}
        >
          <div className="max-w-md mx-auto flex flex-col gap-2.5">
            {!isAccountDetailsMode && (
              <div className="flex gap-1.5 w-full">
                <div className="h-1 flex-1 rounded-full bg-white" />
                <div className="h-1 flex-1 rounded-full bg-gray-800" />
              </div>
            )}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => navigate(isAccountDetailsMode ? '/pooling/dashboard?tab=profile' : '/profile')}
                className="text-sm font-semibold text-gray-300 hover:text-white underline cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                disabled={isSubmitting || isDlVerifying || isDlBackVerifying || isUploadingFront || isUploadingBack}
                onClick={() => void handleStep1Next()}
                className="px-6 py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white font-bold text-sm rounded-xl transition-colors disabled:opacity-50"
              >
                {isSubmitting ? 'Saving...' : isAccountDetailsMode ? 'Save' : 'Next'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
