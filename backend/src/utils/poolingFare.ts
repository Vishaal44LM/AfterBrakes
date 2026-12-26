/**
 * The one place the student pooling fare is worked out.
 *
 *   distance  = straight line between pickup and drop x 1.24 (road allowance), in km
 *   fuel cost = distance / mileage x petrol price
 *   per seat  = fuel cost / (seats offered + the host)
 *
 * The host always carries a share, so riders together never pay for more than
 * the fuel used (apart from rounding to whole rupees).
 * calculateFuelShareInr in frontend/src/utils/fuelPricing.ts shows the same figure before
 * booking. Change both together.
 */
export type PoolVehicleType = 'car' | 'bike' | 'scooty';

const ROAD_FACTOR = 1.24;
const MIN_DISTANCE_KM = 1;
const MAX_FARE_PER_SEAT = 1000;
const DEFAULT_MILEAGE: Record<PoolVehicleType, number> = { car: 16, bike: 45, scooty: 42 };

/** Reads a coordinate from a request. null and '' would otherwise turn into 0, a real place in the sea. */
export function parseCoordinate(value: unknown, limit: 90 | 180): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed !== 0 && Math.abs(parsed) <= limit ? parsed : undefined;
}

export function roadDistanceKm(straightLineKm: number): number {
  if (straightLineKm < 0.1) return MIN_DISTANCE_KM;
  return Math.max(MIN_DISTANCE_KM, Math.round(straightLineKm * ROAD_FACTOR * 10) / 10);
}

export function resolveMileage(mileageKmpl: number | undefined, vehicleType: PoolVehicleType): number {
  return typeof mileageKmpl === 'number' && mileageKmpl >= 4 && mileageKmpl <= 120
    ? mileageKmpl
    : DEFAULT_MILEAGE[vehicleType] || DEFAULT_MILEAGE.car;
}

/** Uses seats offered, not seats sold, so the price never changes after someone books. */
export function fuelSharePerSeat(trip: {
  distanceKm: number;
  mileageKmpl: number;
  fuelPricePerLitre: number;
  seatsOffered: number;
}): number {
  const seats = Math.max(1, Math.min(6, Math.round(trip.seatsOffered) || 1));
  const fuelCost = (trip.distanceKm / trip.mileageKmpl) * trip.fuelPricePerLitre;
  return Math.min(MAX_FARE_PER_SEAT, Math.max(1, Math.round(fuelCost / (seats + 1))));
}
