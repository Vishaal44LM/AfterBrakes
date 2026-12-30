import { useEffect, useLayoutEffect, useRef, type TouchEvent } from 'react';
import { CLOSE_EASE, CLOSE_MS, RELEASE_EASE, RELEASE_MS } from './sheetMotion';

/**
 * Lets a bottom sheet be pulled down to close, and slides it away for every way of closing it. When `content` changes
 * the sheet glides to its new height. Everything moves with transforms, which phones draw without redoing the layout.
 */
export function useSlideDownToClose(isOpen: boolean, onClose: () => void, content: unknown) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const pull = useRef<{ x: number; y: number; at: number; moved: number; speed: number; active: boolean } | null>(null);
  const timer = useRef(0);

  const lastHeight = useRef(0);

  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    const before = lastHeight.current;
    const height = isOpen && sheet ? sheet.offsetHeight : 0;
    lastHeight.current = height;
    // Still sliding up, so there is nothing to glide from
    if (!sheet || !before || before === height || sheet.getAnimations().length) return;
    if (window.matchMedia('(min-width: 640px), (prefers-reduced-motion: reduce)').matches) return;
    sheet.animate(
      [{ transform: `translate3d(0, ${height - before}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
      { duration: CLOSE_MS, easing: CLOSE_EASE }
    );
  }, [isOpen, content]);

  useEffect(() => {
    if (!isOpen) return;
    document.documentElement.dataset.sheetOpen = 'true';
    return () => {
      delete document.documentElement.dataset.sheetOpen;
      clearTimeout(timer.current);
      timer.current = 0;
      pull.current = null;
      delete document.documentElement.dataset.sheetClosing;
    };
  }, [isOpen]);

  const slideAway = (ms: number, ease: string) => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (timer.current) return;
    if (!sheet || !backdrop || window.matchMedia('(min-width: 640px), (prefers-reduced-motion: reduce)').matches) {
      onClose();
      return;
    }
    document.documentElement.dataset.sheetClosing = 'true';
    sheet.style.transition = `transform ${ms}ms ${ease}`;
    sheet.style.transform = 'translate3d(0, calc(100% + 3rem), 0)';
    backdrop.style.transition = `background-color ${ms}ms ease`;
    backdrop.style.backgroundColor = 'transparent';
    timer.current = window.setTimeout(onClose, ms);
  };
  const close = () => slideAway(CLOSE_MS, CLOSE_EASE);

  const onTouchStart = (e: TouchEvent) => {
    pull.current = null;
    const target = e.target as Element;
    if (timer.current || e.touches.length !== 1 || target.closest('[role="slider"], input')) return;
    // Inside a list that has been scrolled, a pull scrolls it back up first
    for (let node: Element | null = target; node && node !== sheetRef.current; node = node.parentElement) {
      if (node.scrollTop > 0) return;
    }
    pull.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp, moved: 0, speed: 0, active: false };
  };

  const onTouchMove = (e: TouchEvent) => {
    const p = pull.current;
    const sheet = sheetRef.current;
    if (!p || !sheet || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - p.x;
    const dy = e.touches[0].clientY - p.y;
    if (!p.active) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (dy <= Math.abs(dx)) {
        pull.current = null;
        return;
      }
      p.active = true;
      // Start from here, so the sheet doesn't jump by the distance it took to tell a pull from a tap
      p.y = e.touches[0].clientY;
      sheet.getAnimations().forEach((animation) => animation.cancel());
      sheet.style.animation = 'none';
      sheet.style.transition = 'none';
    }
    const next = Math.max(0, e.touches[0].clientY - p.y);
    p.speed = (next - p.moved) / Math.max(1, e.timeStamp - p.at);
    p.at = e.timeStamp;
    p.moved = next;
    sheet.style.transform = `translate3d(0, ${p.moved}px, 0)`;
  };

  const onTouchEnd = (e: TouchEvent) => {
    const p = pull.current;
    const sheet = sheetRef.current;
    pull.current = null;
    if (!p?.active || !sheet) return;
    // Speed in pixels per millisecond as the finger lets go; a pause before letting go is not a flick
    const flicked = p.moved > 24 && p.speed > 0.4 && e.timeStamp - p.at < 90;
    if (e.type === 'touchend' && (flicked || p.moved > Math.min(120, sheet.offsetHeight * 0.35))) {
      slideAway(RELEASE_MS, RELEASE_EASE);
      return;
    }
    sheet.style.transition = `transform ${RELEASE_MS}ms ${RELEASE_EASE}`;
    sheet.style.transform = 'translate3d(0, 0, 0)';
  };

  return { sheetRef, backdropRef, close, pullHandlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd } };
}
