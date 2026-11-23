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
