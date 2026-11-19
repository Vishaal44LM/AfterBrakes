import { useEffect, useState } from 'react';

interface PreloaderProps {
  isExiting?: boolean;
}

export default function Preloader({ isExiting = false }: PreloaderProps) {
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    // Keep theme-color blue while preloader is active
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', '#2B5CE0');
    }

    // Set document root and body background to #2B5CE0 so no black borders or gaps appear on mobile
    document.documentElement.style.backgroundColor = '#2B5CE0';
    document.body.style.backgroundColor = '#2B5CE0';

    // Smoothly trigger the entrance zoom & fade in
    const timer = setTimeout(() => {
      setEntered(true);
    }, 40);

    return () => {
      clearTimeout(timer);
    };
  }, []);

  return (
    <div
      className={`fixed z-[99999] flex items-center justify-center bg-[#2B5CE0] transition-opacity duration-500 ease-in-out select-none ${
        isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        position: 'fixed',
        inset: '-50px -50px -150px -50px',
        width: 'calc(100vw + 100px)',
        height: 'calc(100dvh + 200px)',
        minHeight: '-webkit-fill-available',
        backgroundColor: '#2B5CE0',
        zIndex: 99999,
      }}
    >
      <div className="flex items-center justify-center p-4">
        <img
          src="/logo-preloader.png"
          alt="After Brakes"
          decoding="sync"
          loading="eager"
          fetchPriority="high"
          className="w-36 h-36 sm:w-44 sm:h-44 md:w-48 md:h-48 max-w-[50vw] max-h-[50vw] object-contain transition-all duration-700"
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
