import { useEffect } from 'react';

function isVisibleModalOverlay(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.id === 'initial-splash' || el.id === 'startup-top-tint' || el.id === 'startup-bottom-tint') {
    return false;
  }
  if (el.getAttribute('aria-hidden') === 'true') return false;
  if (el.classList.contains('hidden') || el.classList.contains('pointer-events-none')) return false;
  // Ignore Preloader overlay (z-[99999]) which handles its own lifecycle
  if (el.classList.contains('z-[99999]')) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none') {
    return false;
  }
  return style.position === 'fixed';
}

function findTopmostModal(): HTMLElement | null {
  const candidates = document.querySelectorAll('.fixed.inset-0');
  let topmost: HTMLElement | null = null;
  let maxZ = -1;
  candidates.forEach((node) => {
    if (!isVisibleModalOverlay(node)) return;
    const el = node as HTMLElement;
    const zRaw = Number.parseInt(window.getComputedStyle(el).zIndex, 10);
    const z = Number.isFinite(zRaw) ? zRaw : 0;
    if (z >= maxZ) {
      maxZ = z;
      topmost = el;
    }
  });
  return topmost;
}

function findScrollableAncestorWithin(target: EventTarget | null, boundary: HTMLElement): HTMLElement | null {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== boundary.parentElement) {
    const style = window.getComputedStyle(node);
    const canScrollY =
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight + 1;
    if (canScrollY) return node;
    if (node === boundary) break;
    node = node.parentElement;
  }
  return null;
}

/**
 * Globally locks background page scrolling whenever any `fixed inset-0` popup,
 * sheet, modal, or full-screen subpage is open — preserving exact scroll position
 * on iOS Safari, Android Chrome, and Desktop.
 */
export default function ModalScrollLock() {
  useEffect(() => {
    let locked = false;
    let savedScrollY = 0;
    let lastTouchY = 0;

    const lockScroll = () => {
      if (locked) return;
      savedScrollY = window.scrollY || document.documentElement.scrollTop || 0;
      locked = true;
      document.documentElement.classList.add('ab-modal-open');
      document.body.classList.add('ab-modal-open');
      document.body.style.position = 'fixed';
      document.body.style.top = `-${savedScrollY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
      document.body.style.width = '100%';
      document.body.style.overflow = 'hidden';
    };

    const unlockScroll = () => {
      if (!locked) return;
      locked = false;
      document.documentElement.classList.remove('ab-modal-open');
      document.body.classList.remove('ab-modal-open');
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.left = '';
      document.body.style.right = '';
      document.body.style.width = '';
      document.body.style.overflow = '';
      window.scrollTo({ top: savedScrollY, left: 0, behavior: 'instant' as ScrollBehavior });
    };

    const syncLock = () => {
      const hasModal = Boolean(findTopmostModal());
      if (hasModal && !locked) lockScroll();
      else if (!hasModal && locked) unlockScroll();
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        lastTouchY = e.touches[0].clientY;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!locked) return;
      const modal = findTopmostModal();
      if (!modal) return;
      const target = e.target;
      // Allow map/range/canvas touch interactions inside the modal
      if (target instanceof Element && target.closest('.leaflet-container, input[type="range"]')) {
        return;
      }
      const scrollable = findScrollableAncestorWithin(target, modal);
      if (!scrollable) {
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (e.touches.length === 1) {
        const currentY = e.touches[0].clientY;
        const deltaY = currentY - lastTouchY;
        lastTouchY = currentY;
        const atTop = scrollable.scrollTop <= 0;
        const atBottom = scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1;
        if ((atTop && deltaY > 0) || (atBottom && deltaY < 0)) {
          if (e.cancelable) e.preventDefault();
        }
      }
    };

    const observer = new MutationObserver((changes) => {
      // Something inside a pop-up being dragged changes its style on every frame, and no pop-up opens or closes that way
      if (changes.every((c) => c.attributeName === 'style' && !(c.target as Element).matches('.fixed.inset-0'))) return;
      syncLock();
    });
    const root = document.getElementById('root') || document.body;
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'aria-hidden'],
    });
    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchmove', onTouchMove, { passive: false });

    syncLock();

    return () => {
      observer.disconnect();
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      if (locked) unlockScroll();
    };
  }, []);

  return null;
}
