import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

export interface DealerProfile {
  id: string;
  userId: string;
  businessName: string;
  ownerName?: string;
  phone?: string;
  upiId?: string;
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
  addressConfirmed?: boolean;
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
  unavailableDates?: import('../utils/dateUtils').UnavailableDates | null;
  availabilityStatus: 'AVAILABLE' | 'BOOKED' | 'MAINTENANCE' | 'NOT_AVAILABLE';
  airConditioning?: 'Yes' | 'No' | string;
  hasAc?: boolean;
  bikeDeliveryEnabled?: boolean;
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

const getAuthHeaders = (branchOverride?: string) => {
  const token = localStorage.getItem('token');
  const activeBranchId = localStorage.getItem('ab_active_branch_id');
  const cached = localStorage.getItem('ab_dealer_profile');
  let dealerId = branchOverride ?? activeBranchId ?? '';
  if (branchOverride === undefined && !dealerId && cached) {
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

type DashboardRequest = { branchId: string; signal: AbortSignal };

export const getDealerProfile = async (request?: DashboardRequest): Promise<{ isDealer: boolean; isPendingReview?: boolean; dealer?: DealerProfile }> => {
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
  if (!request && activeBranchId && activeBranchId.startsWith('branch-')) {
    const rawBranches = localStorage.getItem('ab_dealer_branches');
    let isValidBranch = false;
    if (rawBranches) {
      try {
        const list: DealerProfile[] = JSON.parse(rawBranches);
        isValidBranch = list.some(b => b.id === activeBranchId && (b.applicationStatus === 'APPROVED' || b.applicationStatus === 'PENDING_REVIEW'));
      } catch {}
    }
    if (!isValidBranch) {
      localStorage.removeItem('ab_active_branch_id');
    }
  }

  if (!request && cachedParsed?.id && cachedParsed.id.startsWith('branch-')) {
    const rawBranches = localStorage.getItem('ab_dealer_branches');
    let isValidBranch = false;
    if (rawBranches) {
      try {
        const list: DealerProfile[] = JSON.parse(rawBranches);
        isValidBranch = list.some(b => b.id === cachedParsed.id && (b.applicationStatus === 'APPROVED' || b.applicationStatus === 'PENDING_REVIEW'));
      } catch {}
    }
    if (!isValidBranch) {
      localStorage.removeItem('ab_dealer_profile');
      cachedParsed = null;
    }
  }

  let activeBranchFromList: DealerProfile | null = null;
  const currentActiveId = request?.branchId || localStorage.getItem('ab_active_branch_id');
  const storedBranches = localStorage.getItem('ab_dealer_branches');
  if (storedBranches && currentActiveId) {
    try {
      const list: DealerProfile[] = JSON.parse(storedBranches);
      activeBranchFromList = list.find(b => b.id === currentActiveId && (b.applicationStatus === 'APPROVED' || b.applicationStatus === 'PENDING_REVIEW')) || null;
    } catch {}
  }

  if (!activeBranchFromList && cachedParsed?.id === currentActiveId && (cachedParsed?.applicationStatus === 'APPROVED' || cachedParsed?.applicationStatus === 'PENDING_REVIEW')) {
    activeBranchFromList = cachedParsed;
  }

  try {
    const res = await axios.get(`${API_URL}/dealer/me`, {
      headers: getAuthHeaders(request?.branchId),
      signal: request?.signal,
      timeout: request ? 15_000 : undefined,
    });
    if (request?.signal.aborted) return { isDealer: false };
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
        const mergedPending = { ...cachedParsed, ...pendingDealer, applicationStatus: 'PENDING_REVIEW' as const };
        localStorage.setItem('ab_dealer_profile', JSON.stringify(mergedPending));
        if (mergedPending.shopPhoto) localStorage.setItem('ab_dealer_shop_photo', mergedPending.shopPhoto);
        if (mergedPending.id && !localStorage.getItem('ab_active_branch_id')) localStorage.setItem('ab_active_branch_id', mergedPending.id);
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
    if (request?.signal.aborted) return { isDealer: false };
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
    const profileMatches =
      (currentUserId && cachedParsed.userId === currentUserId) ||
      (currentUserEmail && cachedParsed.email?.trim().toLowerCase() === currentUserEmail);
    if (profileMatches) {
      return { isDealer: false, isPendingReview: true, dealer: cachedParsed };
    }
  }

  return { isDealer: false, isPendingReview: false };
};

export const getDealerBranches = async (request?: DashboardRequest): Promise<DealerProfile[]> => {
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
    const res = await axios.get(`${API_URL}/dealer/branches`, {
      headers: getAuthHeaders(request?.branchId),
      signal: request?.signal,
      timeout: request ? 15_000 : undefined,
    });
    if (request?.signal.aborted) return branches;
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
    if (request?.signal.aborted) return branches;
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

export const saveBusinessAddress = async (address: {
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
  const data = { ...address, addressConfirmed: true };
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
  upiId?: string;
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
      if (data.upiId) p.upiId = data.upiId;
      p.dlFrontUrl = data.dlFrontUrl;
      if (data.dlBackUrl) p.dlBackUrl = data.dlBackUrl;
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
  const { data: response } = await axios.post(`${API_URL}/dealer/vehicles`, data, { headers: getAuthHeaders(data.dealerId) });
  if (!response?.success || !response.vehicle) throw new Error('Could not save the vehicle listing.');
  const vehicle: VehicleListing = response.vehicle;
  try {
    const saved: VehicleListing[] = JSON.parse(localStorage.getItem('ab_dealer_vehicles') || '[]');
    localStorage.setItem('ab_dealer_vehicles', JSON.stringify([vehicle, ...saved.filter(item => item.id !== vehicle.id)]));
  } catch {}
  return vehicle;
};

export const DEMO_VEHICLE_IDS = new Set(['veh-1792168210730-71', 'veh-bike-101', 'veh-bike-102']);
export const DEMO_BOOKING_IDS = new Set(['bk-1792175055497', 'bk-1792230668610', 'bk-1792000000001']);

export function readRecoverableListings(branchId: string): VehicleListing[] {
  if (!branchId) return [];
  try {
    const vehicles: VehicleListing[] = JSON.parse(localStorage.getItem('ab_dealer_vehicles') || '[]');
    const backup: VehicleListing[] = JSON.parse(localStorage.getItem(`ab_saved_listings:${branchId}`) || '[]');
    const dealers = JSON.parse(sessionStorage.getItem('explore_dealers') || '[]');
    const removed: string[] = JSON.parse(localStorage.getItem(`ab_removed_listings:${branchId}`) || '[]');
    const known = new Map<string, VehicleListing>();
    const previousCatalog = Array.isArray(dealers)
      ? dealers.filter(dealer => dealer?.id === branchId && Array.isArray(dealer.cars)).flatMap(dealer => dealer.cars)
      : [];
    for (const vehicle of [...previousCatalog, ...backup, ...vehicles]) {
      if (vehicle?.dealerId !== branchId || !vehicle.id || removed.includes(vehicle.id) || DEMO_VEHICLE_IDS.has(vehicle.id)) continue;
      if (!vehicle.listingStatus || vehicle.listingStatus === 'APPROVED') known.set(vehicle.id, vehicle);
    }
    return Array.from(known.values()).slice(0, 25);
  } catch {
    return [];
  }
}

export function rememberDealerListings(branchId: string, vehicles: VehicleListing[]) {
  if (!branchId || !vehicles.length) return;
  try {
    const listings = vehicles.filter(vehicle => vehicle.dealerId === branchId && vehicle.listingStatus === 'APPROVED');
    if (listings.length) localStorage.setItem(`ab_saved_listings:${branchId}`, JSON.stringify(listings));
  } catch {}
}

export async function restoreDealerListings(branchId: string) {
  const vehicles = readRecoverableListings(branchId);
  if (!vehicles.length) throw new Error('This browser has no saved listings for the selected branch.');
  const { data } = await axios.post(`${API_URL}/dealer/vehicles/recover`, { vehicles }, {
    headers: getAuthHeaders(branchId),
    timeout: 20_000,
  });
  if (!data?.success || !Array.isArray(data.vehicles)) throw new Error('Could not restore the saved listings.');
  return data.vehicles as VehicleListing[];
}

export const getDealerVehicles = async (request?: DashboardRequest): Promise<VehicleListing[]> => {
  try {
    const { data } = await axios.get(`${API_URL}/dealer/vehicles`, {
      headers: getAuthHeaders(request?.branchId),
      signal: request?.signal,
      timeout: 15_000,
    });
    if (data?.success && Array.isArray(data.vehicles)) {
      return data.vehicles.filter((vehicle: VehicleListing) => !DEMO_VEHICLE_IDS.has(vehicle.id));
    }
    throw new Error('Invalid listings response');
  } catch (error) {
    if (request) throw error;
    try {
      const branch = localStorage.getItem('ab_active_branch_id');
      const cached: VehicleListing[] = JSON.parse(localStorage.getItem('ab_dealer_vehicles') || '[]');
      return cached.filter(vehicle => vehicle.dealerId === branch && !DEMO_VEHICLE_IDS.has(vehicle.id));
    } catch {
      return [];
    }
  }
};

export const updateDealerVehicle = async (id: string, updates: Partial<VehicleListing>, branchId?: string): Promise<VehicleListing> => {
  const { data } = await axios.put(`${API_URL}/dealer/vehicles/${encodeURIComponent(id)}`, updates, { headers: { ...getAuthHeaders(), ...(branchId && { 'x-branch-id': branchId }) } });
  if (!data?.success || !data.vehicle) throw new Error('Could not update the vehicle listing.');
  const updated: VehicleListing = data.vehicle;
  try {
    const vehicles: VehicleListing[] = JSON.parse(localStorage.getItem('ab_dealer_vehicles') || '[]');
    localStorage.setItem('ab_dealer_vehicles', JSON.stringify(vehicles.map(vehicle => vehicle.id === id ? updated : vehicle)));
  } catch {}
  return updated;
};

export const submitDealerApplication = async (branchId?: string) => {
  if (branchId) {
    const draftKey = `ab_branch_draft_${branchId}`;
    let branchProfile: DealerProfile | null = null;
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        branchProfile = JSON.parse(raw);
        if (branchProfile!.applicationStatus !== 'APPROVED') {
          branchProfile!.applicationStatus = 'PENDING_REVIEW';
        }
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
        const nextStatus = res.data.dealer.applicationStatus === 'APPROVED' ? 'APPROVED' : 'PENDING_REVIEW';
        branchProfile = { ...(branchProfile || {}), ...res.data.dealer, applicationStatus: nextStatus };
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
    return { success: true, applicationStatus: branchProfile?.applicationStatus || 'PENDING_REVIEW', dealer: branchProfile };
  }

  const cached = localStorage.getItem('ab_dealer_profile');
  const activeBranchId = localStorage.getItem('ab_active_branch_id');
  let currentDealer: any = null;
  let currentStatus: 'APPROVED' | 'PENDING_REVIEW' = 'PENDING_REVIEW';
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      currentStatus = parsed.applicationStatus === 'APPROVED' ? 'APPROVED' : 'PENDING_REVIEW';
      parsed.applicationStatus = currentStatus;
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
          list[idx].applicationStatus = list[idx].applicationStatus === 'APPROVED' ? 'APPROVED' : 'PENDING_REVIEW';
          localStorage.setItem('ab_dealer_branches', JSON.stringify(list));
        }
      }
    } catch {}
  }

  try {
    const token = localStorage.getItem('token');
    const res = await axios.post(`${API_URL}/dealer/onboarding/submit`, {}, { headers: getAuthHeaders() });
    if (res.data?.success && res.data.dealer && localStorage.getItem('token') === token) {
      const merged = { ...(currentDealer || {}), ...res.data.dealer };
      const finalStatus = merged.applicationStatus === 'APPROVED' ? 'APPROVED' : 'PENDING_REVIEW';
      merged.applicationStatus = finalStatus;
      localStorage.setItem('ab_dealer_profile', JSON.stringify(merged));
      if (merged.id) localStorage.setItem('ab_active_branch_id', merged.id);
      const userStr = localStorage.getItem('user');
      if (userStr) {
        const updatedUser = {
          ...JSON.parse(userStr),
          role: finalStatus === 'APPROVED' ? 'DEALER' : 'CUSTOMER',
          isDealer: finalStatus === 'APPROVED',
          isPendingReview: finalStatus === 'PENDING_REVIEW',
          applicationStatus: finalStatus
        };
        localStorage.setItem('user', JSON.stringify(updatedUser));
        window.dispatchEvent(new CustomEvent('ab_auth_sync', { detail: { updatedUser } }));
      }
      return { success: true, applicationStatus: finalStatus, dealer: merged };
    }
  } catch (e) {
    console.warn('Submission API error, saved in local cache', e);
  }

  try {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const updatedUser = {
        ...JSON.parse(userStr),
        role: currentStatus === 'APPROVED' ? 'DEALER' : 'CUSTOMER',
        isDealer: currentStatus === 'APPROVED',
        isPendingReview: currentStatus === 'PENDING_REVIEW',
        applicationStatus: currentStatus
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      window.dispatchEvent(new CustomEvent('ab_auth_sync', { detail: { updatedUser } }));
    }
  } catch {}

  return { success: true, applicationStatus: currentStatus, dealer: currentDealer };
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
  const { data } = await axios.delete(`${API_URL}/dealer/vehicles/${encodeURIComponent(id)}`, {
    headers: getAuthHeaders(),
    timeout: 15_000,
  });
  return data?.success === true;
};

export const computeAccurateBookingStatus = (
  startDate?: string,
  endDate?: string,
  startTime?: string,
  endTime?: string,
  currentStatus?: string
): 'ACTIVE' | 'IN PROGRESS' | 'COMPLETED' | 'CANCELLED' => {
  if (String(currentStatus || '').trim().toUpperCase() === 'CANCELLED') return 'CANCELLED';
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

    const effectiveTime = (timeStr && timeStr.trim()) ? timeStr.trim() : (isEnd ? '6:00 PM' : '9:00 AM');
    let hours = isEnd ? 18 : 9;
    let minutes = 0;
    let seconds = 0;

    const match = effectiveTime.match(/^(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?\s*(AM|PM)?$/i);
    if (match) {
      let h = parseInt(match[1], 10);
      const m = match[2] ? parseInt(match[2], 10) : 0;
      const s = match[3] ? parseInt(match[3], 10) : 0;
      const ampm = match[4]?.toUpperCase();
      if (ampm === 'PM' && h < 12) h += 12;
      if (ampm === 'AM' && h === 12) h = 0;
      hours = h;
      minutes = m;
      seconds = s;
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

export const getDealerBookings = async (status?: string, request?: DashboardRequest): Promise<DealerBooking[]> => {
  let bookings: DealerBooking[] | undefined;
  try {
    const { data } = await axios.get(`${API_URL}/dealer/bookings`, {
      params: { status },
      headers: getAuthHeaders(request?.branchId),
      signal: request?.signal,
      timeout: 15_000,
    });
    if (data?.success && Array.isArray(data.bookings)) bookings = data.bookings;
    else if (request) throw new Error('Invalid fleet bookings response');
  } catch (error) {
    if (request) throw error;
  }
  if (!bookings) {
    try {
      const branch = localStorage.getItem('ab_active_branch_id');
      const cached: DealerBooking[] = JSON.parse(localStorage.getItem('ab_dealer_bookings') || '[]');
      bookings = cached.filter(booking => booking.dealerId === branch);
    } catch {
      bookings = [];
    }
  }
  return bookings.filter(booking => !DEMO_BOOKING_IDS.has(booking.id) && !DEMO_VEHICLE_IDS.has(booking.vehicleId))
    .map(booking => ({
      ...booking,
      status: computeAccurateBookingStatus(booking.startDate, booking.endDate, booking.startTime, booking.endTime, booking.status),
    }))
    .filter(booking => !status || status === 'all' || booking.status.toLowerCase() === status.toLowerCase());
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


