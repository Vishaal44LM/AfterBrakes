import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cookie } from 'lucide-react';

const COOKIE_KEY = 'ab_cookie_consent';

export default function CookieBanner() {
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const [hiding, setHiding] = useState(false);

  useEffect(() => {
    const accepted = localStorage.getItem(COOKIE_KEY);
    if (!accepted) {
      // Small delay so it slides in after page load
      const t = setTimeout(() => setVisible(true), 1200);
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

  return (
    <div
      className={`fixed bottom-0 left-0 right-0 z-[9999] px-4 pb-4 pt-0 flex justify-center pointer-events-none transition-all duration-300 ${
        hiding ? 'opacity-0 translate-y-4' : 'opacity-100 translate-y-0'
      }`}
      style={{ animation: hiding ? undefined : 'cookieSlideUp 0.35s cubic-bezier(0.22, 1, 0.36, 1) both' }}
    >
      <style>{`
        @keyframes cookieSlideUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <div
        className="pointer-events-auto w-full max-w-md bg-[#111111] border border-gray-700/80 rounded-2xl shadow-2xl shadow-black/60 px-5 py-4 flex flex-col gap-3"
        style={{ backdropFilter: 'blur(16px)' }}
      >
        {/* Top row — icon + message */}
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#2B5CE0]/15 border border-[#2B5CE0]/30 flex items-center justify-center shrink-0 mt-0.5">
            <Cookie size={18} className="text-[#4B7FFF]" />
          </div>
          <p className="text-[13px] text-gray-300 leading-relaxed">
            We use cookies to enhance your experience, remember your preferences, and keep your sessions secure.
          </p>
        </div>

        {/* Bottom row — accept + privacy policy on same line */}
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => {
              handleAccept();
              navigate('/legal');
            }}
            className="text-xs text-gray-500 hover:text-gray-300 underline underline-offset-2 transition-colors whitespace-nowrap"
          >
            Privacy Policy
          </button>

          <button
            onClick={handleAccept}
            className="flex-1 max-w-[160px] py-2.5 px-4 bg-[#2B5CE0] hover:bg-[#3B6CF0] active:scale-[0.97] text-white text-xs font-bold rounded-xl transition-all duration-150 ml-auto"
          >
            Accept & Continue
          </button>
        </div>
      </div>
    </div>
  );
}
