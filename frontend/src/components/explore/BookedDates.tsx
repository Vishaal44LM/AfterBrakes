import { ChevronDown } from 'lucide-react';
import { describeUnavailableDates, formatDateDDMMYYYY } from '../../utils/dateUtils';
import type { Car } from './CarCard';

export default function BookedDates({ car, blocked = car.isBooked }: { car: Car; blocked?: boolean }) {
  const dates = car.bookedDates ?? [];
  const schedule = describeUnavailableDates(car.availabilityStatus, car.unavailableDates);
  const notice = schedule ? <p className="my-2 text-xs font-semibold text-amber-600">{schedule}</p> : null;
  if (!blocked && dates.length === 0) return notice;

  return (
    <>
    {notice}
    <details onClick={event => event.stopPropagation()} className="my-2 text-left">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[11px] font-bold text-amber-600 [&::-webkit-details-marker]:hidden">
        {blocked ? 'Booked' : 'Booked dates'}
        <ChevronDown size={12} aria-hidden />
      </summary>
      <ul className="mt-1 space-y-1 rounded-lg border border-gray-600 bg-[#262626] px-2 py-1.5 text-[11px] text-gray-200">
        {dates.length === 0 ? (
          <li>{car.availableFromDate ? `Booked through ${formatDateDDMMYYYY(car.availableFromDate)}` : 'Selected dates are booked'}</li>
        ) : dates.map(({ startDate, endDate, startTime, endTime }) => (
          <li key={`${startDate}-${startTime}-${endDate}-${endTime}`}>
            {formatDateDDMMYYYY(startDate)}{startTime && ` ${startTime}`}
            {(startDate !== endDate || endTime) && <> – {startDate !== endDate && formatDateDDMMYYYY(endDate)}{endTime && ` ${endTime}`}</>}
          </li>
        ))}
      </ul>
    </details>
    </>
  );
}
