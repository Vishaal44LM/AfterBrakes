import { useEffect } from 'react';
import truck from '../../assets/explore-truck-cut.webp?inline';
import { setPageThemeColor } from '../../utils/themeColor';

const FAR_HILLS = 'M-400 216V172l70-28 52 20 66-46 58 34 44-18 66 40 40-14 62-50 54 42 40-16 70-44 62 40 48-18 72 34 60-30 90 46 90-20v90z';
const NEAR_HILLS = 'M-400 216v-14c80-22 150-24 220-8s120 4 190-10 130-8 200 4 120-14 200-10 140 22 200 14 120-16 190-6v30z';

/** The After Brakes truck under a blue sky, carrying the ₹0 sign. Runs edge to edge from the very top of the screen. */
export default function ExploreHero({ covered }: { covered: boolean }) {
  useEffect(() => {
    if (covered) return;
    setPageThemeColor('#2B5CE0');
    return () => setPageThemeColor(null);
  }, [covered]);

  return (
    <div
      className="relative w-full shrink-0 overflow-hidden bg-[#2B5CE0]"
      style={{ height: 'calc(46svh + env(safe-area-inset-top, 0px) / 2)' }}
    >
      {/* Safari on iPhone colours its top bar from a fixed strip like this one */}
      <div aria-hidden="true" className="sm:hidden fixed top-0 inset-x-0 h-6 bg-[#2B5CE0]" />

      <svg
        viewBox="0 0 390 288"
        preserveAspectRatio="xMidYMax meet"
        role="img"
        aria-label="After Brakes truck with a sign that says ₹0 platform fee"
        className="absolute inset-x-0 bottom-0 w-full h-full max-h-[340px] overflow-visible"
      >
        {/* Hills and road carry on past both edges, mirrored for wide screens */}
        <g fill="#234CC0">
          <path d={FAR_HILLS} />
          <path d={FAR_HILLS} transform="matrix(-1 0 0 1 1287 0)" />
          <path d={FAR_HILLS} transform="matrix(-1 0 0 1 -799 0)" />
        </g>
        <g fill="#1B3C9C">
          <path d={NEAR_HILLS} />
          <path d={NEAR_HILLS} transform="matrix(-1 0 0 1 1599 0)" />
          <path d={NEAR_HILLS} transform="matrix(-1 0 0 1 -799 0)" />
        </g>
        <rect x="-2000" y="214" width="4400" height="75" fill="#121212" />
        <path stroke="#C9C9CC" strokeWidth="3" strokeLinecap="round" strokeDasharray="24 26" d="M-2017 268H2400" />

        <g transform="translate(5 0)">
          <ellipse cx="190" cy="246" rx="138" ry="6" fill="#050506" />
          <image href={truck} x="55" y="117" width="270" height="131.9" />
          <g fill="#7C7E84">
            <rect x="94" y="86" width="4" height="74" />
            <rect x="282" y="86" width="4" height="74" />
          </g>
          <g fill="#A5A8AE">
            <rect x="95" y="86" width="1.2" height="74" />
            <rect x="283" y="86" width="1.2" height="74" />
          </g>
          <rect x="81" y="42" width="218" height="48" rx="13" fill="#fff" />
          <text x="190" y="73" fill="#131313" fontFamily="Manrope, sans-serif" fontSize="20" fontWeight="800" textAnchor="middle">
            ₹0 platform fee
          </text>
          <path stroke="#fff" strokeWidth="3.5" strokeLinecap="round" d="M53 48l16 11M51 70h18M327 48l-16 11M329 70h-18" />
        </g>
      </svg>
    </div>
  );
}
