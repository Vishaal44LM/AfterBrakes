import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export default function ScrollToTop() {
  const { pathname, search } = useLocation();

  useEffect(() => {
    // Disable automatic browser scroll restoration so it never retains previous scroll positions on route changes
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useEffect(() => {
    // 1. Immediately reset window and document scroll
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;

    // Ensure theme-color remains dark #1E1E1E across all pages
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor && metaThemeColor.getAttribute('content') !== '#1E1E1E') {
      metaThemeColor.setAttribute('content', '#1E1E1E');
    }

    // 2. Reset all scrollable containers in the DOM
    const scrollables = document.querySelectorAll<HTMLElement>(
      'main, [data-scrollable], .overflow-y-auto'
    );
    scrollables.forEach((el) => {
      el.scrollTop = 0;
    });

    // 3. Re-check on next animation frame and after small delay for newly mounted components
    const rafId = requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      scrollables.forEach((el) => {
        el.scrollTop = 0;
      });
    });

    const timer = setTimeout(() => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      document.querySelectorAll<HTMLElement>('main, .overflow-y-auto').forEach((el) => {
        el.scrollTop = 0;
      });
    }, 50);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timer);
    };
  }, [pathname, search]);

  return null;
}
