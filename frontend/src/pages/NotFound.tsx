import { useNavigate } from 'react-router-dom';

interface NotFoundProps {
  onReset?: () => void;
}

export default function NotFound({ onReset }: NotFoundProps) {
  let navigate: ReturnType<typeof useNavigate> | null = null;
  try {
    // Attempt to use react-router navigate if within Router context
    navigate = useNavigate();
  } catch {
    // If rendered outside BrowserRouter (e.g. at top-level ErrorBoundary), fallback to window.location
    navigate = null;
  }

  const handleBackToHome = () => {
    if (onReset) {
      try {
        onReset();
      } catch (err) {
        console.warn('Error during onReset callback:', err);
      }
    }

    const token = localStorage.getItem('token');
    const target = token ? '/explore' : '/auth';

    if (navigate) {
      navigate(target);
    } else {
      window.location.href = target;
    }
  };

  return (
    <div 
      className="min-h-screen w-full bg-[#222325] text-white flex flex-col items-center justify-center p-0 select-none overflow-hidden"
      style={{ backgroundColor: '#222325' }}
    >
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
        <button
          type="button"
          onClick={handleBackToHome}
          aria-label="Back to Home"
          title="Back to Home"
          className="absolute left-[40.42%] top-[50.10%] w-[19.06%] h-[4.98%] rounded-full cursor-pointer z-10 transition-all duration-200 hover:bg-white/10 active:scale-95 focus:outline-none focus:ring-2 focus:ring-white/40 before:absolute before:-inset-2.5 before:content-['']"
        >
          <span className="sr-only">Back to Home</span>
        </button>
      </div>
    </div>
  );
}
