import { canDeliverRental, deliveryTerms, offersDelivery } from '../utils/handover';
import { rentalBoundary, rentalDatesOverlap, unavailableForRental } from '../utils/dateUtils';
import axios from 'axios';
import type { Car } from '../components/explore/CarCard';
import { calculateHaversineDistanceKm } from './deliveryService';
import { findAreas, findInstantCuratedArea } from './areaSearch';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

const DEMO_VEHICLE_IDS = new Set(['veh-1792168210730-71', 'veh-bike-101', 'veh-bike-102']);
const DEMO_BOOKING_IDS = new Set(['bk-1792175055497', 'bk-1792230668610', 'bk-1792000000001']);

export interface Dealer {
  id: string;
  name: string;
  location: string;
  address?: string;
  locality?: string;
  city?: string;
  state?: string;
  pincode?: string;
  addressConfirmed?: boolean;
  fullAddress?: string;
  coordinates: { lat: number; lng: number };
  rating: number;
  ratingCount?: number;
  image: string;
  startingPrice: number;
  cars: Car[];
  distanceKm?: number;
  timingFrom?: string;
  timingTo?: string;
  shopTimings?: string;
  closedDates?: string[];
}

const AREA_COORDS_CACHE_KEY = 'ab_area_coords_cache';

function readCachedAreaCoords(place: string): { lat: number; lng: number } | undefined {
  const clean = String(place || '').trim().toLowerCase();
  if (!clean) return undefined;
  try {
    const raw = localStorage.getItem(AREA_COORDS_CACHE_KEY);
    if (!raw) return undefined;
    const map = JSON.parse(raw) as Record<string, { lat: number; lng: number }>;
    const hit = map?.[clean];
    if (hit && Number.isFinite(hit.lat) && Number.isFinite(hit.lng)) {
      return { lat: hit.lat, lng: hit.lng };
    }
  } catch {}
  return undefined;
}

function writeCachedAreaCoords(place: string, coords: { lat: number; lng: number }) {
  const clean = String(place || '').trim().toLowerCase();
  if (!clean || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) return;
  try {
    const raw = localStorage.getItem(AREA_COORDS_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, { lat: number; lng: number }>) : {};
    const keys = Object.keys(map);
    if (keys.length >= 40) {
      delete map[keys[0]];
    }
    map[clean] = { lat: coords.lat, lng: coords.lng };
    localStorage.setItem(AREA_COORDS_CACHE_KEY, JSON.stringify(map));
  } catch {}
}

export async function resolveFastAreaCoords(
  place: string,
  explicit?: { lat: number; lng: number },
  signal?: AbortSignal,
): Promise<{ lat: number; lng: number } | undefined> {
  if (explicit && Number.isFinite(explicit.lat) && Number.isFinite(explicit.lng)) {
    return { lat: explicit.lat, lng: explicit.lng };
  }
  const clean = String(place || '').trim();
  if (clean.length < 2) return undefined;
  const instant = findInstantCuratedArea(clean);
  if (instant) {
    return { lat: instant.lat, lng: instant.lng };
  }
  const cached = readCachedAreaCoords(clean);
  if (cached) return cached;

  const areaTimeout = new Promise<any[]>((resolve) => setTimeout(() => resolve([]), 220));
  const nearby = await Promise.race([findAreas(clean, signal).catch(() => []), areaTimeout]);
  if (signal?.aborted) return undefined;
  if (nearby[0] && Number.isFinite(nearby[0].lat) && Number.isFinite(nearby[0].lng)) {
    const resolved = { lat: nearby[0].lat, lng: nearby[0].lng };
    writeCachedAreaCoords(clean, resolved);
    return resolved;
  }
  return undefined;
}

export const searchDealers = async (
  location: string,
  startDate: string,
  endDate: string,
  filters: any = {},
  userCoords?: { lat: number; lng: number },
  signal?: AbortSignal,
  forceRefresh = false,
): Promise<Dealer[]> => {
  let coords = userCoords;
  const savedLocation = localStorage.getItem('ab_search_location');
  if (!coords && savedLocation?.trim().toLowerCase() === location.trim().toLowerCase()) {
    const lat = parseFloat(localStorage.getItem('ab_search_lat') || '');
    const lng = parseFloat(localStorage.getItem('ab_search_lng') || '');
    if (Number.isFinite(lat) && Number.isFinite(lng)) coords = { lat, lng };
  }
  if (!coords && location.trim().length >= 2) {
    coords = await resolveFastAreaCoords(location, undefined, signal);
    if (signal?.aborted) return [];
    if (coords && localStorage.getItem('ab_search_location')?.trim().toLowerCase() === location.trim().toLowerCase()) {
      localStorage.setItem('ab_search_lat', String(coords.lat));
      localStorage.setItem('ab_search_lng', String(coords.lng));
    }
  }
  if (!coords) {
    const lat = parseFloat(localStorage.getItem('userLat') || '');
    const lng = parseFloat(localStorage.getItem('userLng') || '');
    if (Number.isFinite(lat) && Number.isFinite(lng)) coords = { lat, lng };
  }

  // Purge any legacy demo vehicles and demo ratings from client storage
  try {
    const rawV = localStorage.getItem('ab_dealer_vehicles');
    if (rawV) {
      const parsed = JSON.parse(rawV);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter((v: any) => !DEMO_VEHICLE_IDS.has(v.id));
        if (cleaned.length !== parsed.length) {
          localStorage.setItem('ab_dealer_vehicles', JSON.stringify(cleaned));
        }
      }
    }
    const rawP = localStorage.getItem('ab_dealer_profile');
    if (rawP) {
      const p = JSON.parse(rawP);
      if (p && (p.rating === 4.3 || p.ratingCount === 3)) {
        p.rating = 0;
        p.ratingCount = 0;
        localStorage.setItem('ab_dealer_profile', JSON.stringify(p));
      }
    }
    const rawBranches = localStorage.getItem('ab_dealer_branches');
    if (rawBranches) {
      const branches = JSON.parse(rawBranches);
      if (Array.isArray(branches)) {
        let changed = false;
        branches.forEach((b: any) => {
          if (b && (b.rating === 4.3 || b.ratingCount === 3)) {
            b.rating = 0;
            b.ratingCount = 0;
            changed = true;
          }
        });
        if (changed) {
          localStorage.setItem('ab_dealer_branches', JSON.stringify(branches));
        }
      }
    }
  } catch {}

  try {
    const vType = filters?.vehicleType || sessionStorage.getItem('explore_vehicle_type') || localStorage.getItem('ab_search_vehicle_type') || 'cars';
    const response = await axios.get(`${API_URL}/dealers/search`, {
      params: {
        location,
        startDate,
        endDate,
        userLat: coords?.lat,
        userLng: coords?.lng,
        vehicleType: vType,
        ...filters,
        ...(forceRefresh ? { refresh: '1', _t: Date.now() } : {}),
      },
      signal,
      timeout: 5_500,
    });

    if (!Array.isArray(response.data)) throw new Error('Invalid dealer list');
    let results: Dealer[] = response.data;
    if (coords && results.length > 0) {
      results = results.map(d => ({
        ...d,
        distanceKm: d.coordinates
          ? calculateHaversineDistanceKm(coords!.lat, coords!.lng, d.coordinates.lat, d.coordinates.lng)
          : d.distanceKm
      }));
      results.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
    }

    return results;
  } catch (error) {
    if (signal?.aborted) return [];
    const fallback = getLocalDealersFallback(coords, startDate, endDate, filters.startTime, filters.endTime, filters.deliveryType);
    if (fallback.length) return fallback;
    throw error;
  }
};

function getLocalDealersFallback(
  coords?: { lat: number; lng: number },
  startDate?: string,
  endDate?: string,
  startTime?: string,
  endTime?: string,
  deliveryType?: string
): Dealer[] {
  let localResults: Dealer[] = [];
  try {
    const vType = sessionStorage.getItem('explore_vehicle_type') || localStorage.getItem('ab_search_vehicle_type') || 'cars';
    const cachedProfile = localStorage.getItem('ab_dealer_profile');
    const cachedBranches = localStorage.getItem('ab_dealer_branches');
    const cachedVehicles = localStorage.getItem('ab_dealer_vehicles');
    
    const candidateProfiles: any[] = [];
    if (cachedBranches) {
      try {
        const bl = JSON.parse(cachedBranches);
        if (Array.isArray(bl)) {
          bl.forEach(b => {
            if (b && b.applicationStatus === 'APPROVED') candidateProfiles.push(b);
          });
        }
      } catch {}
    }
    if (cachedProfile) {
      try {
        const cp = JSON.parse(cachedProfile);
        if (cp && cp.applicationStatus === 'APPROVED' && !candidateProfiles.some(p => p.id === cp.id)) {
          candidateProfiles.unshift(cp);
        }
      } catch {}
    }

    if (candidateProfiles.length === 0 && cachedVehicles) {
      try {
        const parsedV = JSON.parse(cachedVehicles);
        if (Array.isArray(parsedV) && parsedV.length > 0 && parsedV.some((v: any) => v.listingStatus === 'APPROVED')) {
          const cpRaw = cachedProfile ? JSON.parse(cachedProfile) : null;
          if (!cpRaw || cpRaw.applicationStatus === 'APPROVED') {
            candidateProfiles.push({
              id: parsedV[0].dealerId || 'dealer-main',
              businessName: parsedV[0].dealerName || 'After Brakes Partner',
              applicationStatus: 'APPROVED'
            });
          }
        }
      } catch {}
    }

    if (candidateProfiles.length > 0 && cachedVehicles) {
      const allVehicles: any[] = JSON.parse(cachedVehicles).filter((v: any) => !DEMO_VEHICLE_IDS.has(v.id));

      // Check client active bookings
      const clientBookings: any[] = [];
      try {
        const b1 = localStorage.getItem('ab_bookings');
        if (b1) clientBookings.push(...JSON.parse(b1).filter((b: any) => !DEMO_VEHICLE_IDS.has(b.vehicleId) && !DEMO_BOOKING_IDS.has(b.id)));
        const b2 = localStorage.getItem('ab_dealer_bookings');
        if (b2) clientBookings.push(...JSON.parse(b2).filter((b: any) => !DEMO_VEHICLE_IDS.has(b.vehicleId) && !DEMO_BOOKING_IDS.has(b.id)));
      } catch {}

      for (const profile of candidateProfiles) {
        // If dealer has closedDates intersecting with search range, don't show dealer
        if (startDate && endDate && Array.isArray(profile.closedDates) && profile.closedDates.length > 0) {
          const sStart = startDate.slice(0, 10);
          const sEnd = endDate.slice(0, 10);
          const isClosed = profile.closedDates.some((cd: string) => cd >= sStart && cd <= sEnd);
          if (isClosed) continue;
        }

        let branchVehicles = allVehicles.filter(v => v.dealerId === profile.id);
        if (branchVehicles.length === 0 && candidateProfiles.length === 1) {
          branchVehicles = allVehicles;
        }

        const handoverDistance = coords && Number.isFinite(profile.latitude) && Number.isFinite(profile.longitude)
          ? calculateHaversineDistanceKm(coords.lat, coords.lng, profile.latitude, profile.longitude, true) : undefined;
        const approvedCars = branchVehicles
          .filter(v => deliveryType !== 'delivery' || (offersDelivery(v)
            && (handoverDistance === undefined || handoverDistance <= deliveryTerms(v.vehicleType).radiusKm)
            && (!startDate || !endDate || !startTime || !endTime || canDeliverRental(v, { startDate, endDate, startTime, endTime }, false))))
          .filter(v => (v.listingStatus === 'APPROVED' || !v.listingStatus) && v.availabilityStatus !== 'UNLISTED'
            && !unavailableForRental(v, { startDate: startDate || '', endDate: endDate || '' }))
          .filter(v => {
            const itemType = v.vehicleType || 'car';
            if (vType === 'bikes') return itemType === 'bike';
            if (vType === 'cars') return itemType === 'car';
            return true;
          })
          .map(v => {
            const bookedDates = clientBookings
              .filter(b => !['CANCELLED', 'COMPLETED'].includes(String(b.status).toUpperCase())
                && (b.vehicleId || b.car?.id) === v.id && b.startDate && b.endDate
                && rentalBoundary(b.endDate, b.endTime, true) > Date.now())
              .map(({ startDate, endDate, startTime, endTime }) => ({ startDate, endDate, startTime, endTime }));
            const isBooked = Boolean(startDate && endDate && bookedDates.some(booking => rentalDatesOverlap({ startDate, endDate, startTime, endTime }, booking)));
            return {
            id: v.id,
            vehicleType: v.vehicleType || 'car',
            cc: v.cc,
            manufacturer: v.manufacturer,
            model: v.model,
            variant: v.variant || '',
            fuelType: v.fuelType,
            transmission: v.transmission,
            year: v.year,
            seats: v.seats,
            airConditioning: v.airConditioning || (v.hasAc !== false ? 'Yes' : 'No'),
            hasAc: v.hasAc !== undefined ? Boolean(v.hasAc) : v.airConditioning !== 'No',
            pricePerDay: v.pricePerDay,
            discountedPrice: v.discountedPrice,
            rcNumber: v.rcNumber || '',
            plateNumber: v.rcNumber || v.plateNumber || '',
            unavailableDates: v.unavailableDates,
            availabilityStatus: v.availabilityStatus || 'AVAILABLE',
            bikeDeliveryEnabled: v.bikeDeliveryEnabled,
            deliveryOption: v.deliveryOption || 'delivery_and_pickup',
            isSanitized: v.isSanitized ?? true,
            sanitizationPolicy: v.sanitizationPolicy || 'Cleaned & Safety Checked',
            dealerName: profile.businessName || 'After Brakes Partner',
            dealerId: profile.id,
            dealerCoordinates:
              profile.latitude && profile.longitude
                ? { lat: Number(profile.latitude), lng: Number(profile.longitude) }
                : undefined,
            dealerAddress: profile.fullAddress || (profile.locality && profile.city ? `${profile.locality}, ${profile.city}` : profile.city || profile.locality || ''),
            dealerTimingFrom: profile.timingFrom || '9:00 AM',
            dealerTimingTo: profile.timingTo || '9:00 PM',
            dealerShopTimings: (profile.timingFrom && profile.timingTo) ? `${profile.timingFrom} - ${profile.timingTo}` : '9:00 AM - 9:00 PM',
            isBooked,
            bookedDates,
            dealerClosedDates: profile.closedDates || [],
            dealerPhone: profile.phone || profile.identityData?.phone || '',
            dealerEmail: profile.email || profile.officialEmail || '',
            photos: v.photos && v.photos.length > 0 ? v.photos : [
              'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&q=80&w=800'
            ]
          }; });

        if (approvedCars.length > 0) {
          const hasDealerCoords = Number.isFinite(Number(profile.latitude)) && Number.isFinite(Number(profile.longitude)) && Number(profile.latitude) !== 0;
          const dealerLat = hasDealerCoords ? Number(profile.latitude) : 0;
          const dealerLng = hasDealerCoords ? Number(profile.longitude) : 0;
          const distanceKm = coords && hasDealerCoords ? calculateHaversineDistanceKm(coords.lat, coords.lng, dealerLat, dealerLng) : undefined;

          localResults.push({
            id: profile.id || 'dealer-local',
            name: profile.businessName || 'After Brakes Partner',
            locality: profile.locality, city: profile.city, state: profile.state, pincode: profile.pincode, addressConfirmed: profile.addressConfirmed,
            location: profile.locality && profile.city ? `${profile.locality}, ${profile.city}` : (profile.city || profile.fullAddress || ''),
            address: profile.fullAddress || (profile.locality ? `${profile.locality}, ${profile.city}` : profile.city),
            fullAddress: profile.fullAddress || (profile.locality ? `${profile.locality}, ${profile.city}` : profile.city),
            coordinates: { lat: dealerLat, lng: dealerLng },
            rating: (profile.rating === 4.3 || typeof profile.rating !== 'number') ? 0 : profile.rating,
            ratingCount: (profile.rating === 4.3 || typeof profile.ratingCount !== 'number') ? 0 : profile.ratingCount,
            image: profile.shopPhoto || approvedCars[0]?.photos?.[0] || 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&q=80&w=800',
            startingPrice: Math.min(...approvedCars.map(c => (c.discountedPrice && c.discountedPrice > 0 && c.discountedPrice < c.pricePerDay) ? c.discountedPrice : c.pricePerDay)),
            cars: approvedCars,
            distanceKm,
            timingFrom: profile.timingFrom || '9:00 AM',
            timingTo: profile.timingTo || '9:00 PM',
            shopTimings: (profile.timingFrom && profile.timingTo) ? `${profile.timingFrom} - ${profile.timingTo}` : '9:00 AM - 9:00 PM',
            closedDates: profile.closedDates || []
          });
        }
      }
    }
  } catch {}

  return localResults;
}

export interface AvailableFilterOptions {
  manufacturers: string[];
  models: Record<string, string[]>;
  transmissions: string[];
  fuelTypes: string[];
  minPrice: number;
  maxPrice: number;
  totalVehicles: number;
}

const DEFAULT_CAR_MANUFACTURERS = ['Hyundai', 'Maruti Suzuki', 'Tata', 'Mahindra', 'Kia', 'Toyota', 'Honda', 'Volkswagen'];
const DEFAULT_BIKE_MANUFACTURERS = ['Honda', 'Royal Enfield', 'Yamaha', 'TVS', 'Hero', 'Suzuki', 'Bajaj', 'KTM'];

const DEFAULT_CAR_MODELS: Record<string, string[]> = {
  'Hyundai': ['Creta', 'Venue', 'i20', 'Verna'],
  'Maruti Suzuki': ['Swift', 'Baleno', 'Brezza', 'Ertiga', 'Dzire'],
  'Tata': ['Nexon', 'Punch', 'Harrier', 'Altroz'],
  'Mahindra': ['Thar', 'Scorpio-N', 'XUV700', 'XUV300'],
  'Kia': ['Seltos', 'Sonet', 'Carens'],
  'Toyota': ['Innova Crysta', 'Fortuner', 'Urban Cruiser Hyryder', 'Glanza'],
  'Honda': ['City', 'Amaze', 'Elevate'],
  'Volkswagen': ['Taigun', 'Virtus', 'Polo']
};

const DEFAULT_BIKE_MODELS: Record<string, string[]> = {
  'Honda': ['Activa 6G', 'Shine', 'CB350', 'Hornet 2.0', 'Dio'],
  'Royal Enfield': ['Classic 350', 'Hunter 350', 'Meteor 350', 'Bullet 350', 'Himalayan 450'],
  'Yamaha': ['R15 V4', 'MT-15', 'FZ-S', 'Aerox 155', 'RayZR 125'],
  'TVS': ['Jupiter 125', 'Apache RTR 160', 'Apache RTR 200', 'Ntorq 125', 'Raider 125'],
  'Hero': ['Splendor Plus', 'HF Deluxe', 'Xtreme 160R', 'Xpulse 200 4V'],
  'Suzuki': ['Access 125', 'Gixxer SF', 'Burgman Street', 'Avenis 125'],
  'Bajaj': ['Pulsar NS200', 'Pulsar 150', 'Dominar 400', 'Avenger 220 Cruise'],
  'KTM': ['Duke 200', 'Duke 250', 'Duke 390', 'RC 200']
};

/**
 * Synchronously returns filter options with zero latency from memory, local storage, and dealer catalogs
 */
export const getInstantFilterOptions = (
  vehicleType: 'cars' | 'bikes' = 'cars'
): AvailableFilterOptions => {
  const isBike = vehicleType === 'bikes';
  const defaultBrands = isBike ? DEFAULT_BIKE_MANUFACTURERS : DEFAULT_CAR_MANUFACTURERS;
  const defaultModels = isBike ? DEFAULT_BIKE_MODELS : DEFAULT_CAR_MODELS;

  const manufacturersSet = new Set<string>(defaultBrands);
  const modelsMap: Record<string, Set<string>> = {};

  for (const [m, mList] of Object.entries(defaultModels)) {
    modelsMap[m] = new Set<string>(mList);
  }

  const transmissionsSet = new Set<string>(isBike ? ['Manual', 'Automatic'] : ['Automatic', 'Manual']);
  const fuelTypesSet = new Set<string>(isBike ? ['Petrol', 'Electric'] : ['Petrol', 'Diesel', 'Electric', 'CNG']);
  let minPrice = isBike ? 300 : 1000;
  let maxPrice = isBike ? 5000 : 20000;
  let totalVehicles = defaultBrands.length;

  // Check cached server options from previous runs
  try {
    const cachedOptRaw = localStorage.getItem(`ab_filter_options_${vehicleType}`);
    if (cachedOptRaw) {
      const data = JSON.parse(cachedOptRaw);
      if (Array.isArray(data.manufacturers)) {
        data.manufacturers.forEach((m: string) => manufacturersSet.add(m));
      }
      if (data.models) {
        for (const [m, mList] of Object.entries(data.models as Record<string, string[]>)) {
          if (!modelsMap[m]) modelsMap[m] = new Set<string>();
          (mList || []).forEach((mod: string) => modelsMap[m].add(mod));
        }
      }
      if (typeof data.minPrice === 'number' && data.minPrice > 0) minPrice = data.minPrice;
      if (typeof data.maxPrice === 'number' && data.maxPrice > 0) maxPrice = data.maxPrice;
    }
  } catch {}

  // Check local dealer vehicles from onboarding / dealer dashboard
  try {
    const cachedVehiclesRaw = localStorage.getItem('ab_dealer_vehicles');
    if (cachedVehiclesRaw) {
      const vehicles = JSON.parse(cachedVehiclesRaw);
      if (Array.isArray(vehicles)) {
        vehicles.forEach((v: any) => {
          const itemIsBike = v.vehicleType === 'bike';
          if (isBike && !itemIsBike) return;
          if (!isBike && itemIsBike) return;
          if (unavailableForRental(v)) return;
          if (String(v.availabilityStatus || '').toUpperCase() === 'UNLISTED') return;

          const m = (v.manufacturer || '').trim();
          const mod = (v.model || '').trim();
          if (m) {
            manufacturersSet.add(m);
            if (!modelsMap[m]) modelsMap[m] = new Set<string>();
            if (mod) modelsMap[m].add(mod);
          }
          if (v.transmission) transmissionsSet.add(v.transmission.trim());
          if (v.fuelType) fuelTypesSet.add(v.fuelType.trim());
          if (typeof v.pricePerDay === 'number' && v.pricePerDay > 0) {
            if (v.pricePerDay < minPrice) minPrice = v.pricePerDay;
            if (v.pricePerDay > maxPrice) maxPrice = v.pricePerDay;
          }
          totalVehicles++;
        });
      }
    }
  } catch {}

  const manufacturers = Array.from(manufacturersSet).sort();
  const models: Record<string, string[]> = {};
  for (const [m, mSet] of Object.entries(modelsMap)) {
    models[m] = Array.from(mSet).sort();
  }

  return {
    manufacturers,
    models,
    transmissions: Array.from(transmissionsSet),
    fuelTypes: Array.from(fuelTypesSet),
    minPrice,
    maxPrice,
    totalVehicles
  };
};

/**
 * Fetch available filter choices directly from listed dealer vehicles with zero-latency instant fallback
 */
export const fetchAvailableFilterOptions = async (
  vehicleType: 'cars' | 'bikes' = 'cars'
): Promise<AvailableFilterOptions> => {
  const instant = getInstantFilterOptions(vehicleType);
  const manufacturersSet = new Set<string>(instant.manufacturers);
  const modelsMap: Record<string, Set<string>> = {};
  for (const [m, mList] of Object.entries(instant.models)) {
    modelsMap[m] = new Set<string>(mList);
  }
  const transmissionsSet = new Set<string>(instant.transmissions);
  const fuelTypesSet = new Set<string>(instant.fuelTypes);
  let minPrice = instant.minPrice;
  let maxPrice = instant.maxPrice;
  let totalVehicles = instant.totalVehicles;

  // Fetch from server endpoint in parallel
  try {
    const res = await axios.get(`${API_URL}/dealers/filter-options`, {
      params: { vehicleType },
      timeout: 2000
    });
    if (res.data?.success) {
      const data = res.data;
      (data.manufacturers || []).forEach((m: string) => manufacturersSet.add(m));
      if (data.models) {
        for (const [m, mList] of Object.entries(data.models as Record<string, string[]>)) {
          if (!modelsMap[m]) modelsMap[m] = new Set<string>();
          (mList || []).forEach((mod: string) => modelsMap[m].add(mod));
        }
      }
      (data.transmissions || []).forEach((t: string) => transmissionsSet.add(t));
      (data.fuelTypes || []).forEach((f: string) => fuelTypesSet.add(f));
      if (typeof data.minPrice === 'number' && data.minPrice < minPrice) minPrice = data.minPrice;
      if (typeof data.maxPrice === 'number' && data.maxPrice > maxPrice) maxPrice = data.maxPrice;
      totalVehicles += (data.totalVehicles || 0);
    }
  } catch (err) {
    // Graceful fallback to instant options
  }

  const manufacturers = Array.from(manufacturersSet).sort();
  const models: Record<string, string[]> = {};
  for (const [m, mSet] of Object.entries(modelsMap)) {
    models[m] = Array.from(mSet).sort();
  }

  const result: AvailableFilterOptions = {
    manufacturers,
    models,
    transmissions: Array.from(transmissionsSet),
    fuelTypes: Array.from(fuelTypesSet),
    minPrice,
    maxPrice,
    totalVehicles
  };

  try {
    localStorage.setItem(`ab_filter_options_${vehicleType}`, JSON.stringify(result));
  } catch {}

  return result;
};

export const fetchPublicDealerById = async (dealerId: string): Promise<Dealer | null> => {
  const cleanId = String(dealerId || '').trim();
  if (!cleanId) return null;
  try {
    const res = await axios.get(`${API_URL}/dealers/public/${encodeURIComponent(cleanId)}`, {
      timeout: 6500,
    });
    if (res.data?.success && res.data.dealer) {
      return res.data.dealer as Dealer;
    }
  } catch {
    // Fallback to querying approved dealers list
  }
  try {
    const all = await searchDealers('', '', '', { vehicleType: 'all' });
    const match = all.find(d => d.id === cleanId);
    if (match) return match;
  } catch {}
  return null;
};

