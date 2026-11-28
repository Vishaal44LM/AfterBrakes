import { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DealershipCard } from '../../components/explore/DealerCard';
import SwitchPillButton from '../../components/common/SwitchPillButton';
import { getDealerCustomerView, readDealerCustomerView } from '../../services/dealerCustomerView';
import type { Dealer } from '../../services/exploreService';

const dashboardPath = '/dealer/dashboard?tab=profile';

type ListingsModule = typeof import('./DealerCustomerListings');
let loadedListings: ListingsModule['default'] | undefined;
let pendingListings: Promise<ListingsModule> | undefined;

export function preloadDealerCustomerListings() {
  pendingListings ??= import('./DealerCustomerListings').then(module => {
    loadedListings = module.default;
    return module;
  }).catch(error => {
    pendingListings = undefined;
    throw error;
  });
  return pendingListings;
}

const LazyListings = lazy(preloadDealerCustomerListings);

type ViewState =
  | { status: 'loading' | 'ineligible' | 'error' }
  | { status: 'ready'; dealer: Dealer };

export default function DealerCustomerView() {
  const navigate = useNavigate();
  const [showListings, setShowListings] = useState(false);
  const [view, setView] = useState<ViewState>(() => {
    const dealer = readDealerCustomerView();
    return dealer ? { status: 'ready', dealer } : { status: 'loading' };
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void preloadDealerCustomerListings().catch(() => {});
    getDealerCustomerView().then(result => {
      if (!active || result === undefined) return;
      setView(result ? { status: 'ready', dealer: result } : { status: 'ineligible' });
    }).catch(() => {
      if (active) setView(previous => previous.status === 'ready' ? previous : { status: 'error' });
    });
    return () => { active = false; };
  }, [attempt]);

  const Listings = loadedListings ?? LazyListings;
  return (
    <main
      className="min-h-[100dvh] bg-[#1E1E1E] px-5 pb-36 text-white"
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
    >
      <div className="mx-auto w-full max-w-md space-y-4">
        {!showListings && <SwitchPillButton label="Switch to dealer" onClick={() => navigate(dashboardPath, { replace: true })} />}
        {view.status === 'ready' && (
          <DealershipCard
            dealer={view.dealer}
            isHourly={false}
            prioritizePhoto
            onClick={() => setShowListings(true)}
          />
        )}
        {view.status === 'loading' && (
          <div role="status" aria-label="Loading dealership" className="aspect-[16/11] animate-pulse rounded-2xl bg-[#252525]" />
        )}
        {view.status === 'ineligible' && (
          <p className="text-center text-sm text-gray-400">Customer view is available once your dealership is approved.</p>
        )}
        {view.status === 'error' && (
          <div className="text-center">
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
      </div>
      {showListings && view.status === 'ready' && (
        <Suspense fallback={null}>
          <Listings dealer={view.dealer} onBack={() => setShowListings(false)} />
        </Suspense>
      )}
    </main>
  );
}
