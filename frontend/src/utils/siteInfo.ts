/** The site's name and public wording. The app, the built pages and Google's data all read it from here, so they always match. */
export const SITE_ORIGIN = 'https://afterbrakes.in';
export const SITE_TITLE = 'After Brakes | Student Pooling and Self-drive Rentals';
export const SITE_DESCRIPTION =
  'After Brakes is for student pooling and self-drive rentals. Share the fuel cost on college rides, or rent a car or bike from verified local dealers.';

const organization = {
  '@type': 'Organization',
  '@id': `${SITE_ORIGIN}/#organization`,
  name: 'After Brakes',
  alternateName: ['AfterBrakes', 'afterbrakes'],
  url: `${SITE_ORIGIN}/`,
  logo: `${SITE_ORIGIN}/android-chrome-512x512.png`,
  email: 'afterbrakes@gmail.com',
  address: { '@type': 'PostalAddress', addressLocality: 'Chennai', addressRegion: 'Tamil Nadu', addressCountry: 'IN' },
  sameAs: ['https://www.linkedin.com/company/after-brakes/', 'https://www.instagram.com/afterbrakes/'],
};

/** Tells Google this is a brand with these spellings, not a question about car brakes. */
export const SITE_JSON_LD: Record<string, unknown> = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_ORIGIN}/#website`,
      name: 'After Brakes',
      alternateName: ['AfterBrakes', 'after brakes', 'afterbrakes', 'afterbrakes.in'],
      url: `${SITE_ORIGIN}/`,
      inLanguage: 'en-IN',
      publisher: { '@id': organization['@id'] },
    },
    organization,
    {
      '@type': 'WebApplication',
      name: 'After Brakes',
      url: `${SITE_ORIGIN}/`,
      applicationCategory: 'TravelApplication',
      operatingSystem: 'Web, iOS, Android',
      description: SITE_DESCRIPTION,
      publisher: { '@id': organization['@id'] },
    },
  ],
};
