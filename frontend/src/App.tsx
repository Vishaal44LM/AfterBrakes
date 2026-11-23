import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Preloader from './pages/Preloader';
import Auth from './pages/Auth';
import MainLayout from './layouts/MainLayout';
import Explore from './pages/main/Explore';
import Bookings from './pages/main/Bookings';
import Wishlists from './pages/main/Wishlists';
import Profile from './pages/main/Profile';
import PaymentPlaceholder from './pages/main/PaymentPlaceholder';
import LegalPage from './pages/main/LegalPage';
import DealerOnboarding from './pages/dealer/DealerOnboarding';
import DealerDashboard from './pages/dealer/DealerDashboard';
import InvoicePreview from './pages/InvoicePreview';
import AdminPortal from './pages/admin/AdminPortal';
import NotFound from './pages/NotFound';
import { WishlistProvider } from './context/WishlistContext';
import { DeliveryProvider } from './context/DeliveryContext';
import DeliveryMapModal from './components/explore/DeliveryMapModal';
import ErrorBoundary from './components/common/ErrorBoundary';
import CookieBanner from './components/common/CookieBanner';
import ScrollToTop from './components/common/ScrollToTop';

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

// Public auth guard: logged-in users are redirected directly to /admin (for admin) or /explore unless handling OAuth callback
function PublicAuthRoute({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('token');
  const isOAuthCallback =
    window.location.search.includes('token=') ||
    window.location.search.includes('error=') ||
    window.location.search.includes('google_otp=');
  if (token && !isOAuthCallback) {
    return <Navigate to={isAdminUser() ? '/admin' : '/explore'} replace />;
  }
  return <>{children}</>;
}

function App() {
  const [loading, setLoading] = useState(true);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    // If we are returning from Google OAuth, skip the preloader
    if (window.location.search.includes('token=') || window.location.search.includes('error=')) {
      setLoading(false);
      document.documentElement.classList.add('app-loaded');
      document.body.classList.add('app-loaded');
      document.documentElement.style.backgroundColor = '#1E1E1E';
      document.body.style.backgroundColor = '#1E1E1E';
      const metaThemeColor = document.querySelector('meta[name="theme-color"]');
      if (metaThemeColor) {
        metaThemeColor.setAttribute('content', '#1E1E1E');
      }
      return;
    }

    // Silently ping backend health endpoint in the background to warm up Render instance
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
    fetch(`${apiUrl}/health`).catch(() => {});

    // Eagerly prefetch and synchronize user + dealer status in background during preloader
    const token = localStorage.getItem('token');
    if (token) {
      Promise.allSettled([
        fetch(`${apiUrl}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` }
        }).then(r => r.ok ? r.json() : null),
        fetch(`${apiUrl}/dealer/me`, {
          headers: { Authorization: `Bearer ${token}` }
        }).then(r => r.ok ? r.json() : null)
      ]).then(([authRes, dealerRes]) => {
        const authData = authRes.status === 'fulfilled' ? authRes.value : null;
        const dealerData = dealerRes.status === 'fulfilled' ? dealerRes.value : null;

        if (authData) {
          const isApproved = Boolean(authData.isDealer && authData.applicationStatus === 'APPROVED');
          const isPending = Boolean(
            authData.isPendingReview ||
            authData.applicationStatus === 'PENDING_REVIEW' ||
            dealerData?.isPendingReview ||
            dealerData?.dealer?.applicationStatus === 'PENDING_REVIEW'
          );

          const userRaw = localStorage.getItem('user');
          const prevUser = userRaw ? JSON.parse(userRaw) : {};

          const updatedUser = {
            ...prevUser,
            id: authData.id || prevUser.id,
            email: authData.email || prevUser.email,
            name: authData.name || prevUser.name,
            role: isApproved ? 'DEALER' : 'CUSTOMER',
            isDealer: isApproved,
            isPendingReview: isPending,
            applicationStatus: isApproved ? 'APPROVED' : (isPending ? 'PENDING_REVIEW' : null),
          };
          localStorage.setItem('user', JSON.stringify(updatedUser));

          if (authData.name) {
            try {
              const rawProfile = localStorage.getItem('ab_user_profile');
              const prevProfile = rawProfile ? JSON.parse(rawProfile) : {};
              localStorage.setItem('ab_user_profile', JSON.stringify({ ...prevProfile, name: authData.name, email: authData.email }));
            } catch {}
          }

          if (isApproved && (authData.dealer || dealerData?.dealer)) {
            const d = dealerData?.dealer || authData.dealer;
            localStorage.setItem('ab_dealer_profile', JSON.stringify(d));
            if (d.shopPhoto) localStorage.setItem('ab_dealer_shop_photo', d.shopPhoto);
            if (d.id && !localStorage.getItem('ab_active_branch_id')) localStorage.setItem('ab_active_branch_id', d.id);
          } else if (isPending && (dealerData?.dealer || authData.dealer)) {
            const d = dealerData?.dealer || authData.dealer;
            localStorage.setItem('ab_dealer_profile', JSON.stringify({ ...d, applicationStatus: 'PENDING_REVIEW' }));
          } else if (!isApproved && !isPending) {
            localStorage.removeItem('ab_dealer_profile');
            localStorage.removeItem('ab_dealer_identity');
            localStorage.removeItem('ab_dealer_shop_photo');
            localStorage.removeItem('ab_active_branch_id');
            localStorage.removeItem('ab_dealer_branches');
            localStorage.removeItem('ab_has_completed_onboarding');
          }

          window.dispatchEvent(new CustomEvent('ab_auth_sync', { detail: { updatedUser, authData, dealerData } }));
        }
      }).catch(() => {});
    }

    // Hold preloader for smooth entrance (700ms) and comfortable rest,
    // then trigger smooth exit fade at 1650ms.
    // Background and theme-color stay blue during the fade so no black flash or border appears.
    const exitTimer = setTimeout(() => {
      setIsExiting(true);
    }, 1650);

    // Completely unmount after the 500ms exit fade completes (2150ms total),
    // then seamlessly switch background and theme-color to app dark #1E1E1E
    const doneTimer = setTimeout(() => {
      setLoading(false);
      document.documentElement.classList.add('app-loaded');
      document.body.classList.add('app-loaded');
      document.documentElement.style.backgroundColor = '#1E1E1E';
      document.body.style.backgroundColor = '#1E1E1E';
      const metaThemeColor = document.querySelector('meta[name="theme-color"]');
      if (metaThemeColor) {
        metaThemeColor.setAttribute('content', '#1E1E1E');
      }
    }, 2150);
    
    return () => {
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  return (
    <ErrorBoundary>
      {loading && <Preloader isExiting={isExiting} />}
      <div
        style={{
          opacity: loading && !isExiting ? 0 : 1,
          transition: 'opacity 400ms ease-in-out',
          backgroundColor: loading ? '#2B5CE0' : undefined
        }}
      >
        <WishlistProvider>
          <DeliveryProvider>
            <DeliveryMapModal />
            <BrowserRouter>
              {/* Global scroll-to-top handler on route changes */}
              <ScrollToTop />
              {/* Global one-time cookie consent banner (only renders after preloader finishes) */}
              {!loading && <CookieBanner />}
              <Routes>
                <Route path="/auth" element={<PublicAuthRoute><Auth /></PublicAuthRoute>} />
                <Route path="/payment" element={<NonAdminRoute><PaymentPlaceholder /></NonAdminRoute>} />
                <Route path="/dealer/onboard" element={<NonAdminRoute><DealerOnboarding /></NonAdminRoute>} />
                <Route path="/dealer/dashboard" element={<NonAdminRoute><DealerDashboard /></NonAdminRoute>} />
                <Route path="/invoice-preview" element={<NonAdminRoute><InvoicePreview /></NonAdminRoute>} />
                <Route path="/admin" element={<ProtectedRoute adminOnly={true}><AdminPortal /></ProtectedRoute>} />
                {/* Legal pages */}
                <Route path="/legal" element={<LegalPage side="customer" />} />
                <Route path="/dealer/legal" element={<LegalPage side="dealer" />} />
                <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
                  <Route path="/explore" element={<Explore />} />
                  <Route path="/bookings" element={<Bookings />} />
                  <Route path="/wishlists" element={<Wishlists />} />
                  <Route path="/profile" element={<Profile />} />
                </Route>
                <Route path="/" element={<Navigate to={!localStorage.getItem('token') ? '/auth' : (isAdminUser() ? '/admin' : '/explore')} replace />} />
                <Route path="/404" element={<NotFound />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </BrowserRouter>
          </DeliveryProvider>
        </WishlistProvider>
      </div>
    </ErrorBoundary>
  );
}

export default App;
