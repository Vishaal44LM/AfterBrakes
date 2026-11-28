import { rentalBoundary, type RentalDates } from './rentalDates';

export function deliveryTerms(vehicleType?: string) {
  return vehicleType === 'bike' ? { radiusKm: 2, fee: 99 } : { radiusKm: 5, fee: 350 };
}

// Haversine distance formula in kilometers
export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function fullDayBikeRental(dates: Partial<RentalDates>, hourly: boolean) {
  if (hourly || typeof dates.startDate !== 'string' || typeof dates.endDate !== 'string'
      || typeof dates.startTime !== 'string' || !dates.startTime || typeof dates.endTime !== 'string' || !dates.endTime) return false;
  return rentalBoundary(dates.endDate, dates.endTime) - rentalBoundary(dates.startDate, dates.startTime) >= 86_400_000;
}
