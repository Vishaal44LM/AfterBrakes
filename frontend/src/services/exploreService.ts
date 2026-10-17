import axios from 'axios';
import type { Car } from '../components/explore/CarCard';
import { calculateHaversineDistanceKm } from './deliveryService';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

export interface Dealer {
  id: string;
  name: string;
  location: string;
  coordinates: { lat: number; lng: number };
  rating: number;
  ratingCount?: number;
  image: string;
  startingPrice: number;
  cars: Car[];
  distanceKm?: number;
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

  // Two-way sync: Push any local dealer listings to backend store in background
  try {
    const cachedProfile = localStorage.getItem('ab_dealer_profile');
    const cachedVehicles = localStorage.getItem('ab_dealer_vehicles');
    if (cachedProfile || cachedVehicles) {
      const profile = cachedProfile ? JSON.parse(cachedProfile) : undefined;
      const vehicles = cachedVehicles ? JSON.parse(cachedVehicles) : undefined;
      const token = localStorage.getItem('token');
      axios.post(`${API_URL}/dealer/sync`, { profile, vehicles }, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(profile?.id ? { 'x-dealer-id': profile.id } : {})
        }
      }).catch(() => {});
    }
  } catch {}

  try {
    const response = await axios.get(`${API_URL}/dealers/search`, {
      params: { 
        location, 
        startDate, 
        endDate, 
        userLat: coords?.lat,
        userLng: coords?.lng,
        ...filters 
      }
    });

    let results: Dealer[] = Array.isArray(response.data) ? response.data : [];

    // Fallback: If search endpoint returned empty, check public approved dealers
    if (results.length === 0) {
      try {
        const approvedRes = await axios.get(`${API_URL}/dealer/public/approved-dealers`, {
          params: { startDate, endDate }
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
          const availableCars = dealer.cars.filter(car => {
            if (car.isBooked) return false;
            if (String(car.availabilityStatus || '').toUpperCase() === 'MAINTENANCE') return false;

            const isConflicted = clientBookings.some(b => {
              if (b.status === 'CANCELLED' || b.status === 'cancelled') return false;
              const matchesCar = b.vehicleId === car.id || b.car?.id === car.id || dealer.cars.length === 1;
              if (!matchesCar) return false;
              const bStart = (b.startDate || '').slice(0, 10);
              const bEnd = (b.endDate || '').slice(0, 10);
              if (!bStart || !bEnd) return false;
              return (sStart <= bEnd && sEnd >= bStart);
            });

            return !isConflicted;
          });

          return {
            ...dealer,
            cars: availableCars,
            startingPrice: availableCars.length > 0 ? Math.min(...availableCars.map(c => c.pricePerDay)) : dealer.startingPrice
          };
        })
        .filter(dealer => dealer.cars.length > 0);
    } else {
      // Even if dates are not chosen, exclude cars under maintenance
      results = results
        .map(dealer => {
          const availableCars = dealer.cars.filter(car => String(car.availabilityStatus || '').toUpperCase() !== 'MAINTENANCE');
          return {
            ...dealer,
            cars: availableCars,
            startingPrice: availableCars.length > 0 ? Math.min(...availableCars.map(c => c.pricePerDay)) : dealer.startingPrice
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

    return results;
  } catch (error) {
    return getLocalDealersFallback(coords, startDate, endDate);
  }
};

function getLocalDealersFallback(
  coords?: { lat: number; lng: number },
  startDate?: string,
  endDate?: string
): Dealer[] {
  let localResults: Dealer[] = [];
  try {
    const cachedProfile = localStorage.getItem('ab_dealer_profile');
    const cachedVehicles = localStorage.getItem('ab_dealer_vehicles');
    if (cachedProfile && cachedVehicles) {
      const profile = JSON.parse(cachedProfile);
      const vehicles: any[] = JSON.parse(cachedVehicles);

      // Check client active bookings
      const clientBookings: any[] = [];
      try {
        const b1 = localStorage.getItem('ab_bookings');
        if (b1) clientBookings.push(...JSON.parse(b1));
        const b2 = localStorage.getItem('ab_dealer_bookings');
        if (b2) clientBookings.push(...JSON.parse(b2));
      } catch {}

      const approvedCars = vehicles
        .filter(v => (v.listingStatus === 'APPROVED' || !v.listingStatus) && String(v.availabilityStatus || '').toUpperCase() !== 'MAINTENANCE' && String(v.availabilityStatus || '').toUpperCase() !== 'UNLISTED')
        .filter(v => {
          if (!startDate || !endDate) return true;
          const sStart = startDate.slice(0, 10);
          const sEnd = endDate.slice(0, 10);
          const isConflicted = clientBookings.some(b => {
            if (b.status === 'CANCELLED' || b.status === 'cancelled') return false;
            const matchesCar = b.vehicleId === v.id || vehicles.length === 1;
            if (!matchesCar) return false;
            const bStart = (b.startDate || '').slice(0, 10);
            const bEnd = (b.endDate || '').slice(0, 10);
            if (!bStart || !bEnd) return false;
            return (sStart <= bEnd && sEnd >= bStart);
          });
          return !isConflicted;
        })
        .map(v => ({
          id: v.id,
          manufacturer: v.manufacturer,
          model: v.model,
          variant: v.variant || '',
          fuelType: v.fuelType,
          transmission: v.transmission,
          year: v.year,
          seats: v.seats,
          pricePerDay: v.pricePerDay,
          rcNumber: v.rcNumber || '',
          plateNumber: v.rcNumber || v.plateNumber || '',
          availabilityStatus: v.availabilityStatus || 'AVAILABLE',
          isSanitized: v.isSanitized ?? true,
          sanitizationPolicy: v.sanitizationPolicy || 'Fully sanitised before every trip',
          dealerName: profile.businessName || 'After Brakes Partner',
          dealerId: profile.id,
          dealerCoordinates: { lat: profile.latitude || 12.8534106, lng: profile.longitude || 80.0680474 },
          dealerAddress: profile.fullAddress || (profile.locality ? `${profile.locality}, ${profile.city}` : profile.city) || 'Nandhivaram, Guduvancheri, Chennai, Tamil Nadu 603202',
          photos: v.photos && v.photos.length > 0 ? v.photos : [
            'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&q=80&w=800'
          ]
        }));

      if (approvedCars.length > 0) {
        const dealerLat = profile.latitude || 12.8534106;
        const dealerLng = profile.longitude || 80.0680474;
        const distanceKm = coords ? calculateHaversineDistanceKm(coords.lat, coords.lng, dealerLat, dealerLng) : undefined;

        localResults.push({
          id: profile.id || 'dealer-local',
          name: profile.businessName || 'After Brakes Partner',
          location: profile.locality ? `${profile.locality}, ${profile.city}` : (profile.city || profile.fullAddress || 'Chennai'),
          coordinates: { lat: dealerLat, lng: dealerLng },
          rating: typeof profile.rating === 'number' ? profile.rating : 0,
          ratingCount: typeof profile.ratingCount === 'number' ? profile.ratingCount : 0,
          image: profile.shopPhoto || approvedCars[0]?.photos?.[0] || 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&q=80&w=800',
          startingPrice: Math.min(...approvedCars.map(c => c.pricePerDay)),
          cars: approvedCars,
          distanceKm
        });
      }
    }
  } catch {}

  return localResults;
}
