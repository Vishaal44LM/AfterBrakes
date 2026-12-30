import { useEffect } from 'react';

/**
 * An app opened from an iPhone's Home Screen is sometimes laid out one status bar shorter than the screen: when it opens, and
 * again after the keyboard closes. Everything pinned to the bottom then stops 59px early, with a strip of the page below it.
 * This measures how much is missing, and the styles (`ab-screen-short` in index.css) reach down over it.
 */
export default function ScreenFill() {
  useEffect(() => {
    if ((navigator as Navigator & { standalone?: boolean }).standalone !== true) return;
    const root = document.documentElement;
    const upright = window.matchMedia('(orientation: portrait)');
    const probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;top:0;bottom:0;left:0;width:0;visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);

    const measure = () => {
      const missing = Math.round(screen.height - probe.getBoundingClientRect().height);
      // A bigger difference is something else, such as the keyboard
      if (upright.matches && window.innerWidth === screen.width && missing > 0 && missing < 120) {
        root.style.setProperty('--ab-screen-missing', `${missing}px`);
        root.classList.add('ab-screen-short');
      } else {
        root.classList.remove('ab-screen-short');
        root.style.removeProperty('--ab-screen-missing');
      }
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(probe);
    window.addEventListener('resize', measure);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', measure);
      probe.remove();
      root.classList.remove('ab-screen-short');
      root.style.removeProperty('--ab-screen-missing');
    };
  }, []);

  return null;
}
