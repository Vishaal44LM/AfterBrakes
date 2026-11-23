import type { ComponentProps } from 'react';

const FALLBACK_PHOTO = '/assets/car-select.webp';

export default function CatalogPhoto({
  src,
  loading = 'lazy',
  ...props
}: Omit<ComponentProps<'img'>, 'onError' | 'decoding'>) {
  return (
    <img
      {...props}
      src={src || FALLBACK_PHOTO}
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
