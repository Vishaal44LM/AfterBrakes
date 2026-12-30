import { useEffect } from 'react';
import { CLOSE_EASE, CLOSE_MS, FADE_MS } from '../../utils/sheetMotion';

/** Pop-ups that rise from the bottom, and those in the middle. Opening is in index.css; `data-own-motion` ones do it all themselves. */
const SHEET = '.fixed.inset-0.items-end:not([data-own-motion]), .fixed.inset-0.items-center[class*="bg-black/"]:not([data-own-motion])';

/**
 * Closing removes a pop-up from the page at once, whichever way it is closed, so it would just blink out. This puts the removed
 * element back outside the app for a moment, dead to touch, and lets it slide down. React is finished with it by then.
 */
export default function SheetMotion() {
  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const wide = window.matchMedia('(min-width: 640px)');
    const leaving = new Set<HTMLElement>();
    // Taken off the page, a scrolled list jumps back to its top, so its place is remembered
    const scrolled = new Map<Element, number>();
    const onScroll = (e: Event) => {
      if (e.target instanceof Element && e.target.closest(SHEET)) scrolled.set(e.target, e.target.scrollTop);
    };

    const finish = (el: HTMLElement) => {
      leaving.delete(el);
      el.remove();
    };

    const leave = (el: HTMLElement) => {
      const card = el.firstElementChild as HTMLElement | null;
      // Already slid or pulled away by useSlideDownToClose
      if (!card || card.style.transform.includes('100%')) return;
      leaving.add(el);
      el.inert = true;
      el.setAttribute('aria-hidden', 'true');
      el.removeAttribute('role');
      el.classList.add('sheet-leaving', 'pointer-events-none');
      document.body.appendChild(el);
      scrolled.forEach((top, node) => { if (el.contains(node)) node.scrollTop = top; });
      const fades = wide.matches || !el.classList.contains('items-end'); // wide screens show the bottom ones in the middle too
      if (fades) {
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease', fill: 'forwards' });
      } else {
        const timing: KeyframeAnimationOptions = { duration: CLOSE_MS, easing: CLOSE_EASE, fill: 'forwards' };
        card.animate([{ transform: 'translate3d(0, 0, 0)' }, { transform: 'translate3d(0, calc(100% + 3rem), 0)' }], timing);
        el.animate([{}, { backgroundColor: 'transparent' }], { ...timing, easing: 'ease' });
      }
      window.setTimeout(() => finish(el), fades ? FADE_MS : CLOSE_MS);
    };

    const watch = new MutationObserver((changes) => {
      const removed: HTMLElement[] = [];
      let opened = false;
      for (const change of changes) {
        change.removedNodes.forEach((n) => {
          if (n instanceof HTMLElement && !n.isConnected && !n.classList.contains('sheet-leaving') && n.matches(SHEET)) removed.push(n);
        });
        change.addedNodes.forEach((n) => {
          if (n instanceof HTMLElement && n.isConnected && !n.classList.contains('sheet-leaving') && n.matches(SHEET)) opened = true;
        });
      }
      if (opened) [...leaving].forEach(finish);
      // One pop-up straight after another: the new one takes over
      if (!opened && !calm.matches) removed.forEach(leave);
      if (removed.length) scrolled.clear();
    });
    watch.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      watch.disconnect();
      document.removeEventListener('scroll', onScroll, { capture: true });
      [...leaving].forEach(finish);
    };
  }, []);

  return null;
}
