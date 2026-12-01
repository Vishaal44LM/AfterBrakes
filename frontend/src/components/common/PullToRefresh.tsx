import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RotateCw } from 'lucide-react';

interface PullToRefreshProps {
  onRefresh: () => Promise<unknown> | void;
  disabled?: boolean;
  children: ReactNode;
}

const PULL_THRESHOLD = 64;
const MAX_PULL = 108;

function hasScrolledAncestor(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollTop > 2) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

function isBlockedPullTarget(target: EventTarget | null): boolean {
  const el = target instanceof HTMLElement ? target : null;
  if (!el) return false;
  if (el.closest('.leaflet-container, [role="dialog"], [aria-modal="true"], [data-no-pull-refresh], input, textarea, select')) {
    return true;
  }
  return Array.from(document.querySelectorAll('[role="dialog"], [aria-modal="true"], .fixed.inset-0')).some((node) => {
    const cs = window.getComputedStyle(node);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
  });
}

export default function PullToRefresh({
  onRefresh,
  disabled = false,
  children,
}: PullToRefreshProps) {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const refreshingRef = useRef(refreshing);
  refreshingRef.current = refreshing;
  const pullDistanceRef = useRef(0);

  useEffect(() => {
    let tracking = false;
    let lockedPull = false;
    let startX = 0;
    let startY = 0;

    const resetPull = () => {
      tracking = false;
      lockedPull = false;
      pullDistanceRef.current = 0;
      setPullDistance(0);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (disabledRef.current || refreshingRef.current || e.touches.length !== 1) return;
      const topScroll = Math.max(window.scrollY, document.documentElement.scrollTop, document.body.scrollTop);
      if (topScroll > 2) return;
      if (isBlockedPullTarget(e.target) || hasScrolledAncestor(e.target)) return;

      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
      lockedPull = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!tracking || disabledRef.current || refreshingRef.current || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;

      if (!lockedPull) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy) * 0.9) {
          resetPull();
          return;
        }
        const topScroll = Math.max(window.scrollY, document.documentElement.scrollTop, document.body.scrollTop);
        if (topScroll > 2) {
          resetPull();
          return;
        }
        lockedPull = true;
      }

      if (dy <= 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }
      const damped = Math.min(MAX_PULL, dy * 0.45);
      pullDistanceRef.current = damped;
      setPullDistance(damped);
    };

    const handleTouchEnd = () => {
      if (!tracking) return;
      const finalPull = pullDistanceRef.current;
      tracking = false;
      lockedPull = false;

      if (finalPull >= PULL_THRESHOLD && !disabledRef.current && !refreshingRef.current) {
        refreshingRef.current = true;
        setRefreshing(true);
        pullDistanceRef.current = PULL_THRESHOLD;
        setPullDistance(PULL_THRESHOLD);

        void (async () => {
          try {
            await Promise.all([
              Promise.resolve(onRefreshRef.current()),
              new Promise((resolve) => setTimeout(resolve, 420)),
            ]);
          } catch {
            // Keep UI stable if refresh fails silently
          } finally {
            refreshingRef.current = false;
            pullDistanceRef.current = 0;
            setRefreshing(false);
            setPullDistance(0);
          }
        })();
      } else {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
    };

    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchmove', handleTouchMove, { passive: false });
    document.addEventListener('touchend', handleTouchEnd, { passive: true });
    document.addEventListener('touchcancel', resetPull, { passive: true });

    return () => {
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
      document.removeEventListener('touchcancel', resetPull);
    };
  }, []);

  const visible = refreshing || pullDistance > 2;
  const progress = Math.min(1, pullDistance / PULL_THRESHOLD);
  const translateY = refreshing
    ? 14
    : Math.max(-52, -44 + pullDistance * 0.92);

  return (
    <>
      <div
        aria-hidden={!visible}
        className="fixed left-1/2 z-[75] pointer-events-none"
        style={{
          top: 'env(safe-area-inset-top, 0px)',
          transform: `translate3d(-50%, ${translateY}px, 0) scale(${visible ? 0.85 + 0.15 * progress : 0.8})`,
          opacity: visible ? Math.min(1, refreshing ? 1 : progress * 1.25) : 0,
          transition:
            pullDistance > 0 && !refreshing
              ? 'none'
              : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease',
        }}
      >
        <div className="w-10 h-10 rounded-full bg-[#242428] border border-gray-700 shadow-lg flex items-center justify-center">
          <RotateCw
            size={18}
            strokeWidth={2.4}
            className={`text-white ${refreshing ? 'animate-spin' : ''}`}
            style={!refreshing ? { transform: `rotate(${Math.round(pullDistance * 3.4)}deg)` } : undefined}
          />
        </div>
      </div>
      {children}
    </>
  );
}
