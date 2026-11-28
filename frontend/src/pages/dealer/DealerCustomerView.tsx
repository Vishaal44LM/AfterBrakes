import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DealerListings } from '../../components/explore/DealerView';
import { VehicleDetails } from '../../components/explore/CarDetailModal';
import type { Car } from '../../components/explore/CarCard';
import { getDealerCustomerView, readDealerCustomerView } from '../../services/dealerCustomerView';
import type { Dealer } from '../../services/exploreService';

const dashboardPath = '/dealer/dashboard?tab=profile';

type ViewState =
  | { status: 'loading' | 'ineligible' | 'error' }
  | { status: 'ready'; dealer: Dealer };

export default function DealerCustomerView() {
  const navigate = useNavigate();
  const [vehicle, setVehicle] = useState<Car | null>(null);
  const [view, setView] = useState<ViewState>(() => {
    const dealer = readDealerCustomerView();
    return dealer ? { status: 'ready', dealer } : { status: 'loading' };
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getDealerCustomerView().then(result => {
      if (!active) return;
      setView(result ? { status: 'ready', dealer: result } : { status: 'ineligible' });
    }).catch(() => {
      if (active) setView({ status: 'error' });
    });
    return () => { active = false; };
  }, [attempt]);

  if (view.status !== 'ready') {
    return (
      <main className="min-h-[100dvh] bg-[#1E1E1E] px-5 py-12 text-center text-white">
        <Link to={dashboardPath} className="text-sm font-semibold text-blue-400">Switch to dealer</Link>
        {view.status === 'loading' && <p role="status" className="mt-6 text-sm text-gray-400">Loading your dealership…</p>}
        {view.status === 'ineligible' && (
          <p className="mt-6 text-sm text-gray-400">Customer view is available once your dealership is approved.</p>
        )}
        {view.status === 'error' && (
          <div className="mt-6">
            <p role="alert" className="text-sm text-gray-400">Your dealership could not be loaded.</p>
            <button
              type="button"
              onClick={() => {
                setView({ status: 'loading' });
                setAttempt(value => value + 1);
              }}
              className="mt-4 rounded-xl bg-[#2B5CE0] px-4 py-2 text-sm font-semibold"
            >
              Try again
            </button>
          </div>
        )}
      </main>
    );
  }

  return (
    <>
      <DealerListings dealer={view.dealer} onBack={() => navigate(dashboardPath, { replace: true })} onCarClick={setVehicle} />
      {vehicle && <VehicleDetails key={vehicle.id} car={vehicle} onClose={() => setVehicle(null)} />}
    </>
  );
}
