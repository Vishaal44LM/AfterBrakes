const DARK = '#1E1E1E';

/** The colour behind the phone's clock and battery. A page can ask for its own; every other page is dark. */
export function applyThemeColor() {
  const color = document.documentElement.dataset.themeColor || DARK;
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
  // The opening splash sets the colour itself when it fades.
  if (!document.documentElement.classList.contains('startup-active')) applyThemeColor();
}
