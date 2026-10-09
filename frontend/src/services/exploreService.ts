import axios from 'axios';
import { Car } from '../components/explore/CarCard';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

// Fallback data for development only
const DEV_FALLBACK_CARS: Car[] = [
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
    photos: ['https://images.unsplash.com/photo-1623869675781-80aa31012a5a?auto=format&fit=crop&q=80&w=800']
  },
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
    photos: ['https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&q=80&w=800']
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
    dealerName: 'Premium Travel Co',
    photos: ['https://images.unsplash.com/photo-1550355291-bbee04a92027?auto=format&fit=crop&q=80&w=800']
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
    dealerName: 'Safe Rides Chennai',
    photos: ['https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&q=80&w=800']
  }
];

export const searchAvailableCars = async (
  location: string, 
  startDate: string, 
  endDate: string,
  filters: any = {}
): Promise<Car[]> => {
  try {
    // Attempt real API call first
    const response = await axios.get(`${API_URL}/cars/search`, {
      params: { location, startDate, endDate, ...filters }
    });
    return response.data;
  } catch (error) {
    console.warn("Real backend endpoint for car search not found or failed. Using development fallback data.");
    // Fallback logic
    return new Promise((resolve) => {
      setTimeout(() => {
        let results = DEV_FALLBACK_CARS;
        if (filters.manufacturer) {
          results = results.filter(c => c.manufacturer === filters.manufacturer);
        }
        if (filters.transmission) {
          results = results.filter(c => c.transmission === filters.transmission);
        }
        if (filters.maxPrice) {
          results = results.filter(c => c.pricePerDay <= filters.maxPrice);
        }
        resolve(results);
      }, 800); // simulate network delay
    });
  }
};
