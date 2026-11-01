import { useEffect, useState } from 'react';

interface PreloaderProps {
  isExiting?: boolean;
}

export default function Preloader({ isExiting = false }: PreloaderProps) {
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    // Smoothly trigger the entrance zoom & fade in
    const timer = setTimeout(() => {
      setEntered(true);
    }, 40);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      className={`fixed inset-0 w-screen h-[100dvh] z-[9999] flex items-center justify-center bg-[#2B5CE0] transition-opacity duration-500 ease-in-out ${
        isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex items-center justify-center p-4">
        <img
          src="/logo-preloader.png"
          alt="After Brakes"
          decoding="sync"
          loading="eager"
          fetchPriority="high"
          className="w-56 h-56 sm:w-72 sm:h-72 md:w-80 md:h-80 max-w-[82vw] max-h-[82vw] object-contain drop-shadow-[0_16px_36px_rgba(0,0,0,0.32)] transition-all duration-700"
          style={{
            transform: isExiting ? 'scale(1.06)' : entered ? 'scale(1)' : 'scale(0.82)',
            opacity: isExiting ? 0 : entered ? 1 : 0,
            transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        />
      </div>
    </div>
  );
}
