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

export const preloadDealerImages = (dealers: any[]): void => {
  if (!Array.isArray(dealers)) return;
  const urlsToPreload: string[] = [];

  dealers.forEach((dealer) => {
    if (dealer?.image) {
      urlsToPreload.push(dealer.image);
    }
    if (Array.isArray(dealer?.cars)) {
      dealer.cars.forEach((car: any) => {
        if (Array.isArray(car?.photos) && car.photos.length > 0) {
          urlsToPreload.push(car.photos[0]);
          if (car.photos[1]) urlsToPreload.push(car.photos[1]);
        }
      });
    }
  });

  // Preload in next tick without blocking UI thread
  if (typeof window !== 'undefined') {
    if ('requestIdleCallback' in window) {
      (window as any).requestIdleCallback(() => preloadImages(urlsToPreload));
    } else {
      setTimeout(() => preloadImages(urlsToPreload), 10);
    }
  }
};

/** Preload all core branding and modal imagery */
export const preloadCoreAssets = (): void => {
  preloadImages([
    '/logo-preloader.png',
    '/logo-cropped.png',
    '/logo-icon.png',
    '/logo.png',
    '/assets/explore-truck.png',
    '/assets/explore-hero.png',
    '/assets/car-select.png',
    '/assets/bike-select.png',
    '/assets/scooty-select.png'
  ]);
};
