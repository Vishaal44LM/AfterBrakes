import { useEffect, useState } from 'react';

export default function Preloader() {
  const [scale, setScale] = useState(0.95);
  const [opacity, setOpacity] = useState(0);

  useEffect(() => {
    // Trigger the animation shortly after mount
    const timer = setTimeout(() => {
      setScale(1);
      setOpacity(1);
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B5CE0] transition-all duration-700 ease-out">
      <img
        src="/logo.png"
        alt="After Brakes"
        className="w-72 h-72 sm:w-96 sm:h-96 md:w-[32rem] md:h-[32rem] object-contain transition-all duration-1000 ease-out"
        style={{
          transform: `scale(${scale})`,
          opacity: opacity,
        }}
      />
    </div>
  );
}
