import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

const GAP = 16;

/** How far the login card must rise to stay just above the phone's keyboard. 0 when the keyboard is closed or not in the way. */
export function useAboveKeyboard(page: RefObject<HTMLDivElement | null>) {
  const [lift, setLift] = useState(0);

  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const measure = () => {
      const card = page.current?.querySelector('form')?.parentElement;
      // Zoomed in by hand: leave the page alone.
      if (!page.current || !card || Math.abs(view.scale - 1) > 0.05) return setLift(0);
      const typing = document.activeElement instanceof HTMLInputElement;
      const cardBottom = page.current.getBoundingClientRect().bottom - parseFloat(getComputedStyle(card).paddingBottom);
      const visibleBottom = view.offsetTop + view.height;
      setLift(typing ? Math.max(0, Math.round(cardBottom + GAP - visibleBottom)) : 0);
    };
    view.addEventListener('resize', measure);
    view.addEventListener('scroll', measure);
    document.addEventListener('focusin', measure);
    document.addEventListener('focusout', measure);
    return () => {
      view.removeEventListener('resize', measure);
      view.removeEventListener('scroll', measure);
      document.removeEventListener('focusin', measure);
      document.removeEventListener('focusout', measure);
    };
  }, [page]);

  return lift;
}
