import { useEffect, useId, useRef, useState } from 'react';

const LABELS = ['', 'Poor', 'Not great', 'Okay', 'Good', 'Excellent'];
const CENTRE = { x: 170, y: 165 };
const FIRST = 182; // degrees, where the first block starts
const STEP = 35.6;
const THANKS_MS = 1300;

const point = (radius: number, degrees: number) => {
  const angle = (degrees * Math.PI) / 180;
  return `${(CENTRE.x + radius * Math.cos(angle)).toFixed(1)} ${(CENTRE.y + radius * Math.sin(angle)).toFixed(1)}`;
};
const blockPath = (index: number) => `M${point(132, FIRST + index * STEP)}A132 132 0 0 1 ${point(132, FIRST + index * STEP + 32.4)}`;
/** The needle is drawn lying flat to the left, so 0 means "not rated yet". */
const needleAngle = (rating: number) => (rating ? FIRST - 180 + (rating - 0.5) * STEP - 0.8 : 2);

interface RatingSheetProps {
  title: string;
  subtitle?: string;
  /** The star already tapped on the booking card. */
  initialRating?: number;
  skipLabel: string;
  /** Both reject with a message worth showing when the server says no. */
  onSubmit: (rating: number) => Promise<void>;
  onSkip: () => Promise<void>;
  onLater: () => void;
  /** Called once everything is saved and the thank-you has been seen. */
  onClose: () => void;
}

/** Rates a finished trip on a speedometer. Used for rentals and pooling. */
export default function RatingSheet({ title, subtitle, initialRating = 0, skipLabel, onSubmit, onSkip, onLater, onClose }: RatingSheetProps) {
  const [rating, setRating] = useState(0);
  const [dragAngle, setDragAngle] = useState<number | null>(null);
  const [state, setState] = useState<'open' | 'sending' | 'skipping' | 'done'>('open');
  const [error, setError] = useState('');
  const dial = useRef<SVGSVGElement>(null);
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const busy = useRef(false);
  const group = useId();
  const locked = state !== 'open';

  // Starts at rest so the needle is seen sweeping up to the star that was tapped.
  useEffect(() => {
    const timer = setTimeout(() => setRating(current => current || initialRating), 180);
    return () => clearTimeout(timer);
  }, [initialRating]);

  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    if (state !== 'done') return;
    const timer = setTimeout(() => close.current(), THANKS_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const readDial = (e: React.PointerEvent) => {
    const box = dial.current!.getBoundingClientRect();
    const scale = 340 / box.width;
    const dx = (e.clientX - box.left) * scale - CENTRE.x;
    const dy = (e.clientY - box.top) * scale - CENTRE.y;
    if (Math.hypot(dx, dy) < 26) return null;
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI + 180; // 0 is flat left, 180 flat right
    if (angle > 270) angle -= 360; // below the dial on the left
    angle = Math.min(177, Math.max(3, angle));
    return { angle, rating: Math.min(5, Math.max(1, Math.ceil((angle - 2) / STEP))) };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const hit = readDial(e);
    if (locked || !hit) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { x: e.clientX, y: e.clientY, moved: false };
    setError('');
    setRating(hit.rating);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!press.current) return;
    if (!press.current.moved && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) < 6) return;
    press.current.moved = true;
    const hit = readDial(e);
    if (!hit) return;
    setDragAngle(hit.angle);
    setRating(hit.rating);
  };
  const onPointerEnd = () => {
    press.current = null;
    setDragAngle(null);
  };

  const run = async (next: 'sending' | 'skipping', action: () => Promise<void>) => {
    if (busy.current) return; // a double tap must not send twice
    busy.current = true;
    setError('');
    setState(next);
    try {
      await action();
      if (next === 'sending') setState('done');
      else onClose();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not save this. Please try again.');
      setState('open');
      busy.current = false;
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-black/80" onClick={() => { if (!locked) onLater(); }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md max-h-[100dvh] overflow-y-auto bg-[#1A1A1B] border border-gray-800 rounded-t-[26px] sm:rounded-[26px] px-5 pt-5 shadow-2xl animate-in slide-in-from-bottom-8 duration-200"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.75rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[17px] font-extrabold text-white tracking-tight leading-snug line-clamp-2 break-words">{title}</h3>
            {subtitle && <p className="mt-1 text-[13px] text-gray-400 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onLater}
            disabled={locked}
            className="shrink-0 -mt-2.5 -mr-2.5 px-2.5 h-11 text-[13px] font-semibold text-gray-400 hover:text-white disabled:opacity-0 transition-colors cursor-pointer"
          >
            Later
          </button>
        </div>

        <div className="relative mt-4 rounded-2xl focus-within:has-[:focus-visible]:ring-2 focus-within:has-[:focus-visible]:ring-white/50">
          <div role="radiogroup" aria-label="Your rating" className="sr-only">
            {[1, 2, 3, 4, 5].map(value => (
              <input
                key={value}
                type="radio"
                name={group}
                checked={rating === value}
                disabled={locked}
                onChange={() => { setError(''); setRating(value); }}
                aria-label={`${value} out of 5, ${LABELS[value]}`}
              />
            ))}
          </div>
          <svg
            ref={dial}
            viewBox="0 0 340 185"
            aria-hidden="true"
            className={`block w-full max-w-[380px] mx-auto select-none touch-none ${locked ? '' : 'cursor-pointer'}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
          >
            {[0, 1, 2, 3, 4].map(index => {
              const lit = index < rating;
              const [x, y] = point(98, FIRST + index * STEP + 16).split(' ').map(Number);
              return (
                <g key={index}>
                  <path
                    d={blockPath(index)}
                    fill="none"
                    strokeWidth={26}
                    stroke={lit ? '#2B5CE0' : '#38383C'}
                    style={{ transition: 'stroke 200ms', transitionDelay: lit && dragAngle === null ? `${index * 55}ms` : '0ms' }}
                  />
                  <text x={x} y={y + 6} textAnchor="middle" fontSize={17} fontWeight={800} fontFamily="Manrope, sans-serif" fill={lit ? '#FFFFFF' : '#8B8B92'} style={{ transition: 'fill 200ms' }}>
                    {index + 1}
                  </text>
                </g>
              );
            })}
            <g
              className="motion-reduce:!transition-none"
              style={{
                transform: `rotate(${dragAngle ?? needleAngle(rating)}deg)`,
                transformOrigin: `${CENTRE.x}px ${CENTRE.y}px`,
                transition: dragAngle === null ? 'transform 620ms cubic-bezier(0.3, 1.25, 0.45, 1)' : 'transform 70ms linear',
              }}
            >
              <path d={`M${CENTRE.x} ${CENTRE.y - 7}L${CENTRE.x - 78} ${CENTRE.y}L${CENTRE.x} ${CENTRE.y + 7}Z`} fill="#F2F1ED" />
            </g>
            <circle cx={CENTRE.x} cy={CENTRE.y} r={14} fill="#F2F1ED" />
            <circle cx={CENTRE.x} cy={CENTRE.y} r={5} fill="#1A1A1B" />
          </svg>
        </div>

        <p
          key={rating}
          aria-live="polite"
          className={`mt-1.5 h-10 flex items-center justify-center text-center animate-in fade-in duration-200 ${
            rating ? 'text-[30px] font-extrabold tracking-tight text-white' : 'text-[15px] font-medium text-gray-400'
          }`}
        >
          {rating ? LABELS[rating] : 'Tap the dial or slide the needle'}
        </p>

        {error && <p role="alert" className="mt-3 text-center text-[13px] leading-snug text-[#FF8A8A]">{error}</p>}

        <button
          type="button"
          onClick={() => void run('sending', () => onSubmit(rating))}
          disabled={locked || rating === 0 || dragAngle !== null}
          className={`mt-5 w-full h-[52px] rounded-[14px] font-bold text-[15px] transition-colors flex items-center justify-center ${
            state === 'done'
              ? 'bg-transparent text-white'
              : 'bg-[#2B5CE0] hover:bg-[#2550C0] text-white cursor-pointer disabled:bg-[#2A2A2D] disabled:text-gray-500 disabled:cursor-default'
          }`}
        >
          {state === 'done' ? <span role="status">Thanks, your rating is in</span>
            : state === 'sending' ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" role="status" aria-label="Saving" />
            : 'Done'}
        </button>

        <button
          type="button"
          onClick={() => void run('skipping', onSkip)}
          disabled={locked}
          className="w-full h-11 mt-1 text-[13px] font-medium text-gray-400 hover:text-white disabled:opacity-0 transition-colors cursor-pointer"
        >
          {skipLabel}
        </button>
      </div>
    </div>
  );
}
