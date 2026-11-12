import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

const COOKIE_KEY = 'ab_cookie_consent';

export default function CookieBanner() {
  const navigate = useNavigate();
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [hiding, setHiding] = useState(false);

  useEffect(() => {
    const accepted = localStorage.getItem(COOKIE_KEY);
    if (!accepted) {
      // Gentle slide-in delay once page content is ready
      const t = setTimeout(() => setVisible(true), 500);
      return () => clearTimeout(t);
    }
  }, []);

  const handleAccept = () => {
    setHiding(true);
    setTimeout(() => {
      localStorage.setItem(COOKIE_KEY, 'true');
      setVisible(false);
    }, 320);
  };

  if (!visible) return null;

  const isMainTab = ['/explore', '/bookings', '/wishlists', '/profile'].includes(location.pathname);
  const bottomPosition = isMainTab
    ? 'calc(env(safe-area-inset-bottom, 0px) + 5.75rem)'
    : 'calc(env(safe-area-inset-bottom, 0px) + 3.25rem)';

  return (
    <div
      className={`fixed left-0 right-0 z-[9999] px-4 flex justify-center pointer-events-none transition-all duration-300 ${
        hiding ? 'opacity-0 translate-y-4' : 'opacity-100 translate-y-0'
      }`}
      style={{
        bottom: bottomPosition,
        animation: hiding ? undefined : 'cookieSlideUp 0.35s cubic-bezier(0.22, 1, 0.36, 1) both'
      }}
    >
      <style>{`
        @keyframes cookieSlideUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <div
        className="pointer-events-auto w-full max-w-[420px] bg-[#141414] border border-gray-800 rounded-2xl shadow-2xl shadow-black/70 p-4 sm:p-4.5 flex flex-col gap-3"
        style={{ backdropFilter: 'blur(16px)' }}
      >
        {/* Message */}
        <p className="text-xs sm:text-[13px] text-gray-300 leading-relaxed">
          We use cookies to enhance your experience, remember your preferences, and keep your sessions secure.
        </p>

        {/* Action row — Privacy Policy link + Accept button */}
        <div className="flex items-center justify-between gap-3 pt-0.5">
          <button
            type="button"
            onClick={() => {
              handleAccept();
              navigate('/legal');
            }}
            className="text-xs text-gray-400 hover:text-white underline underline-offset-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            Privacy Policy
          </button>

          <button
            type="button"
            onClick={handleAccept}
            className="py-2 px-4 bg-[#2B5CE0] hover:bg-blue-600 active:scale-[0.98] text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-md shadow-black/40 ml-auto"
          >
            Accept &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
}
