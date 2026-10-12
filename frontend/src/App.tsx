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
import { WishlistProvider } from './context/WishlistContext';
import { DeliveryProvider } from './context/DeliveryContext';
import DeliveryMapModal from './components/explore/DeliveryMapModal';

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
      
      // Request location natively from the browser as soon as the app loads
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            localStorage.setItem('userLat', position.coords.latitude.toString());
            localStorage.setItem('userLng', position.coords.longitude.toString());
          },
          (error) => {
            console.error('Location access denied or failed:', error);
          }
        );
      }
    }, 2000);
    
    return () => clearTimeout(timer);
  }, []);

  if (loading) {
    return <Preloader />;
  }

  return (
    <WishlistProvider>
      <DeliveryProvider>
        <DeliveryMapModal />
        <BrowserRouter>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route path="/payment" element={<PaymentPlaceholder />} />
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
  );
}

export default App;
