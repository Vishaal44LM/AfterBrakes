export interface RcPlateBadgeProps {
  plateNumber?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function formatRcPlate(plate?: string): string {
  if (!plate || !plate.trim()) return 'TN 01 AW 8472';
  const clean = plate.trim().toUpperCase();

  // If already contains spaces, collapse multiple spaces into single spaces
  if (clean.includes(' ')) {
    return clean.replace(/\s+/g, ' ');
  }

  // Format standard Indian continuous format: e.g. TN48AU6487, PY05M7626, DL01A1234
  const mFull = clean.match(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{1,4})$/);
  if (mFull) {
    return `${mFull[1]} ${mFull[2]} ${mFull[3]} ${mFull[4]}`;
  }

  // Without series letters: e.g. TN011234
  const mShort = clean.match(/^([A-Z]{2})(\d{1,2})(\d{1,4})$/);
  if (mShort) {
    return `${mShort[1]} ${mShort[2]} ${mShort[3]}`;
  }

  return clean;
}

export default function RcPlateBadge({
  plateNumber,
  className = '',
  size = 'md',
}: RcPlateBadgeProps) {
  const formatted = formatRcPlate(plateNumber);

  // Size configurations
  const sizeConfig = {
    sm: {
      container: 'h-[22px] border-[1.2px] rounded-[5px]',
      blueStrip: 'px-1 gap-[1px]',
      chakra: 'w-2 h-2',
      ind: 'text-[6.5px] font-extrabold',
      plateText: 'px-1.5 text-[11px] font-bold tracking-wide',
    },
    md: {
      container: 'h-[26px] border-[1.5px] rounded-[6px]',
      blueStrip: 'px-1.5 gap-[2px]',
      chakra: 'w-2.5 h-2.5',
      ind: 'text-[7.5px] font-extrabold',
      plateText: 'px-2 text-xs sm:text-[13px] font-bold tracking-wider',
    },
    lg: {
      container: 'h-[32px] border-[1.8px] rounded-[7px]',
      blueStrip: 'px-2 gap-[2px]',
      chakra: 'w-3 h-3',
      ind: 'text-[9px] font-extrabold',
      plateText: 'px-2.5 text-sm sm:text-base font-bold tracking-widest',
    },
  }[size];

  return (
    <div
      className={`inline-flex items-stretch bg-white border-black overflow-hidden shadow-sm select-none shrink-0 ${sizeConfig.container} ${className}`}
      title={`Registration Plate: ${formatted}`}
    >
      {/* Blue HSRP Section with Chakra & IND */}
      <div
        className={`bg-[#155BE5] text-white flex flex-col items-center justify-center shrink-0 self-stretch ${sizeConfig.blueStrip}`}
      >
        {/* Ashoka Chakra / HSRP Hologram Emblem */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`${sizeConfig.chakra} text-white shrink-0`}
        >
          {/* Central hub */}
          <circle cx="12" cy="12" r="1.8" fill="currentColor" />
          {/* Inner ring */}
          <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.2" fill="none" />
          {/* Radial spokes/rays */}
          <path
            d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.93 4.93l1.56 1.56M17.51 17.51l1.56 1.56M4.93 19.07l1.56-1.56M17.51 6.49l1.56-1.56M8.2 2.8l.9 2M14.9 19.2l.9 2M2.8 8.2l2 .9M19.2 14.9l2 .9M2.8 15.8l2-.9M19.2 9.1l2-.9M8.2 21.2l.9-2M14.9 4.8l.9-2"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </svg>

        {/* IND Label in App Font */}
        <span
          className={`font-sans text-white tracking-tight leading-none uppercase ${sizeConfig.ind}`}
        >
          IND
        </span>
      </div>

      {/* Plate Number in App Font */}
      <div
        className={`flex items-center justify-center bg-white text-[#111111] font-sans uppercase whitespace-nowrap self-stretch ${sizeConfig.plateText}`}
      >
        {formatted}
      </div>
    </div>
  );
}
