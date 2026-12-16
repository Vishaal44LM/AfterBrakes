import { Suspense, useRef, useEffect, useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { Search, CalendarCheck, Heart, User } from 'lucide-react';
import { loadCustomerBookings } from '../services/customerBookings';
import { getCustomerPoolingBookings, getExploreMode, getPoolingChats, getPoolingProfile } from '../services/poolingService';
import TripRatingModal, { isBookingTripEnded, deduplicateBookings, type RatingBooking } from '../components/customer/TripRatingModal';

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

export default function MainLayout() {
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const [accountDeleteOpen, setAccountDeleteOpen] = useState(false);
  const [ratingBooking, setRatingBooking] = useState<RatingBooking | null>(null);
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

  // Check for ended trips to prompt customer rating modal on initial app open
  useEffect(() => {
    // If the customer is on the bookings page, never auto-show the rating popup modal
    // Customer can rate manually from the car card on the bookings page
    if (location.pathname === '/bookings') {
      setRatingBooking(null);
      return;
    }

    const checkPendingRatings = () => {
      try {
        const raw = localStorage.getItem('ab_bookings');
        if (!raw) return;
        const rawBookings = JSON.parse(raw);
        if (!Array.isArray(rawBookings)) return;

        const bookings = deduplicateBookings(rawBookings);

        // Find first booking whose trip has ended and has not been rated or dismissed
        const unrated = bookings.find((b: any) => 
          isBookingTripEnded(b) && 
          !b.rated && 
          localStorage.getItem(`ab_dismissed_rate_${b.id}`) !== 'true' &&
          sessionStorage.getItem(`ab_dismissed_rate_${b.id}`) !== 'true'
        );

        if (unrated) {
          setRatingBooking(unrated);
        } else {
          setRatingBooking(null);
        }
      } catch {}
    };

    checkPendingRatings();

    window.addEventListener('ab_check_ratings', checkPendingRatings);
    return () => window.removeEventListener('ab_check_ratings', checkPendingRatings);
  }, [location.pathname]);

  const lastWarmAtRef = useRef(0);

  useEffect(() => {
    const warmTabs = () => {
      if (!localStorage.getItem('token')) return;
      const now = Date.now();
      if (now - lastWarmAtRef.current < 5000) return;
      lastWarmAtRef.current = now;
      if (window.location.pathname !== '/bookings') {
        void loadCustomerBookings().catch(() => {});
        void getCustomerPoolingBookings().catch(() => {});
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
      <nav
        hidden={accountDeleteOpen}
        className="fixed left-0 right-0 z-50 px-4 pointer-events-none"
        style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}
      >
        <div className="max-w-[340px] mx-auto bg-[#1C1C1C] rounded-[2rem] p-1.5 border border-gray-800 shadow-2xl pointer-events-auto">
          <ul className="flex justify-between items-center">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to} className="flex-1">
                  <NavLink to={item.to} className="w-full block touch-manipulation">
                    {({ isActive }) => (
                      <div
                        className={`w-full flex flex-col items-center justify-center py-2 px-1 rounded-[1.5rem] transition-colors duration-75 active:scale-95 ${
                          isActive ? 'bg-[#2A2A2A]' : 'hover:bg-[#252525]'
                        }`}
                      >
                        <Icon 
                          size={20} 
                          className={`mb-1 ${isActive ? 'text-[#2B5CE0]' : 'text-gray-400'}`} 
                        />
                        <span 
                          className={`text-[10px] font-medium ${
                            isActive ? 'text-white' : 'text-gray-400'
                          }`}
                        >
                          {item.label}
                        </span>
                      </div>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>

      {/* Minimalist Compact Rating Popup after Drive Ends */}
      {location.pathname !== '/bookings' && ratingBooking && (
        <TripRatingModal
          isOpen={Boolean(ratingBooking)}
          booking={ratingBooking}
          onClose={() => setRatingBooking(null)}
          onRated={() => {
            setRatingBooking(null);
            // Broadcast event so any views update
            window.dispatchEvent(new CustomEvent('ab_dealer_rated'));
          }}
        />
      )}
    </div>
  );
}
