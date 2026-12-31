const DARK = '#1E1E1E';
const listeners = new Set<() => void>();

/** How much of the page's light is left: 1 when nothing lies over it. */
let light = 1;

/** The page's own colour, or nothing when it is the usual dark. Behind a pop-up it is darkened like the page is. */
export function getPageThemeColor() {
  const color = document.documentElement.dataset.themeColor || '';
  if (light === 1) return color;
  const channels = (color || DARK).slice(1).match(/../g)!;
  return `#${channels.map((c) => Math.round(parseInt(c, 16) * light).toString(16).padStart(2, '0')).join('')}`;
}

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
  update();
}

/** Call with true while a pop-up darkens the page, and with how much light its shade lets through. */
export function setPageDimmed(next: boolean, through = 0.2) {
  light = next ? through : 1;
  update();
}

function update() {
  // The opening splash reads it from here, so it never brings back the bright colour behind a pop-up.
  const shown = getPageThemeColor();
  if (shown) document.documentElement.dataset.themeShown = shown;
  else delete document.documentElement.dataset.themeShown;
  listeners.forEach((listener) => listener());
  // The opening splash sets the colour itself when it fades.
  if (!document.documentElement.classList.contains('startup-active')) applyThemeColor();
}
