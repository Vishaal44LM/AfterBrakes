import { useEffect, useState } from 'react';
import logoPreloaderInline from '../../public/logo-preloader.webp?inline';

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
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;

    document.documentElement.style.backgroundColor = '#2B5CE0';
    document.body.style.backgroundColor = '#2B5CE0';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    // Smoothly trigger frame-aligned entrance zoom & fade in
    const rafId = requestAnimationFrame(() => {
      setEntered(true);
    });

    return () => {
      cancelAnimationFrame(rafId);
      if (metaThemeColor) {
        metaThemeColor.setAttribute('content', '#1E1E1E');
      }
      document.documentElement.style.backgroundColor = '#1E1E1E';
      document.body.style.backgroundColor = '#1E1E1E';
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, []);

  return (
    <div
      className={`fixed inset-0 z-[99999] bg-[#2B5CE0] transition-opacity duration-500 ease-in-out select-none overflow-hidden ${
        isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100dvh',
        backgroundColor: '#2B5CE0',
        zIndex: 99999,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
        }}
      >
        <img
          src={logoPreloaderInline}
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
