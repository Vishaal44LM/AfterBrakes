import { useEffect, useRef, type ReactNode } from 'react';
import { lendRoom } from '../../utils/typingRoom';

/** Room kept clear above the field for the page's own header, and below the list. */
const TOP_ROOM = 104;
const BOTTOM_ROOM = 12;

function scrollerOf(node: HTMLElement): HTMLElement | null {
  for (let parent = node.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) return parent;
  }
  return null;
}

/**
 * The choices under a field. It takes its own space in the page, so nothing covers it or cuts it off, and if the keyboard would
 * hide part of it the page glides up once, never so far that the field itself leaves the screen.
 */
export default function SuggestionList({ children, className = '', label }: { children: ReactNode; className?: string; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    let timer = 0;
    let shownHeight = 0;
    const reveal = () => {
      const view = window.visualViewport;
      const box = list.getBoundingClientRect();
      const scroller = scrollerOf(list);
      const frame = scroller?.getBoundingClientRect();
      const viewTop = view?.offsetTop ?? 0;
      const viewBottom = viewTop + (view?.height ?? window.innerHeight);
      const bottom = Math.min(viewBottom, frame?.bottom ?? viewBottom) - BOTTOM_ROOM;
      const top = frame ? Math.max(frame.top, viewTop) + BOTTOM_ROOM : viewTop + TOP_ROOM;
      const field = document.activeElement?.getBoundingClientRect();
      const by = Math.min(box.bottom - bottom, (field?.top ?? box.top) - top);
      if (by < 4) return;
      lendRoom(scroller, by, box.height + parseFloat(getComputedStyle(list).marginTop));
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      (scroller ?? window).scrollBy({ top: by, behavior: calm ? 'auto' : 'smooth' });
    };
    // Only when the list opens or grows, so a list that shrinks while typing never moves the page
    const watch = new ResizeObserver(() => {
      const height = list.offsetHeight;
      const grew = height > shownHeight;
      shownHeight = height;
      if (!grew) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(reveal, 80);
    });
    watch.observe(list);
    return () => {
      watch.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div ref={ref} role={label ? 'listbox' : undefined} aria-label={label} className={`suggest-list ${className}`}>
      {children}
    </div>
  );
}
