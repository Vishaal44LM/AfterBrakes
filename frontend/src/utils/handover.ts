import { rentalBoundary } from './dateUtils';
import type { RentalDates } from './dateUtils';

type VehicleHandover = { vehicleType?: string; deliveryOption?: string; bikeDeliveryEnabled?: boolean };

export function deliveryTerms(vehicleType?: string) {
  return vehicleType === 'bike' ? { radiusKm: 2, fee: 99 } : { radiusKm: 5, fee: 350 };
}

export function offersDelivery(vehicle: VehicleHandover) {
  return vehicle.deliveryOption !== 'self_pickup' && (vehicle.vehicleType !== 'bike' || vehicle.bikeDeliveryEnabled === true);
}

export function canDeliverRental(vehicle: VehicleHandover, dates: RentalDates, hourly: boolean) {
  if (!offersDelivery(vehicle)) return false;
  if (vehicle.vehicleType !== 'bike') return true;
  return !hourly && Boolean(dates.startTime && dates.endTime)
    && rentalBoundary(dates.endDate, dates.endTime) - rentalBoundary(dates.startDate, dates.startTime) >= 86_400_000;
}
