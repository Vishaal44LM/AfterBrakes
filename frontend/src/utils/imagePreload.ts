const warmedPhotos = new Set<string>();

// Warm only the next photo in an open gallery once its current photo is visible.
export function preloadImage(url?: string) {
  if (!url || !/^https?:|^\/(?!\/)/i.test(url) || warmedPhotos.has(url)) return;

  warmedPhotos.add(url);
  if (warmedPhotos.size > 48) {
    const oldest = warmedPhotos.values().next().value;
    if (oldest) warmedPhotos.delete(oldest);
  }

  const image = new Image();
  image.fetchPriority = 'low';
  image.decoding = 'async';
  image.onerror = () => warmedPhotos.delete(url);
  image.src = url;
}
