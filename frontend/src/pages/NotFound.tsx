import { useEffect } from 'react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import { applySeoMeta } from '../utils/seo';

interface NotFoundProps {
  onReset?: () => void;
}

function RouterBackButton({ onReset }: NotFoundProps) {
  const navigate = useNavigate();
  const handleBackToHome = () => {
    if (onReset) {
      try {
        onReset();
      } catch (err) {
        console.warn('Error during onReset callback:', err);
      }
    }
    const token = localStorage.getItem('token');
    navigate(token ? '/explore' : '/auth');
  };
  return <BackToHomeOverlay onClick={handleBackToHome} />;
}

function BackToHomeOverlay({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Back to Home"
      title="Back to Home"
      className="absolute left-[40.42%] top-[50.10%] w-[19.06%] h-[4.98%] rounded-full cursor-pointer z-10 transition-all duration-200 hover:bg-white/10 active:scale-95 focus:outline-none focus:ring-2 focus:ring-white/40 before:absolute before:-inset-2.5 before:content-['']"
    >
      <span className="sr-only">Back to Home</span>
    </button>
  );
}

export default function NotFound({ onReset }: NotFoundProps) {
  const inRouter = useInRouterContext();

  useEffect(() => {
    applySeoMeta({
      pathname: '/404',
      title: 'Page Not Found | After Brakes',
      description: 'The requested page could not be found on After Brakes.',
      canonicalPath: '/404',
      robots: 'noindex, nofollow',
    });
  }, []);

  const handleFallbackBackToHome = () => {
    if (onReset) {
      try {
        onReset();
      } catch (err) {
        console.warn('Error during onReset callback:', err);
      }
    }
    const token = localStorage.getItem('token');
    window.location.href = token ? '/explore' : '/auth';
  };

  return (
    <main 
      className="min-h-screen w-full bg-[#222325] text-white flex flex-col items-center justify-center p-0 select-none overflow-hidden"
      style={{ backgroundColor: '#222325' }}
    >
      <h1 className="sr-only">Page Not Found</h1>
      {/* Exact Design Container — maintains perfect pixel alignment on all viewports */}
      <div className="relative inline-flex items-center justify-center max-w-full max-h-[100dvh]">
        <img
          src="/404-art.webp"
          alt="404 - Looks like you've taken a wrong turn"
          className="block max-w-full max-h-[100dvh] w-auto h-auto object-contain select-none pointer-events-none"
          decoding="async"
          fetchPriority="high"
          draggable={false}
        />

        {/* 100% Functional 'Back to Home' Button */}
        {inRouter ? <RouterBackButton onReset={onReset} /> : <BackToHomeOverlay onClick={handleFallbackBackToHome} />}
      </div>
    </main>
  );
}
