import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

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

/**
 * Floating 4-tab bottom navigation pill with both tap and seamless horizontal drag-to-switch.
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
  const activeIdxRaw = items.findIndex((i) => i.key === activeKey);
  const activeIdx = activeIdxRaw >= 0 ? activeIdxRaw : 0;
  const displayIdx = dragIndex !== null ? dragIndex : activeIdx;
  const highlightedIdx = Math.max(0, Math.min(count - 1, Math.round(displayIdx)));

  useEffect(() => {
    dragRef.current = null;
    setDragIndex(null);
  }, [count]);

  const computeIndexFromClientX = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return activeIdx;
    const innerLeft = rect.left + 6;
    const innerWidth = Math.max(1, rect.width - 12);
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
        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)',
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
        className="max-w-[340px] mx-auto bg-[#1C1C1C] rounded-[2rem] p-1.5 border border-gray-800 shadow-2xl pointer-events-auto relative touch-none select-none overflow-hidden"
        style={{ isolation: 'isolate' }}
      >
        {/* Smooth sliding active indicator pill */}
        <div
          aria-hidden="true"
          className={`absolute top-1.5 bottom-1.5 left-1.5 rounded-[1.5rem] bg-[#2A2A2A] pointer-events-none z-0 ${
            dragIndex !== null ? 'transition-none' : 'transition-transform duration-200 ease-out'
          }`}
          style={{
            width: `calc((100% - 12px) / ${count})`,
            transform: `translate3d(${displayIdx * 100}%, 0, 0)`,
          }}
        />

        <ul
          className="relative z-10 flex justify-between items-center"
          style={{ transform: 'translateZ(0)', WebkitTransform: 'translateZ(0)' }}
        >
          {items.map((item, idx) => {
            const isActive = idx === highlightedIdx;
            return (
              <li key={item.key} className="flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (Date.now() < suppressClickUntilRef.current) return;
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
                  className="w-full flex flex-col items-center justify-center py-2 px-1 rounded-[1.5rem] transition-transform duration-75 active:scale-95 touch-manipulation cursor-pointer focus:outline-none"
                >
                  {item.renderIcon(isActive)}
                  <span
                    className={`text-[10px] font-medium transition-colors duration-150 ${
                      isActive ? 'text-white' : 'text-gray-400'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );

  return typeof document !== 'undefined' ? createPortal(navEl, document.body) : navEl;
}
