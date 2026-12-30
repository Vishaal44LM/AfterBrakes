import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { setPageDimmed } from '../../utils/themeColor';
import { PUSH_OFF_KEY, stopNotifications } from '../../services/appNotifications';

// Covers the Terms and Privacy Policy as well as cookies, so people who accepted the older cookie-only banner see it once more.
const COOKIE_KEY = 'ab_terms_consent';
const OLD_COOKIE_KEY = 'ab_cookie_consent';
/** After Accept the card and the shade melt away together, right where they are. */
const FADE_MS = 220;
const FADE = `opacity ${FADE_MS}ms ease-out, transform ${FADE_MS}ms ease-out`;

function hasAccepted(): boolean {
  try { return Boolean(localStorage.getItem(COOKIE_KEY)); } catch { return false; }
}

/** Clears auth & session caches across logouts while preserving cookie acceptance preference. */
export function clearSessionStoragePreservingConsent() {
  stopNotifications();
  try {
    const consent = localStorage.getItem(COOKIE_KEY);
    const pushOff = localStorage.getItem(PUSH_OFF_KEY);
    localStorage.clear();
    sessionStorage.clear();
    if (consent) localStorage.setItem(COOKIE_KEY, consent);
    if (pushOff) localStorage.setItem(PUSH_OFF_KEY, pushOff);
  } catch {}
}

export default function CookieBanner({ inline = false }: { inline?: boolean }) {
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [hiding, setHiding] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  // On the login and signup page nothing else can be used until the terms are accepted.
  const blocking = location.pathname === '/auth' && !inline && !accepted && !hasAccepted();

  useEffect(() => {
    if (!blocking) return;
    const keepFocus = () => {
      const active = document.activeElement;
      if (!active || active === document.body || cardRef.current?.contains(active)) return;
      if (cardRef.current) cardRef.current.focus({ preventScroll: true });
      else (active as HTMLElement).blur();
    };
    keepFocus();
    document.addEventListener('focusin', keepFocus);
    return () => document.removeEventListener('focusin', keepFocus);
  }, [blocking, visible]);

  useEffect(() => {
    try {
      if (localStorage.getItem(COOKIE_KEY)) {
        setVisible(false);
        return;
      }
    } catch {}
    let show = 0;
    const start = () => {
      window.clearTimeout(show);
      show = window.setTimeout(() => setVisible(true), 400);
    };
    // Wait for the opening logo screen, otherwise the card slides in behind it.
    if (document.documentElement.classList.contains('startup-active')) {
      window.addEventListener('ab_startup_finished', start);
      show = window.setTimeout(() => setVisible(true), 5000); // in case that screen never reports back
    } else {
      start();
    }
    return () => {
      window.clearTimeout(show);
      window.removeEventListener('ab_startup_finished', start);
    };
  }, [location.pathname]);

  // The login box waits its turn, then rises into place as this card leaves (see `ab-terms-first` in the styles)
  useLayoutEffect(() => {
    if (!blocking) return;
    document.documentElement.classList.add('ab-terms-first');
    return () => document.documentElement.classList.remove('ab-terms-first');
  }, [blocking]);

  // The bar behind the clock belongs to the browser there, out of reach of our shade. It has to be told to darken too, or it
  // stands out as a bright blue band. In an app opened from an iPhone's Home Screen the shade covers that part itself.
  const shaded = visible && !hiding && blocking;
  useEffect(() => {
    if (!shaded || (navigator as Navigator & { standalone?: boolean }).standalone === true) return;
    const darken = window.setTimeout(() => {
      setPageDimmed(true, 0.4);
      document.documentElement.classList.add('ab-strip-dimmed');
    }, 160); // halfway through the shade coming in
    return () => {
      window.clearTimeout(darken);
      setPageDimmed(false);
      document.documentElement.classList.remove('ab-strip-dimmed');
    };
  }, [shaded]);

  const handleAccept = () => {
    setHiding(true);
    setAccepted(true);
    try { localStorage.setItem(COOKIE_KEY, 'true'); localStorage.removeItem(OLD_COOKIE_KEY); } catch {}
    setTimeout(() => setVisible(false), FADE_MS + 40);
  };

  // Hidden on the legal page so it never covers the text people are being asked to accept.
  if (inline || location.pathname.endsWith('/legal')) return null;
  // The page is covered from the first moment, before the card slides in.
  if (!visible) return blocking ? <div aria-hidden="true" className="fixed inset-0 z-[80] touch-none" /> : null;

  const hasBottomBar = ['/explore', '/bookings', '/chat', '/wishlists', '/profile', '/pooling/dashboard', '/dealer/dashboard', '/pooling/onboard', '/dealer/onboard'].some(
    (p) => location.pathname === p || location.pathname.startsWith(`${p}/`)
  );
  const bottomPosition = hasBottomBar
    ? 'calc(env(safe-area-inset-bottom, 0px) + 5.75rem)'
    : location.pathname === '/auth'
      ? 'calc(max(0.75rem, env(safe-area-inset-bottom, 0px)) - var(--ab-login-missing, 0px))'
      : 'calc(env(safe-area-inset-bottom, 0px) + clamp(0.375rem, (100vh - 560px) / 5, 1rem))';

  const onLogin = location.pathname === '/auth';

  return (
    <>
    {onLogin && (
      <div
        data-terms-backdrop
        aria-hidden="true"
        className={`fixed inset-0 z-[80] touch-none ${hiding ? 'pointer-events-none' : ''}`}
        style={{ bottom: 'calc(-1 * var(--ab-login-missing, 0px))', opacity: hiding ? 0 : 1, transition: FADE, willChange: 'opacity' }}
      >
        <div className="w-full h-full bg-black/60" style={{ animation: 'termsFadeIn 0.45s ease-out both' }} />
      </div>
    )}
    <div
      data-cookie-banner
      className={`fixed left-0 right-0 ${onLogin ? 'z-[81]' : 'z-40'} px-4 flex justify-center pointer-events-none`}
      style={{
        bottom: bottomPosition,
        // Coming in belongs to this box and going out to the card inside, so a quick tap on Accept never makes it jump.
        animation: onLogin ? 'termsSlideUp 0.6s cubic-bezier(0.22, 1, 0.36, 1) both' : 'cookieSlideUp 0.35s cubic-bezier(0.22, 1, 0.36, 1) both',
      }}
    >
      <style>{`
        @keyframes cookieSlideUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes termsSlideUp {
          from { transform: translateY(calc(100% + 3rem)); }
          to   { transform: translateY(0); }
        }
        @keyframes termsFadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
      `}</style>

      <div
        ref={cardRef}
        {...(onLogin ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Accept the terms to continue', tabIndex: -1 } : {})}
        className={`${hiding ? 'pointer-events-none' : 'pointer-events-auto'} w-full max-w-[420px] outline-none bg-[#141414] border border-gray-800 rounded-2xl shadow-lg p-3 sm:p-3.5 flex items-center gap-3 sm:gap-4 motion-reduce:!transform-none`}
        style={{ opacity: hiding ? 0 : 1, transform: hiding ? 'scale(0.97)' : 'scale(1)', transition: FADE, willChange: 'opacity, transform' }}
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
    </>
  );
}
