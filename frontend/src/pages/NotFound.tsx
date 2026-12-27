import { useEffect } from 'react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { applySeoMeta } from '../utils/seo';

interface NotFoundProps {
  onReset?: () => void;
}

function getHomeTarget(): string {
  try {
    return localStorage.getItem('token') ? '/explore' : '/auth';
  } catch {
    return '/auth';
  }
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
    navigate(getHomeTarget(), { replace: true });
  };
  return <BackToHomeButton onClick={handleBackToHome} />;
}

function BackToHomeButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Back to Home"
      className="h-12 min-w-[160px] inline-flex items-center justify-center px-7 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] active:scale-[0.98] text-white text-[15px] leading-none font-semibold transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#222325] cursor-pointer"
    >
      <span>Back to Home</span>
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
    window.location.href = getHomeTarget();
  };

  return (
    <main
      className="min-h-screen min-h-[100dvh] w-full bg-[#222325] text-white relative flex flex-col overflow-x-hidden select-none antialiased"
      style={{
        backgroundColor: '#222325',
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      {/* Top Bar */}
      <header className="absolute inset-x-0 top-0 w-full max-w-5xl mx-auto px-5 sm:px-8 lg:px-10 pt-5 sm:pt-7 flex items-center justify-end">
        {inRouter && (
          <RouterBackSecondaryButton />
        )}
      </header>

      {/* Main Responsive Content */}
      <section className="flex-1 flex flex-col items-center justify-center text-center px-5 py-6 w-full">
        <h1 className="text-[40px] sm:text-[52px] font-bold tracking-[-0.02em] text-white leading-[1.1]">
          404
        </h1>

        <p className="mt-3 sm:mt-3.5 text-[15px] sm:text-base leading-6 sm:leading-6 text-gray-400">
          Looks like you’ve taken a wrong turn.
        </p>

        <div className="mt-7 sm:mt-8">
          {inRouter ? (
            <RouterBackButton onReset={onReset} />
          ) : (
            <BackToHomeButton onClick={handleFallbackBackToHome} />
          )}
        </div>
      </section>

      {/* Road artwork, framed the same way as the offline screen in public/sw.js */}
      <div className="w-full shrink-0 flex justify-center overflow-hidden pointer-events-none [@media(max-height:560px)]:hidden">
        <div className="relative shrink-0 w-[150vw] sm:w-[min(100%,800px)] aspect-[960/434] overflow-hidden">
          <img
            src="/road-art.webp"
            alt="Vehicle driving along a winding highway"
            className="w-full h-full object-cover object-bottom"
            decoding="async"
            fetchPriority="high"
            draggable={false}
          />
          <div aria-hidden="true" className="brake-lights absolute inset-0" />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[22%] bg-gradient-to-b from-[#222325] to-transparent"
          />
          <div
            aria-hidden="true"
            className="hidden sm:block absolute inset-y-0 left-0 w-[14%] bg-gradient-to-r from-[#222325] to-transparent"
          />
          <div
            aria-hidden="true"
            className="hidden sm:block absolute inset-y-0 right-0 w-[14%] bg-gradient-to-l from-[#222325] to-transparent"
          />
        </div>
      </div>
    </main>
  );
}

function RouterBackSecondaryButton() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) navigate(-1);
        else navigate(getHomeTarget(), { replace: true });
      }}
      className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-gray-200 transition-colors cursor-pointer"
    >
      <ArrowLeft className="w-3.5 h-3.5" />
      <span>Go Back</span>
    </button>
  );
}
