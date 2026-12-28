const DARK = '#1E1E1E';
const listeners = new Set<() => void>();

export const getPageThemeColor = () => document.documentElement.dataset.themeColor || '';

export function subscribeToThemeColor(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The colour behind the phone's clock and battery. A page can ask for its own; every other page is dark. */
export function applyThemeColor() {
  const color = getPageThemeColor() || DARK;
  document.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.remove());
  ['', '(prefers-color-scheme: light)', '(prefers-color-scheme: dark)'].forEach((mq) => {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    if (mq) meta.setAttribute('media', mq);
    meta.setAttribute('content', color);
    document.head.appendChild(meta);
  });
}

export function setPageThemeColor(color: string | null) {
  if (color) document.documentElement.dataset.themeColor = color;
  else delete document.documentElement.dataset.themeColor;
  listeners.forEach((listener) => listener());
  // The opening splash sets the colour itself when it fades.
  if (!document.documentElement.classList.contains('startup-active')) applyThemeColor();
}
