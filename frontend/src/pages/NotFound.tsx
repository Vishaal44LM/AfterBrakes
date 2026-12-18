import { useEffect } from 'react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import { ArrowLeft, Home } from 'lucide-react';
import AfterBrakesWordmark from '../components/common/AfterBrakesWordmark';
import { applySeoMeta } from '../utils/seo';
import logoCroppedInline from '../../public/logo-cropped.webp?inline';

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
      className="w-full sm:w-auto sm:min-w-[210px] inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] active:scale-[0.98] text-white text-sm sm:text-base font-bold tracking-wide shadow-lg shadow-[#2B5CE0]/25 transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#2B5CE0] focus:ring-offset-2 focus:ring-offset-[#222325] cursor-pointer"
    >
      <Home className="w-4 h-4 shrink-0" />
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
      className="min-h-screen min-h-[100dvh] w-full bg-[#222325] text-white flex flex-col justify-between overflow-x-hidden select-none"
      style={{
        backgroundColor: '#222325',
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      {/* Top Bar */}
      <header className="w-full max-w-5xl mx-auto px-5 sm:px-8 lg:px-10 pt-5 sm:pt-7 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src={logoCroppedInline}
            alt="After Brakes logo"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg object-contain"
            width={32}
            height={32}
          />
          <AfterBrakesWordmark className="text-lg sm:text-xl" />
        </div>
        {inRouter && (
          <RouterBackSecondaryButton />
        )}
      </header>

      {/* Main Responsive Content */}
      <section className="flex-1 flex flex-col items-center justify-center text-center px-5 sm:px-8 pt-6 pb-4 sm:py-8 max-w-2xl mx-auto w-full z-10">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] sm:text-xs font-semibold uppercase tracking-widest text-blue-400 mb-3 sm:mb-4">
          <span>Error 404</span>
        </div>

        <h1 className="text-6xl sm:text-7xl md:text-8xl font-black tracking-tight text-white leading-none">
          404
        </h1>

        <h2 className="mt-3 sm:mt-4 text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-white">
          Looks like you&apos;ve taken a wrong turn.
        </h2>

        <p className="mt-2.5 sm:mt-3 text-sm sm:text-base text-gray-300/90 max-w-md leading-relaxed">
          The page you&apos;re looking for doesn&apos;t exist or has been moved. Let&apos;s get you back on track.
        </p>

        <div className="mt-6 sm:mt-8 w-full flex flex-col sm:flex-row items-center justify-center gap-3">
          {inRouter ? (
            <RouterBackButton onReset={onReset} />
          ) : (
            <BackToHomeButton onClick={handleFallbackBackToHome} />
          )}
        </div>
      </section>

      {/* Bottom Atmospheric Road Artwork — seamlessly blended on both mobile & desktop */}
      <div className="relative w-full max-w-[min(100%,calc(38dvh*2.28))] md:max-w-[min(50rem,calc(40dvh*2.28))] aspect-[960/420] mx-auto overflow-hidden pointer-events-none shrink-0">
        <img
          src="/404-art.webp"
          alt="Vehicle driving along a winding highway"
          className="w-full h-full object-cover object-bottom brightness-110"
          decoding="async"
          fetchPriority="high"
          draggable={false}
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-14 sm:h-20 bg-gradient-to-b from-[#222325] via-[#222325]/65 to-transparent"
        />
        <div
          aria-hidden="true"
          className="hidden md:block absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#222325] to-transparent"
        />
        <div
          aria-hidden="true"
          className="hidden md:block absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#222325] to-transparent"
        />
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
