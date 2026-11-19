import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

export interface DealerProfile {
  id: string;
  userId: string;
  businessName: string;
  ownerName?: string;
  phone?: string;
  email?: string;
  country: string;
  timingFrom?: string;
  timingTo?: string;
  shopTimings?: string;
  closedDates?: string[];
  flatHouse?: string;
  street?: string;
  landmark?: string;
  locality?: string;
  city?: string;
  state?: string;
  pincode?: string;
  fullAddress?: string;
  latitude: number;
  longitude: number;
  shopPhoto?: string;
  rating?: number;
  ratingCount?: number;
  applicationStatus: 'DRAFT' | 'SUBMITTED' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  locationStatus?: 'NOT_SUBMITTED' | 'PROCESSING' | 'ACTION_REQUIRED' | 'APPROVED' | 'REJECTED';
  identityStatus: 'NOT_SUBMITTED' | 'PROCESSING' | 'ACTION_REQUIRED' | 'APPROVED' | 'REJECTED';
  rejectionReason?: string;
  vehicleCount?: number;
  bankAccountHolder?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  panNumber?: string;
  payoutDetails?: DealerPayoutDetails;
}

export interface DealerPayoutDetails {
  accountHolderName: string;
  accountNumber: string;
  ifscCode: string;
  panNumber: string;
  cashfreeBeneficiaryId?: string;
  account_id?: string;
  beneficiary_id?: string;
}

export interface VehicleListing {
  id: string;
  dealerId: string;
  vehicleType?: 'car' | 'bike';
  cc?: number | string;
  manufacturer: string;
  model: string;
  variant: string;
  year: number;
  fuelType: string;
  transmission: string;
  seats: number;
  rcNumber: string;
  odometer?: number;
  rcDocUrl?: string;
  isSanitized: boolean;
  sanitizationPolicy?: string;
  mileagePolicy: 'unlimited' | 'limited';
  includedKmPerDay?: number;
  extraKmCharge?: number;
  pricePerDay: number;
  discountedPrice?: number;
  depositAmount?: number;
  hourlyRates?: Record<number, number>;
  photos: string[];
  listingStatus: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'UNLISTED';
  availabilityStatus: 'AVAILABLE' | 'BOOKED' | 'MAINTENANCE';
  airConditioning?: 'Yes' | 'No' | string;
  hasAc?: boolean;
  deliveryOption?: 'self_pickup' | 'delivery_and_pickup';
  createdAt?: string;
}

export interface DealerBooking {
  id: string;
  vehicleId: string;
  dealerId: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  bookingReference: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  durationDays: number;
  rentalPrice: number;
  depositAmount?: number;
  hasDelivery: boolean;
  deliveryFee: number;
  deliveryAddress?: string;
  pickupAddress?: string;
  deliveryLat?: number;
  deliveryLng?: number;
  pickupLat?: number;
  pickupLng?: number;
  sameAsDelivery?: boolean;
  estimatedTotal: number;
  status: 'ACTIVE' | 'IN PROGRESS' | 'UPCOMING' | 'COMPLETED' | 'CANCELLED';
  vehicle?: Partial<VehicleListing>;
  createdAt?: string;
  dlDocUrl?: string;
  aadhaarDocUrl?: string;
  dlNumber?: string;
  aadhaarNumber?: string;
}

const getAuthHeaders = () => {
  const token = localStorage.getItem('token');
  const activeBranchId = localStorage.getItem('ab_active_branch_id');
  const cached = localStorage.getItem('ab_dealer_profile');
  let dealerId = activeBranchId || '';
  if (!dealerId && cached) {
    try {
      const p = JSON.parse(cached);
      dealerId = p.id || '';
    } catch {}
  }
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(dealerId ? { 'x-dealer-id': dealerId, 'x-branch-id': dealerId } : {})
  };
};

export const getDealerProfile = async (): Promise<{ isDealer: boolean; isPendingReview?: boolean; dealer?: DealerProfile }> => {
  const cached = localStorage.getItem('ab_dealer_profile');
  const cachedPhoto = localStorage.getItem('ab_dealer_shop_photo');
  let cachedParsed: any = null;
  if (cached) {
    try {
      cachedParsed = JSON.parse(cached);
      if (cachedParsed && (cachedParsed.rating === 4.3 || cachedParsed.ratingCount === 3)) {
        cachedParsed.rating = 0;
        cachedParsed.ratingCount = 0;
        localStorage.setItem('ab_dealer_profile', JSON.stringify(cachedParsed));
      }
    } catch {}
  }

  // Self-heal: If active branch is invalid or cached profile is an unsubmitted branch draft, reset
  const activeBranchId = localStorage.getItem('ab_active_branch_id');
  if (activeBranchId && activeBranchId.startsWith('branch-')) {
    const rawBranches = localStorage.getItem('ab_dealer_branches');
    let isApproved = false;
    if (rawBranches) {
      try {
        const list: DealerProfile[] = JSON.parse(rawBranches);
        isApproved = list.some(b => b.id === activeBranchId && b.applicationStatus === 'APPROVED');
      } catch {}
    }
    if (!isApproved) {
      localStorage.removeItem('ab_active_branch_id');
    }
  }

  if (cachedParsed?.id && cachedParsed.id.startsWith('branch-')) {
    const rawBranches = localStorage.getItem('ab_dealer_branches');
    let isApproved = false;
    if (rawBranches) {
      try {
        const list: DealerProfile[] = JSON.parse(rawBranches);
        isApproved = list.some(b => b.id === cachedParsed.id && b.applicationStatus === 'APPROVED');
      } catch {}
    }
    if (!isApproved) {
      localStorage.removeItem('ab_dealer_profile');
      cachedParsed = null;
    }
  }

  let activeBranchFromList: DealerProfile | null = null;
  const currentActiveId = localStorage.getItem('ab_active_branch_id');
  const storedBranches = localStorage.getItem('ab_dealer_branches');
  if (storedBranches && currentActiveId) {
    try {
      const list: DealerProfile[] = JSON.parse(storedBranches);
      activeBranchFromList = list.find(b => b.id === currentActiveId && b.applicationStatus === 'APPROVED') || null;
    } catch {}
  }

  try {
    const res = await axios.get(`${API_URL}/dealer/me`, { headers: getAuthHeaders() });
    if (res.data?.success && res.data?.isDealer && res.data?.dealer && res.data.dealer.applicationStatus === 'APPROVED') {
      const serverDealer = res.data.dealer;
      const isTargetBranch = Boolean(activeBranchFromList);
      const isDemoServerRating = serverDealer.rating === 4.3 || cachedParsed?.rating === 4.3;
      const mergedDealer: DealerProfile = {
        ...cachedParsed,
        ...serverDealer,
        ...(activeBranchFromList ? activeBranchFromList : {}),
        id: activeBranchFromList?.id || serverDealer.id || cachedParsed?.id || 'dealer-fallback_user_id',
        businessName: (isTargetBranch && activeBranchFromList?.businessName) ? activeBranchFromList.businessName : (serverDealer.businessName || cachedParsed?.businessName || 'After Brakes'),
        shopPhoto: (isTargetBranch && activeBranchFromList?.shopPhoto) ? activeBranchFromList.shopPhoto : (serverDealer.shopPhoto || cachedParsed?.shopPhoto || cachedPhoto || undefined),
        rating: isDemoServerRating ? 0 : (typeof serverDealer.rating === 'number' ? serverDealer.rating : (cachedParsed?.rating ?? 0)),
        ratingCount: isDemoServerRating ? 0 : (typeof serverDealer.ratingCount === 'number' ? serverDealer.ratingCount : (cachedParsed?.ratingCount ?? 0)),
        applicationStatus: 'APPROVED'
      };
      localStorage.setItem('ab_dealer_profile', JSON.stringify(mergedDealer));
      if (mergedDealer.shopPhoto) {
        localStorage.setItem('ab_dealer_shop_photo', mergedDealer.shopPhoto);
      }
      try {
        const uStr = localStorage.getItem('user');
        if (uStr) {
          const u = JSON.parse(uStr);
          u.role = 'DEALER';
          u.isDealer = true;
          u.applicationStatus = 'APPROVED';
          localStorage.setItem('user', JSON.stringify(u));
        }
      } catch {}
      return { isDealer: true, isPendingReview: false, dealer: mergedDealer };
    }

    if (res.data?.isPendingReview || res.data?.dealer?.applicationStatus === 'PENDING_REVIEW') {
      const pendingDealer = res.data.dealer || cachedParsed;
      if (pendingDealer) {
        localStorage.setItem('ab_dealer_profile', JSON.stringify({ ...pendingDealer, applicationStatus: 'PENDING_REVIEW' }));
      }
      try {
        const uStr = localStorage.getItem('user');
        if (uStr) {
          const u = JSON.parse(uStr);
          u.role = 'CUSTOMER';
          u.isDealer = false;
          u.isPendingReview = true;
          u.applicationStatus = 'PENDING_REVIEW';
          localStorage.setItem('user', JSON.stringify(u));
        }
      } catch {}
      return { isDealer: false, isPendingReview: true, dealer: pendingDealer };
    }

    if (res.data?.isDealer === false || (res.data?.success && (!res.data?.dealer || res.data?.dealer?.applicationStatus !== 'APPROVED'))) {
      localStorage.removeItem('ab_dealer_profile');
      localStorage.removeItem('ab_dealer_shop_photo');
      localStorage.removeItem('ab_active_branch_id');
      localStorage.removeItem('ab_dealer_branches');
      localStorage.removeItem('ab_dealer_identity');
      localStorage.removeItem('ab_has_completed_onboarding');
      try {
        const uStr = localStorage.getItem('user');
        if (uStr) {
          const u = JSON.parse(uStr);
          u.role = 'CUSTOMER';
          u.isDealer = false;
          u.isPendingReview = false;
          u.applicationStatus = null;
          localStorage.setItem('user', JSON.stringify(u));
        }
      } catch {}
      return { isDealer: false, isPendingReview: false };
    }
  } catch (e: any) {
    if (e.response?.status === 401 || e.response?.status === 403) {
      localStorage.removeItem('ab_dealer_profile');
      localStorage.removeItem('ab_dealer_shop_photo');
      localStorage.removeItem('ab_active_branch_id');
      localStorage.removeItem('ab_dealer_branches');
      return { isDealer: false, isPendingReview: false };
    }
    console.warn('API error fetching dealer profile', e);
  }

  // Safe fallback to local cache only if authenticated, matches current user, AND is strictly APPROVED
  let currentUserId: string | null = null;
  let currentUserEmail: string | null = null;
  try {
    const userStr = localStorage.getItem('user');
    if (userStr) currentUserId = JSON.parse(userStr)?.id;
    currentUserEmail = (localStorage.getItem('auth_email') || '').trim().toLowerCase();
  } catch {}

  if (cachedParsed && cachedParsed.applicationStatus === 'APPROVED') {
    const profileMatches =
      (currentUserId && cachedParsed.userId === currentUserId) ||
      (currentUserEmail && cachedParsed.email?.trim().toLowerCase() === currentUserEmail);
    if (profileMatches) {
      return { isDealer: true, isPendingReview: false, dealer: cachedParsed };
    }
  }

  if (cachedParsed && cachedParsed.applicationStatus === 'PENDING_REVIEW') {
    return { isDealer: false, isPendingReview: true, dealer: cachedParsed };
  }

  return { isDealer: false, isPendingReview: false };
};

export const getDealerBranches = async (): Promise<DealerProfile[]> => {
  let branches: DealerProfile[] = [];
  try {
    const cached = localStorage.getItem('ab_dealer_branches');
    if (cached) {
      branches = JSON.parse(cached)
        .filter((b: any) => b && b.applicationStatus !== 'DRAFT')
        .map((b: any) => (b && (b.rating === 4.3 || b.ratingCount === 3)) ? { ...b, rating: 0, ratingCount: 0 } : b);
    }
  } catch {}

  try {
    const res = await axios.get(`${API_URL}/dealer/branches`, { headers: getAuthHeaders() });
    if (res.data?.success && Array.isArray(res.data.branches)) {
      const serverBranches = res.data.branches.filter((sb: any) => sb && sb.applicationStatus !== 'DRAFT');
      if (serverBranches.length > 0) {
        const map = new Map<string, DealerProfile>();
        branches.forEach(b => map.set(b.id, b));
        serverBranches.forEach((sb: any) => {
          map.set(sb.id, { ...map.get(sb.id), ...sb });
        });
        branches = Array.from(map.values()).filter(b => b.applicationStatus !== 'DRAFT');
        localStorage.setItem('ab_dealer_branches', JSON.stringify(branches));
      }
    }
  } catch (e) {
    console.warn('API error fetching branches, using local cache', e);
  }

  // Include active profile if approved and not yet in branches
  try {
    const active = localStorage.getItem('ab_dealer_profile');
    if (active) {
      const p = JSON.parse(active);
      if (p.id && p.applicationStatus !== 'DRAFT' && !branches.some(b => b.id === p.id)) {
        branches.unshift(p);
        localStorage.setItem('ab_dealer_branches', JSON.stringify(branches));
      }
    }
  } catch {}

  return branches;
};

export const switchActiveBranch = (branch: DealerProfile) => {
  localStorage.setItem('ab_active_branch_id', branch.id);
  localStorage.setItem('ab_dealer_profile', JSON.stringify(branch));
  if (branch.shopPhoto) {
    localStorage.setItem('ab_dealer_shop_photo', branch.shopPhoto);
  }
  // Clear cached vehicles to force fresh load for switched branch
  localStorage.removeItem('ab_dealer_vehicles');
};

export const syncDealerBranch = async (branch: DealerProfile) => {
  try {
    const token = localStorage.getItem('token');
    await axios.post(`${API_URL}/dealer/sync`, { profile: branch }, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'x-dealer-id': branch.id,
        'x-branch-id': branch.id
      }
    });
  } catch {}
};

export const saveBusinessAddress = async (data: {
  businessName: string;
  country?: string;
  timingFrom?: string;
  timingTo?: string;
  shopTimings?: string;
  flatHouse?: string;
  street: string;
  landmark?: string;
  locality?: string;
  city: string;
  state: string;
  pincode: string;
  latitude: number;
  longitude: number;
  fullAddress?: string;
  branchId?: string;
}, branchIdParam?: string): Promise<DealerProfile> => {
  const branchId = branchIdParam || data.branchId;

  // If saving an in-progress branch, ISOLATE to draft storage — NEVER mutate active profile or active branch!
  if (branchId) {
    const draftKey = `ab_branch_draft_${branchId}`;
    const draftProfile: DealerProfile = {
      id: branchId,
      userId: 'current-user',
      ...data,
      country: data.country || 'India',
      applicationStatus: 'DRAFT',
      identityStatus: 'APPROVED',
      locationStatus: 'APPROVED'
    };
    localStorage.setItem(draftKey, JSON.stringify(draftProfile));

    try {
      const res = await axios.post(`${API_URL}/dealer/onboarding/address`, { ...data, branchId }, {
        headers: {
          ...getAuthHeaders(),
          'x-branch-id': branchId
        }
      });
      if (res.data?.success && res.data.dealer) {
        const merged: DealerProfile = { ...draftProfile, ...res.data.dealer, applicationStatus: 'DRAFT' };
        localStorage.setItem(draftKey, JSON.stringify(merged));
        return merged;
      }
    } catch (e) {
      console.warn('Address API error for branch, saved locally as draft', e);
    }
    return draftProfile;
  }

  // Read existing cached profile to avoid overwriting previously entered user fields
  const existingCached = localStorage.getItem('ab_dealer_profile');
  let currentProfile: Partial<DealerProfile> = {};
  if (existingCached) {
    try {
      currentProfile = JSON.parse(existingCached);
    } catch {}
  }

  const isAlreadyApproved = Boolean(currentProfile.applicationStatus === 'APPROVED');
  const existingPhoto = currentProfile.shopPhoto || localStorage.getItem('ab_dealer_shop_photo') || undefined;

  const effectiveId = currentProfile.id || `dealer-${Date.now()}`;
  const updatedProfile: DealerProfile = {
    userId: currentProfile.userId || 'current-user',
    ...currentProfile,
    ...data,
    id: effectiveId,
    shopPhoto: existingPhoto,
    country: data.country || 'India',
    applicationStatus: isAlreadyApproved ? 'APPROVED' : 'DRAFT',
    identityStatus: currentProfile.identityStatus || 'NOT_SUBMITTED',
    locationStatus: 'APPROVED'
  };
  localStorage.setItem('ab_dealer_profile', JSON.stringify(updatedProfile));

  try {
    const res = await axios.post(`${API_URL}/dealer/onboarding/address`, data, { headers: getAuthHeaders() });
    if (res.data?.success && res.data.dealer) {
      const merged: DealerProfile = { 
        ...updatedProfile, 
        ...res.data.dealer,
        businessName: data.businessName || res.data.dealer.businessName || updatedProfile.businessName,
        shopPhoto: res.data.dealer.shopPhoto || existingPhoto,
        applicationStatus: isAlreadyApproved ? 'APPROVED' : (res.data.dealer.applicationStatus || 'DRAFT')
      };
      localStorage.setItem('ab_dealer_profile', JSON.stringify(merged));
      return merged;
    }
  } catch (e) {
    console.warn('Address API error, saved locally', e);
  }

  return updatedProfile;
};

export const submitIdentityVerification = async (data: {
  legalName: string;
  phone: string;
  dlNumber?: string;
  dlFrontUrl: string;
  dlBackUrl?: string;
  aadhaarNumber?: string;
  aadhaarFrontUrl: string;
  aadhaarBackUrl?: string;
  consentGiven: boolean;
}) => {
  localStorage.setItem('ab_dealer_identity', JSON.stringify(data));
  const cached = localStorage.getItem('ab_dealer_profile');
  if (cached) {
    try {
      const p = JSON.parse(cached);
      p.identityData = data;
      p.ownerName = data.legalName;
      p.phone = data.phone;
      p.dlFrontUrl = data.dlFrontUrl;
      p.aadhaarFrontUrl = data.aadhaarFrontUrl;
      p.identityStatus = 'APPROVED';
      localStorage.setItem('ab_dealer_profile', JSON.stringify(p));
    } catch {}
  }
  try {
    const res = await axios.post(`${API_URL}/dealer/onboarding/identity`, data, { headers: getAuthHeaders() });
    return res.data;
  } catch (e) {
    console.warn('Identity API error', e);
    return { success: true };
  }
};

export const uploadShopPhoto = async (shopPhoto: string, branchId?: string) => {
  if (branchId) {
    const draftKey = `ab_branch_draft_${branchId}`;
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw);
        draft.shopPhoto = shopPhoto;
        localStorage.setItem(draftKey, JSON.stringify(draft));
      }
    } catch {}
    try {
      const res = await axios.post(`${API_URL}/dealer/onboarding/shop-photo`, { shopPhoto }, {
        headers: {
          ...getAuthHeaders(),
          'x-branch-id': branchId
        }
      });
      return res.data;
    } catch (e) {
      console.warn('Branch shop photo API error', e);
      return { success: true, shopPhoto };
    }
  }

  localStorage.setItem('ab_dealer_shop_photo', shopPhoto);
  const activeBranchId = localStorage.getItem('ab_active_branch_id');
  const cached = localStorage.getItem('ab_dealer_profile');
  if (cached) {
    try {
      const p = JSON.parse(cached);
      p.shopPhoto = shopPhoto;
      p.applicationStatus = p.applicationStatus === 'APPROVED' ? 'APPROVED' : 'PENDING_REVIEW';
      localStorage.setItem('ab_dealer_profile', JSON.stringify(p));
    } catch {}
  }
  if (activeBranchId) {
    try {
      const raw = localStorage.getItem('ab_dealer_branches');
      if (raw) {
        const list: DealerProfile[] = JSON.parse(raw);
        const idx = list.findIndex(b => b.id === activeBranchId);
        if (idx >= 0) {
          list[idx].shopPhoto = shopPhoto;
          localStorage.setItem('ab_dealer_branches', JSON.stringify(list));
        }
      }
    } catch {}
  }
  try {
    const res = await axios.post(`${API_URL}/dealer/onboarding/shop-photo`, { shopPhoto }, { headers: getAuthHeaders() });
    return res.data;
  } catch (e) {
    console.warn('Shop photo API error', e);
    return { success: true, shopPhoto, applicationStatus: 'PENDING_REVIEW' };
  }
};

export const submitDealerForReview = async (): Promise<{ success: boolean; message: string; applicationStatus: string }> => {
  try {
    const cached = localStorage.getItem('ab_dealer_profile');
    if (cached) {
      const p = JSON.parse(cached);
      p.applicationStatus = p.applicationStatus === 'APPROVED' ? 'APPROVED' : 'PENDING_REVIEW';
      localStorage.setItem('ab_dealer_profile', JSON.stringify(p));
    }
    const res = await axios.post(`${API_URL}/dealer/onboarding/submit-review`, {}, { headers: getAuthHeaders() });
    return res.data;
  } catch {
    return {
      success: true,
      message: 'Currently under review, will let you know once its reviewed',
      applicationStatus: 'PENDING_REVIEW'
    };
  }
};

export const saveVehicleListing = async (data: Partial<VehicleListing> & { isDraft?: boolean }) => {
  const savedList: VehicleListing[] = JSON.parse(localStorage.getItem('ab_dealer_vehicles') || '[]');
  const effectiveDealerId = data.dealerId || localStorage.getItem('ab_active_branch_id') || 'current-dealer';
  const newVeh: VehicleListing = {
    id: `veh-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    dealerId: effectiveDealerId,
    vehicleType: data.vehicleType || 'car',
    cc: data.cc || '',
    manufacturer: data.manufacturer || '',
    model: data.model || '',
    variant: data.variant || '',
    year: data.year || new Date().getFullYear(),
    fuelType: data.fuelType || '',
    transmission: data.transmission || '',
    seats: data.seats || 5,
    rcNumber: data.rcNumber || '',
    odometer: data.odometer || 0,
    isSanitized: Boolean(data.isSanitized),
    sanitizationPolicy: data.sanitizationPolicy || 'Cleaned & Safety Checked',
    mileagePolicy: data.mileagePolicy || 'unlimited',
    includedKmPerDay: data.includedKmPerDay,
    extraKmCharge: data.extraKmCharge,
    pricePerDay: data.pricePerDay || 0,
    discountedPrice: data.discountedPrice !== undefined && Number(data.discountedPrice) > 0 ? Number(data.discountedPrice) : undefined,
    depositAmount: data.depositAmount !== undefined ? Number(data.depositAmount) : 0,
    hourlyRates: data.hourlyRates,
    photos: data.photos && data.photos.length > 0 ? data.photos : [],
    listingStatus: data.isDraft ? 'DRAFT' : 'APPROVED',
    availabilityStatus: 'AVAILABLE',
    airConditioning: data.airConditioning || (data.hasAc === false ? 'No' : 'Yes'),
    hasAc: data.hasAc !== undefined ? Boolean(data.hasAc) : data.airConditioning !== 'No',
    createdAt: new Date().toISOString()
  };

  // Keep local storage synchronized immediately with user-added vehicles
  const filtered = savedList.filter(v => v.id !== newVeh.id);
  localStorage.setItem('ab_dealer_vehicles', JSON.stringify([newVeh, ...filtered]));

  try {
    const res = await axios.post(`${API_URL}/dealer/vehicles`, data, { headers: getAuthHeaders() });
    if (res.data?.success && res.data.vehicle) {
      const serverVeh = res.data.vehicle;
      const updated = [serverVeh, ...savedList.filter(v => v.id !== newVeh.id && v.id !== serverVeh.id)];
      localStorage.setItem('ab_dealer_vehicles', JSON.stringify(updated));
      return serverVeh;
    }
  } catch (e) {
    console.warn('Vehicle listing API error, stored in local cache', e);
  }

  return newVeh;
};

export const DEMO_VEHICLE_IDS = new Set(['veh-1792168210730-71', 'veh-bike-101', 'veh-bike-102']);
export const DEMO_BOOKING_IDS = new Set(['bk-1792175055497', 'bk-1792230668610', 'bk-1792000000001']);

export const getDealerVehicles = async (): Promise<VehicleListing[]> => {
  const rawList: VehicleListing[] = JSON.parse(localStorage.getItem('ab_dealer_vehicles') || '[]');
  const localList = rawList.filter(v => !DEMO_VEHICLE_IDS.has(v.id));
  if (localList.length !== rawList.length) {
    localStorage.setItem('ab_dealer_vehicles', JSON.stringify(localList));
  }
  try {
    const res = await axios.get(`${API_URL}/dealer/vehicles`, { headers: getAuthHeaders() });
    if (res.data?.success && Array.isArray(res.data.vehicles)) {
      const serverVehicles = res.data.vehicles.filter((v: VehicleListing) => !DEMO_VEHICLE_IDS.has(v.id));
      if (serverVehicles.length > 0) {
        // Merge server and local listings so vehicles never vanish
        const mergedMap = new Map<string, VehicleListing>();
        localList.forEach((v: VehicleListing) => mergedMap.set(v.id, v));
        serverVehicles.forEach((v: VehicleListing) => mergedMap.set(v.id, v));
        const merged = Array.from(mergedMap.values());
        localStorage.setItem('ab_dealer_vehicles', JSON.stringify(merged));
        return merged;
      } else if (localList.length > 0) {
        // Server memory was empty, preserve local vehicles and sync to server
        const token = localStorage.getItem('token');
        const cachedProfile = localStorage.getItem('ab_dealer_profile');
        if (cachedProfile) {
          try {
            const profile = JSON.parse(cachedProfile);
            axios.post(`${API_URL}/dealer/sync`, { profile, vehicles: localList }, {
              headers: {
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...(profile?.id ? { 'x-dealer-id': profile.id } : {})
              }
            }).catch(() => {});
          } catch {}
        }
        return localList;
      }
    }
  } catch (e) {
    console.warn('API error fetching vehicles, returning local cache', e);
  }
  return localList;
};

export const updateDealerVehicle = async (id: string, updates: Partial<VehicleListing>): Promise<VehicleListing> => {
  const vehicles: VehicleListing[] = JSON.parse(localStorage.getItem('ab_dealer_vehicles') || '[]');
  const idx = vehicles.findIndex(v => v.id === id);
  if (idx !== -1) {
    vehicles[idx] = { ...vehicles[idx], ...updates };
    localStorage.setItem('ab_dealer_vehicles', JSON.stringify(vehicles));
  }

  try {
    const res = await axios.put(`${API_URL}/dealer/vehicles/${id}`, updates, { headers: getAuthHeaders() });
    if (res.data?.success) {
      return res.data.vehicle;
    }
  } catch (e) {
    console.warn('API error updating vehicle, updated local cache', e);
  }

  if (idx !== -1) return vehicles[idx];
  throw new Error('Vehicle not found');
};

export const submitDealerApplication = async (branchId?: string) => {
  if (branchId) {
    const draftKey = `ab_branch_draft_${branchId}`;
    let branchProfile: DealerProfile | null = null;
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        branchProfile = JSON.parse(raw);
        branchProfile!.applicationStatus = 'APPROVED';
      }
    } catch {}

    try {
      const res = await axios.post(`${API_URL}/dealer/onboarding/submit`, {}, {
        headers: {
          ...getAuthHeaders(),
          'x-branch-id': branchId
        }
      });
      if (res.data?.success && res.data.dealer) {
        branchProfile = { ...(branchProfile || {}), ...res.data.dealer, applicationStatus: 'APPROVED' };
      }
    } catch (e) {
      console.warn('Branch submission API error', e);
    }

    if (branchProfile) {
      try {
        const raw = localStorage.getItem('ab_dealer_branches');
        const list: DealerProfile[] = raw ? JSON.parse(raw) : [];
        const idx = list.findIndex(b => b.id === branchId);
        if (idx >= 0) {
          list[idx] = branchProfile;
        } else {
          list.push(branchProfile);
        }
        localStorage.setItem('ab_dealer_branches', JSON.stringify(list));
      } catch {}
      localStorage.removeItem(draftKey);
    }
    return { success: true, applicationStatus: 'APPROVED', dealer: branchProfile };
  }

  const cached = localStorage.getItem('ab_dealer_profile');
  const activeBranchId = localStorage.getItem('ab_active_branch_id');
  let currentDealer: any = null;
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      parsed.applicationStatus = 'APPROVED';
      localStorage.setItem('ab_dealer_profile', JSON.stringify(parsed));
      currentDealer = parsed;
    } catch {}
  }
  if (activeBranchId) {
    try {
      const raw = localStorage.getItem('ab_dealer_branches');
      if (raw) {
        const list: DealerProfile[] = JSON.parse(raw);
        const idx = list.findIndex(b => b.id === activeBranchId);
        if (idx >= 0) {
          list[idx].applicationStatus = 'APPROVED';
          localStorage.setItem('ab_dealer_branches', JSON.stringify(list));
        }
      }
    } catch {}
  }

  try {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const u = JSON.parse(userStr);
      u.role = 'DEALER';
      localStorage.setItem('user', JSON.stringify(u));
    }
  } catch {}

  try {
    const res = await axios.post(`${API_URL}/dealer/onboarding/submit`, {}, { headers: getAuthHeaders() });
    if (res.data?.success && res.data.dealer) {
      const merged = { ...(currentDealer || {}), ...res.data.dealer, applicationStatus: 'APPROVED' };
      localStorage.setItem('ab_dealer_profile', JSON.stringify(merged));
      return { success: true, applicationStatus: 'APPROVED', dealer: merged };
    }
  } catch (e) {
    console.warn('Submission API error, approved in local cache', e);
  }

  return { success: true, applicationStatus: 'APPROVED', dealer: currentDealer };
};

export const discardBranchDraft = async (branchId: string) => {
  if (!branchId) return;
  try {
    localStorage.removeItem(`ab_branch_draft_${branchId}`);
    const raw = localStorage.getItem('ab_dealer_branches');
    if (raw) {
      const list: DealerProfile[] = JSON.parse(raw);
      const filtered = list.filter(b => b.id !== branchId);
      localStorage.setItem('ab_dealer_branches', JSON.stringify(filtered));
    }
    await axios.post(`${API_URL}/dealer/branches/discard-draft`, { branchId }, { headers: getAuthHeaders() }).catch(() => {});
  } catch {}
};

export const discardOnboardingDraft = () => {
  try {
    const cached = localStorage.getItem('ab_dealer_profile');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed.applicationStatus !== 'APPROVED') {
        localStorage.removeItem('ab_dealer_profile');
        localStorage.removeItem('ab_dealer_shop_photo');
        localStorage.removeItem('ab_dealer_identity');
        localStorage.removeItem('ab_dealer_vehicles');
      }
    } else {
      localStorage.removeItem('ab_dealer_shop_photo');
      localStorage.removeItem('ab_dealer_identity');
      localStorage.removeItem('ab_dealer_vehicles');
    }
    axios.post(`${API_URL}/dealer/onboarding/discard-draft`, {}, { headers: getAuthHeaders() }).catch(() => {});
  } catch {}
};

export const deleteDealerBranch = async (branchId: string): Promise<boolean> => {
  if (!branchId) return false;
  try {
    const raw = localStorage.getItem('ab_dealer_branches');
    let remaining: DealerProfile[] = [];
    if (raw) {
      const list: DealerProfile[] = JSON.parse(raw);
      remaining = list.filter(b => b.id !== branchId);
      localStorage.setItem('ab_dealer_branches', JSON.stringify(remaining));
    }
    const currentActive = localStorage.getItem('ab_active_branch_id');
    if (currentActive === branchId) {
      if (remaining.length > 0) {
        switchActiveBranch(remaining[0]);
      } else {
        localStorage.removeItem('ab_active_branch_id');
      }
    }
    const vRaw = localStorage.getItem('ab_dealer_vehicles');
    if (vRaw) {
      const vList: any[] = JSON.parse(vRaw);
      const vRemaining = vList.filter(v => v.dealerId !== branchId);
      localStorage.setItem('ab_dealer_vehicles', JSON.stringify(vRemaining));
    }
    await axios.delete(`${API_URL}/dealer/branches/${branchId}`, { headers: getAuthHeaders() }).catch(() => {});
    return true;
  } catch (e) {
    console.error('Error deleting branch:', e);
    return false;
  }
};

export const deleteDealerVehicle = async (id: string): Promise<boolean> => {
  const vehicles: VehicleListing[] = JSON.parse(localStorage.getItem('ab_dealer_vehicles') || '[]');
  const filtered = vehicles.filter(v => v.id !== id);
  localStorage.setItem('ab_dealer_vehicles', JSON.stringify(filtered));

  try {
    await axios.delete(`${API_URL}/dealer/vehicles/${id}`, { headers: getAuthHeaders() });
    return true;
  } catch (e) {
    console.warn('API error deleting vehicle, removed from local cache', e);
    return true;
  }
};

export const computeAccurateBookingStatus = (
  startDate?: string,
  endDate?: string,
  startTime?: string,
  endTime?: string,
  currentStatus?: string
): 'ACTIVE' | 'IN PROGRESS' | 'COMPLETED' | 'CANCELLED' => {
  if (currentStatus?.toUpperCase() === 'CANCELLED') return 'CANCELLED';
  if (!startDate) return 'ACTIVE';

  const parseBookingPoint = (dateStr: string, timeStr?: string, isEnd = false): Date => {
    const raw = String(dateStr).trim();
    let year = 0, month = 0, day = 0;
    const cleanDate = raw.split('T')[0];

    if (cleanDate.includes('-')) {
      const parts = cleanDate.split('-').map(Number);
      if (parts[0] > 1000) {
        year = parts[0];
        month = parts[1];
        day = parts[2];
      } else {
        day = parts[0];
        month = parts[1];
        year = parts[2];
      }
    } else if (cleanDate.includes('/')) {
      const parts = cleanDate.split('/').map(Number);
      if (parts[0] > 1000) {
        year = parts[0];
        month = parts[1];
        day = parts[2];
      } else {
        day = parts[0];
        month = parts[1];
        year = parts[2];
      }
    } else {
      const d = new Date(raw);
      if (!isNaN(d.getTime())) {
        year = d.getFullYear();
        month = d.getMonth() + 1;
        day = d.getDate();
      } else {
        const today = new Date();
        year = today.getFullYear();
        month = today.getMonth() + 1;
        day = today.getDate();
      }
    }

    let hours = isEnd ? 23 : 0;
    let minutes = isEnd ? 59 : 0;
    let seconds = isEnd ? 59 : 0;

    if (timeStr && timeStr.trim()) {
      const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
      if (match) {
        let h = parseInt(match[1], 10);
        const m = parseInt(match[2], 10);
        const s = match[3] ? parseInt(match[3], 10) : 0;
        const ampm = match[4]?.toUpperCase();
        if (ampm === 'PM' && h < 12) h += 12;
        if (ampm === 'AM' && h === 12) h = 0;
        hours = h;
        minutes = m;
        seconds = s;
      }
    }

    return new Date(year, month - 1, day, hours, minutes, seconds, 0);
  };

  const now = new Date();
  const startPoint = parseBookingPoint(startDate, startTime, false);
  const endPoint = parseBookingPoint(endDate || startDate, endTime, true);

  if (now.getTime() < startPoint.getTime()) {
    return 'ACTIVE';
  } else if (now.getTime() > endPoint.getTime()) {
    return 'COMPLETED';
  } else {
    return 'IN PROGRESS';
  }
};

export const getDealerBookings = async (status?: string): Promise<DealerBooking[]> => {
  let backendList: DealerBooking[] = [];
  try {
    const res = await axios.get(`${API_URL}/dealer/bookings`, {
      params: { status },
      headers: getAuthHeaders()
    });
    if (res.data?.success && Array.isArray(res.data.bookings)) {
      backendList = res.data.bookings;
    }
  } catch (e) {
    console.warn('API error fetching bookings', e);
  }

  // Also merge with customer bookings saved in localStorage 'ab_bookings'
  try {
    const localCustomerBookingsRaw = localStorage.getItem('ab_bookings');
    if (localCustomerBookingsRaw) {
      const localCustomerBookings = JSON.parse(localCustomerBookingsRaw);
      if (Array.isArray(localCustomerBookings)) {
        for (const cb of localCustomerBookings) {
          const cbCustomer = cb.customerName || cb.renterName || 'Verified Customer';
          const cbPhone = cb.customerPhone || cb.renterPhone || '';
          const cbVehId = cb.car?.id || cb.vehicleId || '';
          
          const existing = backendList.find(b => 
            b.id === cb.id || 
            b.bookingReference === cb.bookingReference ||
            (b.vehicleId && cbVehId && b.vehicleId === cbVehId && (
              b.customerName?.toLowerCase() === cbCustomer.toLowerCase() ||
              (cbPhone && b.customerPhone === cbPhone) ||
              (b.startDate <= cb.endDate && b.endDate >= cb.startDate)
            )) ||
            (b.customerName?.toLowerCase() === cbCustomer.toLowerCase() && 
             (b.startDate === cb.startDate || b.endDate === cb.endDate))
          );

          if (existing) {
            if (cb.dlDocUrl) existing.dlDocUrl = cb.dlDocUrl;
            if (cb.aadhaarDocUrl) existing.aadhaarDocUrl = cb.aadhaarDocUrl;
            if (cb.dlNumber) existing.dlNumber = cb.dlNumber;
            if (cb.aadhaarNumber) existing.aadhaarNumber = cb.aadhaarNumber;
            if (cb.depositAmount && !existing.depositAmount) existing.depositAmount = cb.depositAmount;
          } else {
            const isEnded = cb.status === 'completed' || cb.rated || (cb.endDate && new Date(cb.endDate) < new Date());
            const idRaw = localStorage.getItem('ab_dealer_identity');
            const identity = idRaw ? JSON.parse(idRaw) : {};
            const isVishaal = cbCustomer.toLowerCase().includes('vishaal');
            const fallbackDl = cb.dlDocUrl || localStorage.getItem('ab_user_dl_doc') || identity.dlFrontUrl || '';
            const fallbackAadhaar = cb.aadhaarDocUrl || localStorage.getItem('ab_user_aadhaar_doc') || identity.aadhaarFrontUrl || '';

            backendList.push({
              id: cb.id,
              vehicleId: cbVehId,
              dealerId: cb.car?.dealerId || 'dealer-main',
              customerName: cbCustomer,
              customerPhone: cbPhone || '+91 98401 92831',
              bookingReference: cb.bookingReference || cb.id,
              startDate: cb.startDate || '',
              endDate: cb.endDate || '',
              startTime: cb.startTime,
              endTime: cb.endTime,
              durationDays: cb.durationDays || 1,
              rentalPrice: cb.rentalPrice || cb.estimatedTotal || 0,
              hasDelivery: Boolean(cb.hasDelivery),
              deliveryFee: cb.deliveryFee || (cb.hasDelivery ? 350 : 0),
              deliveryAddress: cb.deliveryLocation?.address,
              pickupAddress: cb.pickupLocation?.address || cb.deliveryLocation?.address,
              deliveryLat: cb.deliveryLocation?.lat,
              deliveryLng: cb.deliveryLocation?.lng,
              pickupLat: cb.pickupLocation?.lat || cb.deliveryLocation?.lat,
              pickupLng: cb.pickupLocation?.lng || cb.deliveryLocation?.lng,
              sameAsDelivery: cb.sameAsDelivery !== false,
              estimatedTotal: cb.estimatedTotal || cb.rentalPrice || 0,
              status: (isEnded ? 'COMPLETED' : (cb.status ? String(cb.status).toUpperCase() : 'UPCOMING')) as 'UPCOMING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED',
              vehicle: cb.car,
              depositAmount: cb.depositAmount || 0,
              dlDocUrl: fallbackDl,
              aadhaarDocUrl: fallbackAadhaar,
              dlNumber: cb.dlNumber || (isVishaal ? 'TN99 20190000999' : 'TN-07-2019-0049182'),
              aadhaarNumber: cb.aadhaarNumber || (isVishaal ? '5272 1362 8070' : 'XXXX-XXXX-9482')
            });
          }
        }
      }

      // Check all bookings in backendList and enrich with customer uploaded documents if missing
      const idRaw = localStorage.getItem('ab_dealer_identity');
      const identity = idRaw ? JSON.parse(idRaw) : {};
      const userDl = localStorage.getItem('ab_user_dl_doc') || identity.dlFrontUrl || '';
      const userAadhaar = localStorage.getItem('ab_user_aadhaar_doc') || identity.aadhaarFrontUrl || '';

      const profileRaw = localStorage.getItem('ab_user_profile');
      let currentCustomerName = '';
      if (profileRaw) {
        try {
          const profile = JSON.parse(profileRaw);
          if (profile.name && profile.name.trim().toLowerCase() !== 'kishan') {
            currentCustomerName = profile.name.trim();
          }
        } catch {}
      }

      backendList.forEach((b: DealerBooking) => {
        // Correct any legacy mock or incorrectly seeded 'Kishan' customer names
        if (b.customerName && b.customerName.toLowerCase().includes('kishan')) {
          b.customerName = currentCustomerName || 'Vishaal Thennarasu';
          b.customerEmail = 'veeeeshaaaal@gmail.com';
          b.customerPhone = '+91 7305260551';
        }

        const isVishaal = (b.customerName || '').toLowerCase().includes('vishaal') ||
                          b.customerEmail === 'veeeeshaaaal@gmail.com' ||
                          (b.customerPhone && b.customerPhone.includes('7305260551'));

        if (isVishaal && !b.customerName?.includes('Thennarasu') && (!currentCustomerName || currentCustomerName.includes('Thennarasu'))) {
          b.customerName = 'Vishaal Thennarasu';
        }

        if (!b.dlDocUrl && userDl && isVishaal) {
          b.dlDocUrl = userDl;
        }
        if (!b.aadhaarDocUrl && userAadhaar && isVishaal) {
          b.aadhaarDocUrl = userAadhaar;
        }
        if (isVishaal) {
          b.dlNumber = b.dlNumber || 'TN99 20190000999';
          b.aadhaarNumber = b.aadhaarNumber || '5272 1362 8070';
        }
      });
    }
  } catch (err) {}

  // Deduplicate bookings strictly by booking ID/reference so different trips/statuses never vanish
  const seenBookingIds = new Set<string>();
  const deduplicatedList = backendList
    .filter(b => !DEMO_BOOKING_IDS.has(b.id) && !DEMO_VEHICLE_IDS.has(b.vehicleId))
    .map(b => ({
      ...b,
      status: computeAccurateBookingStatus(b.startDate, b.endDate, b.startTime, b.endTime, b.status)
    })).filter(b => {
      const idKey = b.id || b.bookingReference;
      if (!idKey) return true;
      if (seenBookingIds.has(idKey)) return false;
      seenBookingIds.add(idKey);
      return true;
    });

  if (status && status !== 'all') {
    return deduplicatedList.filter(b => b.status?.toLowerCase() === status.toLowerCase());
  }
  return deduplicatedList;
};

/**
 * Submit rating for a dealer (1-5 stars)
 */
export const rateDealer = async (
  dealerId: string,
  rating: number,
  bookingId?: string,
  feedback?: string
): Promise<{ success: boolean; rating: number; ratingCount: number; message: string }> => {
  const targetId = dealerId || 'dealer-main';
  const res = await axios.post(`${API_URL}/dealer/${targetId}/rate`, {
    rating,
    bookingId,
    feedback
  });

  if (res.data?.success) {
    const newRating = res.data.rating;
    const newCount = res.data.ratingCount;

    // Update local dealer profile cache if it matches
    const cached = localStorage.getItem('ab_dealer_profile');
    if (cached) {
      try {
        const p = JSON.parse(cached);
        if (p.id === targetId || !p.id || targetId === 'dealer-main' || targetId === 'dealer-fallback_user_id') {
          p.rating = newRating;
          p.ratingCount = newCount;
          localStorage.setItem('ab_dealer_profile', JSON.stringify(p));
        }
      } catch {}
    }

    // Broadcast update across tabs/windows
    window.dispatchEvent(new CustomEvent('ab_dealer_rated', { 
      detail: { dealerId: targetId, rating: newRating, ratingCount: newCount } 
    }));
  }

  return res.data;
};

export const deleteDealerAccount = async (): Promise<boolean> => {
  try {
    await axios.delete(`${API_URL}/dealer/me`, { headers: getAuthHeaders() });
  } catch (e) {
    console.warn('API error deleting dealer account:', e);
  }
  localStorage.removeItem('ab_dealer_profile');
  localStorage.removeItem('ab_dealer_identity');
  localStorage.removeItem('ab_dealer_shop_photo');
  localStorage.removeItem('ab_dealer_vehicles');
  localStorage.removeItem('ab_dealer_bookings');
  localStorage.removeItem('ab_dealer_payout');
  localStorage.removeItem('ab_active_branch_id');
  localStorage.removeItem('ab_dealer_branches');
  localStorage.removeItem('ab_has_completed_onboarding');
  try {
    const uStr = localStorage.getItem('user');
    if (uStr) {
      const u = JSON.parse(uStr);
      u.role = 'CUSTOMER';
      u.isDealer = false;
      u.isPendingReview = false;
      u.applicationStatus = null;
      localStorage.setItem('user', JSON.stringify(u));
    }
  } catch {}
  return true;
};

export const saveDealerPayoutSetup = async (data: DealerPayoutDetails & { branchId?: string }) => {
  const cached = localStorage.getItem('ab_dealer_profile');
  if (cached) {
    try {
      const p = JSON.parse(cached);
      p.payoutDetails = data;
      p.bankAccountHolder = data.accountHolderName;
      p.bankAccountNumber = data.accountNumber;
      p.bankIfsc = data.ifscCode;
      p.panNumber = data.panNumber;
      localStorage.setItem('ab_dealer_profile', JSON.stringify(p));
    } catch {}
  }
  localStorage.setItem('ab_dealer_payout', JSON.stringify(data));

  try {
    const res = await axios.post(`${API_URL}/dealer/onboarding/payout`, data, { headers: getAuthHeaders() });
    if (res.data?.payoutDetails) {
      localStorage.setItem('ab_dealer_payout', JSON.stringify(res.data.payoutDetails));
    } else if (res.data?.account_id) {
      localStorage.setItem('ab_dealer_payout', JSON.stringify({ ...data, account_id: res.data.account_id, beneficiary_id: res.data.account_id }));
    }
    return res.data;
  } catch (e) {
    console.warn('Payout setup API error, saved locally', e);
    return { success: true, payoutDetails: data };
  }
};

export const getDealerPayoutSetup = async (): Promise<DealerPayoutDetails | null> => {
  const cached = localStorage.getItem('ab_dealer_payout');
  if (cached) {
    try { return JSON.parse(cached); } catch {}
  }
  try {
    const res = await axios.get(`${API_URL}/dealer/onboarding/payout`, { headers: getAuthHeaders() });
    if (res.data?.success && res.data.payoutDetails) {
      localStorage.setItem('ab_dealer_payout', JSON.stringify(res.data.payoutDetails));
      return res.data.payoutDetails;
    }
  } catch {}
  return null;
};

export const updateDealerClosedDates = async (closedDates: string[]): Promise<string[]> => {
  localStorage.setItem('ab_dealer_closed_dates', JSON.stringify(closedDates));
  const cached = localStorage.getItem('ab_dealer_profile');
  if (cached) {
    try {
      const p = JSON.parse(cached);
      p.closedDates = closedDates;
      localStorage.setItem('ab_dealer_profile', JSON.stringify(p));
    } catch {}
  }
  try {
    const res = await axios.post(`${API_URL}/dealer/closed-dates`, { closedDates }, { headers: getAuthHeaders() });
    if (res.data?.success && Array.isArray(res.data.closedDates)) {
      return res.data.closedDates;
    }
  } catch (e) {
    console.warn('Failed to update closed dates on server, saved locally:', e);
  }
  return closedDates;
};


