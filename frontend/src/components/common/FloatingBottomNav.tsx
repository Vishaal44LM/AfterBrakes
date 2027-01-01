import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { tapFeedback } from '../../utils/haptics';

export interface FloatingNavItem<T extends string = string> {
  key: T;
  label: string;
  renderIcon: (isActive: boolean) => ReactNode;
}

interface FloatingBottomNavProps<T extends string = string> {
  items: FloatingNavItem<T>[];
  activeKey: T;
  onSelect: (key: T) => void;
  hidden?: boolean;
}

const PAD = 6; // around the tabs
const TALL = 52; // the grey pill, which has fully round ends
const ICON = 22;
const LEAD = 17; // from the pill's left end to its icon
const GAP = 9; // between the icon and its name
const TAIL = 21; // from the name to the pill's right end
const SLIDE = '420ms cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * Floating bottom bar. A grey pill holds the open tab's icon and name; the others show only their icons. The pill slides
 * and stretches from tab to tab, on a tap or under a finger dragged along the bar. It is drawn from two round ends and a
 * middle so that everything moves with transforms, which stay smooth even while the next page is still being drawn.
 */
export default function FloatingBottomNav<T extends string = string>({
  items,
  activeKey,
  onSelect,
  hidden = false,
}: FloatingBottomNavProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startIndex: number;
    moved: boolean;
    lastTriggeredKey: T;
  } | null>(null);
  const suppressClickUntilRef = useRef<number>(0);

  const count = Math.max(1, items.length);
  // The pill leaves for the tapped tab at once, even while that page is still being drawn
  const [tapped, setTapped] = useState<T | null>(null);
  useEffect(() => {
    if (tapped === null) return;
    if (tapped === activeKey) { setTapped(null); return; }
    const timer = window.setTimeout(() => setTapped(null), 1500); // it never opened
    return () => window.clearTimeout(timer);
  }, [tapped, activeKey]);
  const shownKey = tapped ?? activeKey;
  const activeIdxRaw = items.findIndex((i) => i.key === shownKey);
  const activeIdx = activeIdxRaw >= 0 ? activeIdxRaw : 0;
  const displayIdx = dragIndex !== null ? dragIndex : activeIdx;
  const highlightedIdx = Math.max(0, Math.min(count - 1, Math.round(displayIdx)));

  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [size, setSize] = useState<{ width: number; labels: number[] } | null>(null);
  const [settled, setSettled] = useState(false); // no sliding in from the left when the bar first appears
  const names = items.map((item) => item.label).join('|');

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let gone = false;
    const measure = () => {
      if (gone || !track.clientWidth) return; // hidden bars have no size
      const next = { width: track.clientWidth - PAD * 2, labels: labelRefs.current.slice(0, count).map((el) => el?.offsetWidth ?? 0) };
      setSize((was) => (was && was.width === next.width && was.labels.join() === next.labels.join() ? was : next));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(track);
    void document.fonts?.ready.then(measure);
    return () => {
      gone = true;
      watch.disconnect();
    };
  }, [count, names]);

  useEffect(() => {
    if (!size || settled) return;
    const frame = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(frame);
  }, [size, settled]);

  /** Where everything sits when tab `open` holds the pill. */
  const layout = (open: number) => {
    const width = size?.width ?? 326;
    const pill = Math.min(width - (count - 1) * 40, LEAD + ICON + GAP + (size?.labels[open] ?? 56) + TAIL);
    const rest = count > 1 ? (width - pill) / (count - 1) : 0;
    const starts = items.map((_, i) => i * rest + (i > open ? pill - rest : 0));
    return {
      pill,
      starts,
      widths: items.map((_, i) => (i === open ? pill : rest)),
      icons: starts.map((start, i) => (i === open ? start + LEAD : start + (rest - ICON) / 2)),
    };
  };
  // Under a finger the pill can be part of the way between two tabs
  const from = layout(Math.floor(displayIdx));
  const to = layout(Math.min(count - 1, Math.ceil(displayIdx)));
  const part = displayIdx - Math.floor(displayIdx);
  const mix = (a: number, b: number) => a + (b - a) * part;
  const pillX = mix(from.starts[Math.floor(displayIdx)], to.starts[Math.min(count - 1, Math.ceil(displayIdx))]);
  const pillW = mix(from.pill, to.pill);
  const target = layout(highlightedIdx);
  const moving = settled && dragIndex === null;
  const slide = moving ? `transform ${SLIDE}` : 'none';

  useEffect(() => {
    dragRef.current = null;
    setDragIndex(null);
  }, [count]);

  const computeIndexFromClientX = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return activeIdx;
    const innerLeft = rect.left + PAD;
    const innerWidth = Math.max(1, rect.width - PAD * 2);
    const slotWidth = innerWidth / count;
    const rel = (clientX - innerLeft) / slotWidth - 0.5;
    return Math.max(0, Math.min(count - 1, rel));
  };

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      const deltaX = Math.abs(e.clientX - d.startX);
      if (!d.moved && deltaX < 8) return;
      d.moved = true;
      const nextFloat = computeIndexFromClientX(e.clientX);
      setDragIndex(nextFloat);
      const nextSlot = Math.max(0, Math.min(count - 1, Math.round(nextFloat)));
      const nextItem = items[nextSlot];
      if (nextItem && nextItem.key !== d.lastTriggeredKey) {
        d.lastTriggeredKey = nextItem.key;
        tapFeedback();
        onSelect(nextItem.key);
      }
    };
    const handleEnd = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      dragRef.current = null;
      setDragIndex(null);
      if (d.moved) {
        suppressClickUntilRef.current = Date.now() + 250;
        const finalSlot = Math.max(0, Math.min(count - 1, Math.round(computeIndexFromClientX(e.clientX))));
        const finalItem = items[finalSlot];
        if (finalItem && finalItem.key !== d.lastTriggeredKey) {
          onSelect(finalItem.key);
        }
      }
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);
    };
  });

  const navEl = (
    <nav
      hidden={hidden}
      aria-label="Primary navigation"
      className="fixed left-0 right-0 z-50 px-4 pointer-events-none"
      style={{
        bottom: 'calc(var(--nav-bottom) - var(--ab-screen-missing, 0px))',
        transform: 'translate3d(0, 0, 0)',
        WebkitTransform: 'translate3d(0, 0, 0)',
        willChange: 'transform',
      }}
    >
      <div
        ref={trackRef}
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          dragRef.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startIndex: activeIdx,
            moved: false,
            lastTriggeredKey: activeKey,
          };
        }}
        className="max-w-[340px] mx-auto bg-[#1E1E1E] rounded-full p-1.5 border border-[#343438] shadow-[0_8px_24px_rgba(0,0,0,0.35)] pointer-events-auto touch-none select-none overflow-hidden"
        style={{ isolation: 'isolate' }}
      >
        <div className="relative motion-reduce:[&_*]:!transition-none" style={{ height: TALL }}>
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ visibility: size ? undefined : 'hidden' }}>
            {/* The pill: a round end on each side and a middle that stretches between them */}
            <span className="absolute left-0 top-0 rounded-full bg-[#323236] will-change-transform" style={{ width: TALL, height: TALL, transform: `translate3d(${pillX}px, 0, 0)`, transition: slide }} />
            <span className="absolute left-0 top-0 rounded-full bg-[#323236] will-change-transform" style={{ width: TALL, height: TALL, transform: `translate3d(${pillX + pillW - TALL}px, 0, 0)`, transition: slide }} />
            <span className="absolute left-0 top-0 w-[100px] origin-left bg-[#323236] will-change-transform" style={{ height: TALL, transform: `translate3d(${pillX + TALL / 2}px, 0, 0) scaleX(${Math.max(0, pillW - TALL) / 100})`, transition: slide }} />
            {items.map((item, idx) => {
              const x = mix(from.icons[idx], to.icons[idx]);
              const near = Math.max(0, 1 - Math.abs(displayIdx - idx) * 2.4); // the name shows only once the pill is nearly here
              return (
                <span key={item.key} className="absolute left-0 top-0 flex items-center will-change-transform" style={{ height: TALL, transform: `translate3d(${x}px, 0, 0)`, transition: slide }}>
                  <span className="shrink-0 [&>svg]:h-[22px] [&>svg]:w-[22px] [&>svg]:transition-colors [&>svg]:duration-200">{item.renderIcon(idx === highlightedIdx)}</span>
                  <span
                    ref={(el) => { labelRefs.current[idx] = el; }}
                    className="absolute whitespace-nowrap text-[15px] font-extrabold tracking-[-0.02em] text-white"
                    style={{ left: ICON + GAP, opacity: near, transition: moving ? (near ? 'opacity 220ms ease-out 130ms' : 'opacity 90ms ease-out') : 'none' }}
                  >
                    {item.label}
                  </span>
                </span>
              );
            })}
          </div>

          <ul>
            {items.map((item, idx) => (
              <li key={item.key}>
                <button
                  type="button"
                  aria-label={item.label}
                  aria-current={idx === activeIdxRaw ? 'page' : undefined}
                  onClick={() => {
                    if (Date.now() < suppressClickUntilRef.current) return;
                    tapFeedback();
                    setTapped(item.key);
                    onSelect(item.key);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight' && idx < count - 1) {
                      e.preventDefault();
                      onSelect(items[idx + 1].key);
                    } else if (e.key === 'ArrowLeft' && idx > 0) {
                      e.preventDefault();
                      onSelect(items[idx - 1].key);
                    }
                  }}
                  className="absolute top-0 h-full rounded-full touch-manipulation cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#6E93FF]"
                  style={{ left: target.starts[idx], width: target.widths[idx] }}
                />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </nav>
  );

  return typeof document !== 'undefined' ? createPortal(navEl, document.body) : navEl;
}
