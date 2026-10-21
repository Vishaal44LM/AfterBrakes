/**
 * Rental Pricing and Hourly Duration Utilities
 * Handles hourly rates (1-6 hrs for bikes/scooters, 1-8 hrs for cars)
 * and automatic transition to daily rate if duration exceeds thresholds.
 */

export interface HourlyRates {
  1?: number;
  2?: number;
  3?: number;
  4?: number;
  5?: number;
  6?: number;
  7?: number;
  8?: number;
  [key: number]: number | undefined;
}

export interface PricingDurationResult {
  isSingleDay: boolean;
  isHourly: boolean;
  hours: number;
  durationDays: number;
  exceededLimit: boolean; // True if single day duration exceeded 8h (cars) or 6h (bikes)
  maxHourlyHours: number;
  summaryText: string;
}

/**
 * Parses time strings like '8:00 AM', '11:30 AM', '1:00 PM', '6:00 PM' into 24-hr decimal hours.
 */
export function parseTimeToHours(timeStr?: string): number | null {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;

  let hour = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3].toUpperCase();

  if (meridiem === 'PM' && hour < 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;

  return hour + minutes / 60;
}

/**
 * Calculates decimal duration in hours between two time strings.
 */
export function calculateHoursBetween(startTime?: string, endTime?: string): number {
  const start = parseTimeToHours(startTime);
  const end = parseTimeToHours(endTime);
  if (start === null || end === null) return 0;
  const diff = end - start;
  return diff > 0 ? diff : 0;
}

/**
 * Generates sensible default hourly rates if dealer has not customized them yet.
 * For Bikes: 1h to 6h (max 6h)
 * For Cars: 1h to 8h (max 8h)
 */
export function getDefaultHourlyRates(pricePerDay: number, isBike: boolean): HourlyRates {
  const p = Math.max(0, pricePerDay || (isBike ? 600 : 3000));
  const rates: HourlyRates = {};

  if (isBike) {
    // 6-hour tiers for bikes and scooties
    rates[1] = Math.round(p * 0.22);
    rates[2] = Math.round(p * 0.38);
    rates[3] = Math.round(p * 0.52);
    rates[4] = Math.round(p * 0.68);
    rates[5] = Math.round(p * 0.82);
    rates[6] = Math.round(p * 0.95);
  } else {
    // 8-hour tiers for cars
    rates[1] = Math.round(p * 0.18);
    rates[2] = Math.round(p * 0.30);
    rates[3] = Math.round(p * 0.42);
    rates[4] = Math.round(p * 0.54);
    rates[5] = Math.round(p * 0.66);
    rates[6] = Math.round(p * 0.78);
    rates[7] = Math.round(p * 0.88);
    rates[8] = Math.round(p * 0.96);
  }

  return rates;
}

/**
 * Determines whether a rental selection qualifies for hourly pricing or daily pricing.
 * Rules:
 * 1. If start date != end date -> /day fee (multi-day)
 * 2. If single day:
 *    - For cars: <= 8 hours -> hourly fee. Exceeds 8 hours -> /day fee.
 *    - For bikes: <= 6 hours -> hourly fee. Exceeds 6 hours -> /day fee.
 */
export function calculatePricingDuration(
  startDate?: string,
  endDate?: string,
  startTime?: string,
  endTime?: string,
  vehicleType?: 'car' | 'bike' | 'cars' | 'bikes'
): PricingDurationResult {
  const isBike = vehicleType === 'bike' || vehicleType === 'bikes';
  const maxHourlyHours = isBike ? 6 : 8;

  if (!startDate) {
    return {
      isSingleDay: false,
      isHourly: false,
      hours: 0,
      durationDays: 1,
      exceededLimit: false,
      maxHourlyHours,
      summaryText: '1 day'
    };
  }

  const cleanStart = startDate.slice(0, 10);
  const cleanEnd = (endDate || startDate).slice(0, 10);
  const isSingleDay = cleanStart === cleanEnd;

  if (!isSingleDay) {
    // Multi-day rental
    const [y1, m1, d1] = cleanStart.split('-').map(Number);
    const [y2, m2, d2] = cleanEnd.split('-').map(Number);
    const t1 = new Date(y1, m1 - 1, d1).getTime();
    const t2 = new Date(y2, m2 - 1, d2).getTime();
    const days = Math.max(1, Math.round((t2 - t1) / (1000 * 3600 * 24)));

    return {
      isSingleDay: false,
      isHourly: false,
      hours: 0,
      durationDays: days,
      exceededLimit: false,
      maxHourlyHours,
      summaryText: `${days} ${days === 1 ? 'day' : 'days'}`
    };
  }

  // Single day: calculate hours from timings
  const rawHours = calculateHoursBetween(startTime, endTime);
  
  if (rawHours <= 0) {
    // No times chosen or invalid range -> defaults to full single day
    return {
      isSingleDay: true,
      isHourly: false,
      hours: 0,
      durationDays: 1,
      exceededLimit: false,
      maxHourlyHours,
      summaryText: '1 day'
    };
  }

  const roundedHours = Math.min(24, Math.max(1, Math.ceil(rawHours)));

  if (roundedHours <= maxHourlyHours) {
    // Within hourly range
    return {
      isSingleDay: true,
      isHourly: true,
      hours: roundedHours,
      durationDays: 1,
      exceededLimit: false,
      maxHourlyHours,
      summaryText: `${roundedHours} ${roundedHours === 1 ? 'hr' : 'hrs'} (Hourly)`
    };
  }

  // Exceeds limit -> switches to full /day fee
  return {
    isSingleDay: true,
    isHourly: false,
    hours: roundedHours,
    durationDays: 1,
    exceededLimit: true,
    maxHourlyHours,
    summaryText: `${roundedHours} hrs • Exceeds ${maxHourlyHours} hrs (Daily fee)`
  };
}

/**
 * Gets the total vehicle rental price for a given hourly duration.
 * Checks vehicle.hourlyRates[hours]; falls back to default proportional calculation.
 */
export function getVehicleHourlyPrice(
  vehicle: { pricePerDay: number; hourlyRates?: HourlyRates; vehicleType?: string },
  hours: number
): number {
  const isBike = vehicle.vehicleType === 'bike';
  const clampedHours = Math.max(1, Math.min(isBike ? 6 : 8, Math.round(hours || 1)));

  if (vehicle.hourlyRates && typeof vehicle.hourlyRates[clampedHours] === 'number' && vehicle.hourlyRates[clampedHours]! > 0) {
    return vehicle.hourlyRates[clampedHours]!;
  }

  // Fallback to default calculation
  const defaults = getDefaultHourlyRates(vehicle.pricePerDay, isBike);
  return defaults[clampedHours] || Math.round(vehicle.pricePerDay * (clampedHours / (isBike ? 6 : 8)));
}

/**
 * Gets the effective display rate for a vehicle (either per hour or per day).
 */
export function getVehicleDisplayPricing(
  vehicle: { pricePerDay: number; hourlyRates?: HourlyRates; vehicleType?: string },
  isHourly: boolean,
  selectedHours: number = 1
): {
  unitPrice: number;
  unitLabel: string;
  totalRentalPrice: number;
  isHourly: boolean;
} {
  const isBike = vehicle.vehicleType === 'bike';

  if (isHourly && selectedHours > 0) {
    const totalHourlyPrice = getVehicleHourlyPrice(vehicle, selectedHours);
    // Hourly unit rate (e.g. rate for 1hr, or average hourly rate for the package)
    const rate1hr = vehicle.hourlyRates?.[1] || getDefaultHourlyRates(vehicle.pricePerDay, isBike)[1] || Math.round(vehicle.pricePerDay / (isBike ? 6 : 8));
    
    return {
      unitPrice: rate1hr,
      unitLabel: '/hr',
      totalRentalPrice: totalHourlyPrice,
      isHourly: true
    };
  }

  return {
    unitPrice: vehicle.pricePerDay,
    unitLabel: '/day',
    totalRentalPrice: vehicle.pricePerDay,
    isHourly: false
  };
}
