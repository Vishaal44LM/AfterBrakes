import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import Auth from './pages/Auth';
import ErrorBoundary from './components/common/ErrorBoundary';
import CookieBanner from './components/common/CookieBanner';
import ModalScrollLock from './components/common/ModalScrollLock';
import ScrollToTop from './components/common/ScrollToTop';
import NotFound from './pages/NotFound';
import MainLayout from './layouts/MainLayout';
import Explore from './pages/main/Explore';

import { RouteSeo } from './utils/seo';
import {
  getSavedAccountPhone,
  getSavedUniversityEmail,
  seedExploreMode,
  syncSavedAccountPhone,
  syncSavedUniversityEmail,
} from './services/poolingService';
import { warmLiveFuelPrices } from './utils/fuelPricing';
import { rememberPostAuthPath } from './utils/authRedirect';

const MarketplaceLayout = lazy(() => import('./layouts/MarketplaceLayout'));
const DealerOnboarding = lazy(() => import('./pages/dealer/DealerOnboarding'));
const PoolingOnboarding = lazy(() => import('./pages/pooling/PoolingOnboarding'));
const Bookings = lazy(() => import('./pages/main/Bookings'));
const Wishlists = lazy(() => import('./pages/main/Wishlists'));
const Chat = lazy(() => import('./pages/main/Chat'));
const Profile = lazy(() => import('./pages/main/Profile'));
const LegalPage = lazy(() => import('./pages/main/LegalPage'));
const DealerDashboard = lazy(() => import('./pages/dealer/DealerDashboard'));
const PoolingDashboard = lazy(() => import('./pages/pooling/PoolingDashboard'));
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

function getAuthToken() {
  try {
    return localStorage.getItem('token');
  } catch {
    return null;
  }
}

// Route guard: only allow authenticated users; strictly isolates admin account to /admin
function ProtectedRoute({ children, adminOnly = false }: { children: React.ReactNode; adminOnly?: boolean }) {
  const token = useSyncExternalStore(subscribeToAccountChanges, getAuthToken);
  const { pathname, search } = useLocation();
  const startedAsGuest = useRef(!token);
  // Bring guests back here after sign-in, but not someone who has just signed out of this page.
  useState(() => {
    if (startedAsGuest.current && !adminOnly) rememberPostAuthPath(pathname + search);
  });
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

// Public entry pages open Explore in the matching mode; signing in is only needed to book or host.
function ExploreEntry({ mode }: { mode: 'rentals' | 'pooling' }) {
  useState(() => seedExploreMode(mode));
  return <Explore />;
}

// OAuth callbacks must finish before redirecting to the account home.
function PublicAuthRoute({ children }: { children: React.ReactNode }) {
  const token = useSyncExternalStore(subscribeToAccountChanges, getAuthToken);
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
    const applyDarkChrome = () => {
      if (document.documentElement.classList.contains('startup-active')) return;
      document.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.remove());
      ['', '(prefers-color-scheme: light)', '(prefers-color-scheme: dark)'].forEach((mq) => {
        const meta = document.createElement('meta');
        meta.setAttribute('name', 'theme-color');
        if (mq) meta.setAttribute('media', mq);
        meta.setAttribute('content', '#1E1E1E');
        document.head.appendChild(meta);
      });
      document.documentElement.style.backgroundColor = '#1E1E1E';
      document.body.style.backgroundColor = '#1E1E1E';
    };
    applyDarkChrome();
    warmLiveFuelPrices();
    window.addEventListener('ab_startup_finished', applyDarkChrome);
    const request = new AbortController();
    if (!token) {
      fetch(`${API_URL}/health`, { signal: request.signal }).catch(() => {});
      return () => {
        window.removeEventListener('ab_startup_finished', applyDarkChrome);
        request.abort();
      };
    }

    fetch(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: request.signal,
    }).then(response => {
      if (response.status === 401 && !request.signal.aborted) {
        try { localStorage.removeItem('token'); localStorage.removeItem('user'); sessionStorage.clear(); } catch {}
        window.dispatchEvent(new CustomEvent('ab_auth_sync'));
        return null;
      }
      if (response.status === 403 && !request.signal.aborted) {
        try { localStorage.clear(); sessionStorage.clear(); } catch {}
        window.dispatchEvent(new CustomEvent('ab_auth_sync'));
        window.location.href = '/auth?error=AccountTerminated';
        return null;
      }
      return response.ok ? response.json() : null;
    }).then(authData => {
      if (!authData || request.signal.aborted || localStorage.getItem('token') !== token) return;
      const isApproved = Boolean(authData.isDealer && authData.applicationStatus === 'APPROVED');
      const isPending = Boolean(authData.isPendingReview || authData.applicationStatus === 'PENDING_REVIEW');
      const serverPhone = typeof authData.phone === 'string' ? authData.phone.trim() : '';
      const serverUniEmail = typeof authData.universityEmail === 'string' ? authData.universityEmail.trim().toLowerCase() : '';
      const serverCollegeName = typeof authData.collegeName === 'string' ? authData.collegeName.trim() : '';
      const serverCollegeIdFrontUrl = typeof authData.collegeIdFrontUrl === 'string' ? authData.collegeIdFrontUrl.trim() : '';
      const serverCollegeIdBackUrl = typeof authData.collegeIdBackUrl === 'string' ? authData.collegeIdBackUrl.trim() : '';
      const prevUser = JSON.parse(localStorage.getItem('user') || '{}');
      const updatedUser = {
        ...prevUser,
        id: authData.id || prevUser.id,
        email: authData.email || prevUser.email,
        name: authData.name || prevUser.name,
        ...(serverPhone ? { phone: serverPhone } : {}),
        ...(serverUniEmail ? { universityEmail: serverUniEmail } : {}),
        ...(serverCollegeName ? { collegeName: serverCollegeName } : {}),
        ...(serverCollegeIdFrontUrl ? { collegeIdFrontUrl: serverCollegeIdFrontUrl } : {}),
        ...(serverCollegeIdBackUrl ? { collegeIdBackUrl: serverCollegeIdBackUrl } : {}),
        role: isApproved ? 'DEALER' : 'CUSTOMER',
        isDealer: isApproved,
        isPendingReview: isPending,
        applicationStatus: isApproved ? 'APPROVED' : isPending ? 'PENDING_REVIEW' : null,
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));

      if (authData.name || serverPhone || serverUniEmail || serverCollegeName || serverCollegeIdFrontUrl || serverCollegeIdBackUrl) {
        try {
          const previous = JSON.parse(localStorage.getItem('ab_user_profile') || '{}');
          localStorage.setItem(
            'ab_user_profile',
            JSON.stringify({
              ...previous,
              ...(authData.name ? { name: authData.name } : {}),
              ...(authData.email ? { email: authData.email } : {}),
              ...(serverPhone ? { phone: serverPhone } : {}),
              ...(serverUniEmail ? { universityEmail: serverUniEmail } : {}),
              ...(serverCollegeName ? { collegeName: serverCollegeName } : {}),
              ...(serverCollegeIdFrontUrl ? { collegeIdFrontUrl: serverCollegeIdFrontUrl } : {}),
              ...(serverCollegeIdBackUrl ? { collegeIdBackUrl: serverCollegeIdBackUrl } : {}),
            })
          );
        } catch {}
      }

      if (!serverPhone) {
        const localPhone = getSavedAccountPhone();
        if (localPhone) {
          void syncSavedAccountPhone(localPhone, authData.name || prevUser.name);
        }
      }
      if (!serverUniEmail) {
        const localUni = getSavedUniversityEmail();
        if (localUni) {
          void syncSavedUniversityEmail(localUni, authData.name || prevUser.name);
        }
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
    return () => {
      window.removeEventListener('ab_startup_finished', applyDarkChrome);
      request.abort();
    };
  }, [token]);

  return null;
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
        <ModalScrollLock />
        <ScrollToTop />
        <CookieBanner />
        <Suspense fallback={<div role="status" className="flex min-h-[100dvh] items-center justify-center text-sm text-gray-300">Loading…</div>}>
          <DealerLaunchRoute>
            <Routes>
              <Route path="/auth" element={<PublicAuthRoute><Auth /></PublicAuthRoute>} />
              <Route path="/dealer/onboard" element={<NonAdminRoute><ProtectedRoute><DealerOnboarding /></ProtectedRoute></NonAdminRoute>} />
              <Route path="/dealer/dashboard" element={<NonAdminRoute><ProtectedRoute><DealerDashboard /></ProtectedRoute></NonAdminRoute>} />
              <Route path="/pooling/onboard" element={<NonAdminRoute><ProtectedRoute><PoolingOnboarding /></ProtectedRoute></NonAdminRoute>} />
              <Route path="/pooling/dashboard" element={<NonAdminRoute><ProtectedRoute><PoolingDashboard /></ProtectedRoute></NonAdminRoute>} />
              <Route path="/pooling/ride/:rideId" element={<NonAdminRoute><SharedPoolingRide /></NonAdminRoute>} />
              <Route element={<NonAdminRoute><MarketplaceLayout /></NonAdminRoute>}>
                <Route path="/shop/:dealerId" element={<SharedDealerShop />} />
              </Route>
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
                  <Route element={<MainLayout />}>
                    <Route path="/explore" element={<Explore />} />
                    <Route path="/student-pooling" element={<ExploreEntry key="pooling" mode="pooling" />} />
                    <Route path="/car-bike-rentals" element={<ExploreEntry key="rentals" mode="rentals" />} />
                    <Route path="/bookings" element={<ProtectedRoute><Bookings /></ProtectedRoute>} />
                    <Route path="/wishlists" element={<ProtectedRoute><Wishlists /></ProtectedRoute>} />
                    <Route path="/chat" element={<ProtectedRoute><Chat /></ProtectedRoute>} />
                    <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                  </Route>
                </Route>
              </Route>
              <Route path="/" element={<Navigate to={accountHome()} replace />} />
              <Route path="/404" element={<NotFound />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </DealerLaunchRoute>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
