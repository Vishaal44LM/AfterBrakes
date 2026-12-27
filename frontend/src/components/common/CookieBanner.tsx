import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

const COOKIE_KEY = 'ab_cookie_consent';

/** Clears auth & session caches across logouts while preserving cookie acceptance preference. */
export function clearSessionStoragePreservingConsent() {
  try {
    const consent = localStorage.getItem(COOKIE_KEY);
    localStorage.clear();
    sessionStorage.clear();
    if (consent) localStorage.setItem(COOKIE_KEY, consent);
  } catch {}
}

export default function CookieBanner({ inline = false }: { inline?: boolean }) {
  const navigate = useNavigate();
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
    try { localStorage.setItem(COOKIE_KEY, 'true'); } catch {}
    setTimeout(() => setVisible(false), 320);
  };

  if (!visible || inline) return null;

  const isMainTab = ['/explore', '/bookings', '/chat', '/wishlists', '/profile', '/pooling/dashboard', '/dealer/dashboard'].some(
    (p) => location.pathname === p || location.pathname.startsWith(`${p}/`)
  );
  const bottomPosition = isMainTab
    ? 'calc(env(safe-area-inset-bottom, 0px) + 5.75rem)'
    : 'calc(env(safe-area-inset-bottom, 0px) + 0.5rem)';

  return (
    <div
      data-cookie-banner={hiding ? undefined : ''}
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
        className={`${hiding ? 'pointer-events-none' : 'pointer-events-auto'} w-full max-w-[420px] bg-[#141414] border border-gray-800 rounded-2xl shadow-lg px-3.5 py-2.5 sm:p-3.5 flex flex-col gap-2`}
      >
        {/* Message */}
        <p className="text-[11px] sm:text-xs text-gray-300 leading-snug">
          We use cookies to enhance your experience, remember your preferences, and keep your sessions secure.
        </p>

        {/* Action row — Terms and Privacy Policy links + Accept button */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                handleAccept();
                navigate('/legal?tab=terms');
              }}
              className="text-[11px] sm:text-xs text-gray-400 hover:text-white underline underline-offset-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => {
                handleAccept();
                navigate('/legal');
              }}
              className="text-[11px] sm:text-xs text-gray-400 hover:text-white underline underline-offset-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              Privacy Policy
            </button>
          </div>

          <button
            type="button"
            onClick={handleAccept}
            className="py-1.5 px-3.5 bg-[#2B5CE0] hover:bg-blue-600 active:scale-[0.98] text-white text-[11px] sm:text-xs font-bold rounded-xl transition-all cursor-pointer shadow-md shadow-black/40 ml-auto"
          >
            Accept &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
}
