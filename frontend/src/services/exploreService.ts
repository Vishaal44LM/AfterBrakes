import axios from 'axios';
import type { Car } from '../components/explore/CarCard';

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
  }
];

export const searchDealers = async (
  location: string, 
  startDate: string, 
  endDate: string,
  filters: any = {}
): Promise<Dealer[]> => {
  try {
    const response = await axios.get(`${API_URL}/dealers/search`, {
      params: { location, startDate, endDate, ...filters }
    });
    return response.data;
  } catch (error) {
    console.warn("Real backend endpoint not found. Using fallback data.");
    return new Promise((resolve) => {
      setTimeout(() => {
        let results = JSON.parse(JSON.stringify(DEV_FALLBACK_DEALERS)) as Dealer[];
        
        // Apply filters to cars inside each dealer
        results = results.map(dealer => {
          if (filters.manufacturer) {
            dealer.cars = dealer.cars.filter(c => c.manufacturer === filters.manufacturer);
          }
          if (filters.model) {
            dealer.cars = dealer.cars.filter(c => c.model === filters.model);
          }
          if (filters.transmission) {
            dealer.cars = dealer.cars.filter(c => c.transmission === filters.transmission);
          }
          if (filters.maxPrice) {
            dealer.cars = dealer.cars.filter(c => c.pricePerDay <= filters.maxPrice);
          }
          return dealer;
        }).filter(dealer => dealer.cars.length > 0); // Only return dealers who have matching cars
        
        resolve(results);
      }, 800);
    });
  }
};
