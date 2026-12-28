/**
 * Formats any date string or Date object into the standard DD/MM/YYYY format.
 * Prevents timezone offset bugs by regex-parsing ISO / YYYY-MM-DD strings directly.
 */
export const formatDateDDMMYYYY = (dateVal?: string | Date | null): string => {
  if (!dateVal) return '';

  if (dateVal instanceof Date) {
    if (isNaN(dateVal.getTime())) return '';
    const day = String(dateVal.getDate()).padStart(2, '0');
    const month = String(dateVal.getMonth() + 1).padStart(2, '0');
    const year = dateVal.getFullYear();
    return `${day}/${month}/${year}`;
  }

  const str = String(dateVal).trim();
  if (!str) return '';

  // Matches YYYY-MM-DD or YYYY/MM/DD (e.g. 2026-10-12, 2026-10-12T...)
  const ymdMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = ymdMatch[2].padStart(2, '0');
    const day = ymdMatch[3].padStart(2, '0');
    return `${day}/${month}/${year}`;
  }

  // Matches DD-MM-YYYY or DD/MM/YYYY (e.g. 12-10-2026 or 12/10/2026)
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    return `${day}/${month}/${year}`;
  }

  // Fallback for timestamp or RFC date strings
  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }

  return str;
};

/**
 * Formats a booking ID to standard AB format (e.g. AB0989095909).
 */
export const formatBookingId = (rawBookingId?: any): string => {
  const rawId = String(rawBookingId || '').replace(/^bk-?/, '').replace(/\D/g, '');
  return 'AB' + (rawId ? rawId.slice(-10).padStart(10, '0') : '0989095909');
};

export interface RentalDates {
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
}

export function rentalBoundary(date: string, time?: string, end = false): number {
  const cleanDate = date.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return NaN;
  const day = Date.parse(`${cleanDate}T00:00:00+05:30`);
  if (!Number.isFinite(day) || new Date(day + 330 * 60_000).toISOString().slice(0, 10) !== cleanDate) return NaN;
  if (!time) return day + (end ? 86_400_000 : 0);

  const match = time.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!match) return NaN;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (minutes > 59 || (meridiem ? hours < 1 || hours > 12 : hours > 23)) return NaN;
  const hour = meridiem ? hours % 12 + (meridiem === 'PM' ? 12 : 0) : hours;
  return day + (hour * 60 + minutes) * 60_000;
}

export function rentalDatesOverlap(first: RentalDates, second: RentalDates): boolean {
  const hasTimes = Boolean(first.startTime && first.endTime && second.startTime && second.endTime);
  return rentalBoundary(first.startDate, hasTimes ? first.startTime : undefined) < rentalBoundary(second.endDate, hasTimes ? second.endTime : undefined, true)
    && rentalBoundary(second.startDate, hasTimes ? second.startTime : undefined) < rentalBoundary(first.endDate, hasTimes ? first.endTime : undefined, true);
}

export type UnavailableDates = Pick<RentalDates, 'startDate' | 'endDate'>;

export function isRestrictedStatus(status?: string) {
  return status === 'MAINTENANCE' || status === 'NOT_AVAILABLE';
}

export function unavailableForRental(vehicle: { availabilityStatus?: string; unavailableDates?: UnavailableDates | null }, dates?: RentalDates) {
  if (!isRestrictedStatus(vehicle.availabilityStatus)) return false;
  if (!vehicle.unavailableDates) return true;
  return Boolean(dates?.startDate && rentalDatesOverlap(vehicle.unavailableDates, { ...dates, endDate: dates.endDate || dates.startDate }));
}

export function describeUnavailableDates(status?: string, range?: UnavailableDates | null) {
  if (!range || !isRestrictedStatus(status) || rentalBoundary(range.endDate, undefined, true) <= Date.now()) return '';
  const reason = status === 'MAINTENANCE' ? 'Under maintenance' : 'Not available';
  const start = formatDateDDMMYYYY(range.startDate);
  return range.startDate === range.endDate ? `${reason} on ${start}` : `${reason} from ${start} to ${formatDateDDMMYYYY(range.endDate)}`;
}

/** "Sat 2 Jan", from a yyyy-mm-dd date. */
export const formatShortDay = (isoDate?: string): string => {
  const [y, m, d] = String(isoDate || '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return String(isoDate || '');
  const day = new Date(y, m - 1, d);
  return `${day.toLocaleDateString('en-GB', { weekday: 'short' })} ${d} ${day.toLocaleDateString('en-GB', { month: 'short' })}`;
};
