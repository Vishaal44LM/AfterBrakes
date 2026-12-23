import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export const DEFAULT_SITE_ORIGIN = 'https://afterbrakes.in';

export interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalPath: string;
  ogType: 'website' | 'article' | 'product';
  robots: string;
  jsonLd?: Record<string, unknown>;
}

const DEFAULT_OG_IMAGE = `${DEFAULT_SITE_ORIGIN}/android-chrome-512x512.png`;
const SOCIAL_SAME_AS = [
  'https://www.linkedin.com/company/after-brakes/',
  'https://www.instagram.com/afterbrakes/',
];

function organizationSchema(origin: string): Record<string, unknown> {
  return {
    '@type': 'Organization',
    name: 'After Brakes',
    url: `${origin}/`,
    logo: `${origin}/android-chrome-512x512.png`,
    email: 'afterbrakes@gmail.com',
    sameAs: SOCIAL_SAME_AS,
  };
}

function baseWebAppSchema(origin: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        name: 'After Brakes',
        alternateName: ['AfterBrakes', 'afterbrakes.in'],
        url: `${origin}/`,
      },
      organizationSchema(origin),
      {
        '@type': 'WebApplication',
        name: 'After Brakes',
        url: `${origin}/`,
        applicationCategory: 'TravelApplication',
        operatingSystem: 'Web, iOS, Android',
        description:
          'Student commute fuel-split pooling and self-drive car & bike rentals with zero platform fee across India.',
        offers: {
          '@type': 'AggregateOffer',
          priceCurrency: 'INR',
          availability: 'https://schema.org/InStock',
        },
        publisher: organizationSchema(origin),
      },
    ],
  };
}

export function getSeoMeta(pathname: string): RouteSeoMeta {
  const cleanPath = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';

  if (cleanPath === '/' || cleanPath === '/home') {
    return {
      title: 'After Brakes | Student Pooling & Self-Drive Rentals',
      description:
        'Split commute fuel costs with verified student pooling or rent verified self-drive cars and bikes with doorstep delivery on After Brakes.',
      canonicalPath: '/',
      ogType: 'website',
      robots: 'index, follow',
      jsonLd: baseWebAppSchema(DEFAULT_SITE_ORIGIN),
    };
  }

  if (cleanPath === '/explore') {
    return {
      title: 'Explore Student Pool & Rentals | After Brakes',
      description:
        'Search verified campus student pool rides or available self-drive cars and bikes near your pickup location on After Brakes.',
      canonicalPath: '/explore',
      ogType: 'website',
      robots: 'noindex, nofollow',
      jsonLd: baseWebAppSchema(DEFAULT_SITE_ORIGIN),
    };
  }

  if (cleanPath === '/car-bike-rentals') {
    return {
      title: 'Self-Drive Car & Bike Rentals | After Brakes',
      description:
        'Browse KYC-verified dealerships offering doorstep car and two-wheeler rentals across India on After Brakes.',
      canonicalPath: '/car-bike-rentals',
      ogType: 'website',
      robots: 'index, follow',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebSite',
            name: 'After Brakes',
            alternateName: ['AfterBrakes', 'afterbrakes.in'],
            url: `${DEFAULT_SITE_ORIGIN}/`,
          },
          organizationSchema(DEFAULT_SITE_ORIGIN),
          {
            '@type': 'AutoRental',
            name: 'After Brakes Rentals',
            url: `${DEFAULT_SITE_ORIGIN}/car-bike-rentals`,
            areaServed: 'India',
          },
        ],
      },
    };
  }

  if (cleanPath === '/student-pooling') {
    return {
      title: 'Student Commute Pooling | After Brakes',
      description:
        'Share campus commute fuel costs transparently using verified student car, bike, and scooty pooling on After Brakes.',
      canonicalPath: '/student-pooling',
      ogType: 'website',
      robots: 'index, follow',
      jsonLd: baseWebAppSchema(DEFAULT_SITE_ORIGIN),
    };
  }

  if (cleanPath === '/auth') {
    return {
      title: 'Sign In or Join | After Brakes',
      description:
        'Log in or create your After Brakes account to book self-drive rental cars and bikes or offer campus student pool rides.',
      canonicalPath: '/auth',
      ogType: 'website',
      robots: 'index, follow',
      jsonLd: baseWebAppSchema(DEFAULT_SITE_ORIGIN),
    };
  }

  if (cleanPath === '/legal' || cleanPath === '/privacy-policy' || cleanPath === '/terms-and-conditions') {
    return {
      title: 'Privacy Policy & Terms | After Brakes',
      description:
        'Read After Brakes privacy policy, KYC verification terms, and marketplace rental guidelines.',
      canonicalPath: '/legal',
      ogType: 'article',
      robots: 'index, follow',
    };
  }

  if (cleanPath === '/dealer/legal') {
    return {
      title: 'Partner Dealer Terms & Privacy | After Brakes',
      description:
        'Review partner dealership onboarding terms, KYC compliance, and vehicle listing policies on After Brakes.',
      canonicalPath: '/dealer/legal',
      ogType: 'article',
      robots: 'index, follow',
    };
  }

  if (cleanPath === '/pooling/legal') {
    return {
      title: 'Student Pooling Policy & Terms | After Brakes',
      description:
        'Read After Brakes campus student pooling guidelines, helmet rules, and fuel-cost split policy.',
      canonicalPath: '/pooling/legal',
      ogType: 'article',
      robots: 'index, follow',
    };
  }

  if (cleanPath.startsWith('/shop/')) {
    return {
      title: 'Verified Rental Shop | After Brakes',
      description:
        'View available rental cars and bikes directly from a verified After Brakes partner dealership.',
      canonicalPath: cleanPath,
      ogType: 'product',
      robots: 'index, follow',
    };
  }

  if (cleanPath.startsWith('/pooling/ride/')) {
    return {
      title: 'Shared Student Pool Ride | After Brakes',
      description:
        'View route stops, departure timing, and fuel-cost split details for this student pool ride on After Brakes.',
      canonicalPath: cleanPath,
      ogType: 'website',
      robots: 'index, follow',
    };
  }

  if (cleanPath === '/404') {
    return {
      title: 'Page Not Found | After Brakes',
      description: 'The requested page could not be found on After Brakes.',
      canonicalPath: '/404',
      ogType: 'website',
      robots: 'noindex, nofollow',
    };
  }

  // Private / transactional / authenticated dashboards must stay out of search indexes
  const isPrivate = [
    '/admin',
    '/payment',
    '/bookings',
    '/wishlists',
    '/chat',
    '/profile',
    '/dealer/',
    '/pooling/dashboard',
    '/pooling/onboard',
    '/invoice-preview',
  ].some(prefix => cleanPath === prefix || cleanPath.startsWith(prefix));

  return {
    title: isPrivate ? 'Account | After Brakes' : 'Page Not Found | After Brakes',
    description: isPrivate
      ? 'Manage your After Brakes bookings, verified vehicles, and trips.'
      : 'The requested page could not be found on After Brakes.',
    canonicalPath: isPrivate ? cleanPath : '/404',
    ogType: 'website',
    robots: 'noindex, nofollow',
  };
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

function upsertLinkRel(rel: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.href = href;
}

function upsertJsonLd(data?: Record<string, unknown>) {
  const existing = document.getElementById('ab-jsonld');
  if (!data) {
    if (existing) existing.remove();
    return;
  }
  const el = existing || document.createElement('script');
  el.id = 'ab-jsonld';
  el.setAttribute('type', 'application/ld+json');
  el.textContent = JSON.stringify(data);
  if (!existing) document.head.appendChild(el);
}

export function applySeoMeta(meta: Partial<RouteSeoMeta> & { pathname?: string }) {
  const defaults = getSeoMeta(meta.pathname || window.location.pathname);
  const title = (meta.title || defaults.title).slice(0, 60);
  const description = (meta.description || defaults.description).slice(0, 160);
  const canonicalPath = meta.canonicalPath || defaults.canonicalPath;
  const origin =
    window.location.hostname && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
      ? window.location.origin
      : DEFAULT_SITE_ORIGIN;
  const canonicalUrl = `${origin}${canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`}`;
  const robots = meta.robots || defaults.robots;
  const ogType = meta.ogType || defaults.ogType;

  document.title = title;
  upsertMetaTag('name', 'description', description);
  upsertMetaTag('name', 'robots', robots);
  upsertLinkRel('canonical', canonicalUrl);

  upsertMetaTag('property', 'og:title', title);
  upsertMetaTag('property', 'og:description', description);
  upsertMetaTag('property', 'og:type', ogType);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:site_name', 'After Brakes');
  upsertMetaTag('property', 'og:image', DEFAULT_OG_IMAGE);

  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:title', title);
  upsertMetaTag('name', 'twitter:description', description);

  upsertJsonLd(meta.jsonLd ?? defaults.jsonLd);
}

export function SeoHead(props: Partial<RouteSeoMeta>) {
  const { pathname } = useLocation();
  useEffect(() => {
    applySeoMeta({ ...props, pathname });
  }, [pathname, props.title, props.description, props.canonicalPath, props.robots, props.ogType, props.jsonLd]);
  return null;
}

export function RouteSeo() {
  const { pathname } = useLocation();
  useEffect(() => {
    applySeoMeta({ pathname });
  }, [pathname]);
  return null;
}
