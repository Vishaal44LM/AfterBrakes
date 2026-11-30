import { useRef, useState } from 'react';

export type SlideSide = 'left' | 'right' | null;

interface SquaredSlideSwitchProps {
  leftLabel: string;
  rightLabel: string;
  value: SlideSide;
  onChange: (next: SlideSide) => void;
  ariaLabel?: string;
}

function valueToRatio(value: SlideSide): number {
  if (value === 'left') return -1;
  if (value === 'right') return 1;
  return 0;
}

export default function SquaredSlideSwitch({
  leftLabel,
  rightLabel,
  value,
  onChange,
  ariaLabel = 'Slide left or right to choose',
}: SquaredSlideSwitchProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    baseRatio: number;
    latestRatio: number;
    moved: boolean;
  } | null>(null);
  const [dragRatio, setDragRatio] = useState<number | null>(null);

  const activeRatio = dragRatio !== null ? dragRatio : valueToRatio(value);
  // Thumb width = 1/3 of inner track -> ratio -1..1 maps to 0%..200% of thumb width
  const translatePercent = (activeRatio + 1) * 100;

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={valueToRatio(value)}
      aria-valuetext={value === 'left' ? leftLabel : value === 'right' ? rightLabel : 'Unselected'}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onChange(value === 'right' ? null : 'left');
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          onChange(value === 'left' ? null : 'right');
        }
      }}
      onPointerDown={(e) => {
        try {
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        } catch {}
        const base = valueToRatio(value);
        dragRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          baseRatio: base,
          latestRatio: base,
          moved: false,
        };
        setDragRatio(base);
      }}
      onPointerMove={(e) => {
        const drag = dragRef.current;
        const track = trackRef.current;
        if (!drag || drag.pointerId !== e.pointerId || !track) return;
        const dx = e.clientX - drag.startX;
        if (Math.abs(dx) > 5) drag.moved = true;
        // 1/3 of inner width corresponds to 1 unit of ratio (center -> edge)
        const stepPx = Math.max(36, (track.clientWidth - 8) / 3);
        const nextRatio = Math.max(-1, Math.min(1, drag.baseRatio + dx / stepPx));
        drag.latestRatio = nextRatio;
        setDragRatio(nextRatio);
      }}
      onPointerUp={(e) => {
        const drag = dragRef.current;
        const track = trackRef.current;
        try {
          (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
        } catch {}
        if (!drag || drag.pointerId !== e.pointerId || !track) {
          dragRef.current = null;
          setDragRatio(null);
          return;
        }

        if (!drag.moved) {
          const rect = track.getBoundingClientRect();
          const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
          if (relX < 0.36) onChange('left');
          else if (relX > 0.64) onChange('right');
          else onChange(null);
        } else {
          const r = drag.latestRatio;
          if (r <= -0.28) onChange('left');
          else if (r >= 0.28) onChange('right');
          else onChange(null);
        }

        dragRef.current = null;
        setDragRatio(null);
      }}
      onPointerCancel={() => {
        dragRef.current = null;
        setDragRatio(null);
      }}
      className="w-full h-12 bg-[#1A1A1A] border border-gray-700 rounded-xl p-1 relative grid grid-cols-3 items-center select-none touch-none cursor-grab active:cursor-grabbing overflow-hidden focus:outline-none focus:border-[#2B5CE0]"
    >
      {/* Squared Sliding Handle */}
      <div
        aria-hidden="true"
        className={`absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-lg bg-[#2B5CE0] shadow-md flex items-center justify-center pointer-events-none ${
          dragRatio !== null ? 'transition-none' : 'transition-transform duration-200 ease-out'
        }`}
        style={{
          transform: `translate3d(${translatePercent}%, 0, 0)`,
        }}
      >
        {Math.abs(activeRatio) < 0.28 && (
          <div className="flex items-center gap-1 opacity-95">
            <span className="w-0.5 h-3.5 rounded-full bg-white/80" />
            <span className="w-0.5 h-4 rounded-full bg-white" />
            <span className="w-0.5 h-3.5 rounded-full bg-white/80" />
          </div>
        )}
      </div>

      <span
        className={`relative z-10 text-sm font-bold text-center transition-colors pointer-events-none ${
          activeRatio <= -0.28 ? 'text-white' : 'text-gray-300'
        }`}
      >
        {leftLabel}
      </span>
      <span
        aria-hidden="true"
        className="relative z-10 flex items-center justify-center pointer-events-none"
      >
        {activeRatio <= -0.28 && (
          <svg
            className="w-4 h-4 text-white"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
        )}
        {activeRatio >= 0.28 && (
          <svg
            className="w-4 h-4 text-white"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="5" y1="12" x2="19" y2="12" />
            <polyline points="12 5 19 12 12 19" />
          </svg>
        )}
      </span>
      <span
        className={`relative z-10 text-sm font-bold text-center transition-colors pointer-events-none ${
          activeRatio >= 0.28 ? 'text-white' : 'text-gray-300'
        }`}
      >
        {rightLabel}
      </span>
    </div>
  );
}
