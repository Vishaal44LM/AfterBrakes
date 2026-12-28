import { Suspense, useRef, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Search, CalendarCheck, Heart, User } from 'lucide-react';
import FloatingBottomNav from '../components/common/FloatingBottomNav';
import { loadCustomerBookings, readCachedBookings, type Booking } from '../services/customerBookings';
import {
  canRatePoolingBooking, getCustomerPoolingBookings, getExploreMode, getPoolingChats, getPoolingProfile,
  readCachedCustomerPoolingBookings, type PoolingBooking,
} from '../services/poolingService';
import TripRatingModal, { isBookingTripEnded } from '../components/customer/TripRatingModal';
import PoolingRatingModal from '../components/pooling/PoolingRatingModal';

function ChatNavIcon({ size = 20, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

type TripToRate = { kind: 'rental'; booking: Booking } | { kind: 'pooling'; booking: PoolingBooking };

const ASK_WITHIN_MS = 14 * 24 * 60 * 60 * 1000;

/** The most recent finished trip that has not been rated, skipped or put off. Older trips can still be rated in Bookings. */
function findTripToRate(): TripToRate | undefined {
  const now = Date.now();
  const putOff = (id: string) => localStorage.getItem(`ab_dismissed_rate_${id}`) === 'true';
  const rentals = readCachedBookings()
    .filter(b => isBookingTripEnded(b) && b.status?.toUpperCase() !== 'CANCELLED' && !b.rated && !b.ratingSkipped && !putOff(b.id))
    .map(booking => ({ kind: 'rental' as const, booking, endedAt: Date.parse(`${String(booking.endDate || '').slice(0, 10)}T23:59:59+05:30`) }));
  const rides = readCachedCustomerPoolingBookings()
    .filter(b => canRatePoolingBooking(b, now) && !b.ratingSkipped && !putOff(b.id))
    .map(booking => ({ kind: 'pooling' as const, booking, endedAt: booking.endsAt! }));
  return [...rentals, ...rides]
    .filter(trip => now - trip.endedAt < ASK_WITHIN_MS)
    .sort((a, b) => b.endedAt - a.endedAt)[0];
}

export default function MainLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef<HTMLElement>(null);
  const [accountDeleteOpen, setAccountDeleteOpen] = useState(false);
  const [ratingPrompt, setRatingPrompt] = useState<TripToRate | null>(null);
  const [exploreMode, setExploreModeState] = useState<'rentals' | 'pooling'>(() => getExploreMode());

  useEffect(() => {
    const syncMode = () => setExploreModeState(getExploreMode());
    window.addEventListener('ab_explore_mode_sync', syncMode);
    window.addEventListener('storage', syncMode);
    return () => {
      window.removeEventListener('ab_explore_mode_sync', syncMode);
      window.removeEventListener('storage', syncMode);
    };
  }, []);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [location.pathname]);

  // Ask about one finished trip each time the app is opened. Never over Bookings, where it can be rated anyway, or a chat.
  useEffect(() => {
    if (location.pathname === '/bookings' || location.pathname === '/chat') {
      setRatingPrompt(null);
      return;
    }
    const check = () => {
      if (!localStorage.getItem('token') || sessionStorage.getItem('ab_rating_prompted')) return;
      const next = findTripToRate();
      if (!next) return;
      sessionStorage.setItem('ab_rating_prompted', 'true');
      setRatingPrompt(next);
    };
    check();
    window.addEventListener('ab_check_ratings', check);
    return () => window.removeEventListener('ab_check_ratings', check);
  }, [location.pathname]);

  const lastWarmAtRef = useRef(0);
  const firstWarmRef = useRef(true);

  useEffect(() => {
    const warmTabs = () => {
      if (!localStorage.getItem('token')) return;
      const now = Date.now();
      if (now - lastWarmAtRef.current < 5000) return;
      lastWarmAtRef.current = now;
      if (window.location.pathname !== '/bookings') {
        const loaded = Promise.allSettled([loadCustomerBookings(), getCustomerPoolingBookings()]);
        // Only when the app opens: later refreshes run while someone may be filling in a form.
        if (firstWarmRef.current) void loaded.then(() => window.dispatchEvent(new Event('ab_check_ratings')));
        firstWarmRef.current = false;
      }
      if (window.location.pathname !== '/chat') {
        void getPoolingChats().catch(() => {});
      }
      void getPoolingProfile().catch(() => {});
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') warmTabs();
    };
    const warmup = setTimeout(warmTabs, 40);
    window.addEventListener('focus', warmTabs);
    window.addEventListener('ab_pooling_updated', warmTabs);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearTimeout(warmup);
      window.removeEventListener('focus', warmTabs);
      window.removeEventListener('ab_pooling_updated', warmTabs);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const isPoolingNav = exploreMode === 'pooling' || location.pathname === '/chat';

  const navItems = [
    { to: '/explore', label: 'Explore', icon: Search },
    { to: '/bookings', label: 'Bookings', icon: CalendarCheck },
    isPoolingNav
      ? { to: '/chat', label: 'Chat', icon: ChatNavIcon }
      : { to: '/wishlists', label: 'Wishlists', icon: Heart },
    { to: '/profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#1E1E1E] text-white font-sans flex flex-col">
      <main ref={mainRef} className="flex-1 pb-24 md:pb-28">
        <Suspense fallback={<div role="status" className="mx-auto max-w-md px-5 py-6 text-sm text-gray-400">Loading…</div>}>
          <Outlet context={setAccountDeleteOpen} />
        </Suspense>
      </main>

      {/* Floating Bottom Navigation */}
      <FloatingBottomNav
        hidden={accountDeleteOpen}
        activeKey={
          navItems.find((item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`))?.to ||
          '/explore'
        }
        onSelect={(to) => {
          if (location.pathname !== to) {
            navigate(to);
          }
        }}
        items={navItems.map((item) => {
          const Icon = item.icon;
          return {
            key: item.to,
            label: item.label,
            renderIcon: (isActive) => (
              <Icon size={20} className={`mb-1 transition-colors duration-150 ${isActive ? 'text-[#2B5CE0]' : 'text-gray-400'}`} />
            ),
          };
        })}
      />

      {ratingPrompt?.kind === 'rental' && (
        <TripRatingModal booking={ratingPrompt.booking} onClose={() => setRatingPrompt(null)} />
      )}
      {ratingPrompt?.kind === 'pooling' && (
        <PoolingRatingModal booking={ratingPrompt.booking} onClose={() => setRatingPrompt(null)} />
      )}
    </div>
  );
}
