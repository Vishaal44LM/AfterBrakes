import RatingSheet from '../common/RatingSheet';
import { dismissRating } from '../customer/TripRatingModal';
import { ratePoolingBooking, type PoolingBooking } from '../../services/poolingService';
import { formatShortDay } from '../../utils/dateUtils';
import { formatCompactPlace } from '../../utils/maps';

interface PoolingRatingModalProps {
  booking: PoolingBooking;
  initialRating?: number;
  onClose: () => void;
  onSaved?: (change: Pick<PoolingBooking, 'rated' | 'rating' | 'ratingSkipped'>) => void;
}

/** A passenger rates the host once the ride is over. */
export default function PoolingRatingModal({ booking, initialRating, onClose, onSaved }: PoolingRatingModalProps) {
  const place = (value: string) => (formatCompactPlace(value) || value).split(',')[0];
  const from = place(booking.pickupLocation || booking.from);
  const to = place(booking.dropLocation || booking.to);
  const save = async (answer: { rating: number } | { skipped: true }) => {
    const change = await ratePoolingBooking(booking.id, answer);
    onSaved?.(change);
  };

  return (
    <RatingSheet
      title={`How was your ride with ${booking.hostName || 'your host'}?`}
      subtitle={`${from} to ${to}, ${formatShortDay(booking.date)}`}
      initialRating={initialRating}
      skipLabel="This ride didn't happen"
      onSubmit={(rating) => save({ rating })}
      onSkip={() => save({ skipped: true })}
      onLater={() => { dismissRating(booking.id); onClose(); }}
      onClose={onClose}
    />
  );
}
