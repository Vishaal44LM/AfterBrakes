import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { SITE_DESCRIPTION, SITE_JSON_LD, SITE_ORIGIN, SITE_TITLE } from './src/utils/siteInfo.ts';

interface StaticSeoRoute {
  outFile: string;
  canonicalPath: string;
  title: string;
  description: string;
  ogType: string;
  robots: string;
  h1: string;
  h2: string;
  summary: string;
  jsonLd?: Record<string, unknown>;
}

/** The front door: the home page and the two pages it opens, login and Explore. */
const FRONT_DOOR = {
  canonicalPath: '/',
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  ogType: 'website',
  robots: 'index, follow',
  h1: 'After Brakes',
  h2: 'Student Pooling and Self-drive Rentals',
  summary: SITE_DESCRIPTION,
  jsonLd: SITE_JSON_LD,
};

const STATIC_ROUTES: StaticSeoRoute[] = [
  { ...FRONT_DOOR, outFile: 'index.html' },
  { ...FRONT_DOOR, outFile: 'auth/index.html' },
  { ...FRONT_DOOR, outFile: 'explore/index.html' },
  {
    outFile: 'car-bike-rentals/index.html',
    canonicalPath: '/car-bike-rentals',
    title: 'Self-Drive Car & Bike Rentals | After Brakes',
    description:
      'Browse KYC-verified dealerships offering doorstep car and two-wheeler rentals across India on After Brakes.',
    ogType: 'website',
    robots: 'index, follow',
    h1: 'Self-Drive Car & Bike Rentals Across India',
    h2: 'Direct dealer bookings with zero platform commission',
    summary:
      'Book inspected sedans, hatchbacks, SUVs, motorcycles, and scooters directly from verified neighbourhood rental hubs.',
    jsonLd: SITE_JSON_LD,
  },
  {
    outFile: 'student-pooling/index.html',
    canonicalPath: '/student-pooling',
    title: 'Student Commute Pooling | After Brakes',
    description:
      'Share campus commute fuel costs transparently using student car, bike, and scooty pooling on After Brakes.',
    ogType: 'website',
    robots: 'index, follow',
    h1: 'Student Commute Pooling on After Brakes',
    h2: 'Non-profit fuel-cost splitting based on route distance and mileage',
    summary:
      'College commuters share empty seats on daily university routes with transparent fuel-cost sharing and direct UPI settlement.',
    jsonLd: SITE_JSON_LD,
  },
  {
    outFile: 'legal/index.html',
    canonicalPath: '/legal',
    title: 'Privacy Policy & Terms | After Brakes',
    description:
      'Read After Brakes privacy policy, KYC verification terms, and marketplace rental guidelines.',
    ogType: 'article',
    robots: 'index, follow',
    h1: 'After Brakes Privacy Policy and Terms of Service',
    h2: 'KYC Verification, Data Protection & Marketplace Rules',
    summary:
      'Transparent policies covering customer identity verification, rental agreements, data privacy, and grievance redressal.',
  },
  {
    outFile: 'dealer/legal/index.html',
    canonicalPath: '/dealer/legal',
    title: 'Partner Dealer Terms & Privacy | After Brakes',
    description:
      'Review partner dealership onboarding terms, KYC compliance, and vehicle listing policies on After Brakes.',
    ogType: 'article',
    robots: 'index, follow',
    h1: 'After Brakes Partner Dealership Legal Terms',
    h2: 'Dealership Onboarding, Fleet Compliance & Direct Settlement',
    summary:
      'Terms and privacy terms governing approved self-drive rental dealership partners on After Brakes.',
  },
  {
    outFile: 'pooling/legal/index.html',
    canonicalPath: '/pooling/legal',
    title: 'Student Pooling Policy & Terms | After Brakes',
    description:
      'Read After Brakes campus student pooling guidelines, helmet rules, and fuel-cost split policy.',
    ogType: 'article',
    robots: 'index, follow',
    h1: 'After Brakes Student Pooling Guidelines & Terms',
    h2: 'Non-Commercial Fuel Splitting & Campus Safety Rules',
    summary:
      'Guidelines covering Student ID verification, helmet compliance, white-board plate cost-sharing limits, and direct UPI settlement.',
  },
  {
    outFile: '404/index.html',
    canonicalPath: '/404',
    title: 'Page Not Found | After Brakes',
    description: 'The requested page could not be found on After Brakes.',
    ogType: 'website',
    robots: 'noindex, nofollow',
    h1: '404 — Page Not Found',
    h2: 'Return to After Brakes',
    summary: 'The link you followed may be broken or the page may have moved.',
  },
];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderRouteHtml(template: string, route: StaticSeoRoute): string {
  const canonicalUrl = `${SITE_ORIGIN}${route.canonicalPath}`;
  const titleEsc = escapeHtml(route.title);
  const descEsc = escapeHtml(route.description);
  const jsonLdScript = route.jsonLd
    ? `<script id="ab-jsonld" type="application/ld+json">${JSON.stringify(route.jsonLd)}</script>`
    : '';

  const semanticBody = `<main data-app-loading style="max-width:720px;margin:0 auto;padding:24px;color:#fff;font-family:sans-serif">` +
    `<h1>${escapeHtml(route.h1)}</h1>` +
    `<h2>${escapeHtml(route.h2)}</h2>` +
    `<p>${escapeHtml(route.summary)}</p>` +
    `<nav aria-label="Primary links"><a href="/">After Brakes</a> | <a href="/student-pooling">Student Pooling</a> | <a href="/car-bike-rentals">Self-drive Car and Bike Rentals</a> | <a href="/legal">Privacy and Terms</a></nav>` +
    `</main>`;

  return template
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${titleEsc}</title>`)
    .replace(/<meta name="description"[^>]*>/i, `<meta name="description" content="${descEsc}" />`)
    .replace(/<meta name="robots"[^>]*>/i, `<meta name="robots" content="${route.robots}" />`)
    .replace(/<link rel="canonical"[^>]*>/i, `<link rel="canonical" href="${canonicalUrl}" />`)
    .replace(/<meta property="og:type"[^>]*>/i, `<meta property="og:type" content="${route.ogType}" />`)
    .replace(/<meta property="og:title"[^>]*>/i, `<meta property="og:title" content="${titleEsc}" />`)
    .replace(/<meta property="og:description"[^>]*>/i, `<meta property="og:description" content="${descEsc}" />`)
    .replace(/<meta property="og:url"[^>]*>/i, `<meta property="og:url" content="${canonicalUrl}" />`)
    .replace(/<meta name="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${titleEsc}" />`)
    .replace(/<meta name="twitter:description"[^>]*>/i, `<meta name="twitter:description" content="${descEsc}" />`)
    .replace(/<script id="ab-jsonld"[\s\S]*?<\/script>/i, jsonLdScript)
    .replace('<div id="root"></div>', `<div id="root">${semanticBody}</div>`);
}

function getInlinePreloaderLogoDataUri(): string | null {
  const logoPath = path.resolve(process.cwd(), 'public', 'logo-preloader.webp');
  if (!fs.existsSync(logoPath)) return null;
  const base64 = fs.readFileSync(logoPath).toString('base64');
  return `data:image/webp;base64,${base64}`;
}

function inlineSplashLogo(html: string): string {
  const dataUri = getInlinePreloaderLogoDataUri();
  if (!dataUri) return html;
  return html.replace(
    /(<div id="startup-logo">[\s\S]*?<img\s+[^>]*?)src="\/logo-preloader\.webp"/i,
    `$1src="${dataUri}"`
  );
}

function seoPrerenderPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'after-brakes-seo-prerender',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    transformIndexHtml(html) {
      return inlineSplashLogo(html);
    },
    closeBundle() {
      const distRoot = path.resolve(process.cwd(), outDir);
      const indexFile = path.join(distRoot, 'index.html');
      if (!fs.existsSync(indexFile)) return;
      const baseHtml = inlineSplashLogo(fs.readFileSync(indexFile, 'utf8'));
      fs.writeFileSync(indexFile, baseHtml, 'utf8');

      for (const route of STATIC_ROUTES) {
        const targetPath = path.join(distRoot, route.outFile);
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        fs.writeFileSync(targetPath, renderRouteHtml(baseHtml, route), 'utf8');
      }

      const today = new Date().toISOString().slice(0, 10);
      // Only each page's main address, so login and Explore are not listed next to the home page they belong to
      const indexableRoutes = STATIC_ROUTES.filter(
        r => r.robots.startsWith('index') && r.outFile === `${r.canonicalPath}/index.html`.replace(/^\/+/, '')
      );
      const sitemapXml =
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        indexableRoutes
          .map(
            r =>
              `  <url>\n` +
              `    <loc>${SITE_ORIGIN}${r.canonicalPath}</loc>\n` +
              `    <lastmod>${today}</lastmod>\n` +
              `    <changefreq>${r.canonicalPath === '/' || r.canonicalPath === '/student-pooling' || r.canonicalPath === '/car-bike-rentals' ? 'daily' : 'weekly'}</changefreq>\n` +
              `    <priority>${r.canonicalPath === '/' ? '1.0' : r.canonicalPath.includes('legal') ? '0.5' : '0.9'}</priority>\n` +
              `  </url>`
          )
          .join('\n') +
        `\n</urlset>\n`;
      fs.writeFileSync(path.join(distRoot, 'sitemap.xml'), sitemapXml, 'utf8');
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), seoPrerenderPlugin()],
});
