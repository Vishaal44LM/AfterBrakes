import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import Auth from './pages/Auth';
import ErrorBoundary from './components/common/ErrorBoundary';
import CookieBanner from './components/common/CookieBanner';
import ScrollToTop from './components/common/ScrollToTop';
import NotFound from './pages/NotFound';
import PublicLanding from './pages/PublicLanding';
import DealerOnboarding from './pages/dealer/DealerOnboarding';
import PoolingOnboarding from './pages/pooling/PoolingOnboarding';
import MarketplaceLayout from './layouts/MarketplaceLayout';
import MainLayout from './layouts/MainLayout';
import Explore from './pages/main/Explore';
import Bookings from './pages/main/Bookings';
import Wishlists from './pages/main/Wishlists';
import Chat from './pages/main/Chat';
import Profile from './pages/main/Profile';
import LegalPage from './pages/main/LegalPage';
import DealerDashboard from './pages/dealer/DealerDashboard';
import PoolingDashboard from './pages/pooling/PoolingDashboard';

import { RouteSeo } from './utils/seo';

const PaymentPlaceholder = lazy(() => import('./pages/main/PaymentPlaceholder'));
const SharedPoolingRide = lazy(() => import('./pages/pooling/SharedPoolingRide'));
const SharedDealerShop = lazy(() => import('./pages/explore/SharedDealerShop'));
const InvoicePreview = lazy(() => import('./pages/InvoicePreview'));
const AdminPortal = lazy(() => import('./pages/admin/AdminPortal'));

const dealerListings = '/dealer/dashboard?tab=listings';
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

// Admin check helper
const isAdminUser = (): boolean => {
  try {
    const authEmail = localStorage.getItem('auth_email') || '';
    const userStr = localStorage.getItem('user');
    const u = userStr ? JSON.parse(userStr) : {};
    const email = (authEmail || u?.email || '').trim().toLowerCase();
    return email === 'afterbrakes@gmail.com';
  } catch {
    return false;
  }
};

// Route guard: only allow authenticated users; strictly isolates admin account to /admin
function ProtectedRoute({ children, adminOnly = false }: { children: React.ReactNode; adminOnly?: boolean }) {
  const token = localStorage.getItem('token');
  if (!token) {
    return <Navigate to="/auth" replace />;
  }
  const isAdmin = isAdminUser();
  if (isAdmin && !adminOnly) {
    return <Navigate to="/admin" replace />;
  }
  if (!isAdmin && adminOnly) {
    return <Navigate to="/explore" replace />;
  }
  return <>{children}</>;
}

// Blocks admin account from customer/dealer pages
function NonAdminRoute({ children }: { children: React.ReactNode }) {
  if (isAdminUser()) {
    return <Navigate to="/admin" replace />;
  }
  return <>{children}</>;
}

// A dealer who has submitted onboarding (PENDING_REVIEW or APPROVED) can access their dashboard
function hasOnboardedDealership() {
  try {
    const token = localStorage.getItem('token');
    if (!token) return false;
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const status = user?.applicationStatus;
    return status === 'APPROVED' || status === 'PENDING_REVIEW';
  } catch {
    return false;
  }
}

function subscribeToAccountChanges(notify: () => void) {
  window.addEventListener('ab_auth_sync', notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener('ab_auth_sync', notify);
    window.removeEventListener('storage', notify);
  };
}

function accountHome() {
  if (isAdminUser()) return '/admin';
  return hasOnboardedDealership() ? dealerListings : '/explore';
}

function DealerLaunchRoute({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const [entry] = useState(location);
  const onboarded = useSyncExternalStore(subscribeToAccountChanges, hasOnboardedDealership);
  const restoredDealerScreen =
    (location.pathname === '/dealer/dashboard' && new URLSearchParams(location.search).get('tab') !== 'listings')
    || (location.pathname === '/dealer/onboard' && !location.search);
  if (location === entry && restoredDealerScreen && onboarded && !isAdminUser()) {
    return <Navigate to={dealerListings} replace />;
  }
  return children;
}

function CustomerMarketplaceRoute() {
  const isOnboardedDealer = useSyncExternalStore(subscribeToAccountChanges, hasOnboardedDealership);
  return isOnboardedDealer ? <Navigate to={dealerListings} replace /> : <Outlet />;
}

// OAuth callbacks must finish before redirecting to the account home.
function PublicAuthRoute({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('token');
  const isOAuthCallback =
    window.location.search.includes('token=') ||
    window.location.search.includes('error=') ||
    window.location.search.includes('google_otp=');
  if (token && !isOAuthCallback) {
    return <Navigate to={accountHome()} replace />;
  }
  return <>{children}</>;
}

function SessionSync() {
  useLocation();
  const token = localStorage.getItem('token');

  useEffect(() => {
    if (!document.documentElement.classList.contains('startup-active')) {
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) themeMeta.setAttribute('content', '#1E1E1E');
      document.documentElement.style.backgroundColor = '#1E1E1E';
      document.body.style.backgroundColor = '#1E1E1E';
    }
    const request = new AbortController();
    if (!token) {
      fetch(`${API_URL}/health`, { signal: request.signal }).catch(() => {});
      return () => request.abort();
    }

    fetch(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: request.signal,
    }).then(response => {
      if (response.status === 403 && !request.signal.aborted) {
        try { localStorage.clear(); sessionStorage.clear(); } catch {}
        window.location.href = '/auth?error=AccountTerminated';
        return null;
      }
      return response.ok ? response.json() : null;
    }).then(authData => {
      if (!authData || request.signal.aborted || localStorage.getItem('token') !== token) return;
      const isApproved = Boolean(authData.isDealer && authData.applicationStatus === 'APPROVED');
      const isPending = Boolean(authData.isPendingReview || authData.applicationStatus === 'PENDING_REVIEW');
      const prevUser = JSON.parse(localStorage.getItem('user') || '{}');
      const updatedUser = {
        ...prevUser,
        id: authData.id || prevUser.id,
        email: authData.email || prevUser.email,
        name: authData.name || prevUser.name,
        role: isApproved ? 'DEALER' : 'CUSTOMER',
        isDealer: isApproved,
        isPendingReview: isPending,
        applicationStatus: isApproved ? 'APPROVED' : isPending ? 'PENDING_REVIEW' : null,
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));

      if (authData.name) {
        try {
          const previous = JSON.parse(localStorage.getItem('ab_user_profile') || '{}');
          localStorage.setItem('ab_user_profile', JSON.stringify({ ...previous, name: authData.name, email: authData.email }));
        } catch {}
      }

      const dealer = authData.dealer;
      const activeBranch = localStorage.getItem('ab_active_branch_id');
      if (isApproved && dealer && (!activeBranch || activeBranch === dealer.id)) {
        localStorage.setItem('ab_dealer_profile', JSON.stringify(dealer));
        if (dealer.shopPhoto) localStorage.setItem('ab_dealer_shop_photo', dealer.shopPhoto);
        if (dealer.id && !activeBranch) localStorage.setItem('ab_active_branch_id', dealer.id);
      } else if (isPending && dealer) {
        localStorage.setItem('ab_dealer_profile', JSON.stringify({ ...dealer, applicationStatus: 'PENDING_REVIEW' }));
        if (dealer.shopPhoto) localStorage.setItem('ab_dealer_shop_photo', dealer.shopPhoto);
        if (dealer.id && !activeBranch) localStorage.setItem('ab_active_branch_id', dealer.id);
      } else if (!isApproved && !isPending) {
        localStorage.removeItem('ab_dealer_profile');
        localStorage.removeItem('ab_dealer_identity');
        localStorage.removeItem('ab_dealer_shop_photo');
        localStorage.removeItem('ab_active_branch_id');
        localStorage.removeItem('ab_dealer_branches');
        localStorage.removeItem('ab_has_completed_onboarding');
      }
      try {
        sessionStorage.setItem('ab_auth_me_at', String(Date.now()));
      } catch {}
      window.dispatchEvent(new CustomEvent('ab_auth_sync', { detail: { updatedUser, authData } }));
    }).catch(() => {});
    return () => request.abort();
  }, [token]);

  return null;
}

function HomeEntryRoute() {
  if (localStorage.getItem('token')) {
    return <Navigate to={accountHome()} replace />;
  }
  return <PublicLanding mode="home" />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <RouteSeo />
        <div
          aria-hidden="true"
          className="fixed inset-x-0 top-0 z-[70] bg-[#1E1E1E] pointer-events-none"
          style={{ height: 'env(safe-area-inset-top, 0px)' }}
        />
        <SessionSync />
        <ScrollToTop />
        <CookieBanner />
        <Suspense fallback={<div role="status" className="flex min-h-[100dvh] items-center justify-center text-sm text-gray-300">Loading…</div>}>
          <DealerLaunchRoute>
            <Routes>
              <Route path="/auth" element={<PublicAuthRoute><Auth /></PublicAuthRoute>} />
              <Route path="/dealer/onboard" element={<NonAdminRoute><DealerOnboarding /></NonAdminRoute>} />
              <Route path="/dealer/dashboard" element={<NonAdminRoute><DealerDashboard /></NonAdminRoute>} />
              <Route path="/pooling/onboard" element={<NonAdminRoute><ProtectedRoute><PoolingOnboarding /></ProtectedRoute></NonAdminRoute>} />
              <Route path="/pooling/dashboard" element={<NonAdminRoute><ProtectedRoute><PoolingDashboard /></ProtectedRoute></NonAdminRoute>} />
              <Route path="/pooling/ride/:rideId" element={<NonAdminRoute><SharedPoolingRide /></NonAdminRoute>} />
              <Route element={<NonAdminRoute><MarketplaceLayout /></NonAdminRoute>}>
                <Route path="/shop/:dealerId" element={<SharedDealerShop />} />
              </Route>
              <Route path="/car-bike-rentals" element={<PublicLanding mode="rentals" />} />
              <Route path="/student-pooling" element={<PublicLanding mode="pooling" />} />
              <Route path="/privacy-policy" element={<Navigate to="/legal" replace />} />
              <Route path="/terms-and-conditions" element={<Navigate to="/legal" replace />} />
              <Route path="/invoice-preview" element={<NonAdminRoute><InvoicePreview /></NonAdminRoute>} />
              <Route path="/admin" element={<ProtectedRoute adminOnly><AdminPortal /></ProtectedRoute>} />
              <Route path="/legal" element={<LegalPage side="customer" />} />
              <Route path="/dealer/legal" element={<LegalPage side="dealer" />} />
              <Route path="/pooling/legal" element={<LegalPage side="pooling" />} />
              <Route element={<NonAdminRoute><CustomerMarketplaceRoute /></NonAdminRoute>}>
                <Route element={<MarketplaceLayout />}>
                  <Route path="/payment" element={<PaymentPlaceholder />} />
                  <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
                    <Route path="/explore" element={<Explore />} />
                    <Route path="/bookings" element={<Bookings />} />
                    <Route path="/wishlists" element={<Wishlists />} />
                    <Route path="/chat" element={<Chat />} />
                    <Route path="/profile" element={<Profile />} />
                  </Route>
                </Route>
              </Route>
              <Route path="/" element={<HomeEntryRoute />} />
              <Route path="/404" element={<NotFound />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </DealerLaunchRoute>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
