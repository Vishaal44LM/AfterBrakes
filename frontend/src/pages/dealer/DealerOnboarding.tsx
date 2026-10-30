import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import DealerLocationMap from '../../components/dealer/DealerLocationMap';
import { 
  searchDeliveryLocations, 
  reverseGeocodeDetails,
  resolveAccurateIndianPincode,
  getUserLiveCoordinates 
} from '../../services/deliveryService';
import { 
  saveBusinessAddress, 
  submitIdentityVerification, 
  uploadShopPhoto, 
  saveVehicleListing, 
  submitDealerApplication,
  getDealerProfile,
  saveDealerPayoutSetup,
  getDealerPayoutSetup,
  discardBranchDraft
} from '../../services/dealerService';
import { verifyDocumentWithOCR } from '../../utils/documentOcr';
import ImageCropperModal from '../../components/common/ImageCropperModal';
import { getDefaultHourlyRates } from '../../utils/pricing';
import PhoneInput from '../../components/common/PhoneInput';
import { 
  INDIAN_CAR_MODELS, 
  INDIAN_MANUFACTURERS,
  INDIAN_BIKE_MODELS,
  INDIAN_BIKE_MANUFACTURERS
} from '../../constants/carData';

const SHOP_TIMING_OPTIONS = [
  '6:00 AM',
  '6:30 AM',
  '7:00 AM',
  '7:30 AM',
  '8:00 AM',
  '8:30 AM',
  '9:00 AM',
  '9:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:00 AM',
  '11:30 AM',
  '12:00 PM',
  '12:30 PM',
  '1:00 PM',
  '1:30 PM',
  '2:00 PM',
  '2:30 PM',
  '3:00 PM',
  '3:30 PM',
  '4:00 PM',
  '4:30 PM',
  '5:00 PM',
  '5:30 PM',
  '6:00 PM',
  '6:30 PM',
  '7:00 PM',
  '7:30 PM',
  '8:00 PM',
  '8:30 PM',
  '9:00 PM',
  '9:30 PM',
  '10:00 PM',
  '10:30 PM',
  '11:00 PM',
  '11:30 PM',
  '12:00 AM'
];

interface AddressData {
  businessName: string;
  country: string;
  timingFrom?: string;
  timingTo?: string;
  shopTimings?: string;
  flatHouse?: string;
  street: string;
  landmark: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  latitude: number;
  longitude: number;
  fullAddress: string;
}

interface IdentityData {
  legalName: string;
  phone: string;
  dlNumber: string;
  dlFrontUrl: string;
  dlBackUrl: string;
  aadhaarNumber: string;
  aadhaarFrontUrl: string;
  aadhaarBackUrl: string;
  consentGiven: boolean;
}

interface VehicleFormData {
  vehicleType: 'car' | 'bike';
  manufacturer: string;
  model: string;
  variant: string;
  cc?: number | '';
  year: number | '';
  fuelType: string;
  transmission: string;
  seats: number | '';
  rcNumber: string;
  rcDocUrl: string;
  isSanitized: boolean;
  sanitizationPolicy: string;
  mileagePolicy: 'unlimited' | 'limited';
  includedKmPerDay?: number;
  extraKmCharge?: number;
  pricePerDay: number | '';
  discountedPrice?: number | '';
  depositAmount?: number | '';
  hourlyRates?: Record<number, number>;
  photos: string[];
}

const DEFAULT_CAR: VehicleFormData = {
  vehicleType: 'car',
  manufacturer: '',
  model: '',
  variant: '',
  cc: '',
  year: '',
  fuelType: '',
  transmission: '',
  seats: '',
  rcNumber: '',
  rcDocUrl: '',
  isSanitized: true,
  sanitizationPolicy: 'Cleaned & Safety Checked',
  mileagePolicy: 'unlimited',
  includedKmPerDay: undefined,
  extraKmCharge: undefined,
  pricePerDay: '',
  discountedPrice: '',
  depositAmount: '',
  photos: []
};

const DEFAULT_BIKE: VehicleFormData = {
  vehicleType: 'bike',
  manufacturer: '',
  model: '',
  variant: '',
  year: '',
  fuelType: '',
  transmission: '',
  seats: 2,
  rcNumber: '',
  rcDocUrl: '',
  isSanitized: true,
  sanitizationPolicy: 'Cleaned & Safety Checked',
  mileagePolicy: 'unlimited',
  includedKmPerDay: undefined,
  extraKmCharge: undefined,
  pricePerDay: '',
  discountedPrice: '',
  depositAmount: '',
  photos: []
};

export default function DealerOnboarding() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isAddingCarMode = searchParams.get('step') === '5' || searchParams.get('mode') === 'addCar';
  // Edit mode: comes from dealer dashboard "Edit Business Information" — shows steps 1-4, skips step 5 (cars)
  const isEditMode = searchParams.get('edit') === 'true';
  const isBranchMode = searchParams.get('branch') === 'new';
  const branchIdRef = useRef<string>(searchParams.get('branchId') || (isBranchMode ? `branch-${Date.now()}` : ''));

  // Step 1: Location search, Step 2: Address fields & map, Step 3: Identity, Step 4: Shop photo, Step 5: Cars, Step 6: Payout Setup, Step 7: Submitted
  const [currentStep, setCurrentStep] = useState<number>(() => {
    if (searchParams.get('step') === '6' || searchParams.get('editPayout') === 'true') return 6;
    return (searchParams.get('step') === '5' || searchParams.get('mode') === 'addCar') ? 5 : 1;
  });

  const stepContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (stepContainerRef.current) {
      stepContainerRef.current.scrollTop = 0;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    setInvalidFields(new Set());
    setErrorMessage('');
  }, [currentStep]);
  const [showQuestionsModal, setShowQuestionsModal] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [invalidFields, setInvalidFields] = useState<Set<string>>(new Set());

  const clearInvalidField = (field: string) => {
    setInvalidFields(prev => {
      if (!prev.has(field)) return prev;
      const next = new Set(prev);
      next.delete(field);
      if (next.size === 0) {
        setErrorMessage('');
      }
      return next;
    });
  };
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Step 1 state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<Array<{ name: string; lat: number; lng: number }>>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isAddressSelected, setIsAddressSelected] = useState<boolean>(false);

  // Step 2 state
  const [addressData, setAddressData] = useState<AddressData>({
    businessName: '',
    country: 'India',
    timingFrom: '9:00 AM',
    timingTo: '9:00 PM',
    shopTimings: '9:00 AM - 9:00 PM',
    flatHouse: '',
    street: '',
    landmark: '',
    locality: '',
    city: '',
    state: '',
    pincode: '',
    latitude: 13.0418,
    longitude: 80.2341,
    fullAddress: ''
  });
  const [mapAdjustMode, setMapAdjustMode] = useState<boolean>(false);

  // Step 3 state: Identity
  const [identityData, setIdentityData] = useState<IdentityData>({
    legalName: '',
    phone: '',
    dlNumber: '',
    dlFrontUrl: '',
    dlBackUrl: '',
    aadhaarNumber: '',
    aadhaarFrontUrl: '',
    aadhaarBackUrl: '',
    consentGiven: true
  });
  const [_ocrFeedback, setOcrFeedback] = useState<any>(null);
  const [isDlVerifying, setIsDlVerifying] = useState<boolean>(false);
  const [isAadhaarVerifying, setIsAadhaarVerifying] = useState<boolean>(false);
  const [dlError, setDlError] = useState<string>('');
  const [aadhaarError, setAadhaarError] = useState<string>('');

  // Step 4 state: Shop photo
  const [shopPhoto, setShopPhoto] = useState<string>('');
  const [rawShopPhoto, setRawShopPhoto] = useState<string>('');
  const [isCroppingShopPhoto, setIsCroppingShopPhoto] = useState<boolean>(false);

  // Step 5 state: Fleet Category Selection & Vehicles
  const [fleetCategory, setFleetCategory] = useState<'cars' | 'bikes' | 'both' | null>(null);
  const [isFleetSelected, setIsFleetSelected] = useState<boolean>(false);
  const [activeFleetTab, setActiveFleetTab] = useState<'car' | 'bike'>('car');

  // Cars state
  const [totalCarsCount, setTotalCarsCount] = useState<number>(1);
  const [currentCarIndex, setCurrentCarIndex] = useState<number>(0);
  const [carsList, setCarsList] = useState<VehicleFormData[]>([{ ...DEFAULT_CAR }]);

  // Bikes state
  const [totalBikesCount, setTotalBikesCount] = useState<number>(1);
  const [currentBikeIndex, setCurrentBikeIndex] = useState<number>(0);
  const [bikesList, setBikesList] = useState<VehicleFormData[]>([{ ...DEFAULT_BIKE }]);

  // Step 6 state: Payout Setup
  const [payoutData, setPayoutData] = useState({
    accountHolderName: '',
    accountNumber: '',
    ifscCode: '',
    panNumber: ''
  });

  // Sync step if search query parameter changes
  useEffect(() => {
    if (searchParams.get('step') === '6' || searchParams.get('editPayout') === 'true') {
      setCurrentStep(6);
    } else if (searchParams.get('step') === '5' || searchParams.get('mode') === 'addCar') {
      setCurrentStep(5);
    }
  }, [searchParams]);

  // Auto-redirect to dealer dashboard when step 7 (confirmation tick) is reached
  useEffect(() => {
    if (currentStep === 7) {
      const timer = setTimeout(() => {
        navigate(isBranchMode ? '/dealer/dashboard?tab=profile' : '/dealer/dashboard');
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [currentStep, isBranchMode, navigate]);

  // Load existing profile or draft on mount with pre-filled documents & shop photo
  useEffect(() => {
    // 1. Identity pre-filling from dedicated identity cache
    const cachedIdentity = localStorage.getItem('ab_dealer_identity');
    if (cachedIdentity) {
      try {
        const idData = JSON.parse(cachedIdentity);
        setIdentityData(prev => ({
          ...prev,
          legalName: idData.legalName || prev.legalName,
          phone: idData.phone || prev.phone,
          dlNumber: idData.dlNumber || prev.dlNumber,
          dlFrontUrl: idData.dlFrontUrl || prev.dlFrontUrl,
          dlBackUrl: idData.dlBackUrl || prev.dlBackUrl,
          aadhaarNumber: idData.aadhaarNumber || prev.aadhaarNumber,
          aadhaarFrontUrl: idData.aadhaarFrontUrl || prev.aadhaarFrontUrl,
          aadhaarBackUrl: idData.aadhaarBackUrl || prev.aadhaarBackUrl,
          consentGiven: idData.consentGiven ?? true
        }));
      } catch {}
    }

    // 2. Shop photo pre-filling (skip if creating a brand new branch)
    const cachedShopPhoto = localStorage.getItem('ab_dealer_shop_photo');
    if (cachedShopPhoto && !isBranchMode) {
      setShopPhoto(cachedShopPhoto);
    }

    // 3. Profile cache pre-filling
    const cachedProfile = localStorage.getItem('ab_dealer_profile');
    if (cachedProfile) {
      try {
        const parsed = JSON.parse(cachedProfile);
        if (!isBranchMode) {
          const resolvedName = parsed.businessName || 'After Brakes';
          setAddressData(prev => ({
            ...prev,
            businessName: resolvedName,
            country: parsed.country || prev.country,
            timingFrom: parsed.timingFrom || prev.timingFrom,
            timingTo: parsed.timingTo || prev.timingTo,
            shopTimings: parsed.shopTimings || prev.shopTimings,
            flatHouse: parsed.flatHouse || prev.flatHouse,
            street: parsed.street || prev.street,
            landmark: parsed.landmark || prev.landmark,
            locality: parsed.locality || prev.locality,
            city: parsed.city || prev.city,
            state: parsed.state || prev.state,
            pincode: parsed.pincode || prev.pincode,
            latitude: parsed.latitude || prev.latitude,
            longitude: parsed.longitude || prev.longitude,
            fullAddress: parsed.fullAddress || prev.fullAddress
          }));
          if (parsed.fullAddress || parsed.street) {
            setSearchQuery(parsed.fullAddress || `${parsed.street}, ${parsed.city || ''}`);
            setIsAddressSelected(true);
          }
          if (parsed.shopPhoto || cachedShopPhoto) {
            setShopPhoto(parsed.shopPhoto || cachedShopPhoto || '');
          }
        }
        if (parsed.identityData) {
          setIdentityData(prev => ({
            ...prev,
            legalName: parsed.identityData.legalName || prev.legalName,
            phone: parsed.identityData.phone || prev.phone,
            dlNumber: parsed.identityData.dlNumber || prev.dlNumber,
            dlFrontUrl: parsed.identityData.dlFrontUrl || prev.dlFrontUrl,
            dlBackUrl: parsed.identityData.dlBackUrl || prev.dlBackUrl,
            aadhaarNumber: parsed.identityData.aadhaarNumber || prev.aadhaarNumber,
            aadhaarFrontUrl: parsed.identityData.aadhaarFrontUrl || prev.aadhaarFrontUrl,
            aadhaarBackUrl: parsed.identityData.aadhaarBackUrl || prev.aadhaarBackUrl,
            consentGiven: true
          }));
        } else if (parsed.applicationStatus === 'APPROVED' || parsed.applicationStatus === 'PENDING_REVIEW' || isEditMode) {
          // If already approved dealer or in edit mode, prefill verified documents and owner info
          setIdentityData(prev => ({
            ...prev,
            legalName: parsed.ownerName || prev.legalName,
            phone: parsed.phone || prev.phone,
            dlFrontUrl: parsed.dlFrontUrl || prev.dlFrontUrl || '',
            aadhaarFrontUrl: parsed.aadhaarFrontUrl || prev.aadhaarFrontUrl || '',
            consentGiven: true
          }));
        }
      } catch {}
    }

    const savedUser = localStorage.getItem('ab_user_profile');
    if (savedUser) {
      try {
        const p = JSON.parse(savedUser);
        if (p.name) setIdentityData(prev => ({ ...prev, legalName: prev.legalName || p.name }));
        if (p.phone) setIdentityData(prev => ({ ...prev, phone: prev.phone || p.phone }));
      } catch {}
    }

    // 4. Fetch dealer profile from server to ensure complete pre-fill for existing dealers
    getDealerProfile().then(({ isDealer, dealer }) => {
      if (isDealer && dealer) {
        if (!isBranchMode) {
          if (dealer.businessName) {
            setAddressData(prev => ({
              ...prev,
              businessName: dealer.businessName || prev.businessName,
              country: dealer.country || prev.country,
              timingFrom: (dealer as any).timingFrom || prev.timingFrom,
              timingTo: (dealer as any).timingTo || prev.timingTo,
              shopTimings: (dealer as any).shopTimings || prev.shopTimings,
              flatHouse: dealer.flatHouse || prev.flatHouse,
              street: dealer.street || prev.street,
              landmark: dealer.landmark || prev.landmark,
              locality: dealer.locality || prev.locality,
              city: dealer.city || prev.city,
              state: dealer.state || prev.state,
              pincode: dealer.pincode || prev.pincode,
              latitude: dealer.latitude || prev.latitude,
              longitude: dealer.longitude || prev.longitude,
              fullAddress: dealer.fullAddress || prev.fullAddress
            }));
            if (dealer.fullAddress) {
              setSearchQuery(dealer.fullAddress);
              setIsAddressSelected(true);
            }
          }
          if (dealer.shopPhoto) {
            setShopPhoto(dealer.shopPhoto);
          }
        }
        setIdentityData(prev => ({
          ...prev,
          legalName: (dealer as any).ownerName || prev.legalName,
          phone: (dealer as any).phone || prev.phone,
          dlFrontUrl: (dealer as any).dlFrontUrl || prev.dlFrontUrl || '',
          aadhaarFrontUrl: (dealer as any).aadhaarFrontUrl || prev.aadhaarFrontUrl || '',
          consentGiven: true
        }));
        if (dealer.bankAccountHolder || dealer.bankAccountNumber || dealer.bankIfsc || dealer.panNumber) {
          setPayoutData(prev => ({
            accountHolderName: dealer.bankAccountHolder || prev.accountHolderName,
            accountNumber: dealer.bankAccountNumber || prev.accountNumber,
            ifscCode: dealer.bankIfsc || prev.ifscCode,
            panNumber: dealer.panNumber || prev.panNumber
          }));
        }
      }
    }).catch(() => {});

    // Payout pre-filling from cache & API
    const cachedPayout = localStorage.getItem('ab_dealer_payout');
    if (cachedPayout) {
      try {
        const p = JSON.parse(cachedPayout);
        setPayoutData(prev => ({
          accountHolderName: p.accountHolderName || prev.accountHolderName,
          accountNumber: p.accountNumber || prev.accountNumber,
          ifscCode: p.ifscCode || prev.ifscCode,
          panNumber: p.panNumber || prev.panNumber
        }));
      } catch {}
    }
    getDealerPayoutSetup().then((details) => {
      if (details) {
        setPayoutData(prev => ({
          accountHolderName: details.accountHolderName || prev.accountHolderName,
          accountNumber: details.accountNumber || prev.accountNumber,
          ifscCode: details.ifscCode || prev.ifscCode,
          panNumber: details.panNumber || prev.panNumber
        }));
      }
    }).catch(() => {});
  }, [isBranchMode]);

  // Location search effect for Step 1
  useEffect(() => {
    if (isAddressSelected || searchQuery.trim().length < 3) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    const timeout = setTimeout(async () => {
      setIsSearching(true);
      try {
        const results = await searchDeliveryLocations(searchQuery);
        if (!isAddressSelected) {
          const validResults = results
            .filter((r: any) => (r.display_name || r.address) && (r.display_name || r.address).trim().length > 0)
            .map((r: any) => ({
              name: r.display_name || r.address,
              lat: Number(r.lat),
              lng: Number(r.lon ?? r.lng)
            }));
          setSearchResults(validResults);
        }
      } catch {
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 400);

    return () => clearTimeout(timeout);
  }, [searchQuery, isAddressSelected]);

  // Handle "Use my current location"
  const handleUseCurrentLocation = async (): Promise<boolean> => {
    setIsSubmitting(true);
    setErrorMessage('');
    try {
      let coords: { lat: number; lng: number } | null = null;
      if (typeof window !== 'undefined' && navigator.geolocation) {
        coords = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              const live = { lat: pos.coords.latitude, lng: pos.coords.longitude };
              try {
                localStorage.setItem('userLat', live.lat.toString());
                localStorage.setItem('userLng', live.lng.toString());
              } catch {}
              resolve(live);
            },
            (err) => {
              console.warn('Geolocation error / permission denied:', err);
              resolve(getUserLiveCoordinates());
            },
            { timeout: 7000, enableHighAccuracy: true }
          );
        });
      }
      if (!coords) {
        coords = getUserLiveCoordinates();
      }

      if (coords) {
        const details = await reverseGeocodeDetails(coords.lat, coords.lng);
        const cityClean = details.city.replace(/Metropolitan Area/i, '').trim() || 'Chennai';
        const displayAddress = details.fullAddress || `${coords!.lat.toFixed(4)}, ${coords!.lng.toFixed(4)}`;

        setAddressData(prev => ({
          ...prev,
          latitude: coords!.lat,
          longitude: coords!.lng,
          street: details.street || prev.street,
          locality: details.locality || prev.locality,
          city: cityClean,
          state: details.state || prev.state || 'Tamil Nadu',
          pincode: details.pincode || prev.pincode,
          fullAddress: displayAddress
        }));

        setSearchQuery(displayAddress);
        setSearchResults([]);
        setIsAddressSelected(true);
        return true;
      }
      return false;
    } catch (e: any) {
      console.warn('Could not determine current location:', e);
      setErrorMessage('Could not fetch current coordinates. Please enter manually.');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  // Exit action
  const handleExit = () => {
    if (isBranchMode && branchIdRef.current) {
      discardBranchDraft(branchIdRef.current);
      navigate('/dealer/dashboard?tab=profile');
      return;
    }
    if (isAddingCarMode) {
      navigate('/dealer/dashboard?tab=listings');
      return;
    }
    if (isEditMode || searchParams.get('editPayout') === 'true' || isBranchMode) {
      navigate('/dealer/dashboard?tab=profile');
      return;
    }
    const cachedProfile = localStorage.getItem('ab_dealer_profile');
    let isApprovedDealer = false;
    if (cachedProfile) {
      try {
        const status = JSON.parse(cachedProfile).applicationStatus;
        isApprovedDealer = status === 'APPROVED' || status === 'PENDING_REVIEW' || status === 'SUBMITTED';
      } catch {}
    }
    if (isApprovedDealer) {
      navigate('/dealer/dashboard?tab=listings');
    } else {
      navigate('/profile');
    }
  };

  // Convert uploaded file to base64 (supports PDF, PNG, JPEG)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, callback: (url: string) => void) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('File size exceeds 10MB limit. Please choose a smaller file.');
      return;
    }

    const validTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
    if (!validTypes.includes(file.type) && !file.name.match(/\.(pdf|png|jpe?g)$/i)) {
      setErrorMessage('Please upload a valid PDF, PNG, or JPEG document.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        callback(event.target.result as string);
        setErrorMessage('');
      }
    };
    reader.readAsDataURL(file);
  };

  // Handle Shop Photo selection -> opens cropper modal to fit 16:9 frame
  const handleShopPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      setErrorMessage('File size exceeds 15MB limit. Please choose a smaller photo.');
      return;
    }

    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!validTypes.includes(file.type) && !file.name.match(/\.(png|jpe?g|webp)$/i)) {
      setErrorMessage('Please upload a valid PNG, JPEG, or WebP image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setRawShopPhoto(event.target.result as string);
        setIsCroppingShopPhoto(true);
        setErrorMessage('');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Handle Driving Licence upload with OCR verification
  const handleDlUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('File size exceeds 10MB limit. Please choose a smaller file.');
      return;
    }

    setDlError('');
    setIsDlVerifying(true);
    setErrorMessage('');

    try {
      const isValid = await verifyDocumentWithOCR(file, 'DRIVING_LICENCE');
      if (!isValid) {
        setDlError('invalid documemt');
        setIdentityData(prev => ({ ...prev, dlFrontUrl: '' }));
      } else {
        const reader = new FileReader();
        reader.onload = (event) => {
          if (event.target?.result) {
            const dataUrl = event.target.result as string;
            setIdentityData(prev => {
              const updated = { ...prev, dlFrontUrl: dataUrl };
              localStorage.setItem('ab_dealer_identity', JSON.stringify(updated));
              return updated;
            });
            setDlError('');
          }
        };
        reader.readAsDataURL(file);
      }
    } catch (err) {
      console.warn('DL OCR error:', err);
      setDlError('invalid documemt');
      setIdentityData(prev => ({ ...prev, dlFrontUrl: '' }));
    } finally {
      setIsDlVerifying(false);
      e.target.value = '';
    }
  };

  // Handle Aadhaar upload with OCR verification
  const handleAadhaarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('File size exceeds 10MB limit. Please choose a smaller file.');
      return;
    }

    setAadhaarError('');
    setIsAadhaarVerifying(true);
    setErrorMessage('');

    try {
      const isValid = await verifyDocumentWithOCR(file, 'AADHAAR');
      if (!isValid) {
        setAadhaarError('invalid documemt');
        setIdentityData(prev => ({ ...prev, aadhaarFrontUrl: '' }));
      } else {
        const reader = new FileReader();
        reader.onload = (event) => {
          if (event.target?.result) {
            const dataUrl = event.target.result as string;
            setIdentityData(prev => {
              const updated = { ...prev, aadhaarFrontUrl: dataUrl };
              localStorage.setItem('ab_dealer_identity', JSON.stringify(updated));
              return updated;
            });
            setAadhaarError('');
          }
        };
        reader.readAsDataURL(file);
      }
    } catch (err) {
      console.warn('Aadhaar OCR error:', err);
      setAadhaarError('invalid documemt');
      setIdentityData(prev => ({ ...prev, aadhaarFrontUrl: '' }));
    } finally {
      setIsAadhaarVerifying(false);
      e.target.value = '';
    }
  };

  // Select suggestion from dropdown
  const handleSelectSearchLocation = async (item: { name: string; lat: number; lng: number }) => {
    const rawParts = typeof item?.name === 'string' ? item.name.split(',').map(p => p.trim()).filter(Boolean) : [];
    
    // Resolve 100% accurate PIN code
    const pin = await resolveAccurateIndianPincode(
      rawParts[1] || '',
      rawParts[0] || '',
      '',
      item?.name || ''
    );

    setAddressData(prev => ({
      ...prev,
      street: rawParts[0] || prev.street,
      locality: rawParts[1] || prev.locality,
      city: rawParts[2] || rawParts[1] || prev.city || 'Chennai',
      state: prev.state || 'Tamil Nadu',
      pincode: pin || prev.pincode,
      fullAddress: item?.name || '',
      latitude: item.lat,
      longitude: item.lng
    }));
    setSearchQuery(item.name);
    setSearchResults([]);
    setIsAddressSelected(true);
  };

  // Handle Step 1 Next button
  const handleStep1Next = () => {
    if (!isAddressSelected && !addressData.fullAddress.trim() && !searchQuery.trim()) {
      setInvalidFields(new Set(['location']));
      setErrorMessage('Please enter all of the required fields.');
      return;
    }
    setInvalidFields(new Set());
    setErrorMessage('');
    setCurrentStep(2);
    setMapAdjustMode(false);
  };

  // Handle Step 2 Next (Address confirmation)
  const handleStep2Next = async () => {
    const missing = new Set<string>();
    if (!addressData.businessName.trim()) missing.add('businessName');
    if (!addressData.street.trim()) missing.add('street');
    if (!addressData.city.trim()) missing.add('city');
    if (!addressData.state.trim()) missing.add('state');
    if (!addressData.pincode.trim()) missing.add('pincode');

    if (missing.size > 0) {
      setInvalidFields(missing);
      setErrorMessage('Please enter all of the required fields.');
      return;
    }

    setInvalidFields(new Set());
    setErrorMessage('');

    if (!mapAdjustMode) {
      // Transition to precise pin adjustment on map
      // If address was entered manually, geocode to ensure map centers on exact garage area
      if (!isAddressSelected || !addressData.fullAddress.trim()) {
        try {
          const query = `${addressData.street}, ${addressData.locality || ''}, ${addressData.city}, ${addressData.pincode}`;
          const searchResults = await searchDeliveryLocations(query);
          if (searchResults && searchResults.length > 0) {
            setAddressData(prev => ({
              ...prev,
              latitude: searchResults[0].lat,
              longitude: searchResults[0].lon,
              fullAddress: searchResults[0].display_name
            }));
          }
        } catch (e) {
          console.warn('Geocoding check before map adjust failed:', e);
        }
      }
      setMapAdjustMode(true);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');
    try {
      await saveBusinessAddress(addressData, isBranchMode ? branchIdRef.current : undefined);
      setCurrentStep(3);
    } catch (e: any) {
      setErrorMessage(e.message || 'Error saving address');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Step 3 Next (Identity Verification)
  const handleStep3Next = async () => {
    const missing = new Set<string>();
    if (!identityData.legalName.trim()) missing.add('legalName');
    if (!identityData.phone.trim()) missing.add('phone');
    if (!identityData.dlFrontUrl) missing.add('dlFrontUrl');
    if (!identityData.aadhaarFrontUrl) missing.add('aadhaarFrontUrl');
    if (!identityData.consentGiven) missing.add('consentGiven');

    if (missing.size > 0) {
      setInvalidFields(missing);
      setErrorMessage('Please enter all of the required fields.');
      return;
    }

    setInvalidFields(new Set());
    setErrorMessage('');
    setIsSubmitting(true);
    try {
      const res = await submitIdentityVerification({
        ...identityData,
        dlFrontUrl: identityData.dlFrontUrl,
        aadhaarFrontUrl: identityData.aadhaarFrontUrl
      });
      localStorage.setItem('ab_dealer_identity', JSON.stringify(identityData));
      setOcrFeedback(res);
      setCurrentStep(4);
    } catch (e: any) {
      setErrorMessage(e.message || 'Identity processing error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Step 4 Next (Shop Photo)
  const handleStep4Next = async () => {
    if (!shopPhoto) {
      setInvalidFields(new Set(['shopPhoto']));
      setErrorMessage('Please enter all of the required fields.');
      return;
    }
    setInvalidFields(new Set());
    setErrorMessage('');
    setIsSubmitting(true);
    try {
      await uploadShopPhoto(shopPhoto, isBranchMode ? branchIdRef.current : undefined);
      setCurrentStep(5);
      setIsFleetSelected(false);
    } catch (e: any) {
      setErrorMessage(e.message || 'Failed to save shop photo');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Save in Edit Mode (Step 4 in edit mode = final step, save and return)
  const handleSaveEdits = async () => {
    const missing = new Set<string>();
    if (!addressData.businessName.trim()) missing.add('businessName');
    if (!addressData.street.trim()) missing.add('street');
    if (!addressData.city.trim()) missing.add('city');
    if (!addressData.state.trim()) missing.add('state');
    if (!addressData.pincode.trim()) missing.add('pincode');
    if (!shopPhoto) missing.add('shopPhoto');

    if (missing.size > 0) {
      setInvalidFields(missing);
      setErrorMessage('Please enter all of the required fields.');
      return;
    }

    setInvalidFields(new Set());
    setErrorMessage('');
    setIsSubmitting(true);
    try {
      if (addressData.businessName.trim()) {
        await saveBusinessAddress(addressData, isBranchMode ? branchIdRef.current : undefined);
      }
      if (shopPhoto) {
        await uploadShopPhoto(shopPhoto, isBranchMode ? branchIdRef.current : undefined);
      }
      navigate('/dealer/dashboard?tab=profile');
    } catch (e: any) {
      setErrorMessage(e.message || 'Failed to save changes');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Step 5: Update current car in list
  const updateCurrentCar = (updates: Partial<VehicleFormData>) => {
    setCarsList(prev => {
      const copy = [...prev];
      copy[currentCarIndex] = { ...copy[currentCarIndex], ...updates };
      return copy;
    });
  };

  // Handle Step 5: Update current bike in list
  const updateCurrentBike = (updates: Partial<VehicleFormData>) => {
    setBikesList(prev => {
      const copy = [...prev];
      copy[currentBikeIndex] = { ...copy[currentBikeIndex], ...updates };
      return copy;
    });
  };

  // Handle Step 5: Submit / List Vehicle (Car or Bike)
  const handleListVehicle = async () => {
    const isBike = activeFleetTab === 'bike' || fleetCategory === 'bikes';

    if (isBike) {
      const currentBike = bikesList[currentBikeIndex] || DEFAULT_BIKE;
      const missing = new Set<string>();

      if (!currentBike.photos || currentBike.photos.length === 0) missing.add('bikePhotos');
      if (!currentBike.manufacturer) missing.add('bikeManufacturer');
      if (!currentBike.model || !currentBike.model.trim()) missing.add('bikeModel');
      if (!currentBike.year) missing.add('bikeYear');
      if (!currentBike.fuelType) missing.add('bikeFuelType');
      if (!currentBike.transmission) missing.add('bikeTransmission');
      if (!currentBike.rcNumber || !currentBike.rcNumber.trim()) missing.add('bikeRcNumber');
      if (!currentBike.pricePerDay || Number(currentBike.pricePerDay) <= 0) missing.add('bikePricePerDay');

      if (currentBike.mileagePolicy === 'limited') {
        const km = currentBike.includedKmPerDay;
        if (km === undefined || km === null || km <= 0) missing.add('bikeIncludedKmPerDay');
        if (!currentBike.extraKmCharge || currentBike.extraKmCharge < 1) missing.add('bikeExtraKmCharge');
      }

      if (missing.size > 0) {
        setInvalidFields(missing);
        setErrorMessage('Please enter all of the required fields.');
        return;
      }

      setInvalidFields(new Set());
      setErrorMessage('');
      setIsSubmitting(true);
      try {
        const bikePrice = Number(currentBike.pricePerDay) || 0;
        await saveVehicleListing({
          ...currentBike,
          dealerId: isBranchMode ? branchIdRef.current : undefined,
          vehicleType: 'bike',
          year: Number(currentBike.year),
          seats: 2,
          pricePerDay: bikePrice,
          discountedPrice: currentBike.discountedPrice && Number(currentBike.discountedPrice) > 0 && Number(currentBike.discountedPrice) < bikePrice ? Number(currentBike.discountedPrice) : undefined,
          depositAmount: Number(currentBike.depositAmount) || 0,
          hourlyRates: currentBike.hourlyRates || (getDefaultHourlyRates(bikePrice, true) as Record<number, number>),
          includedKmPerDay: currentBike.mileagePolicy === 'limited' ? (currentBike.includedKmPerDay !== undefined ? Number(currentBike.includedKmPerDay) : 300) : undefined,
          extraKmCharge: currentBike.mileagePolicy === 'limited' ? (Number(currentBike.extraKmCharge) || undefined) : undefined,
          photos: currentBike.photos
        });

        if (currentBikeIndex < totalBikesCount - 1) {
          setCurrentBikeIndex(prev => prev + 1);
          if (!bikesList[currentBikeIndex + 1]) {
            setBikesList(prev => [...prev, { ...DEFAULT_BIKE }]);
          }
          if (stepContainerRef.current) stepContainerRef.current.scrollTop = 0;
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
        } else {
          // All bikes listed
          if (isAddingCarMode) {
            navigate('/dealer/dashboard?tab=listings');
          } else {
            setCurrentStep(6);
            if (stepContainerRef.current) stepContainerRef.current.scrollTop = 0;
            window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
          }
        }
      } catch (e: any) {
        setErrorMessage(e.message || 'Failed to list bike');
      } finally {
        setIsSubmitting(false);
      }

    } else {
      // Car listing
      const currentCar = carsList[currentCarIndex] || DEFAULT_CAR;
      const missing = new Set<string>();

      if (!currentCar.photos || currentCar.photos.length === 0) missing.add('carPhotos');
      if (!currentCar.manufacturer) missing.add('carManufacturer');
      if (!currentCar.model || !currentCar.model.trim()) missing.add('carModel');
      if (!currentCar.variant) missing.add('carVariant');
      if (!currentCar.year) missing.add('carYear');
      if (!currentCar.seats) missing.add('carSeats');
      if (!currentCar.fuelType) missing.add('carFuelType');
      if (!currentCar.transmission) missing.add('carTransmission');
      if (!currentCar.rcNumber || !currentCar.rcNumber.trim()) missing.add('carRcNumber');
      if (!currentCar.pricePerDay || Number(currentCar.pricePerDay) <= 0) missing.add('carPricePerDay');

      if (currentCar.mileagePolicy === 'limited') {
        const km = currentCar.includedKmPerDay;
        if (km === undefined || km === null || km <= 0) missing.add('carIncludedKmPerDay');
        if (!currentCar.extraKmCharge || currentCar.extraKmCharge < 1) missing.add('carExtraKmCharge');
      }

      if (missing.size > 0) {
        setInvalidFields(missing);
        setErrorMessage('Please enter all of the required fields.');
        return;
      }

      setInvalidFields(new Set());
      setErrorMessage('');
      try {
        const carPrice = Number(currentCar.pricePerDay) || 0;
        await saveVehicleListing({
          ...currentCar,
          dealerId: isBranchMode ? branchIdRef.current : undefined,
          vehicleType: 'car',
          year: Number(currentCar.year),
          seats: Number(currentCar.seats),
          pricePerDay: carPrice,
          discountedPrice: currentCar.discountedPrice && Number(currentCar.discountedPrice) > 0 && Number(currentCar.discountedPrice) < carPrice ? Number(currentCar.discountedPrice) : undefined,
          depositAmount: Number(currentCar.depositAmount) || 0,
          hourlyRates: currentCar.hourlyRates || (getDefaultHourlyRates(carPrice, false) as Record<number, number>),
          includedKmPerDay: currentCar.mileagePolicy === 'limited' ? (currentCar.includedKmPerDay !== undefined ? Number(currentCar.includedKmPerDay) : 300) : undefined,
          extraKmCharge: currentCar.mileagePolicy === 'limited' ? (Number(currentCar.extraKmCharge) || undefined) : undefined,
          photos: currentCar.photos
        });

        if (currentCarIndex < totalCarsCount - 1) {
          setCurrentCarIndex(prev => prev + 1);
          if (!carsList[currentCarIndex + 1]) {
            setCarsList(prev => [...prev, { ...DEFAULT_CAR }]);
          }
          if (stepContainerRef.current) stepContainerRef.current.scrollTop = 0;
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
        } else if (fleetCategory === 'both') {
          // Cars completed, switch to bikes
          setActiveFleetTab('bike');
          if (stepContainerRef.current) stepContainerRef.current.scrollTop = 0;
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
        } else {
          // All cars listed
          if (isAddingCarMode) {
            navigate('/dealer/dashboard?tab=listings');
          } else {
            setCurrentStep(6);
            if (stepContainerRef.current) stepContainerRef.current.scrollTop = 0;
            window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
          }
        }
      } catch (e: any) {
        setErrorMessage(e.message || 'Failed to list car');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const handleStep6Submit = async () => {
    const missing = new Set<string>();
    const holder = payoutData.accountHolderName.trim();
    const accNum = payoutData.accountNumber.trim().replace(/\s+/g, '');
    const ifsc = payoutData.ifscCode.trim().toUpperCase();
    const pan = payoutData.panNumber.trim().toUpperCase();

    if (!holder) missing.add('accountHolderName');
    if (!accNum || accNum.length < 8) missing.add('accountNumber');
    if (!ifsc || ifsc.length !== 11) missing.add('ifscCode');
    if (!pan || pan.length !== 10) missing.add('panNumber');

    if (missing.size > 0) {
      setInvalidFields(missing);
      if (missing.has('ifscCode') && ifsc && ifsc.length !== 11) {
        setErrorMessage('IFSC code must be exactly 11 characters (e.g. HDFC0001234).');
      } else if (missing.has('panNumber') && pan && pan.length !== 10) {
        setErrorMessage('PAN Card Number must be exactly 10 characters (e.g. ABCDE1234F).');
      } else {
        setErrorMessage('Please enter all of the required fields.');
      }
      return;
    }

    setInvalidFields(new Set());
    setErrorMessage('');
    setIsSubmitting(true);

    try {
      await saveDealerPayoutSetup({
        accountHolderName: holder,
        accountNumber: accNum,
        ifscCode: ifsc,
        panNumber: pan,
        branchId: isBranchMode ? branchIdRef.current : undefined
      });

      if (searchParams.get('editPayout') === 'true') {
        navigate('/dealer/dashboard?tab=profile');
        return;
      }

      await submitDealerApplication(isBranchMode ? branchIdRef.current : undefined);
      setCurrentStep(7);
    } catch (e: any) {
      setErrorMessage(e.message || 'Failed to save payout setup');
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentCar = carsList[currentCarIndex] || DEFAULT_CAR;
  const currentBike = bikesList[currentBikeIndex] || DEFAULT_BIKE;

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-white flex flex-col max-w-md mx-auto w-full relative pb-28">
      {/* Top Header Pills - hidden on step 7 */}
      {currentStep < 7 && (
        <div className="px-5 pt-8 pb-4 flex items-center justify-between border-b border-gray-800/80 bg-[#1E1E1E]/90 backdrop-blur-md sticky top-0 z-40">
          <button
            onClick={handleExit}
            className="px-4 py-1.5 rounded-full border border-gray-700 bg-[#2A2A2A] hover:bg-[#333333] text-xs font-semibold text-white transition-colors"
          >
            Exit
          </button>

          <button
            onClick={() => setShowQuestionsModal(true)}
            className="px-4 py-1.5 rounded-full border border-gray-700 bg-[#2A2A2A] hover:bg-[#333333] text-xs font-semibold text-white transition-colors"
          >
            Questions?
          </button>
        </div>
      )}

      {/* Error alert if any */}
      {errorMessage && (
        <div className="mx-5 mt-4 p-3 bg-red-900/30 border border-red-700/60 rounded-xl text-xs text-red-200">
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Main Content Area */}
      <div ref={stepContainerRef} className="flex-1 px-5 pt-6 overflow-y-auto">

        {/* STEP 1: BUSINESS LOCATION SEARCH */}
        {currentStep === 1 && (
          <div className="flex flex-col gap-5 animate-in fade-in">
            <div className="space-y-2">
              <h1 className="text-3xl font-extrabold text-white tracking-tight leading-tight">
                Set up your{' '}
                <span 
                  className="font-tillana font-normal tracking-normal text-[1.14em] text-white inline-block align-baseline ml-2"
                  style={{ fontFamily: "'Tillana', cursive", fontWeight: 400 }}
                >
                  After<span className="ml-[3.5px]">Brakes</span>
                </span>{' '}
                dealer listing
              </h1>
            </div>

            {/* Address Search Input matching media_1791985648847.jpg */}
            <div className="relative mt-2">
              <div className={`flex items-center gap-3 bg-[#111111] rounded-full px-5 py-4 transition-colors shadow-inner ${
                invalidFields.has('location') ? 'border border-red-500/80 ring-1 ring-red-500/30' : 'border border-gray-700 focus-within:border-[#2B5CE0]'
              }`}>
                <svg className="w-5 h-5 text-gray-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <circle cx="11" cy="11" r="8"/>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                </svg>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    clearInvalidField('location');
                    if (isAddressSelected) setIsAddressSelected(false);
                  }}

                  className="bg-transparent text-white placeholder-gray-500 text-sm focus:outline-none w-full"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchResults([]);
                      setIsAddressSelected(false);
                      setAddressData(prev => ({ ...prev, fullAddress: '' }));
                    }}
                    className="text-gray-400 hover:text-white p-1 text-xs"
                    title="Clear address"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Suggestions dropdown - only shown when actively typing and no address is selected */}
              {!isAddressSelected && isSearching && (
                <div className="p-3 text-xs text-gray-400 text-center mt-2">Searching locations...</div>
              )}

              {!isAddressSelected && searchResults.length > 0 && (
                <div className="mt-2 bg-[#111111] border border-gray-800 rounded-2xl overflow-hidden shadow-2xl divide-y divide-gray-800">
                  {searchResults.map((item, i) => (
                    <button
                      key={i}
                      onClick={() => handleSelectSearchLocation(item)}
                      className="w-full text-left p-3.5 hover:bg-[#252525] transition-colors text-xs text-gray-200 flex items-start gap-2.5"
                    >
                      <svg className="w-4 h-4 text-[#2B5CE0] mt-0.5 shrink-0" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
                      </svg>
                      <span className="line-clamp-2">{item.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* "Current location" Button - Balanced size */}
            <div className="mt-6 pt-6 border-t border-gray-800 flex justify-center">
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={isSubmitting}
                className="py-3 px-6 bg-[#2A2A2A] hover:bg-[#333333] border border-gray-700 rounded-2xl text-sm font-semibold text-gray-200 hover:text-white flex items-center justify-center gap-3 transition-all duration-200 active:scale-[0.98] disabled:opacity-60 shadow-md"
              >
                <div className="w-6 h-6 rounded-[8px] bg-[#2B5CE0] flex items-center justify-center shrink-0 shadow-sm">
                  {isSubmitting ? (
                    <svg className="w-3.5 h-3.5 text-white animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
                    </svg>
                  ) : (
                    <svg className="w-3.5 h-3.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="3 11 22 2 13 21 11 13 3 11" />
                    </svg>
                  )}
                </div>
                <span>{isSubmitting ? 'Detecting location...' : 'Current location'}</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: CONFIRM SHOP DETAILS (Fields & Map Pin) */}
        {currentStep === 2 && (
          <div className="flex flex-col gap-4 animate-in fade-in">
            {!mapAdjustMode ? (
              <>
                <div className="space-y-1">
                  <h1 className="text-2xl font-bold text-white tracking-tight">Confirm Shop Details</h1>
                  <p className="text-xs text-gray-400">Ensure your shop details match your registered business premises.</p>
                </div>

                {/* Country selector */}
                <div className="bg-[#111111] border border-gray-800 rounded-2xl p-3">
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Country/region</label>
                  <div className="relative flex items-center">
                    <select 
                      value={addressData.country}
                      onChange={(e) => setAddressData({ ...addressData, country: e.target.value })}
                      className="w-full appearance-none bg-transparent text-sm font-semibold text-white focus:outline-none cursor-pointer pr-6"
                    >
                      <option value="India" className="bg-[#1E1E1E] text-white">India</option>
                    </select>
                    <svg className="w-3.5 h-3.5 absolute right-1 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                  </div>
                </div>

                {/* Business Name */}
                <div className={`bg-[#111111] rounded-2xl p-3 transition-colors ${
                  invalidFields.has('businessName') ? 'border border-red-500/80 ring-1 ring-red-500/30' : 'border border-gray-800'
                }`}>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Business / Garage Name</label>
                  <input
                    type="text"
                    value={addressData.businessName}
                    onChange={(e) => {
                      setAddressData({ ...addressData, businessName: e.target.value });
                      clearInvalidField('businessName');
                    }}

                    className="w-full bg-transparent text-sm font-semibold text-white focus:outline-none"
                  />
                </div>

                {/* Stacked Form Fields matching media_1791985705298.png */}
                <div className="bg-[#111111] border border-gray-800 rounded-2xl overflow-hidden divide-y divide-gray-800">
                  {/* Shop Timings */}
                  <div className="p-3">
                    <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1.5">Shop Timings</label>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-[#181818] p-2 px-3 rounded-xl border border-gray-800 focus-within:border-[#2b5ce0] transition-colors">
                        <span className="text-[9px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">From</span>
                        <div className="relative flex items-center">
                          <select
                            value={addressData.timingFrom || '9:00 AM'}
                            onChange={(e) => {
                              const fromVal = e.target.value;
                              setAddressData(prev => ({
                                ...prev,
                                timingFrom: fromVal,
                                shopTimings: `${fromVal} - ${prev.timingTo || '9:00 PM'}`
                              }));
                            }}
                            className="w-full appearance-none bg-transparent text-xs sm:text-sm font-semibold text-white focus:outline-none cursor-pointer pr-4"
                          >
                            {SHOP_TIMING_OPTIONS.map((t) => (
                              <option key={t} value={t} className="bg-[#1E1E1E] text-white">
                                {t}
                              </option>
                            ))}
                          </select>
                          <svg className="w-3.5 h-3.5 absolute right-0 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                        </div>
                      </div>

                      <div className="bg-[#181818] p-2 px-3 rounded-xl border border-gray-800 focus-within:border-[#2b5ce0] transition-colors">
                        <span className="text-[9px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">To</span>
                        <div className="relative flex items-center">
                          <select
                            value={addressData.timingTo || '9:00 PM'}
                            onChange={(e) => {
                              const toVal = e.target.value;
                              setAddressData(prev => ({
                                ...prev,
                                timingTo: toVal,
                                shopTimings: `${prev.timingFrom || '9:00 AM'} - ${toVal}`
                              }));
                            }}
                            className="w-full appearance-none bg-transparent text-xs sm:text-sm font-semibold text-white focus:outline-none cursor-pointer pr-4"
                          >
                            {SHOP_TIMING_OPTIONS.map((t) => (
                              <option key={t} value={t} className="bg-[#1E1E1E] text-white">
                                {t}
                              </option>
                            ))}
                          </select>
                          <svg className="w-3.5 h-3.5 absolute right-0 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className={`p-3 transition-colors ${invalidFields.has('street') ? 'border border-red-500/80 rounded-xl m-1 bg-red-950/20' : ''}`}>
                    <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">Street address *</label>
                    <input
                      type="text"
                      value={addressData.street}
                      onChange={(e) => {
                        setAddressData({ ...addressData, street: e.target.value });
                        clearInvalidField('street');
                      }}

                      className="w-full bg-transparent text-sm text-white font-medium focus:outline-none"
                    />
                  </div>

                  <div className="p-3">
                    <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">Nearby landmark (if applicable)</label>
                    <input
                      type="text"
                      value={addressData.landmark}
                      onChange={(e) => setAddressData({ ...addressData, landmark: e.target.value })}

                      className="w-full bg-transparent text-sm text-white focus:outline-none"
                    />
                  </div>

                  <div className="p-3">
                    <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">District / Locality</label>
                    <input
                      type="text"
                      value={addressData.locality}
                      onChange={(e) => setAddressData({ ...addressData, locality: e.target.value })}

                      className="w-full bg-transparent text-sm text-white focus:outline-none"
                    />
                  </div>

                  <div className={`p-3 transition-colors ${invalidFields.has('city') ? 'border border-red-500/80 rounded-xl m-1 bg-red-950/20' : ''}`}>
                    <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">City / Town *</label>
                    <input
                      type="text"
                      value={addressData.city}
                      onChange={(e) => {
                        setAddressData({ ...addressData, city: e.target.value });
                        clearInvalidField('city');
                      }}

                      className="w-full bg-transparent text-sm text-white focus:outline-none"
                    />
                  </div>

                  <div className={`p-3 transition-colors ${invalidFields.has('state') ? 'border border-red-500/80 rounded-xl m-1 bg-red-950/20' : ''}`}>
                    <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">State / Union territory *</label>
                    <input
                      type="text"
                      value={addressData.state}
                      onChange={(e) => {
                        setAddressData({ ...addressData, state: e.target.value });
                        clearInvalidField('state');
                      }}

                      className="w-full bg-transparent text-sm text-white focus:outline-none"
                    />
                  </div>

                  <div className={`p-3 transition-colors ${invalidFields.has('pincode') ? 'border border-red-500/80 rounded-xl m-1 bg-red-950/20' : ''}`}>
                    <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">PIN code *</label>
                    <input
                      type="text"
                      value={addressData.pincode}
                      onChange={(e) => {
                        setAddressData({ ...addressData, pincode: e.target.value });
                        clearInvalidField('pincode');
                      }}

                      className="w-full bg-transparent text-sm text-white font-mono focus:outline-none"
                    />
                  </div>
                </div>
              </>
            ) : (
              /* MAP PIN ADJUSTMENT VIEW matching media_1791985782803.jpg */
              <div className="space-y-4 animate-in fade-in">
                <div className="space-y-1">
                  <h1 className="text-2xl font-bold text-white tracking-tight">Is the pin in the precise spot?</h1>
                </div>

                <DealerLocationMap
                  initialLat={addressData.latitude}
                  initialLng={addressData.longitude}
                  addressString={addressData.fullAddress}
                  onLocationChange={(lat, lng, addressInfo) => {
                    const fullAddr = typeof addressInfo === 'string'
                      ? addressInfo
                      : (addressInfo?.fullAddress || addressInfo?.displayName || '');
                    setAddressData(prev => ({
                      ...prev,
                      latitude: lat,
                      longitude: lng,
                      fullAddress: fullAddr || prev.fullAddress
                    }));
                  }}
                />

                <div className="bg-[#111111] p-3 rounded-xl border border-gray-800 text-[11px] text-gray-400">
                  <span className="font-semibold text-white">Tip:</span> Moving the pin updates the pick-up center for renters and allows our optional ₹350 delivery eligibility to be accurately calculated.
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3: DEALER IDENTITY VERIFICATION */}
        {currentStep === 3 && (
          <div className="flex flex-col gap-4 animate-in fade-in">
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-white tracking-tight">Dealer identity verification</h1>
              <p className="text-xs text-gray-400">
                To protect our car-sharing community, we verify partner government identity documents under Indian regulations.
              </p>
            </div>

            {/* Legal Name & Phone */}
            <div className="bg-[#111111] border border-gray-800 rounded-2xl p-3.5 space-y-3">
              <div>
                <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Full Legal Name (as on DL/Aadhaar) *</label>
                <input
                  type="text"
                  value={identityData.legalName}
                  onChange={(e) => {
                    setIdentityData({ ...identityData, legalName: e.target.value });
                    clearInvalidField('legalName');
                  }}

                  className={`w-full bg-[#1A1A1A] rounded-xl px-3 py-2 text-sm text-white focus:outline-none transition-colors ${
                    invalidFields.has('legalName') ? 'border border-red-500/80 ring-1 ring-red-500/30' : 'border border-gray-700/80'
                  }`}
                />
              </div>

              <div>
                <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Mobile Phone Number *</label>
                <div className={`rounded-xl transition-colors ${
                  invalidFields.has('phone') ? 'border border-red-500/80 ring-1 ring-red-500/30' : ''
                }`}>
                  <PhoneInput
                    value={identityData.phone}
                    onChange={(val) => {
                      setIdentityData({ ...identityData, phone: val });
                      clearInvalidField('phone');
                    }}
                    inputClassName="bg-[#1A1A1A] border-gray-700/80"
                    buttonClassName="bg-[#1A1A1A] border-gray-700/80"
                  />
                </div>
              </div>
            </div>

            {/* Driving Licence Upload Card */}
            <div className={`bg-[#111111] rounded-2xl p-4 space-y-3 transition-colors ${
              invalidFields.has('dlFrontUrl') ? 'border border-red-500/80 ring-1 ring-red-500/30' : 'border border-gray-800'
            }`}>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Driving Licence</h3>
                  <p className="text-[11px] text-gray-400">Front document of your original driving licence</p>
                </div>
                <span className="text-[10px] bg-blue-900/40 text-blue-300 px-2 py-0.5 rounded-full font-semibold">Required</span>
              </div>

              {isDlVerifying ? (
                <div className="border border-gray-800 rounded-xl h-24 bg-[#141414] flex items-center justify-center">
                  <div className="flex items-center gap-2.5 text-xs text-gray-300">
                    <div className="w-4 h-4 border-2 border-[#2B5CE0] border-t-transparent rounded-full animate-spin" />
                    <span>Verifying document with OCR...</span>
                  </div>
                </div>
              ) : identityData.dlFrontUrl ? (
                /* Accepted: just show a blue tick mark, not a whole image or doc details */
                <div className="relative rounded-xl border border-gray-800 h-24 bg-[#141414] flex items-center justify-center">
                  <div className="w-9 h-9 rounded-full bg-[#2B5CE0] flex items-center justify-center">
                    <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIdentityData(prev => ({ ...prev, dlFrontUrl: '' }));
                      setDlError('');
                    }}
                    className="absolute top-2.5 right-2.5 text-[11px] text-gray-400 hover:text-white px-2 py-0.5 rounded bg-[#202020] transition-colors"
                  >
                    Change
                  </button>
                </div>
              ) : dlError ? (
                /* Invalid: white text 'invalid documemt' without any lucide icons */
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-xl h-24 hover:border-gray-600 cursor-pointer transition-colors bg-[#181818] p-3 text-center">
                  <span className="text-white text-xs font-semibold">invalid documemt</span>
                  <span className="text-[10px] text-gray-400 mt-1 underline">Click to upload again</span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                    onChange={(e) => {
                      handleDlUpload(e);
                      clearInvalidField('dlFrontUrl');
                    }}
                    className="hidden"
                  />
                </label>
              ) : (
                /* Idle upload field */
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-xl py-4 hover:border-[#2B5CE0] cursor-pointer transition-colors bg-[#181818]">
                  <svg className="w-6 h-6 text-gray-400 mb-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                    <polyline points="17 8 12 3 7 8"/>
                    <line x1="12" y1="3" x2="12" y2="15"/>
                  </svg>
                  <span className="text-xs text-gray-300 font-semibold">Upload Driving Licence Document</span>
                  <span className="text-[10px] text-gray-500 mt-0.5">PDF, PNG or JPEG up to 10MB</span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                    onChange={(e) => {
                      handleDlUpload(e);
                      clearInvalidField('dlFrontUrl');
                    }}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {/* Aadhaar Card Upload Card */}
            <div className={`bg-[#111111] rounded-2xl p-4 space-y-3 transition-colors ${
              invalidFields.has('aadhaarFrontUrl') ? 'border border-red-500/80 ring-1 ring-red-500/30' : 'border border-gray-800'
            }`}>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Aadhaar Card</h3>
                  <p className="text-[11px] text-gray-400">Front document of your Aadhaar card</p>
                </div>
                <span className="text-[10px] bg-blue-900/40 text-blue-300 px-2 py-0.5 rounded-full font-semibold">Required</span>
              </div>

              {isAadhaarVerifying ? (
                <div className="border border-gray-800 rounded-xl h-24 bg-[#141414] flex items-center justify-center">
                  <div className="flex items-center gap-2.5 text-xs text-gray-300">
                    <div className="w-4 h-4 border-2 border-[#2B5CE0] border-t-transparent rounded-full animate-spin" />
                    <span>Verifying document with OCR...</span>
                  </div>
                </div>
              ) : identityData.aadhaarFrontUrl ? (
                /* Accepted: just show a blue tick mark, not a whole image or doc details */
                <div className="relative rounded-xl border border-gray-800 h-24 bg-[#141414] flex items-center justify-center">
                  <div className="w-9 h-9 rounded-full bg-[#2B5CE0] flex items-center justify-center">
                    <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIdentityData(prev => ({ ...prev, aadhaarFrontUrl: '' }));
                      setAadhaarError('');
                    }}
                    className="absolute top-2.5 right-2.5 text-[11px] text-gray-400 hover:text-white px-2 py-0.5 rounded bg-[#202020] transition-colors"
                  >
                    Change
                  </button>
                </div>
              ) : aadhaarError ? (
                /* Invalid: white text 'invalid documemt' without any lucide icons */
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-xl h-24 hover:border-gray-600 cursor-pointer transition-colors bg-[#181818] p-3 text-center">
                  <span className="text-white text-xs font-semibold">invalid documemt</span>
                  <span className="text-[10px] text-gray-400 mt-1 underline">Click to upload again</span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                    onChange={(e) => {
                      handleAadhaarUpload(e);
                      clearInvalidField('aadhaarFrontUrl');
                    }}
                    className="hidden"
                  />
                </label>
              ) : (
                /* Idle upload field */
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-xl py-4 hover:border-[#2B5CE0] cursor-pointer transition-colors bg-[#181818]">
                  <svg className="w-6 h-6 text-gray-400 mb-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                    <polyline points="17 8 12 3 7 8"/>
                    <line x1="12" y1="3" x2="12" y2="15"/>
                  </svg>
                  <span className="text-xs text-gray-300 font-semibold">Upload Aadhaar Document</span>
                  <span className="text-[10px] text-gray-500 mt-0.5">PDF, PNG or JPEG up to 10MB</span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                    onChange={(e) => {
                      handleAadhaarUpload(e);
                      clearInvalidField('aadhaarFrontUrl');
                    }}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {/* Explicit Consent Checkbox */}
            <div className={`bg-[#1A1A1A] p-3.5 rounded-2xl flex items-start gap-3 transition-colors ${
              invalidFields.has('consentGiven') ? 'border border-red-500/80 ring-1 ring-red-500/30' : 'border border-gray-800'
            }`}>
              <input
                type="checkbox"
                id="dealerConsent"
                checked={identityData.consentGiven}
                onChange={(e) => {
                  setIdentityData({ ...identityData, consentGiven: e.target.checked });
                  if (e.target.checked) clearInvalidField('consentGiven');
                }}
                className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-[#2B5CE0] focus:ring-[#2B5CE0] shrink-0 mt-0.5"
              />
              <label htmlFor="dealerConsent" className="text-[11px] text-gray-300 leading-snug cursor-pointer select-none">
                I hereby declare that the documents submitted are authentic. I consent to After Brakes securely processing them solely for partner onboarding verification in accordance with privacy laws.
              </label>
            </div>
          </div>
        )}

        {/* STEP 4: SHOP PHOTO (matching media_1791985712427.png) */}
        {currentStep === 4 && (
          <div className="flex flex-col gap-5 animate-in fade-in">
            <div className="space-y-1">
              <h1 className="text-3xl font-extrabold text-white tracking-tight leading-tight">
                Add shop photo
              </h1>
              <p className="text-sm text-gray-400">
                You'll need a photo to get started. Renters will see this so they can recognise your rental garage or shop.
              </p>
            </div>

            {shopPhoto ? (
              <div className="space-y-3">
                <div className="relative aspect-video rounded-2xl overflow-hidden border border-gray-700 shadow-xl bg-gray-900">
                  <img src={shopPhoto} alt="Shop Premises" className="w-full h-full object-cover" />
                  <div className="absolute top-3 right-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRawShopPhoto(shopPhoto);
                        setIsCroppingShopPhoto(true);
                      }}
                      className="bg-black/80 hover:bg-black text-white px-3 py-1 rounded-full text-xs font-semibold shadow-md flex items-center gap-1.5 transition-colors"
                      title="Adjust crop"
                    >
                      <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                        <path d="M6 2v14a2 2 0 0 0 2 2h14"/>
                        <path d="M18 22V8a2 2 0 0 0-2-2H2"/>
                      </svg>
                      <span>Adjust</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShopPhoto('')}
                      className="bg-black/80 hover:bg-black text-white px-3 py-1 rounded-full text-xs font-semibold shadow-md transition-colors"
                    >
                      Change photo
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className={`space-y-3 pt-2 rounded-2xl transition-colors ${
                invalidFields.has('shopPhoto') ? 'border border-red-500/80 ring-1 ring-red-500/30 p-2' : ''
              }`}>
                {/* Add photos pill button matching reference */}
                <label className="w-full flex items-center gap-3.5 p-4 bg-[#111111] hover:bg-[#1A1A1A] border border-gray-700/80 rounded-2xl cursor-pointer transition-colors shadow-sm">
                  <svg className="w-5 h-5 text-gray-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <line x1="12" y1="5" x2="12" y2="19"/>
                    <line x1="5" y1="12" x2="19" y2="12"/>
                  </svg>
                  <span className="text-sm font-semibold text-white">Add photos</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      handleShopPhotoSelect(e);
                      clearInvalidField('shopPhoto');
                    }}
                    className="hidden"
                  />
                </label>

                {/* Take new photos pill button matching reference */}
                <label className="w-full flex items-center gap-3.5 p-4 bg-[#111111] hover:bg-[#1A1A1A] border border-gray-700/80 rounded-2xl cursor-pointer transition-colors shadow-sm">
                  <svg className="w-5 h-5 text-gray-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                    <circle cx="12" cy="13" r="4"/>
                  </svg>
                  <span className="text-sm font-semibold text-white">Take new photos</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => {
                      handleShopPhotoSelect(e);
                      clearInvalidField('shopPhoto');
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>
        )}

        {/* STEP 5: FLEET SELECTION & VEHICLE DETAILS */}
        {currentStep === 5 && (
          <div className="flex flex-col gap-4 animate-in fade-in">
            {!isFleetSelected ? (
              /* SCREEN 1: FLEET CATEGORY SELECTION (Cars / Bikes / Both) */
              <div className="space-y-4">
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-white uppercase tracking-wider">Fleet Setup</span>
                  <h1 className="text-2xl font-bold text-white tracking-tight">What do you offer for rental?</h1>
                  <p className="text-xs text-gray-400">Select the vehicle category you want to list on After Brakes.</p>
                </div>

                <div className="space-y-3 pt-2">
                  {/* Cars Option */}
                  <div
                    onClick={() => setFleetCategory('cars')}
                    className={`p-4 rounded-2xl border cursor-pointer transition-colors ${
                      fleetCategory === 'cars'
                        ? 'border-[#2B5CE0] bg-[#161616]'
                        : 'border-gray-800 bg-[#111111] hover:border-gray-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-bold text-white">Cars</h3>
                        <p className="text-xs text-gray-400 mt-0.5">Sedans, Hatchbacks, SUVs & 7-Seaters</p>
                      </div>
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                        fleetCategory === 'cars' ? 'border-[#2B5CE0] bg-[#2B5CE0]' : 'border-gray-600 bg-transparent'
                      }`}>
                        {fleetCategory === 'cars' && <div className="w-2 h-2 rounded-full bg-white" />}
                      </div>
                    </div>
                  </div>

                  {/* Bikes Option */}
                  <div
                    onClick={() => setFleetCategory('bikes')}
                    className={`p-4 rounded-2xl border cursor-pointer transition-colors ${
                      fleetCategory === 'bikes'
                        ? 'border-[#2B5CE0] bg-[#161616]'
                        : 'border-gray-800 bg-[#111111] hover:border-gray-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-bold text-white">Bikes</h3>
                        <p className="text-xs text-gray-400 mt-0.5">Motorcycles, Scooters & Electric 2-Wheelers</p>
                      </div>
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                        fleetCategory === 'bikes' ? 'border-[#2B5CE0] bg-[#2B5CE0]' : 'border-gray-600 bg-transparent'
                      }`}>
                        {fleetCategory === 'bikes' && <div className="w-2 h-2 rounded-full bg-white" />}
                      </div>
                    </div>
                  </div>

                  {/* Both Option */}
                  <div
                    onClick={() => setFleetCategory('both')}
                    className={`p-4 rounded-2xl border cursor-pointer transition-colors ${
                      fleetCategory === 'both'
                        ? 'border-[#2B5CE0] bg-[#161616]'
                        : 'border-gray-800 bg-[#111111] hover:border-gray-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-bold text-white">Both</h3>
                        <p className="text-xs text-gray-400 mt-0.5">Cars and Bikes (Full Fleet)</p>
                      </div>
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                        fleetCategory === 'both' ? 'border-[#2B5CE0] bg-[#2B5CE0]' : 'border-gray-600 bg-transparent'
                      }`}>
                        {fleetCategory === 'both' && <div className="w-2 h-2 rounded-full bg-white" />}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* SCREEN 2: VEHICLE DETAILS & PHOTOS (Cars / Bikes / Both) */
              <>
                {/* Fleet Switcher tabs for 'both' mode */}
                {fleetCategory === 'both' && (
                  <div className="flex bg-[#111111] p-1 rounded-2xl border border-gray-800 mb-1">
                    <button
                      type="button"
                      onClick={() => setActiveFleetTab('car')}
                      className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                        activeFleetTab === 'car'
                          ? 'bg-[#2B5CE0] text-white'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      Cars ({currentCarIndex + 1}/{totalCarsCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveFleetTab('bike')}
                      className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                        activeFleetTab === 'bike'
                          ? 'bg-[#2B5CE0] text-white'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      Bikes ({currentBikeIndex + 1}/{totalBikesCount})
                    </button>
                  </div>
                )}

                {/* BIKE FORM */}
                {(activeFleetTab === 'bike' || fleetCategory === 'bikes') ? (
                  <>
                    {/* Number of bikes counter */}
                    <div className="bg-[#111111] p-4 rounded-2xl border border-gray-800 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-white">How many bikes do you have?</h3>
                        <p className="text-[11px] text-gray-400">Bikes to register initially</p>
                      </div>
                      <div className="flex items-center gap-3 bg-[#1A1A1A] px-3 py-1.5 rounded-full border border-gray-700">
                        <button
                          type="button"
                          onClick={() => setTotalBikesCount(prev => Math.max(1, prev - 1))}
                          className="w-6 h-6 rounded-full flex items-center justify-center text-gray-300 hover:text-white font-bold"
                        >
                          -
                        </button>
                        <span className="text-sm font-bold font-mono text-white">{totalBikesCount}</span>
                        <button
                          type="button"
                          onClick={() => setTotalBikesCount(prev => prev + 1)}
                          className="w-6 h-6 rounded-full flex items-center justify-center text-gray-300 hover:text-white font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] font-bold text-white uppercase tracking-wider">
                        Bike {currentBikeIndex + 1} of {totalBikesCount}
                      </span>
                      <h1 className="text-2xl font-bold text-white tracking-tight">Vehicle details & photos</h1>
                    </div>

                    {/* Bike Photos Carousel */}
                    <div className={`bg-[#111111] rounded-2xl p-4 space-y-3 transition-colors ${invalidFields.has('bikePhotos') ? 'border border-red-500/80 ring-1 ring-red-500/30' : 'border border-gray-800'}`}>
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-white">Vehicle Photos * ({currentBike.photos.length}/10)</span>
                        <span className="text-[10px] text-gray-400">4+ recommended</span>
                      </div>

                      <div className="flex gap-2 overflow-x-auto pb-2">
                        {currentBike.photos.map((p, idx) => (
                          <div key={idx} className="relative w-24 h-20 rounded-xl overflow-hidden shrink-0 border border-gray-700">
                            <img src={p} alt="Bike" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => updateCurrentBike({ photos: currentBike.photos.filter((_, i) => i !== idx) })}
                              className="absolute top-1 right-1 bg-black/80 hover:bg-black rounded-full w-5 h-5 flex items-center justify-center text-[10px] text-white"
                              title="Remove photo"
                            >
                              ✕
                            </button>
                          </div>
                        ))}

                        {currentBike.photos.length < 10 && (
                          <label className="w-24 h-20 rounded-xl border-2 border-dashed border-gray-700 hover:border-[#2B5CE0] flex flex-col items-center justify-center cursor-pointer shrink-0 bg-[#181818] transition-colors">
                            <svg className="w-5 h-5 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <line x1="12" y1="5" x2="12" y2="19"/>
                              <line x1="5" y1="12" x2="19" y2="12"/>
                            </svg>
                            <span className="text-[9px] text-gray-400 mt-1 font-semibold">Add Photo</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleFileUpload(e, (url) => {
                                updateCurrentBike({ photos: [...currentBike.photos, url] });
                                clearInvalidField('bikePhotos');
                              })}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    </div>

                    {/* Bike Specifications */}
                    <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Manufacturer *</label>
                          <div className="relative">
                            <select
                              value={currentBike.manufacturer}
                              onChange={(e) => {
                                const newManufacturer = e.target.value;
                                const models = INDIAN_BIKE_MODELS[newManufacturer] || [];
                                const isStillValid = models.includes(currentBike.model);
                                updateCurrentBike({ 
                                  manufacturer: newManufacturer,
                                  model: isStillValid ? currentBike.model : ''
                                });
                                if (newManufacturer) clearInvalidField('bikeManufacturer');
                              }}
                              className={`w-full appearance-none bg-[#1A1A1A] rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer ${
                                invalidFields.has('bikeManufacturer')
                                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                  : 'border border-gray-700'
                              }`}
                            >
                              <option value="">Select Manufacturer</option>
                              {INDIAN_BIKE_MANUFACTURERS.map((m) => (
                                <option key={m} value={m}>{m}</option>
                              ))}
                            </select>
                            <svg className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <polyline points="6 9 12 15 18 9"/>
                            </svg>
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Model *</label>
                          <div className="relative">
                            <select
                              value={currentBike.model}
                              onChange={(e) => {
                                updateCurrentBike({ model: e.target.value });
                                if (e.target.value) clearInvalidField('bikeModel');
                              }}
                              disabled={!currentBike.manufacturer}
                              className={`w-full appearance-none bg-[#1A1A1A] rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                                invalidFields.has('bikeModel')
                                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                  : 'border border-gray-700'
                              }`}
                            >
                              <option value="">
                                {currentBike.manufacturer ? 'Select Model' : 'Select Manufacturer first'}
                              </option>
                              {currentBike.manufacturer && (INDIAN_BIKE_MODELS[currentBike.manufacturer] || []).map((mod) => (
                                <option key={mod} value={mod}>{mod}</option>
                              ))}
                              {currentBike.model && currentBike.manufacturer && !(INDIAN_BIKE_MODELS[currentBike.manufacturer] || []).includes(currentBike.model) && (
                                <option value={currentBike.model}>{currentBike.model}</option>
                              )}
                            </select>
                            <svg className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <polyline points="6 9 12 15 18 9"/>
                            </svg>
                          </div>
                        </div>
                      </div>

                      {/* Row 2: Year * & Fuel Type * */}
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Year *</label>
                          <div className="relative">
                            <select
                              value={currentBike.year}
                              onChange={(e) => {
                                const val = e.target.value ? parseInt(e.target.value) : '';
                                updateCurrentBike({ year: val });
                                if (val) clearInvalidField('bikeYear');
                              }}
                              className={`w-full appearance-none bg-[#1A1A1A] rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer ${
                                invalidFields.has('bikeYear')
                                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                  : 'border border-gray-700'
                              }`}
                            >
                              <option value="">Select Year</option>
                              {[2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018].map(y => (
                                <option key={y} value={y}>{y}</option>
                              ))}
                            </select>
                            <svg className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <polyline points="6 9 12 15 18 9"/>
                            </svg>
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Fuel Type *</label>
                          <div className="relative">
                            <select
                              value={currentBike.fuelType}
                              onChange={(e) => {
                                updateCurrentBike({ fuelType: e.target.value });
                                if (e.target.value) clearInvalidField('bikeFuelType');
                              }}
                              className={`w-full appearance-none bg-[#1A1A1A] rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer ${
                                invalidFields.has('bikeFuelType')
                                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                  : 'border border-gray-700'
                              }`}
                            >
                              <option value="">Select Fuel</option>
                              <option value="Petrol">Petrol</option>
                              <option value="Electric">Electric</option>
                            </select>
                            <svg className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <polyline points="6 9 12 15 18 9"/>
                            </svg>
                          </div>
                        </div>
                      </div>

                      {/* Row 3: Transmission * & RC Plate Number * */}
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Transmission *</label>
                          <div className="relative">
                            <select
                              value={currentBike.transmission}
                              onChange={(e) => {
                                updateCurrentBike({ transmission: e.target.value });
                                if (e.target.value) clearInvalidField('bikeTransmission');
                              }}
                              className={`w-full appearance-none bg-[#1A1A1A] rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer ${
                                invalidFields.has('bikeTransmission')
                                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                  : 'border border-gray-700'
                              }`}
                            >
                              <option value="">Select Transmission</option>
                              <option value="Manual">Manual</option>
                              <option value="Automatic">Automatic</option>
                            </select>
                            <svg className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <polyline points="6 9 12 15 18 9"/>
                            </svg>
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">RC Plate Number *</label>
                          <input
                            type="text"
                            value={currentBike.rcNumber}
                            onChange={(e) => {
                              const val = e.target.value.toUpperCase();
                              updateCurrentBike({ rcNumber: val });
                              if (val.trim()) clearInvalidField('bikeRcNumber');
                            }}
                            className={`w-full bg-[#1A1A1A] rounded-xl px-3 py-2 text-xs text-white font-mono uppercase focus:outline-none ${
                              invalidFields.has('bikeRcNumber')
                                ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                : 'border border-gray-700'
                            }`}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Bike Sanitisation & Mileage Policies */}
                    <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 space-y-3">
                      <div>
                        <label className="text-xs font-bold text-white block mb-1">Vehicle Sanitisation Policy</label>
                        <div className="flex items-center gap-3 bg-[#1A1A1A] p-2.5 rounded-xl border border-gray-700">
                          <input
                            type="checkbox"
                            id="isBikeSanitized"
                            checked={currentBike.isSanitized}
                            onChange={(e) => updateCurrentBike({ isSanitized: e.target.checked })}
                            className="w-4 h-4 rounded text-[#2B5CE0] focus:ring-[#2B5CE0] bg-gray-800"
                          />
                          <label htmlFor="isBikeSanitized" className="text-xs text-gray-300 cursor-pointer">
                            Cleaned &amp; Safety Checked
                          </label>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-white block mb-1">Mileage Policy</label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => updateCurrentBike({
                              mileagePolicy: 'unlimited',
                              includedKmPerDay: undefined,
                              extraKmCharge: undefined
                            })}
                            className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                              currentBike.mileagePolicy === 'unlimited'
                                ? 'border-[#2B5CE0] bg-[#202020] text-white'
                                : 'border-gray-700 bg-[#1A1A1A] text-gray-400'
                            }`}
                          >
                            Unlimited km
                          </button>
                          <button
                            type="button"
                            onClick={() => updateCurrentBike({
                              mileagePolicy: 'limited',
                              includedKmPerDay: currentBike.includedKmPerDay ?? 300
                            })}
                            className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                              currentBike.mileagePolicy === 'limited'
                                ? 'border-[#2B5CE0] bg-[#202020] text-white'
                                : 'border-gray-700 bg-[#1A1A1A] text-gray-400'
                            }`}
                          >
                            Limited km / day
                          </button>
                        </div>

                        {currentBike.mileagePolicy === 'limited' && (
                          <div className="grid grid-cols-2 gap-2 mt-2">
                            <div>
                              <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">Included km/day *</span>
                              <input
                                type="number"
                                min="1"
                                value={currentBike.includedKmPerDay !== undefined ? currentBike.includedKmPerDay : 300}
                                onChange={(e) => {
                                  const val = e.target.value.trim();
                                  updateCurrentBike({ includedKmPerDay: val === '' ? undefined : (parseInt(val) || 0) });
                                  if (val !== '' && (parseInt(val) || 0) > 0) clearInvalidField('bikeIncludedKmPerDay');
                                }}
                                className={`w-full bg-[#1A1A1A] rounded-xl px-2 py-1.5 text-xs text-white font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                                  invalidFields.has('bikeIncludedKmPerDay')
                                    ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                    : 'border border-gray-700'
                                }`}
                              />
                            </div>
                            <div>
                              <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">Extra km charge (₹) *</span>
                              <input
                                type="number"
                                min="1"
                                value={currentBike.extraKmCharge ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value === '' ? undefined : Math.max(1, parseInt(e.target.value) || 1);
                                  updateCurrentBike({ extraKmCharge: val });
                                  if (val && val >= 1) clearInvalidField('bikeExtraKmCharge');
                                }}
                                className={`w-full bg-[#1A1A1A] rounded-xl px-2 py-1.5 text-xs text-white font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                                  invalidFields.has('bikeExtraKmCharge')
                                    ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                    : 'border border-gray-700'
                                }`}
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Bike Daily Rental Price (₹/day) with self-pickup notice */}
                      <div className="pt-2 border-t border-gray-800">
                        <label className="text-xs font-bold text-white block mb-1">Rental Price per Day (₹) *</label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-2.5 text-gray-400 font-bold text-sm">₹</span>
                          <input
                            type="number"
                            min="0"
                            value={currentBike.pricePerDay || ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0);
                              updateCurrentBike({ pricePerDay: val });
                              if (val && Number(val) > 0) clearInvalidField('bikePricePerDay');
                            }}
                            className={`w-full bg-[#1A1A1A] rounded-xl pl-8 pr-3 py-2 text-base text-white font-bold font-mono focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                              invalidFields.has('bikePricePerDay')
                                ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                : 'border border-gray-700'
                            }`}
                          />
                        </div>
                        <p className="text-[10px] text-gray-400 mt-1">
                          Bike rentals are self-pickup at your shop address. Doorstep delivery is not offered for bikes.
                        </p>
                      </div>

                      {/* Bike Discounted Price */}
                      <div className="pt-2 border-t border-gray-800">
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-bold text-white block">Discounted Price (₹) <span className="text-gray-500 font-normal text-[10px]">— optional</span></label>
                          {currentBike.discountedPrice && Number(currentBike.discountedPrice) > 0 && Number(currentBike.discountedPrice) < Number(currentBike.pricePerDay) && (
                            <span className="text-[10px] font-bold text-white bg-[#2B5CE0] px-2 py-0.5 rounded-full shadow-sm">
                              {Math.round(100 - (Number(currentBike.discountedPrice) / Number(currentBike.pricePerDay)) * 100)}% OFF
                            </span>
                          )}
                        </div>
                        <div className="relative">
                          <span className="absolute left-3.5 top-2.5 text-[#60A5FA] font-bold text-sm">₹</span>
                          <input
                            type="number"
                            min="0"
                            placeholder="Leave empty for no discount"
                            value={currentBike.discountedPrice ?? ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0);
                              updateCurrentBike({ discountedPrice: val });
                            }}
                            className="w-full bg-[#1A1A1A] border border-[#2B5CE0]/50 focus:border-[#60A5FA] rounded-xl pl-8 pr-3 py-2 text-base text-[#60A5FA] font-bold font-mono focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none placeholder:text-gray-600 placeholder:font-normal placeholder:text-sm"
                          />
                        </div>
                        <p className="text-[10px] text-gray-500 mt-1">Set a lower price to show a discount badge. Leave empty for no discount.</p>
                      </div>

                      {/* Bike Hourly Pricing (1hr to 6hr) */}
                      <div className="pt-2 border-t border-gray-800 space-y-2">
                        <div>
                          <label className="text-xs font-bold text-white block">Hourly Pricing (₹)</label>
                          <span className="text-[10px] text-gray-400">Set customized rates for 1hr to 6hr rentals</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {[1, 2, 3, 4, 5, 6].map(hr => {
                            const p = Number(currentBike.pricePerDay) || 0;
                            const defs = getDefaultHourlyRates(p, true);
                            const val = currentBike.hourlyRates?.[hr] !== undefined ? currentBike.hourlyRates[hr] : (p > 0 ? defs[hr] : '');
                            return (
                              <div key={hr} className="bg-[#1A1A1A] border border-gray-700/80 rounded-xl p-2.5 text-center">
                                <span className="block text-[10px] text-gray-400 font-bold mb-1">{hr} hr</span>
                                <div className="flex items-center justify-center gap-1">
                                  <span className="text-xs text-gray-400 font-bold shrink-0">₹</span>
                                  <input
                                    type="number"
                                    min="0"
                                    value={val === 0 ? '' : (val ?? '')}
                                    onFocus={(e) => e.target.select()}
                                    onChange={(e) => {
                                      const num = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value) || 0);
                                      const currentRates: Record<number, number> = { ...(currentBike.hourlyRates || (defs as Record<number, number>)) };
                                      currentRates[hr] = num;
                                      updateCurrentBike({ hourlyRates: currentRates });
                                    }}
                                    className="w-full min-w-0 bg-transparent text-center text-xs font-mono font-bold text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Bike Security Deposit Amount (Pay Later) */}
                      <div className="pt-2 border-t border-gray-800">
                        <label className="text-xs font-bold text-white block mb-1">Security Deposit Amount (₹)</label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-2.5 text-gray-400 font-bold text-sm">₹</span>
                          <input
                            type="number"
                            min="0"
                            value={currentBike.depositAmount ?? ''}
                            onChange={(e) => updateCurrentBike({ depositAmount: e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0) })}
                            className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl pl-8 pr-3 py-2 text-base text-white font-bold font-mono focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                        </div>
                        <p className="text-[10px] text-gray-400 mt-1">
                          Refundable security deposit collected directly from customer at delivery (Pay Later).
                        </p>
                      </div>
                    </div>
                  </>
                ) : (
                  /* CAR FORM */
                  <>
                    {/* Number of cars prompt */}
                    <div className="bg-[#111111] p-4 rounded-2xl border border-gray-800 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-white">How many cars do you have?</h3>
                        <p className="text-[11px] text-gray-400">Cars to register initially</p>
                      </div>
                      <div className="flex items-center gap-3 bg-[#1A1A1A] px-3 py-1.5 rounded-full border border-gray-700">
                        <button
                          type="button"
                          onClick={() => setTotalCarsCount(prev => Math.max(1, prev - 1))}
                          className="w-6 h-6 rounded-full flex items-center justify-center text-gray-300 hover:text-white font-bold"
                        >
                          -
                        </button>
                        <span className="text-sm font-bold font-mono text-white">{totalCarsCount}</span>
                        <button
                          type="button"
                          onClick={() => setTotalCarsCount(prev => prev + 1)}
                          className="w-6 h-6 rounded-full flex items-center justify-center text-gray-300 hover:text-white font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] font-bold text-white uppercase tracking-wider">
                        Car {currentCarIndex + 1} of {totalCarsCount}
                      </span>
                      <h1 className="text-2xl font-bold text-white tracking-tight">Vehicle details & photos</h1>
                    </div>

                    {/* Photos Upload Carousel / List */}
                    <div className={`bg-[#111111] rounded-2xl p-4 space-y-3 transition-colors ${invalidFields.has('carPhotos') ? 'border border-red-500/80 ring-1 ring-red-500/30' : 'border border-gray-800'}`}>
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-white">Vehicle Photos * ({currentCar.photos.length}/10)</span>
                        <span className="text-[10px] text-gray-400">4+ recommended</span>
                      </div>

                      <div className="flex gap-2 overflow-x-auto pb-2">
                        {currentCar.photos.map((p, idx) => (
                          <div key={idx} className="relative w-24 h-20 rounded-xl overflow-hidden shrink-0 border border-gray-700">
                            <img src={p} alt="Car" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => updateCurrentCar({ photos: currentCar.photos.filter((_, i) => i !== idx) })}
                              className="absolute top-1 right-1 bg-black/80 hover:bg-black rounded-full w-5 h-5 flex items-center justify-center text-[10px] text-white"
                              title="Remove photo"
                            >
                              ✕
                            </button>
                          </div>
                        ))}

                        {currentCar.photos.length < 10 && (
                          <label className="w-24 h-20 rounded-xl border-2 border-dashed border-gray-700 hover:border-[#2B5CE0] flex flex-col items-center justify-center cursor-pointer shrink-0 bg-[#181818] transition-colors">
                            <svg className="w-5 h-5 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <line x1="12" y1="5" x2="12" y2="19"/>
                              <line x1="5" y1="12" x2="19" y2="12"/>
                            </svg>
                            <span className="text-[9px] text-gray-400 mt-1 font-semibold">Add Photo</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleFileUpload(e, (url) => {
                                updateCurrentCar({ photos: [...currentCar.photos, url] });
                                clearInvalidField('carPhotos');
                              })}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    </div>

                    {/* Car Vehicle Specifications */}
                    <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Manufacturer *</label>
                          <div className="relative">
                            <select
                              value={currentCar.manufacturer}
                              onChange={(e) => {
                                const newManufacturer = e.target.value;
                                const models = INDIAN_CAR_MODELS[newManufacturer] || [];
                                const isStillValid = models.includes(currentCar.model);
                                updateCurrentCar({ 
                                  manufacturer: newManufacturer,
                                  model: isStillValid ? currentCar.model : ''
                                });
                                if (newManufacturer) clearInvalidField('carManufacturer');
                              }}
                              className={`w-full appearance-none bg-[#1A1A1A] rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer ${
                                invalidFields.has('carManufacturer')
                                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                  : 'border border-gray-700'
                              }`}
                            >
                              <option value="">Select Manufacturer</option>
                              {INDIAN_MANUFACTURERS.map((m) => (
                                <option key={m} value={m}>{m}</option>
                              ))}
                            </select>
                            <svg className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <polyline points="6 9 12 15 18 9"/>
                            </svg>
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Model *</label>
                          <div className="relative">
                            <select
                              value={currentCar.model}
                              onChange={(e) => {
                                updateCurrentCar({ model: e.target.value });
                                if (e.target.value) clearInvalidField('carModel');
                              }}
                              disabled={!currentCar.manufacturer}
                              className={`w-full appearance-none bg-[#1A1A1A] rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                                invalidFields.has('carModel')
                                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                  : 'border border-gray-700'
                              }`}
                            >
                              <option value="">
                                {currentCar.manufacturer ? 'Select Model' : 'Select Manufacturer first'}
                              </option>
                              {currentCar.manufacturer && (INDIAN_CAR_MODELS[currentCar.manufacturer] || []).map((mod) => (
                                <option key={mod} value={mod}>{mod}</option>
                              ))}
                              {currentCar.model && currentCar.manufacturer && !(INDIAN_CAR_MODELS[currentCar.manufacturer] || []).includes(currentCar.model) && (
                                <option value={currentCar.model}>{currentCar.model}</option>
                              )}
                            </select>
                            <svg className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <polyline points="6 9 12 15 18 9"/>
                            </svg>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Variant *</label>
                          <div className="relative">
                            <select
                              value={currentCar.variant}
                              onChange={(e) => {
                                updateCurrentCar({ variant: e.target.value });
                                if (e.target.value) clearInvalidField('carVariant');
                              }}
                              className={`w-full appearance-none bg-[#1A1A1A] rounded-xl px-2.5 pr-7 py-2 text-xs text-white focus:outline-none cursor-pointer ${
                                invalidFields.has('carVariant')
                                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                  : 'border border-gray-700'
                              }`}
                            >
                              <option value="">Select Variant</option>
                              <option value="Base">Base</option>
                              <option value="Mid">Mid</option>
                              <option value="High-end">High-end</option>
                            </select>
                            <svg className="w-3 h-3 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <polyline points="6 9 12 15 18 9"/>
                            </svg>
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Year *</label>
                          <div className="relative">
                            <select
                              value={currentCar.year}
                              onChange={(e) => {
                                const val = e.target.value ? parseInt(e.target.value) : '';
                                updateCurrentCar({ year: val });
                                if (val) clearInvalidField('carYear');
                              }}
                              className={`w-full appearance-none bg-[#1A1A1A] rounded-xl px-2.5 pr-7 py-2 text-xs text-white focus:outline-none cursor-pointer ${
                                invalidFields.has('carYear')
                                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                  : 'border border-gray-700'
                              }`}
                            >
                              <option value="">Select Year</option>
                              {[2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018].map(y => (
                                <option key={y} value={y}>{y}</option>
                              ))}
                            </select>
                            <svg className="w-3 h-3 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <polyline points="6 9 12 15 18 9"/>
                            </svg>
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Seats *</label>
                          <div className="relative">
                            <select
                              value={currentCar.seats}
                              onChange={(e) => {
                                const val = e.target.value ? parseInt(e.target.value) : '';
                                updateCurrentCar({ seats: val });
                                if (val) clearInvalidField('carSeats');
                              }}
                              className={`w-full appearance-none bg-[#1A1A1A] rounded-xl px-2.5 pr-7 py-2 text-xs text-white focus:outline-none cursor-pointer ${
                                invalidFields.has('carSeats')
                                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                  : 'border border-gray-700'
                              }`}
                            >
                              <option value="">Select Seats</option>
                              <option value={4}>4 Seats</option>
                              <option value={5}>5 Seats</option>
                              <option value={7}>7 Seats</option>
                              <option value={8}>8 Seats</option>
                            </select>
                            <svg className="w-3 h-3 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <polyline points="6 9 12 15 18 9"/>
                            </svg>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Fuel Type *</label>
                          <div className="relative">
                            <select
                              value={currentCar.fuelType}
                              onChange={(e) => {
                                updateCurrentCar({ fuelType: e.target.value });
                                if (e.target.value) clearInvalidField('carFuelType');
                              }}
                              className={`w-full appearance-none bg-[#1A1A1A] rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer ${
                                invalidFields.has('carFuelType')
                                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                  : 'border border-gray-700'
                              }`}
                            >
                              <option value="">Select Fuel</option>
                              <option value="Petrol">Petrol</option>
                              <option value="Diesel">Diesel</option>
                              <option value="Electric">Electric</option>
                              <option value="Hybrid">Hybrid</option>
                              <option value="CNG">CNG</option>
                            </select>
                            <svg className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <polyline points="6 9 12 15 18 9"/>
                            </svg>
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Transmission *</label>
                          <div className="relative">
                            <select
                              value={currentCar.transmission}
                              onChange={(e) => {
                                updateCurrentCar({ transmission: e.target.value });
                                if (e.target.value) clearInvalidField('carTransmission');
                              }}
                              className={`w-full appearance-none bg-[#1A1A1A] rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer ${
                                invalidFields.has('carTransmission')
                                  ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                  : 'border border-gray-700'
                              }`}
                            >
                              <option value="">Select Transmission</option>
                              <option value="Manual">Manual</option>
                              <option value="Automatic">Automatic</option>
                            </select>
                            <svg className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <polyline points="6 9 12 15 18 9"/>
                            </svg>
                          </div>
                        </div>
                      </div>

                      {/* RC Number & Air Conditioning */}
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">RC Plate Number *</label>
                          <input
                            type="text"
                            value={currentCar.rcNumber}
                            onChange={(e) => {
                              const val = e.target.value.toUpperCase();
                              updateCurrentCar({ rcNumber: val });
                              if (val.trim()) clearInvalidField('carRcNumber');
                            }}
                            className={`w-full bg-[#1A1A1A] rounded-xl px-2.5 py-2 text-xs text-white font-mono uppercase focus:outline-none ${
                              invalidFields.has('carRcNumber')
                                ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                : 'border border-gray-700'
                            }`}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Air Conditioning</label>
                          <div className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white font-semibold flex items-center justify-between">
                            <span>Yes</span>
                            <span className="text-[10px] text-gray-400 font-normal">Standard</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Sanitisation & Mileage Policies */}
                    <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 space-y-3">
                      <div>
                        <label className="text-xs font-bold text-white block mb-1">Vehicle Sanitisation Policy</label>
                        <div className="flex items-center gap-3 bg-[#1A1A1A] p-2.5 rounded-xl border border-gray-700">
                          <input
                            type="checkbox"
                            id="isSanitized"
                            checked={currentCar.isSanitized}
                            onChange={(e) => updateCurrentCar({ isSanitized: e.target.checked })}
                            className="w-4 h-4 rounded text-[#2B5CE0] focus:ring-[#2B5CE0] bg-gray-800"
                          />
                          <label htmlFor="isSanitized" className="text-xs text-gray-300 cursor-pointer">
                            Cleaned &amp; Safety Checked
                          </label>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-white block mb-1">Mileage Policy</label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => updateCurrentCar({
                              mileagePolicy: 'unlimited',
                              includedKmPerDay: undefined,
                              extraKmCharge: undefined
                            })}
                            className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                              currentCar.mileagePolicy === 'unlimited'
                                ? 'border-[#2B5CE0] bg-[#202020] text-white'
                                : 'border-gray-700 bg-[#1A1A1A] text-gray-400'
                            }`}
                          >
                            Unlimited km
                          </button>
                          <button
                            type="button"
                            onClick={() => updateCurrentCar({
                              mileagePolicy: 'limited',
                              includedKmPerDay: currentCar.includedKmPerDay ?? 300
                            })}
                            className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                              currentCar.mileagePolicy === 'limited'
                                ? 'border-[#2B5CE0] bg-[#202020] text-white'
                                : 'border-gray-700 bg-[#1A1A1A] text-gray-400'
                            }`}
                          >
                            Limited km / day
                          </button>
                        </div>

                        {currentCar.mileagePolicy === 'limited' && (
                          <div className="grid grid-cols-2 gap-2 mt-2">
                            <div>
                              <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">Included km/day *</span>
                              <input
                                type="number"
                                min="1"
                                value={currentCar.includedKmPerDay !== undefined ? currentCar.includedKmPerDay : 300}
                                onChange={(e) => {
                                  const val = e.target.value.trim();
                                  updateCurrentCar({ includedKmPerDay: val === '' ? undefined : (parseInt(val) || 0) });
                                  if (val !== '' && (parseInt(val) || 0) > 0) clearInvalidField('carIncludedKmPerDay');
                                }}
                                className={`w-full bg-[#1A1A1A] rounded-xl px-2 py-1.5 text-xs text-white font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                                  invalidFields.has('carIncludedKmPerDay')
                                    ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                    : 'border border-gray-700'
                                }`}
                              />
                            </div>
                            <div>
                              <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">Extra km charge (₹) *</span>
                              <input
                                type="number"
                                min="1"
                                value={currentCar.extraKmCharge ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value === '' ? undefined : Math.max(1, parseInt(e.target.value) || 1);
                                  updateCurrentCar({ extraKmCharge: val });
                                  if (val && val >= 1) clearInvalidField('carExtraKmCharge');
                                }}
                                className={`w-full bg-[#1A1A1A] rounded-xl px-2 py-1.5 text-xs text-white font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                                  invalidFields.has('carExtraKmCharge')
                                    ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                    : 'border border-gray-700'
                                }`}
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Daily Rental Price (₹/day) */}
                      <div className="pt-2 border-t border-gray-800">
                        <label className="text-xs font-bold text-white block mb-1">Rental Price per Day (₹) *</label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-2.5 text-gray-400 font-bold text-sm">₹</span>
                          <input
                            type="number"
                            min="0"
                            value={currentCar.pricePerDay || ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0);
                              updateCurrentCar({ pricePerDay: val });
                              if (val && Number(val) > 0) clearInvalidField('carPricePerDay');
                            }}
                            className={`w-full bg-[#1A1A1A] rounded-xl pl-8 pr-3 py-2 text-base text-white font-bold font-mono focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                              invalidFields.has('carPricePerDay')
                                ? 'border border-red-500/80 ring-1 ring-red-500/30'
                                : 'border border-gray-700'
                            }`}
                          />
                        </div>
                        <p className="text-[10px] text-gray-500 mt-1">
                          Customer delivery & pickup fee (₹350) is separate and never added to your vehicle price.
                        </p>
                      </div>

                      {/* Car Discounted Price */}
                      <div className="pt-2 border-t border-gray-800">
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-bold text-white block">Discounted Price (₹) <span className="text-gray-500 font-normal text-[10px]">— optional</span></label>
                          {currentCar.discountedPrice && Number(currentCar.discountedPrice) > 0 && Number(currentCar.discountedPrice) < Number(currentCar.pricePerDay) && (
                            <span className="text-[10px] font-bold text-white bg-[#2B5CE0] px-2 py-0.5 rounded-full shadow-sm">
                              {Math.round(100 - (Number(currentCar.discountedPrice) / Number(currentCar.pricePerDay)) * 100)}% OFF
                            </span>
                          )}
                        </div>
                        <div className="relative">
                          <span className="absolute left-3.5 top-2.5 text-[#60A5FA] font-bold text-sm">₹</span>
                          <input
                            type="number"
                            min="0"
                            placeholder="Leave empty for no discount"
                            value={currentCar.discountedPrice ?? ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0);
                              updateCurrentCar({ discountedPrice: val });
                            }}
                            className="w-full bg-[#1A1A1A] border border-[#2B5CE0]/50 focus:border-[#60A5FA] rounded-xl pl-8 pr-3 py-2 text-base text-[#60A5FA] font-bold font-mono focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none placeholder:text-gray-600 placeholder:font-normal placeholder:text-sm"
                          />
                        </div>
                        <p className="text-[10px] text-gray-500 mt-1">Set a lower price to show a discount badge. Leave empty for no discount.</p>
                      </div>

                      {/* Car Hourly Pricing (1hr to 8hr) */}
                      <div className="pt-2 border-t border-gray-800 space-y-2">
                        <div>
                          <label className="text-xs font-bold text-white block">Hourly Pricing (₹)</label>
                          <span className="text-[10px] text-gray-400">Set customized rates for 1hr to 8hr rentals</span>
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                          {[1, 2, 3, 4, 5, 6, 7, 8].map(hr => {
                            const p = Number(currentCar.pricePerDay) || 0;
                            const defs = getDefaultHourlyRates(p, false);
                            const val = currentCar.hourlyRates?.[hr] !== undefined ? currentCar.hourlyRates[hr] : (p > 0 ? defs[hr] : '');
                            return (
                              <div key={hr} className="bg-[#1A1A1A] border border-gray-700/80 rounded-xl p-2.5 text-center">
                                <span className="block text-[10px] text-gray-400 font-bold mb-1">{hr} hr</span>
                                <div className="flex items-center justify-center gap-1">
                                  <span className="text-xs text-gray-400 font-bold shrink-0">₹</span>
                                  <input
                                    type="number"
                                    min="0"
                                    value={val === 0 ? '' : (val ?? '')}
                                    onFocus={(e) => e.target.select()}
                                    onChange={(e) => {
                                      const num = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value) || 0);
                                      const currentRates: Record<number, number> = { ...(currentCar.hourlyRates || (defs as Record<number, number>)) };
                                      currentRates[hr] = num;
                                      updateCurrentCar({ hourlyRates: currentRates });
                                    }}
                                    className="w-full min-w-0 bg-transparent text-center text-xs font-mono font-bold text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Car Security Deposit Amount (Pay Later) */}
                      <div className="pt-2 border-t border-gray-800">
                        <label className="text-xs font-bold text-white block mb-1">Security Deposit Amount (₹)</label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-2.5 text-gray-400 font-bold text-sm">₹</span>
                          <input
                            type="number"
                            min="0"
                            value={currentCar.depositAmount ?? ''}
                            onChange={(e) => updateCurrentCar({ depositAmount: e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value) || 0) })}
                            className="w-full bg-[#1A1A1A] border border-gray-700 rounded-xl pl-8 pr-3 py-2 text-base text-white font-bold font-mono focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                        </div>
                        <p className="text-[10px] text-gray-400 mt-1">
                          Refundable security deposit collected directly from customer at delivery (Pay Later).
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {/* STEP 6: PAYOUT SETUP */}
        {currentStep === 6 && (
          <div className="flex flex-col gap-5 animate-in fade-in">
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">Payout Setup</h1>
            </div>

            <div className="bg-[#111111] border border-gray-800 rounded-2xl p-5 space-y-4">
              {/* 1. Account Holder Name */}
              <div>
                <label className="text-xs font-bold text-gray-300 block mb-1.5">
                  Account Holder Name
                </label>
                <input
                  type="text"

                  value={payoutData.accountHolderName}
                  onChange={(e) => {
                    clearInvalidField('accountHolderName');
                    setPayoutData(prev => ({ ...prev, accountHolderName: e.target.value }));
                  }}
                  className={`w-full bg-[#1A1A1A] border ${
                    invalidFields.has('accountHolderName')
                      ? 'border-red-500/80 ring-1 ring-red-500/30'
                      : 'border-gray-700 focus:border-[#2B5CE0]'
                  } rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none transition-colors`}
                />
              </div>

              {/* 2. Bank Account Number */}
              <div>
                <label className="text-xs font-bold text-gray-300 block mb-1.5">
                  Bank Account Number
                </label>
                <input
                  type="text"
                  inputMode="numeric"

                  value={payoutData.accountNumber}
                  onChange={(e) => {
                    clearInvalidField('accountNumber');
                    const val = e.target.value.replace(/[^0-9]/g, '');
                    setPayoutData(prev => ({ ...prev, accountNumber: val }));
                  }}
                  className={`w-full bg-[#1A1A1A] border ${
                    invalidFields.has('accountNumber')
                      ? 'border-red-500/80 ring-1 ring-red-500/30'
                      : 'border-gray-700 focus:border-[#2B5CE0]'
                  } rounded-xl px-3.5 py-2.5 text-sm font-mono text-white placeholder-gray-500 focus:outline-none transition-colors`}
                />
              </div>

              {/* 3. IFSC Code */}
              <div>
                <label className="text-xs font-bold text-gray-300 block mb-1.5">
                  IFSC Code
                </label>
                <input
                  type="text"
                  maxLength={11}

                  value={payoutData.ifscCode}
                  onChange={(e) => {
                    clearInvalidField('ifscCode');
                    const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                    setPayoutData(prev => ({ ...prev, ifscCode: val }));
                  }}
                  className={`w-full bg-[#1A1A1A] border ${
                    invalidFields.has('ifscCode')
                      ? 'border-red-500/80 ring-1 ring-red-500/30'
                      : 'border-gray-700 focus:border-[#2B5CE0]'
                  } rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase text-white placeholder-gray-500 focus:outline-none transition-colors`}
                />
                <span className="text-[10px] text-gray-500 mt-1 block">11-character code found on your cheque or passbook</span>
              </div>

              {/* 4. PAN Card Number */}
              <div>
                <label className="text-xs font-bold text-gray-300 block mb-1.5">
                  PAN Card Number
                </label>
                <input
                  type="text"
                  maxLength={10}

                  value={payoutData.panNumber}
                  onChange={(e) => {
                    clearInvalidField('panNumber');
                    const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                    setPayoutData(prev => ({ ...prev, panNumber: val }));
                  }}
                  className={`w-full bg-[#1A1A1A] border ${
                    invalidFields.has('panNumber')
                      ? 'border-red-500/80 ring-1 ring-red-500/30'
                      : 'border-gray-700 focus:border-[#2B5CE0]'
                  } rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase text-white placeholder-gray-500 focus:outline-none transition-colors`}
                />
                <span className="text-[10px] text-gray-500 mt-1 block">10-character permanent account number for tax compliance</span>
              </div>
            </div>

            <div className="bg-[#111111]/70 border border-gray-800/80 rounded-2xl p-4 space-y-1">
              <p className="text-xs font-semibold text-gray-200">Direct Bank Settlement</p>
              <p className="text-[11px] leading-relaxed text-gray-400">
                Earnings from car &amp; bike bookings are settled directly into this bank account with 0% platform fee.
              </p>
            </div>
          </div>
        )}

        {/* STEP 7: MINIMALISTIC BLUE TICK ANIMATION & AUTO-REDIRECT */}
        {currentStep === 7 && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1E1E]">
            <style>{`
              @keyframes popTick {
                0% {
                  transform: scale(0.4);
                  opacity: 0;
                }
                60% {
                  transform: scale(1.12);
                  opacity: 1;
                }
                100% {
                  transform: scale(1);
                  opacity: 1;
                }
              }
              @keyframes drawTick {
                0% {
                  stroke-dashoffset: 36;
                  opacity: 0;
                }
                30% {
                  opacity: 1;
                }
                100% {
                  stroke-dashoffset: 0;
                  opacity: 1;
                }
              }
            `}</style>
            <div className="relative flex items-center justify-center">
              {/* Subtle ambient pulse ring */}
              <div 
                className="absolute w-28 h-28 rounded-full bg-[#2B5CE0]/20 animate-ping opacity-60" 
                style={{ animationDuration: '1.4s' }} 
              />
              
              {/* Outer circular badge */}
              <div 
                className="w-20 h-20 rounded-full bg-[#2B5CE0]/15 border border-[#2B5CE0]/40 flex items-center justify-center"
                style={{
                  animation: 'popTick 0.45s cubic-bezier(0.16, 1, 0.3, 1) forwards'
                }}
              >
                {/* Minimalistic SVG checkmark with smooth drawing animation */}
                <svg 
                  className="w-10 h-10 text-[#2B5CE0]" 
                  viewBox="0 0 24 24" 
                  fill="none" 
                  stroke="currentColor" 
                  strokeWidth={2.8} 
                  strokeLinecap="round" 
                  strokeLinejoin="round"
                >
                  <polyline 
                    points="20 6 9 17 4 12" 
                    style={{
                      strokeDasharray: 36,
                      strokeDashoffset: 36,
                      animation: 'drawTick 0.5s ease-out 0.15s forwards'
                    }}
                  />
                </svg>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* Floating Bottom Action Bar */}
      {currentStep < 7 && (
        <div className="fixed bottom-0 left-0 right-0 z-50 bg-[#111111] border-t border-gray-800 px-5 py-3">
          <div className="max-w-md mx-auto flex flex-col gap-2.5">
            {/* Step progress segments - removed if in Add Car mode */}
            {!isAddingCarMode && (
              <div className="flex gap-1.5 w-full">
                {(isEditMode ? [1, 2, 3, 4] : [1, 2, 3, 4, 5, 6]).map((step) => (
                  <div
                    key={step}
                    className={`h-1 flex-1 rounded-full transition-colors ${
                      step <= currentStep ? 'bg-white' : 'bg-gray-800'
                    }`}
                  />
                ))}
              </div>
            )}

            <div className={`flex items-center ${isAddingCarMode ? 'justify-end' : 'justify-between'} pt-1`}>
              {!isAddingCarMode && (currentStep > 1 || isEditMode || searchParams.get('editPayout') === 'true') && (
                <button
                  type="button"
                  onClick={() => {
                    if (currentStep === 1 && isEditMode) {
                      navigate('/dealer/dashboard?tab=profile');
                    } else if (currentStep === 2 && mapAdjustMode) {
                      setMapAdjustMode(false);
                    } else if (currentStep === 6) {
                      if (searchParams.get('editPayout') === 'true') {
                        navigate('/dealer/dashboard?tab=profile');
                      } else {
                        setCurrentStep(5);
                      }
                    } else if (currentStep === 5) {
                      if (isFleetSelected) {
                        if (fleetCategory === 'both' && activeFleetTab === 'bike') {
                          if (currentBikeIndex > 0) {
                            setCurrentBikeIndex(prev => prev - 1);
                          } else {
                            setActiveFleetTab('car');
                          }
                        } else if (activeFleetTab === 'car' && currentCarIndex > 0) {
                          setCurrentCarIndex(prev => prev - 1);
                        } else if (activeFleetTab === 'bike' && currentBikeIndex > 0) {
                          setCurrentBikeIndex(prev => prev - 1);
                        } else {
                          setIsFleetSelected(false);
                        }
                      } else {
                        setCurrentStep(4);
                      }
                    } else {
                      setCurrentStep(prev => prev - 1);
                    }
                  }}
                  className="text-sm font-semibold text-gray-300 hover:text-white underline cursor-pointer"
                >
                  Back
                </button>
              )}
              {!isAddingCarMode && currentStep === 1 && !isEditMode && !searchParams.get('editPayout') && <div />}

              {currentStep === 1 && (
                <button
                  type="button"
                  disabled={!isAddressSelected}
                  onClick={handleStep1Next}
                  className={`px-6 py-2.5 font-bold text-sm rounded-xl transition-all ${
                    isAddressSelected
                      ? 'bg-[#2B5CE0] hover:bg-[#2550C0] text-white cursor-pointer'
                      : 'bg-[#2A2A2A] text-gray-500 cursor-not-allowed opacity-50'
                  }`}
                >
                  Next
                </button>
              )}

              {currentStep === 2 && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleStep2Next}
                  className="px-6 py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white font-bold text-sm rounded-xl transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : mapAdjustMode ? 'Confirm & Continue' : 'Next'}
                </button>
              )}

              {currentStep === 3 && (
                <button
                  type="button"
                  disabled={isSubmitting || isDlVerifying || isAadhaarVerifying}
                  onClick={handleStep3Next}
                  className="px-6 py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white font-bold text-sm rounded-xl transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? 'Verifying...' : (isDlVerifying || isAadhaarVerifying) ? 'Checking OCR...' : 'Next'}
                </button>
              )}

              {currentStep === 4 && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={isEditMode ? handleSaveEdits : handleStep4Next}
                  className="px-6 py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white font-bold text-sm rounded-xl transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? (isEditMode ? 'Saving...' : 'Saving...') : (isEditMode ? 'Save' : 'Next')}
                </button>
              )}

              {currentStep === 5 && !isEditMode && (
                <button
                  type="button"
                  disabled={isSubmitting || (!isFleetSelected && !fleetCategory)}
                  onClick={() => {
                    if (!isFleetSelected) {
                      if (!fleetCategory) return;
                      setIsFleetSelected(true);
                      if (fleetCategory === 'bikes') setActiveFleetTab('bike');
                      else setActiveFleetTab('car');
                      if (stepContainerRef.current) stepContainerRef.current.scrollTop = 0;
                      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
                    } else {
                      handleListVehicle();
                    }
                  }}
                  className="px-6 py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white font-bold text-sm rounded-xl transition-colors disabled:opacity-50"
                >
                  {isSubmitting
                    ? 'Listing...'
                    : !isFleetSelected
                    ? 'Continue'
                    : (activeFleetTab === 'bike' || fleetCategory === 'bikes')
                    ? (currentBikeIndex < totalBikesCount - 1
                        ? 'Save & Next Bike'
                        : (fleetCategory === 'both' ? 'Proceed to Payout Setup' : (isAddingCarMode ? 'List Bike' : 'Proceed to Payout Setup')))
                    : (currentCarIndex < totalCarsCount - 1
                        ? 'Save & Next Car'
                        : (fleetCategory === 'both' ? 'Save & Proceed to Bikes' : (isAddingCarMode ? 'List Car' : 'Proceed to Payout Setup')))}
                </button>
              )}

              {currentStep === 6 && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleStep6Submit}
                  className="px-6 py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white font-bold text-sm rounded-xl transition-colors disabled:opacity-50"
                >
                  {isSubmitting
                    ? 'Saving...'
                    : searchParams.get('editPayout') === 'true'
                    ? 'Save Changes'
                    : 'Complete Onboarding'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Questions Modal */}
      {showQuestionsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 animate-in fade-in">
          <div className="bg-[#1E1E1E] border border-gray-700 rounded-2xl p-5 max-w-[330px] w-full space-y-3.5 shadow-2xl">
            <div className="space-y-3 text-xs text-gray-300">
              <div>
                <p className="font-bold text-white mb-0.5">What is After Brakes fee policy?</p>
                <p className="text-gray-400 leading-relaxed">After Brakes charges a strict 0% platform fee on dealer bookings. You keep 100% of your listed daily vehicle price.</p>
              </div>
              <div>
                <p className="font-bold text-white mb-0.5">How does the ₹350 delivery fee work?</p>
                <p className="text-gray-400 leading-relaxed">The ₹350 fee is an optional doorstep service paid by customers within 5 km. It does not affect your daily car price.</p>
              </div>
            </div>
            <button
              onClick={() => setShowQuestionsModal(false)}
              className="w-full py-2 bg-[#2A2A2A] hover:bg-[#333333] text-white font-semibold rounded-xl text-xs transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Shop Photo Image Cropper Modal */}
      <ImageCropperModal
        isOpen={isCroppingShopPhoto}
        imageSrc={rawShopPhoto}
        onCropComplete={(cropped) => {
          setShopPhoto(cropped);
          localStorage.setItem('ab_dealer_shop_photo', cropped);
          setIsCroppingShopPhoto(false);
        }}
        onCancel={() => {
          setIsCroppingShopPhoto(false);
        }}
      />
    </div>
  );
}
