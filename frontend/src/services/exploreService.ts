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
  image: string;
  startingPrice: number;
  cars: Car[];
  distanceKm?: number;
}

// Fallback data
const DEV_FALLBACK_DEALERS: Dealer[] = [
  {
    id: 'd1',
    name: 'Chennai City Motors',
    location: 'T Nagar, Chennai',
    coordinates: { lat: 13.0418, lng: 80.2341 }, // T Nagar, Chennai
    rating: 4.8,
    image: 'https://images.unsplash.com/photo-1550355291-bbee04a92027?auto=format&fit=crop&q=80&w=800',
    startingPrice: 2500,
    cars: [
      {
        id: 'c1',
        manufacturer: 'Hyundai',
        model: 'i20',
        fuelType: 'Petrol',
        transmission: 'Manual',
        year: 2022,
        seats: 5,
        odometer: 15000,
        pricePerDay: 2500,
        dealerName: 'Chennai City Motors',
        dealerId: 'd1',
        dealerCoordinates: { lat: 13.0418, lng: 80.2341 },
        photos: ['https://images.unsplash.com/photo-1623869675781-80aa31012a5a?auto=format&fit=crop&q=80&w=800']
      },
      {
        id: 'c3',
        manufacturer: 'Toyota',
        model: 'Innova Crysta',
        fuelType: 'Diesel',
        transmission: 'Automatic',
        year: 2021,
        seats: 7,
        odometer: 45000,
        pricePerDay: 4500,
        dealerName: 'Chennai City Motors',
        dealerId: 'd1',
        dealerCoordinates: { lat: 13.0418, lng: 80.2341 },
        photos: ['https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&q=80&w=800']
      }
    ]
  },
  {
    id: 'd2',
    name: 'Anna Nagar Rentals',
    location: 'Anna Nagar, Chennai',
    coordinates: { lat: 13.0850, lng: 80.2101 }, // Anna Nagar, Chennai
    rating: 4.6,
    image: 'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&q=80&w=800',
    startingPrice: 2200,
    cars: [
      {
        id: 'c2',
        manufacturer: 'Maruti Suzuki',
        model: 'Swift',
        fuelType: 'Petrol',
        transmission: 'Automatic',
        year: 2023,
        seats: 5,
        odometer: 8500,
        pricePerDay: 2200,
        dealerName: 'Anna Nagar Rentals',
        dealerId: 'd2',
        dealerCoordinates: { lat: 13.0850, lng: 80.2101 },
        photos: ['https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&q=80&w=800']
      },
      {
        id: 'c4',
        manufacturer: 'Tata',
        model: 'Nexon',
        fuelType: 'Diesel',
        transmission: 'Manual',
        year: 2022,
        seats: 5,
        odometer: 21000,
        pricePerDay: 3000,
        dealerName: 'Anna Nagar Rentals',
        dealerId: 'd2',
        dealerCoordinates: { lat: 13.0850, lng: 80.2101 },
        photos: ['https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&q=80&w=800']
      }
    ]
  },
  {
    id: 'd3',
    name: 'Nandhi Speed Rentals',
    location: 'GST Road, Nandhivaram',
    coordinates: { lat: 12.8385, lng: 80.0690 }, // ~0.6 km from Nandhivaram
    rating: 4.9,
    image: 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&q=80&w=800',
    startingPrice: 2800,
    cars: [
      {
        id: 'c5',
        manufacturer: 'Mahindra',
        model: 'Thar',
        fuelType: 'Diesel',
        transmission: 'Manual',
        year: 2023,
        seats: 4,
        odometer: 12000,
        pricePerDay: 3500,
        dealerName: 'Nandhi Speed Rentals',
        dealerId: 'd3',
        dealerCoordinates: { lat: 12.8385, lng: 80.0690 },
        photos: ['https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&q=80&w=800']
      },
      {
        id: 'c6',
        manufacturer: 'Maruti Suzuki',
        model: 'Ertiga',
        fuelType: 'Petrol',
        transmission: 'Automatic',
        year: 2023,
        seats: 7,
        odometer: 18000,
        pricePerDay: 2800,
        dealerName: 'Nandhi Speed Rentals',
        dealerId: 'd3',
        dealerCoordinates: { lat: 12.8385, lng: 80.0690 },
        photos: ['https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&q=80&w=800']
      }
    ]
  }
];

export const searchDealers = async (
  location: string, 
  startDate: string, 
  endDate: string,
  filters: any = {},
  userCoords?: { lat: number; lng: number }
): Promise<Dealer[]> => {
  // Determine reference user coordinates
  let coords = userCoords;
  if (!coords) {
    try {
      const savedDelivery = localStorage.getItem('ab_delivery_location');
      if (savedDelivery) {
        const parsed = JSON.parse(savedDelivery);
        if (parsed.lat && parsed.lng) coords = { lat: parsed.lat, lng: parsed.lng };
      }
    } catch {}
  }
  if (!coords) {
    const sLat = parseFloat(localStorage.getItem('ab_search_lat') || '');
    const sLng = parseFloat(localStorage.getItem('ab_search_lng') || '');
    if (!isNaN(sLat) && !isNaN(sLng)) coords = { lat: sLat, lng: sLng };
  }
  if (!coords) {
    const uLat = parseFloat(localStorage.getItem('userLat') || '');
    const uLng = parseFloat(localStorage.getItem('userLng') || '');
    if (!isNaN(uLat) && !isNaN(uLng)) coords = { lat: uLat, lng: uLng };
  }
  if (!coords && location && (location.toLowerCase().includes('nandhivaram') || location.toLowerCase().includes('grand southern trunk') || location.toLowerCase().includes('guduvancheri'))) {
    coords = { lat: 12.834, lng: 80.065 };
  }

  try {
    const response = await axios.get(`${API_URL}/dealers/search`, {
      params: { location, startDate, endDate, ...filters }
    });
    let results: Dealer[] = response.data;
    if (coords) {
      results = results.map(d => ({
        ...d,
        distanceKm: calculateHaversineDistanceKm(coords!.lat, coords!.lng, d.coordinates.lat, d.coordinates.lng)
      }));
    }
    // Sort near to far
    results.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
    return results;
  } catch (error) {
    return new Promise((resolve) => {
      setTimeout(() => {
        let results = JSON.parse(JSON.stringify(DEV_FALLBACK_DEALERS)) as Dealer[];
        
        // Calculate distance from user for each dealer
        results = results.map(dealer => {
          if (coords && dealer.coordinates) {
            dealer.distanceKm = calculateHaversineDistanceKm(
              coords.lat,
              coords.lng,
              dealer.coordinates.lat,
              dealer.coordinates.lng
            );
          } else {
            dealer.distanceKm = dealer.id === 'd3' ? 0.6 : dealer.id === 'd1' ? 29.5 : 32.0;
          }
          return dealer;
        });

        // 1. Delivery type filter
        if (filters.deliveryType === 'delivery') {
          results = results.filter(dealer => dealer.distanceKm !== undefined && dealer.distanceKm <= 5.0);
        }

        // 2. Max distance adjusting bar (e.g. 1 to 5 km)
        if (filters.maxDistance && filters.maxDistance > 0) {
          results = results.filter(dealer => dealer.distanceKm !== undefined && dealer.distanceKm <= filters.maxDistance);
        }

        // 3. Filter cars within each dealer
        results = results.map(dealer => {
          if (filters.manufacturer) {
            dealer.cars = dealer.cars.filter(c => c.manufacturer.toLowerCase() === filters.manufacturer.toLowerCase());
          }
          if (filters.model) {
            dealer.cars = dealer.cars.filter(c => c.model.toLowerCase() === filters.model.toLowerCase());
          }
          if (filters.transmission && filters.transmission !== 'Any') {
            dealer.cars = dealer.cars.filter(c => c.transmission.toLowerCase() === filters.transmission.toLowerCase());
          }
          if (filters.seats) {
            if (filters.seats === '4/5') {
              dealer.cars = dealer.cars.filter(c => c.seats <= 5);
            } else if (filters.seats === '6/7') {
              dealer.cars = dealer.cars.filter(c => c.seats >= 6);
            }
          }
          if (filters.maxPrice) {
            dealer.cars = dealer.cars.filter(c => c.pricePerDay <= filters.maxPrice);
          }
          if (dealer.cars.length > 0) {
            dealer.startingPrice = Math.min(...dealer.cars.map(c => c.pricePerDay));
          }
          return dealer;
        }).filter(dealer => dealer.cars.length > 0);

        // 4. Sort near to far by distance
        results.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

        resolve(results);
      }, 200);
    });
  }
};
