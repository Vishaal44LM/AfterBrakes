import type { RentalDates } from './rentalDates';

/** Server copy of the rules in frontend/src/utils/pricing.ts. Keep both in step. */
interface PricedVehicle {
  vehicleType?: string;
  pricePerDay: number;
  discountedPrice?: number;
  hourlyRates?: Record<string, number | undefined>;
}

const BIKE_HOURLY_SHARE = [0.22, 0.38, 0.52, 0.68, 0.82, 0.95];
const CAR_HOURLY_SHARE = [0.18, 0.3, 0.42, 0.54, 0.66, 0.78, 0.88, 0.96];

function timeToHours(time?: string): number | null {
  const match = String(time || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  const hour = (Number(match[1]) % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  return hour + Number(match[2]) / 60;
}

export function quoteRental(vehicle: PricedVehicle, dates: RentalDates) {
  const isBike = vehicle.vehicleType === 'bike';
  const shares = isBike ? BIKE_HOURLY_SHARE : CAR_HOURLY_SHARE;
  const start = dates.startDate.slice(0, 10);
  const end = dates.endDate.slice(0, 10);

  if (start === end) {
    const from = timeToHours(dates.startTime);
    const to = timeToHours(dates.endTime);
    const hours = from !== null && to !== null && to > from ? Math.max(1, Math.ceil(to - from)) : 0;
    if (hours > 0 && hours <= shares.length) {
      const listed = Number(vehicle.hourlyRates?.[hours]);
      return {
        isHourly: true,
        hoursCount: hours,
        durationDays: 1,
        rentalPrice: listed > 0 ? listed : Math.round(vehicle.pricePerDay * shares[hours - 1]),
      };
    }
  }

  const durationDays = Math.max(1, Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000));
  const discounted = Number(vehicle.discountedPrice);
  const dailyRate = discounted > 0 && discounted < vehicle.pricePerDay ? discounted : vehicle.pricePerDay;
  return { isHourly: false, hoursCount: undefined, durationDays, rentalPrice: durationDays * dailyRate };
}
