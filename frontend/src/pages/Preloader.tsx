import { useEffect, useState } from 'react';

interface PreloaderProps {
  isExiting?: boolean;
}

export default function Preloader({ isExiting = false }: PreloaderProps) {
  const [scale, setScale] = useState(0.96);

  useEffect(() => {
    // Subtle, snappy entrance zoom right on mount
    const raf = requestAnimationFrame(() => {
      setScale(1);
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center bg-[#2B5CE0] transition-opacity duration-400 ease-in-out ${
        isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <img
        src="/logo.png"
        alt="After Brakes"
        decoding="sync"
        loading="eager"
        fetchPriority="high"
        className="w-72 h-72 sm:w-96 sm:h-96 md:w-[32rem] md:h-[32rem] object-contain transition-transform duration-500 ease-out"
        style={{
          transform: `scale(${scale})`,
        }}
      />
    </div>
  );
}
