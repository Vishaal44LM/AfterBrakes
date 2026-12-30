/**
 * The last field of a page has nothing below it to scroll into, so the keyboard would cover its choices. This lends the page
 * some room at its end while someone types, and glides back before taking it away.
 */
let page: HTMLElement | null = null;
let before = '';
let room = 0;
let timer = 0;

const scroller = () => (page === document.body ? document.scrollingElement as HTMLElement : page!);

export function lendRoom(target: HTMLElement | null, needed: number, listHeight: number) {
  const next = target ?? document.body;
  window.clearTimeout(timer);
  if (page && page !== next) takeBack();
  const box = target ?? document.scrollingElement as HTMLElement;
  const left = box.scrollHeight - box.clientHeight - box.scrollTop;
  // The list's own height too, so the page stays still when a choice is made and the list goes
  const extra = Math.ceil(needed + listHeight - left);
  if (extra <= 0) return;
  if (!page) {
    page = next;
    before = next.style.paddingBottom;
  }
  const height = box.scrollHeight;
  const pad = (px: number) => { next.style.paddingBottom = `${parseFloat(getComputedStyle(next).paddingBottom) + px}px`; };
  pad(extra);
  // Some pages already spill past their own end, which swallows part of it
  const missing = extra - (box.scrollHeight - height);
  if (missing > 0) pad(missing);
  room += box.scrollHeight - height;
}

function takeBack() {
  if (page) page.style.paddingBottom = before;
  page = null;
  room = 0;
}

export function keepRoom() {
  window.clearTimeout(timer);
}

export function returnRoom() {
  if (!page) return;
  window.clearTimeout(timer);
  const box = scroller();
  const end = Math.max(0, box.scrollHeight - box.clientHeight - room);
  if (!page.isConnected || box.scrollTop <= end) return takeBack();
  box.scrollTo({ top: end, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  timer = window.setTimeout(takeBack, 500);
}
