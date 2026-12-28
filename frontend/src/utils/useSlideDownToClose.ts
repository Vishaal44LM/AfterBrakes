import { useEffect, useRef, type TouchEvent } from 'react';

const SLIDE_MS = 260;

/** Lets a bottom sheet be pulled down to close, and slides it away for every way of closing it. */
export function useSlideDownToClose(isOpen: boolean, onClose: () => void) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const pull = useRef<{ x: number; y: number; at: number; moved: number; speed: number; active: boolean } | null>(null);
  const timer = useRef(0);

  useEffect(() => {
    if (!isOpen) return;
    return () => {
      clearTimeout(timer.current);
      timer.current = 0;
      pull.current = null;
      delete document.documentElement.dataset.sheetClosing;
    };
  }, [isOpen]);

  const close = () => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (timer.current) return;
    if (!sheet || !backdrop || window.matchMedia('(min-width: 640px), (prefers-reduced-motion: reduce)').matches) {
      onClose();
      return;
    }
    document.documentElement.dataset.sheetClosing = 'true';
    sheet.style.transition = `transform ${SLIDE_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;
    sheet.style.transform = 'translate3d(0, 100%, 0)';
    backdrop.style.transition = `background-color ${SLIDE_MS}ms ease`;
    backdrop.style.backgroundColor = 'transparent';
    timer.current = window.setTimeout(onClose, SLIDE_MS);
  };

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
      sheet.style.animation = 'none';
      sheet.style.transition = 'none';
    }
    const next = Math.max(0, dy);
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
      close();
      return;
    }
    sheet.style.transition = `transform ${SLIDE_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;
    sheet.style.transform = 'translate3d(0, 0, 0)';
  };

  return { sheetRef, backdropRef, close, pullHandlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd } };
}
