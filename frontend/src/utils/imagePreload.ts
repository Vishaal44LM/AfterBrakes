/**
 * High-performance image preloader and cache manager.
 * Preloads vehicle, logo, and dealer imagery into the browser's memory cache
 * so images render with zero latency when components mount or users navigate.
 */

const preloadedUrls = new Set<string>();

export const preloadImage = (url: string | undefined | null): Promise<void> => {
  if (!url || typeof url !== 'string' || preloadedUrls.has(url)) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      preloadedUrls.add(url);
      resolve();
    };
    img.onerror = () => {
      preloadedUrls.add(url);
      resolve();
    };
    img.src = url;
  });
};

export const preloadImages = (urls: (string | undefined | null)[]): void => {
  if (!Array.isArray(urls)) return;
  urls.forEach((url) => {
    if (url && typeof url === 'string' && !preloadedUrls.has(url)) {
      preloadImage(url);
    }
  });
};
