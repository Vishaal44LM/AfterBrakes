import { useEffect, useRef, type PointerEvent } from 'react';
import truck from '../../assets/explore-truck-cut.webp?inline';
import logo from '../../../public/logo-cropped.webp?inline';

const TRUCK = 106;
const EDGE = 12;
const GLIDE = 'cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * Drive the After Brakes truck along its road to start hosting. It stays parked at the far end while the card is `open`
 * and drives back once the card is closed. A tap only nudges the truck, to show that it slides.
 */
export default function HostSlider({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  const roadRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; from: number; at: number; moved: boolean; x: number } | null>(null);
  const timer = useRef(0);
  const truckRef = useRef<HTMLImageElement>(null);
  const passedRef = useRef<HTMLDivElement>(null);
  const dashesRef = useRef<SVGSVGElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const furthest = () => Math.max(1, (roadRef.current?.clientWidth ?? 350) - TRUCK - EDGE * 2);
  /**
   * Moves the truck, over `ms` or at once while a finger holds it. The page is changed directly, and only with transforms
   * and opacity, so the graphics chip does the work and React isn't asked to redraw for every step of the finger.
   */
  const moveTo = (x: number, ms: number) => {
    const share = Math.min(1, x / furthest());
    const set = (el: HTMLElement | SVGElement | null, property: 'transform' | 'opacity', value: string) => {
      if (!el) return;
      el.style.transition = ms ? `${property} ${ms}ms ${GLIDE}` : 'none';
      el.style[property] = value;
    };
    set(truckRef.current, 'transform', `translate3d(${x}px, 0, 0)`);
    // The road already passed slides over the arrows, while its dashes slide back by as much and so stay where they are
    set(passedRef.current, 'transform', `translate3d(${x}px, 0, 0)`);
    set(dashesRef.current, 'transform', `translate3d(${-x}px, 0, 0)`);
    set(labelRef.current, 'opacity', String(Math.max(0, 1 - share * 2.2)));
    roadRef.current?.setAttribute('aria-valuenow', String(Math.round(share * 100)));
  };

  const arrive = () => {
    clearTimeout(timer.current);
    moveTo(furthest(), 240);
    timer.current = window.setTimeout(onOpen, 220);
  };

  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && !open) moveTo(0, 650);
    wasOpen.current = open;
  }, [open]);

  const release = (e: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (!held || held.id !== e.pointerId) return;
    drag.current = null;
    if (e.type === 'pointerup' && held.moved && held.x >= furthest() * 0.5) return arrive();
    if (e.type === 'pointerup' && !held.moved && held.at < 1) {
      moveTo(28, 180);
      timer.current = window.setTimeout(() => moveTo(0, 320), 180);
      return;
    }
    moveTo(0, 320);
  };

  return (
    <div
      ref={roadRef}
      role="slider"
      tabIndex={0}
      aria-label="Slide right to Host with After Brakes"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        arrive();
      }}
      onPointerDown={(e) => {
        if (drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
        clearTimeout(timer.current);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        // Caught on its way back, the truck stays under the finger instead of jumping
        const at = new DOMMatrix(getComputedStyle(truckRef.current!).transform).m41;
        drag.current = { id: e.pointerId, from: e.clientX, at, moved: false, x: at };
        moveTo(at, 0);
      }}
      onPointerMove={(e) => {
        const held = drag.current;
        if (!held || held.id !== e.pointerId) return;
        if (Math.abs(e.clientX - held.from) > 5) held.moved = true;
        held.x = Math.max(0, Math.min(furthest(), held.at + e.clientX - held.from));
        moveTo(held.x, 0);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      className="relative w-full h-[92px] mb-5 rounded-3xl overflow-hidden bg-[#2B5CE0] select-none touch-none cursor-grab active:cursor-grabbing outline-none focus-visible:ring-2 focus-visible:ring-white/70"
    >
      <svg viewBox="0 0 350 44" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-x-0 top-[22px] h-11 w-full">
        <path fill="#234CC0" d="M0 44V26l24-11 20 8 26-19 22 14 17-7 26 16 16-6 24-20 21 17 16-7 27-17 24 16 19-7 28 13 23-12 17 9V44z" />
      </svg>
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[31px] bg-[#121212]" />

      {/* Arrows painted on the road ahead turn into plain dashes once the truck has passed */}
      <svg aria-hidden="true" className="absolute inset-x-0 bottom-[7px] h-3 w-full">
        <defs>
          <pattern id="host-road-arrows" width="22" height="12" patternUnits="userSpaceOnUse">
            <path d="M7 1.5 12 6l-5 4.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </pattern>
        </defs>
        <rect width="100%" height="12" fill="url(#host-road-arrows)" />
      </svg>
      <div aria-hidden="true" className="absolute right-0 bottom-0 h-[26px] w-20 bg-gradient-to-l from-[#121212] from-10% to-transparent" />
      <div ref={passedRef} aria-hidden="true" className="absolute bottom-0 h-[26px] w-full overflow-hidden bg-[#121212] will-change-transform" style={{ right: `calc(100% - ${EDGE + TRUCK + 10}px)` }}>
        <svg ref={dashesRef} className="absolute bottom-[7px] h-3 w-full will-change-transform" style={{ left: `calc(100% - ${EDGE + TRUCK + 10}px)` }}>
          <line x1="6" y1="6" x2="100%" y2="6" stroke="#C9C9CC" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="16 16" />
        </svg>
      </div>

      <span
        ref={labelRef}
        className="absolute top-2 h-12 right-0 left-[122px] pr-2 flex items-center justify-center gap-2 text-xl max-[359px]:text-lg font-extrabold tracking-[-0.03em] text-white whitespace-nowrap pointer-events-none"
      >
        Host with
        <img src={logo} alt="" draggable={false} decoding="sync" className="h-10 w-auto" />
      </span>
      <img
        ref={truckRef}
        src={truck}
        alt=""
        draggable={false}
        decoding="sync"
        className="absolute left-3 bottom-[17px] pointer-events-none will-change-transform"
        style={{ width: TRUCK }}
      />
    </div>
  );
}
