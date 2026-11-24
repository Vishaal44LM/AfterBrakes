import type { ComponentProps } from 'react';

const FALLBACK_PHOTO = '/assets/car-select.webp';

export function resizePhoto(src: string, width: number) {
  if (!src.startsWith('https://images.unsplash.com/')) return src;
  const url = new URL(src);
  const originalWidth = Number(url.searchParams.get('w'));
  if (originalWidth > 0 && originalWidth <= width) return src;
  url.searchParams.set('w', String(width));
  return url.href;
}

export default function CatalogPhoto({
  src,
  loading = 'lazy',
  imageWidth = 640,
  ...props
}: Omit<ComponentProps<'img'>, 'onError' | 'decoding'> & { imageWidth?: number }) {
  return (
    <img
      {...props}
      src={src ? resizePhoto(src, imageWidth) : FALLBACK_PHOTO}
      loading={loading}
      decoding="async"
      onError={({ currentTarget }) => {
        if (currentTarget.getAttribute('src') !== FALLBACK_PHOTO) {
          currentTarget.src = FALLBACK_PHOTO;
        }
      }}
    />
  );
}
