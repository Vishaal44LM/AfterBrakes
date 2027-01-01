import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { SITE_DESCRIPTION, SITE_JSON_LD, SITE_ORIGIN, SITE_TITLE } from './siteInfo';

export interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalPath: string;
  ogType: 'website' | 'article' | 'product';
  robots: string;
  jsonLd?: Record<string, unknown>;
}

const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/android-chrome-512x512.png`;

export function getSeoMeta(pathname: string): RouteSeoMeta {
  const cleanPath = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';

  // The home page opens the login page, or Explore when signed in. All three are the site's front door, so they carry its name.
  if (['/', '/home', '/auth', '/explore'].includes(cleanPath)) {
    return {
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      canonicalPath: '/',
      ogType: 'website',
      robots: 'index, follow',
      jsonLd: SITE_JSON_LD,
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
      jsonLd: SITE_JSON_LD,
    };
  }

  if (cleanPath === '/student-pooling') {
    return {
      title: 'Student Commute Pooling | After Brakes',
      description:
        'Share campus commute fuel costs transparently using student car, bike, and scooty pooling on After Brakes.',
      canonicalPath: '/student-pooling',
      ogType: 'website',
      robots: 'index, follow',
      jsonLd: SITE_JSON_LD,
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
      title: 'Shared Student Pooling Ride | After Brakes',
      description:
        'View route stops, departure timing, and fuel-cost split details for this student pooling ride on After Brakes.',
      canonicalPath: cleanPath,
      ogType: 'website',
      // A ride is over in a day and shows a student's name and number plate, so it stays out of search results
      robots: 'noindex, follow',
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
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`}`;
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
