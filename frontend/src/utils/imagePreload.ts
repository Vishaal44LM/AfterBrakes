import legacyShopPhoto from '../assets/catalog/listing-1f55ec4d6b0c.webp';
import legacyVehiclePhoto from '../assets/catalog/listing-5b7ccbf6e2d0.webp';

// Display copies of older catalog uploads that predate upload compression.
const smallerCatalogPhotos = new Map([
  ["https://xbgrwwkidxttsarmsbuw.supabase.co/storage/v1/object/public/afterbrakes-media/shops/1795055480875_bo0ps6j.webp", legacyShopPhoto],
  ["https://xbgrwwkidxttsarmsbuw.supabase.co/storage/v1/object/public/afterbrakes-media/vehicles/1795377336253_radj3j0.webp", legacyVehiclePhoto],
]);

export const DEALERSHIP_COVER_WIDTH = 960;
export const LISTING_PHOTO_WIDTH = 480;
export const EAGER_LISTING_PHOTOS = 2;

const warmedPhotos = new Map<string, HTMLImageElement>();
const MAX_WARMED_PHOTOS = 8;

export function resizePhoto(src: string, width: number) {
  const smallerPhoto = smallerCatalogPhotos.get(src);
  if (smallerPhoto) return smallerPhoto;
  if (!src.startsWith('https://images.unsplash.com/')) return src;
  const url = new URL(src);
  const originalWidth = Number(url.searchParams.get('w'));
  if (originalWidth > 0 && originalWidth <= width) return src;
  url.searchParams.set('w', String(width));
  return url.href;
}

// Keep a small number of likely next photos ready across route changes.
export function preloadImage(url?: string, priority: 'low' | 'auto' = 'low') {
  if (!url || !/^https?:|^\/(?!\/)/i.test(url)) return;

  const existing = warmedPhotos.get(url);
  if (existing) {
    warmedPhotos.delete(url);
    warmedPhotos.set(url, existing);
    return;
  }
  const image = new Image();
  warmedPhotos.set(url, image);
  if (warmedPhotos.size > MAX_WARMED_PHOTOS) {
    const oldest = warmedPhotos.keys().next().value;
    if (oldest) warmedPhotos.delete(oldest);
  }
  image.fetchPriority = priority;
  image.decoding = 'async';
  image.onerror = () => {
    if (warmedPhotos.get(url) === image) warmedPhotos.delete(url);
  };
  image.src = url;
  void image.decode().catch(() => {});
}
