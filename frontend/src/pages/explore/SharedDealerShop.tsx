import { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import DealerView from '../../components/explore/DealerView';
import CarDetailModal from '../../components/explore/CarDetailModal';
import AfterBrakesWordmark from '../../components/common/AfterBrakesWordmark';
import { fetchPublicDealerById, type Dealer } from '../../services/exploreService';
import type { Car } from '../../components/explore/CarCard';
import { unavailableForRental } from '../../utils/dateUtils';
import { SeoHead } from '../../utils/seo';

const BookingModal = lazy(() => import('../../components/explore/BookingModal'));

function getDefaultDates() {
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86400_000);
  const toIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return {
    startDate: sessionStorage.getItem('explore_startDate') || toIso(today),
    endDate: sessionStorage.getItem('explore_endDate') || toIso(tomorrow),
    startTime: sessionStorage.getItem('explore_startTime') || '09:00 AM',
    endTime: sessionStorage.getItem('explore_endTime') || '09:00 PM',
  };
}

export default function SharedDealerShop() {
  const { dealerId } = useParams<{ dealerId: string }>();
  const navigate = useNavigate();

  const [dealer, setDealer] = useState<Dealer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detailCar, setDetailCar] = useState<Car | null>(null);
  const [bookingCar, setBookingCar] = useState<Car | null>(null);

  useEffect(() => {
    if (!dealerId) {
      setError('Invalid shop link.');
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    fetchPublicDealerById(dealerId)
      .then((found) => {
        if (!active) return;
        if (!found) {
          setError('This dealer shop is unavailable or no longer active.');
          return;
        }
        const availableCars = (found.cars || []).filter(
          (c) => !unavailableForRental(c) && (c.availabilityStatus === undefined || c.availabilityStatus === 'AVAILABLE')
        );
        setDealer({ ...found, cars: availableCars });
      })
      .catch(() => {
        if (active) setError('Could not load dealer shop.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dealerId]);

  const handleBack = () => {
    if (localStorage.getItem('token')) {
      navigate('/explore');
    } else {
      navigate('/auth');
    }
  };

  const handleBookVehicle = (car: Car) => {
    if (!localStorage.getItem('token')) {
      try {
        sessionStorage.setItem('ab_post_auth_redirect', `/shop/${encodeURIComponent(dealerId || '')}`);
      } catch {}
      navigate('/auth');
      return;
    }
    setBookingCar(car);
  };

  const { startDate, endDate, startTime, endTime } = getDefaultDates();

  const shopJsonLd = dealer
    ? {
        '@context': 'https://schema.org',
        '@type': 'AutoRental',
        name: dealer.name,
        address: dealer.fullAddress || dealer.location,
        image: dealer.image,
        url: typeof window !== 'undefined' ? `${window.location.origin}/shop/${encodeURIComponent(dealer.id)}` : undefined,
        ...(dealer.startingPrice > 0
          ? {
              priceRange: `From ₹${dealer.startingPrice}/day`,
            }
          : {}),
      }
    : undefined;

  return (
    <div className="min-h-[100dvh] bg-[#1E1E1E] text-white flex flex-col">
      <SeoHead
        title={dealer ? `${dealer.name} Rentals | After Brakes` : 'Rental Shop | After Brakes'}
        description={
          dealer
            ? `Browse ${dealer.cars.length} available rental vehicles from ${dealer.name} in ${dealer.location || 'India'} on After Brakes.`
            : 'Browse verified self-drive car and bike rental vehicles directly on After Brakes.'
        }
        canonicalPath={dealerId ? `/shop/${encodeURIComponent(dealerId)}` : '/explore'}
        jsonLd={shopJsonLd}
      />

      {loading ? (
        <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 px-6">
          <AfterBrakesWordmark className="text-xl text-white" />
          <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-gray-400">Loading available vehicles…</p>
        </div>
      ) : error || !dealer ? (
        <main className="min-h-[100dvh] flex flex-col items-center justify-center px-6 text-center max-w-md mx-auto">
          <h1 className="text-xl font-bold text-white mb-2">Shop Unavailable</h1>
          <p className="text-sm text-gray-400 mb-6">{error || 'Dealer shop not found.'}</p>
          <button
            type="button"
            onClick={handleBack}
            className="px-6 py-2.5 rounded-full bg-[#2B5CE0] hover:bg-[#2550C0] text-sm font-bold text-white"
          >
            Explore Vehicles
          </button>
        </main>
      ) : (
        <>
          <DealerView
            dealer={dealer}
            onBack={handleBack}
            onCarClick={(car) => setDetailCar(car)}
          />

          {detailCar && !bookingCar && (
            <CarDetailModal
              car={detailCar}
              onClose={() => setDetailCar(null)}
              onBook={() => handleBookVehicle(detailCar)}
            />
          )}

          {bookingCar && (
            <Suspense fallback={<div role="status" className="fixed inset-x-0 bottom-0 z-[70] bg-[#242424] p-4 text-center text-sm text-gray-200">Loading booking…</div>}>
              <BookingModal
                car={bookingCar}
                startDate={startDate}
                endDate={endDate}
                startTime={startTime}
                endTime={endTime}
                onClose={() => setBookingCar(null)}
              />
            </Suspense>
          )}
        </>
      )}
    </div>
  );
}
