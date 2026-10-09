import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Preloader from './pages/Preloader';
import Auth from './pages/Auth';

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
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  if (loading) {
    return <Preloader />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/auth" element={<Auth />} />
        <Route path="/" element={<Navigate to="/auth" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
