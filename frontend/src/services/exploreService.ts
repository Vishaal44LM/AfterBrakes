import { formatDateDDMMYYYY } from '../utils/dateUtils';
import axios from 'axios';
import type { Car } from '../components/explore/CarCard';
import { calculateHaversineDistanceKm } from './deliveryService';
import { preloadDealerImages } from '../utils/imagePreload';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

const DEMO_VEHICLE_IDS = new Set(['veh-1792168210730-71', 'veh-bike-101', 'veh-bike-102']);
const DEMO_BOOKING_IDS = new Set(['bk-1792175055497', 'bk-1792230668610', 'bk-1792000000001']);

export interface Dealer {
  id: string;
  name: string;
  location: string;
  address?: string;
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

export const searchDealers = async (
  location: string, 
  startDate: string, 
  endDate: string,
  filters: any = {},
  userCoords?: { lat: number; lng: number }
): Promise<Dealer[]> => {
  // Determine reference user coordinates accurately
  let coords = userCoords;
  // 1. If coordinates were saved from location search, use them
  if (!coords) {
    const sLat = parseFloat(localStorage.getItem('ab_search_lat') || '');
    const sLng = parseFloat(localStorage.getItem('ab_search_lng') || '');
    if (!isNaN(sLat) && !isNaN(sLng) && sLat !== 0 && sLng !== 0) {
      coords = { lat: sLat, lng: sLng };
    }
  }
  // 2. Otherwise fall back to user's real live device GPS coordinates
  if (!coords) {
    const uLat = parseFloat(localStorage.getItem('userLat') || '');
    const uLng = parseFloat(localStorage.getItem('userLng') || '');
    if (!isNaN(uLat) && !isNaN(uLng) && uLat !== 0 && uLng !== 0) {
      coords = { lat: uLat, lng: uLng };
    }
  }
  // 3. Geocode fallback for area name if coordinates were not stored
  if (!coords && location && (location.toLowerCase().includes('nandhivaram') || location.toLowerCase().includes('guduvancheri'))) {
    coords = { lat: 12.837529, lng: 80.0680905 };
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

  // Two-way sync: Push any local dealer listings to backend store in background
  try {
    const cachedProfile = localStorage.getItem('ab_dealer_profile');
    const cachedVehicles = localStorage.getItem('ab_dealer_vehicles');
    if (cachedProfile) {
      const profile = JSON.parse(cachedProfile);
      if (profile && (profile.rating === 4.3 || profile.ratingCount === 3)) {
        profile.rating = 0;
        profile.ratingCount = 0;
      }
      let vehicles = cachedVehicles ? JSON.parse(cachedVehicles) : undefined;
      if (Array.isArray(vehicles)) {
        vehicles = vehicles.filter((v: any) => !DEMO_VEHICLE_IDS.has(v.id));
      }
      if (profile && (profile.applicationStatus === 'APPROVED' || profile.businessName || profile.id)) {
        const token = localStorage.getItem('token');
        axios.post(`${API_URL}/dealer/sync`, { profile, vehicles }, {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(profile?.id ? { 'x-dealer-id': profile.id } : {})
          }
        }).catch(() => {});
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
        ...filters 
      }
    });

    let results: Dealer[] = Array.isArray(response.data) ? response.data : [];

    // Fallback: If search endpoint returned empty, check public approved dealers
    if (results.length === 0) {
      try {
        const approvedRes = await axios.get(`${API_URL}/dealer/public/approved-dealers`, {
          params: { startDate, endDate, vehicleType: vType }
        });
        if (approvedRes.data?.success && Array.isArray(approvedRes.data.dealers) && approvedRes.data.dealers.length > 0) {
          results = approvedRes.data.dealers;
        }
      } catch {}
    }

    // Fallback: If still empty, check local dealer storage
    if (results.length === 0) {
      const localDealers = getLocalDealersFallback(coords, startDate, endDate);
      if (localDealers.length > 0) {
        results = localDealers;
      }
    }

    // Comprehensive client-side date collision check:
    // If startDate and endDate are chosen, cars with overlapping bookings must NOT be shown!
    if (startDate && endDate) {
      const sStart = startDate.slice(0, 10);
      const sEnd = endDate.slice(0, 10);

      // Load client-side active bookings
      const clientBookings: any[] = [];
      try {
        const b1 = localStorage.getItem('ab_bookings');
        if (b1) clientBookings.push(...JSON.parse(b1));
        const b2 = localStorage.getItem('ab_dealer_bookings');
        if (b2) clientBookings.push(...JSON.parse(b2));
      } catch {}

      results = results
        .map(dealer => {
          const availableCars = dealer.cars.map(car => {
            if (String(car.availabilityStatus || '').toUpperCase() === 'MAINTENANCE') return null;

            const conflictBooking = clientBookings.find(b => {
              if (b.status === 'CANCELLED' || b.status === 'cancelled') return false;
              const matchesCar = b.vehicleId === car.id || b.car?.id === car.id || dealer.cars.length === 1;
              if (!matchesCar) return false;
              const bStart = (b.startDate || '').slice(0, 10);
              const bEnd = (b.endDate || '').slice(0, 10);
              if (!bStart || !bEnd) return false;
              return (sStart <= bEnd && sEnd >= bStart);
            });

            if (conflictBooking) {
              const formattedAvail = `${formatDateDDMMYYYY(conflictBooking.endDate)}${conflictBooking.endTime ? ` (${conflictBooking.endTime})` : ''}`;
              return {
                ...car,
                isBooked: true,
                availableFromDate: conflictBooking.endDate,
                availableFromTime: conflictBooking.endTime || '9:00 PM',
                availableFromText: formattedAvail
              };
            }

            return car;
          }).filter(Boolean) as Car[];

          return {
            ...dealer,
            cars: availableCars,
            startingPrice: availableCars.length > 0 ? Math.min(...availableCars.map(c => (c.discountedPrice && c.discountedPrice > 0 && c.discountedPrice < c.pricePerDay) ? c.discountedPrice : c.pricePerDay)) : dealer.startingPrice
          };
        })
        .filter(dealer => dealer.cars.length > 0);

      // Filter out dealers who are closed / on leave on any of the selected search dates
      results = results.filter(dealer => {
        if (Array.isArray(dealer.closedDates) && dealer.closedDates.length > 0) {
          const isClosed = dealer.closedDates.some((cd: string) => cd >= sStart && cd <= sEnd);
          if (isClosed) return false;
        }
        return true;
      });
    } else {
      // Even if dates are not chosen, exclude cars under maintenance
      results = results
        .map(dealer => {
          const availableCars = dealer.cars.filter(car => String(car.availabilityStatus || '').toUpperCase() !== 'MAINTENANCE');
          return {
            ...dealer,
            cars: availableCars,
            startingPrice: availableCars.length > 0 ? Math.min(...availableCars.map(c => (c.discountedPrice && c.discountedPrice > 0 && c.discountedPrice < c.pricePerDay) ? c.discountedPrice : c.pricePerDay)) : dealer.startingPrice
          };
        })
        .filter(dealer => dealer.cars.length > 0);
    }

    if (coords && results.length > 0) {
      results = results.map(d => ({
        ...d,
        distanceKm: d.coordinates
          ? calculateHaversineDistanceKm(coords!.lat, coords!.lng, d.coordinates.lat, d.coordinates.lng)
          : d.distanceKm
      }));
      results.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
    }

    preloadDealerImages(results);
    return results;
  } catch (error) {
    const fallback = getLocalDealersFallback(coords, startDate, endDate);
    preloadDealerImages(fallback);
    return fallback;
  }
};

function getLocalDealersFallback(
  coords?: { lat: number; lng: number },
  startDate?: string,
  endDate?: string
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
            if (b && (b.applicationStatus === 'APPROVED' || b.businessName || b.id)) candidateProfiles.push(b);
          });
        }
      } catch {}
    }
    if (cachedProfile) {
      try {
        const cp = JSON.parse(cachedProfile);
        if (cp && (cp.applicationStatus === 'APPROVED' || cp.businessName || cp.id) && !candidateProfiles.some(p => p.id === cp.id)) {
          candidateProfiles.unshift(cp);
        }
      } catch {}
    }

    if (candidateProfiles.length === 0 && cachedVehicles) {
      try {
        const parsedV = JSON.parse(cachedVehicles);
        if (Array.isArray(parsedV) && parsedV.length > 0) {
          candidateProfiles.push({
            id: parsedV[0].dealerId || 'dealer-main',
            businessName: parsedV[0].dealerName || 'After Brakes Partner',
            applicationStatus: 'APPROVED'
          });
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

        const approvedCars = branchVehicles
          .filter(v => (v.listingStatus === 'APPROVED' || !v.listingStatus) && String(v.availabilityStatus || '').toUpperCase() !== 'MAINTENANCE' && String(v.availabilityStatus || '').toUpperCase() !== 'UNLISTED')
          .filter(v => {
            const itemType = v.vehicleType || 'car';
            if (vType === 'bikes') return itemType === 'bike';
            if (vType === 'cars') return itemType === 'car';
            return true;
          })
          .map(v => {
            let isBooked = false;
            let conflictBooking: any = undefined;
            if (startDate && endDate) {
              const sStart = startDate.slice(0, 10);
              const sEnd = endDate.slice(0, 10);
              conflictBooking = clientBookings.find(b => {
                if (b.status === 'CANCELLED' || b.status === 'cancelled') return false;
                const matchesCar = b.vehicleId === v.id || branchVehicles.length === 1;
                if (!matchesCar) return false;
                const bStart = (b.startDate || '').slice(0, 10);
                const bEnd = (b.endDate || '').slice(0, 10);
                if (!bStart || !bEnd) return false;
                return (sStart <= bEnd && sEnd >= bStart);
              });
              isBooked = Boolean(conflictBooking);
            }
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
            availabilityStatus: v.availabilityStatus || 'AVAILABLE',
            deliveryOption: v.deliveryOption || 'delivery_and_pickup',
            isSanitized: v.isSanitized ?? true,
            sanitizationPolicy: v.sanitizationPolicy || 'Cleaned & Safety Checked',
            dealerName: profile.businessName || 'After Brakes Partner',
            dealerId: profile.id,
            dealerCoordinates: { lat: profile.latitude || 12.8534106, lng: profile.longitude || 80.0680474 },
            dealerAddress: profile.fullAddress || (profile.locality ? `${profile.locality}, ${profile.city}` : profile.city) || 'Nandhivaram, Guduvancheri, Chennai, Tamil Nadu 603202',
            dealerTimingFrom: profile.timingFrom || '9:00 AM',
            dealerTimingTo: profile.timingTo || '9:00 PM',
            dealerShopTimings: (profile.timingFrom && profile.timingTo) ? `${profile.timingFrom} - ${profile.timingTo}` : '9:00 AM - 9:00 PM',
            isBooked,
            availableFromDate: conflictBooking ? conflictBooking.endDate : undefined,
            availableFromTime: conflictBooking ? (conflictBooking.endTime || '9:00 PM') : undefined,
            availableFromText: conflictBooking ? `${formatDateDDMMYYYY(conflictBooking.endDate)}${conflictBooking.endTime ? ` (${conflictBooking.endTime})` : ''}` : undefined,
            dealerClosedDates: profile.closedDates || [],
            dealerPhone: profile.phone || profile.identityData?.phone || '',
            dealerEmail: profile.email || profile.officialEmail || '',
            photos: v.photos && v.photos.length > 0 ? v.photos : [
              'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&q=80&w=800'
            ]
          }; });

        if (approvedCars.length > 0) {
          const dealerLat = profile.latitude || 12.8534106;
          const dealerLng = profile.longitude || 80.0680474;
          const distanceKm = coords ? calculateHaversineDistanceKm(coords.lat, coords.lng, dealerLat, dealerLng) : undefined;

          localResults.push({
            id: profile.id || 'dealer-local',
            name: profile.businessName || 'After Brakes Partner',
            location: profile.locality ? `${profile.locality}, ${profile.city}` : (profile.city || profile.fullAddress || 'Chennai'),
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

  preloadDealerImages(localResults);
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
          if (String(v.availabilityStatus || '').toUpperCase() === 'MAINTENANCE') return;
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

