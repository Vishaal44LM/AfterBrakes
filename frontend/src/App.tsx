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
import { WishlistProvider } from './context/WishlistContext';
import { DeliveryProvider } from './context/DeliveryContext';
import DeliveryMapModal from './components/explore/DeliveryMapModal';
import ErrorBoundary from './components/common/ErrorBoundary';
import CookieBanner from './components/common/CookieBanner';
import ScrollToTop from './components/common/ScrollToTop';
import { HIGH_ACCURACY_GEO_OPTIONS } from './utils/maps';
import { reverseGeocodeLocation } from './services/deliveryService';

function App() {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // If we are returning from Google OAuth, skip the preloader
    if (window.location.search.includes('token=') || window.location.search.includes('google_otp=') || window.location.search.includes('error=')) {
      setLoading(false);
      return;
    }

    // Simulate preloader time
    const timer = setTimeout(() => {
      setLoading(false);
      
      // Request location natively with high accuracy from the browser as soon as the app loads
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          async (position) => {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            localStorage.setItem('userLat', lat.toString());
            localStorage.setItem('userLng', lng.toString());
            try {
              const locality = await reverseGeocodeLocation(lat, lng);
              if (locality) {
                localStorage.setItem('userLocation', locality);
              }
            } catch {}
          },
          (error) => {
            console.warn('Initial location access notice:', error.message);
          },
          HIGH_ACCURACY_GEO_OPTIONS
        );
      }
    }, 2000);
    
    return () => clearTimeout(timer);
  }, []);

  if (loading) {
    return <Preloader />;
  }

  return (
    <ErrorBoundary>
      <WishlistProvider>
        <DeliveryProvider>
          <DeliveryMapModal />
          <BrowserRouter>
            {/* Global scroll-to-top handler on route changes */}
            <ScrollToTop />
            {/* Global one-time cookie consent banner (inside Router for navigation support) */}
            <CookieBanner />
            <Routes>
              <Route path="/auth" element={<Auth />} />
              <Route path="/payment" element={<PaymentPlaceholder />} />
              <Route path="/dealer/onboard" element={<DealerOnboarding />} />
              <Route path="/dealer/dashboard" element={<DealerDashboard />} />
              {/* Legal pages */}
              <Route path="/legal" element={<LegalPage side="customer" />} />
              <Route path="/dealer/legal" element={<LegalPage side="dealer" />} />
              <Route element={<MainLayout />}>
                <Route path="/explore" element={<Explore />} />
                <Route path="/bookings" element={<Bookings />} />
                <Route path="/wishlists" element={<Wishlists />} />
                <Route path="/profile" element={<Profile />} />
              </Route>
              <Route path="/" element={<Navigate to={localStorage.getItem('token') ? '/explore' : '/auth'} replace />} />
            </Routes>
          </BrowserRouter>
        </DeliveryProvider>
      </WishlistProvider>
    </ErrorBoundary>
  );
}

export default App;
