import { useEffect, useState } from 'react';
import truck from '../../assets/explore-truck-cut.webp?inline';

const PLAYED_KEY = 'ab_explore_hero_played';

function hasPlayed(): boolean {
  try {
    return sessionStorage.getItem(PLAYED_KEY) === 'true';
  } catch {
    return true;
  }
}

/** The After Brakes truck on the road, carrying the ₹0 sign. It drives in and brakes once each time the app is opened. */
export default function ExploreHero() {
  const [arriving] = useState(() => !hasPlayed());

  useEffect(() => {
    try {
      sessionStorage.setItem(PLAYED_KEY, 'true');
    } catch { }
  }, []);

  return (
    <div className={`explore-hero w-screen shrink-0 overflow-hidden mb-6 ${arriving ? 'explore-hero-arriving' : ''}`}>
      <svg
        viewBox="0 0 390 292"
        role="img"
        aria-label="After Brakes truck with a sign that says ₹0 platform fee"
        className="block w-full overflow-visible"
        style={{ height: 'clamp(196px, 38svh, 340px)' }}
      >
        {/* Hills and road run past both edges of the screen */}
        <path
          fill="#242427"
          d="M-400 216V172l70-28 52 20 66-46 58 34 44-18 66 40 40-14 62-50 54 42 40-16 70-44 62 40 48-18 72 34 60-30 90 46 90-20v90z"
        />
        <path fill="#1A1A1C" d="M-400 216v-14c80-22 150-24 220-8s120 4 190-10 130-8 200 4 120-14 200-10 140 22 200 14 120-16 180-6v30z" />
        <rect x="-400" y="214" width="1200" height="74" fill="#121213" />
        <path stroke="#3D3D41" strokeWidth="1.5" d="M-400 214H800M-400 288H800" />
        <path stroke="#C9C9CC" strokeWidth="3" strokeLinecap="round" strokeDasharray="24 26" d="M-393 268H800" />

        <g className="explore-hero-truck">
          <ellipse cx="190" cy="246" rx="138" ry="6" fill="#050506" />
          <g className="explore-hero-body">
            <image href={truck} x="56" y="117" width="270" height="131.9" />
            <g fill="#7C7E84">
              <rect x="94" y="86" width="4" height="74" />
              <rect x="280" y="86" width="4" height="74" />
            </g>
            <g fill="#A5A8AE">
              <rect x="95" y="86" width="1.2" height="74" />
              <rect x="281" y="86" width="1.2" height="74" />
            </g>
            <rect x="80" y="42" width="218" height="48" rx="13" fill="#2B5CE0" />
            <text x="189" y="73" fill="#fff" fontFamily="Manrope, sans-serif" fontSize="20" fontWeight="800" textAnchor="middle">
              ₹0 platform fee
            </text>
            <path
              className="explore-hero-sparks"
              stroke="#fff"
              strokeWidth="3.5"
              strokeLinecap="round"
              d="M52 48l16 11M50 70h18M326 48l-16 11M328 70h-18"
            />
          </g>
        </g>
      </svg>
    </div>
  );
}
