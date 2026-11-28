import type { ComponentProps } from 'react';
import { resizePhoto } from '../../utils/imagePreload';

const FALLBACK_PHOTO = '/assets/car-select.webp';

export default function CatalogPhoto({
  src,
  loading = 'lazy',
  imageWidth = 640,
  ...props
}: Omit<ComponentProps<'img'>, 'onError' | 'decoding'> & { imageWidth?: number }) {
  const photo = src ? resizePhoto(src, imageWidth) : FALLBACK_PHOTO;
  return (
    <img
      {...props}
      src={photo}
      loading={loading}
      decoding="async"
      onError={({ currentTarget }) => {
        const attempted = currentTarget.getAttribute('src');
        if (src && src !== photo && attempted === photo) {
          currentTarget.src = src;
        } else if (attempted !== FALLBACK_PHOTO) {
          currentTarget.src = FALLBACK_PHOTO;
        }
      }}
    />
  );
}
