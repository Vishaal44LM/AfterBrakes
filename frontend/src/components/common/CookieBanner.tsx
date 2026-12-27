import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { stopNotifications } from '../../services/appNotifications';

// Covers the Terms and Privacy Policy as well as cookies, so people who accepted the older cookie-only banner see it once more.
const COOKIE_KEY = 'ab_terms_consent';
const OLD_COOKIE_KEY = 'ab_cookie_consent';

/** Clears auth & session caches across logouts while preserving cookie acceptance preference. */
export function clearSessionStoragePreservingConsent() {
  stopNotifications();
  try {
    const consent = localStorage.getItem(COOKIE_KEY);
    localStorage.clear();
    sessionStorage.clear();
    if (consent) localStorage.setItem(COOKIE_KEY, consent);
  } catch {}
}

export default function CookieBanner({ inline = false }: { inline?: boolean }) {
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [hiding, setHiding] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(COOKIE_KEY)) {
        setVisible(false);
        return;
      }
    } catch {}
    const show = setTimeout(() => setVisible(true), 500);
    return () => clearTimeout(show);
  }, [location.pathname]);

  const handleAccept = () => {
    setHiding(true);
    try { localStorage.setItem(COOKIE_KEY, 'true'); localStorage.removeItem(OLD_COOKIE_KEY); } catch {}
    setTimeout(() => setVisible(false), 320);
  };

  // Hidden on the legal page so it never covers the text people are being asked to accept.
  if (!visible || inline || location.pathname.endsWith('/legal')) return null;

  const hasBottomBar = ['/explore', '/bookings', '/chat', '/wishlists', '/profile', '/pooling/dashboard', '/dealer/dashboard', '/pooling/onboard', '/dealer/onboard'].some(
    (p) => location.pathname === p || location.pathname.startsWith(`${p}/`)
  );
  const bottomPosition = hasBottomBar
    ? 'calc(env(safe-area-inset-bottom, 0px) + 5.75rem)'
    : 'calc(env(safe-area-inset-bottom, 0px) + clamp(0.375rem, (100vh - 560px) / 5, 1rem))' // slightly lower on very short phones, clear of the login buttons;

  return (
    <div
      data-cookie-banner
      className="fixed left-0 right-0 z-40 px-4 flex justify-center pointer-events-none transition-all duration-300"
      style={{
        bottom: bottomPosition,
        animation: hiding ? undefined : 'cookieSlideUp 0.35s cubic-bezier(0.22, 1, 0.36, 1) both',
        opacity: hiding ? 0 : 1,
        transform: hiding ? 'translateY(16px)' : 'translateY(0)',
      }}
    >
      <style>{`
        @keyframes cookieSlideUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <div
        className={`${hiding ? 'pointer-events-none' : 'pointer-events-auto'} w-full max-w-[420px] bg-[#141414] border border-gray-800 rounded-2xl shadow-lg p-3 sm:p-3.5 flex items-center gap-3 sm:gap-4`}
      >
        <p className="flex-1 text-[11px] sm:text-xs text-gray-300 leading-relaxed">
          By accepting, you agree to our{' '}
          <Link to="/legal?tab=terms" className="font-semibold text-white">Terms</Link>,{' '}
          <Link to="/legal" className="font-semibold text-white">Privacy Policy</Link>
          {' '}and use of cookies.
        </p>

        <button
          type="button"
          onClick={handleAccept}
          className="shrink-0 py-2 px-4 bg-[#2B5CE0] hover:bg-blue-600 active:scale-[0.98] text-white text-[11px] sm:text-xs font-bold rounded-xl transition-all cursor-pointer shadow-md shadow-black/40"
        >
          Accept
        </button>
      </div>
    </div>
  );
}
