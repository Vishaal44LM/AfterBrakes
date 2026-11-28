export interface CountryInfo {
  code: string; // ISO 2-letter
  name: string;
  dialCode: string;
  flag: string;
  placeholder: string;
}

export const COUNTRIES: CountryInfo[] = [
  { code: 'IN', name: 'India', dialCode: '+91', flag: '🇮🇳', placeholder: '98401 23456' },
  { code: 'US', name: 'United States', dialCode: '+1', flag: '🇺🇸', placeholder: '(555) 019-2831' },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44', flag: '🇬🇧', placeholder: '7911 123456' },
  { code: 'AE', name: 'United Arab Emirates', dialCode: '+971', flag: '🇦🇪', placeholder: '50 123 4567' },
  { code: 'SG', name: 'Singapore', dialCode: '+65', flag: '🇸🇬', placeholder: '8123 4567' },
  { code: 'CA', name: 'Canada', dialCode: '+1', flag: '🇨🇦', placeholder: '(555) 019-2831' },
  { code: 'AU', name: 'Australia', dialCode: '+61', flag: '🇦🇺', placeholder: '412 345 678' },
  { code: 'SA', name: 'Saudi Arabia', dialCode: '+966', flag: '🇸🇦', placeholder: '50 123 4567' },
  { code: 'QA', name: 'Qatar', dialCode: '+974', flag: '🇶🇦', placeholder: '3312 3456' },
  { code: 'KW', name: 'Kuwait', dialCode: '+965', flag: '🇰🇼', placeholder: '5012 3456' },
  { code: 'OM', name: 'Oman', dialCode: '+968', flag: '🇴🇲', placeholder: '9123 4567' },
  { code: 'BH', name: 'Bahrain', dialCode: '+973', flag: '🇧🇭', placeholder: '3612 3456' },
  { code: 'MY', name: 'Malaysia', dialCode: '+60', flag: '🇲🇾', placeholder: '12-345 6789' },
  { code: 'LK', name: 'Sri Lanka', dialCode: '+94', flag: '🇱🇰', placeholder: '71 234 5678' },
  { code: 'NP', name: 'Nepal', dialCode: '+977', flag: '🇳🇵', placeholder: '984-1234567' },
  { code: 'BD', name: 'Bangladesh', dialCode: '+880', flag: '🇧🇩', placeholder: '1712-345678' },
  { code: 'DE', name: 'Germany', dialCode: '+49', flag: '🇩🇪', placeholder: '151 12345678' },
  { code: 'FR', name: 'France', dialCode: '+33', flag: '🇫🇷', placeholder: '6 12 34 56 78' },
  { code: 'NL', name: 'Netherlands', dialCode: '+31', flag: '🇳🇱', placeholder: '6 12345678' },
  { code: 'IT', name: 'Italy', dialCode: '+39', flag: '🇮🇹', placeholder: '312 345 6789' },
  { code: 'ES', name: 'Spain', dialCode: '+34', flag: '🇪🇸', placeholder: '612 34 56 78' },
  { code: 'CH', name: 'Switzerland', dialCode: '+41', flag: '🇨🇭', placeholder: '78 123 45 67' },
  { code: 'JP', name: 'Japan', dialCode: '+81', flag: '🇯🇵', placeholder: '90-1234-5678' },
  { code: 'KR', name: 'South Korea', dialCode: '+82', flag: '🇰🇷', placeholder: '10-1234-5678' },
  { code: 'NZ', name: 'New Zealand', dialCode: '+64', flag: '🇳🇿', placeholder: '21 123 4567' },
  { code: 'ZA', name: 'South Africa', dialCode: '+27', flag: '🇿🇦', placeholder: '71 123 4567' },
  { code: 'BR', name: 'Brazil', dialCode: '+55', flag: '🇧🇷', placeholder: '(11) 91234-5678' },
  { code: 'MX', name: 'Mexico', dialCode: '+52', flag: '🇲🇽', placeholder: '55 1234 5678' },
  { code: 'ID', name: 'Indonesia', dialCode: '+62', flag: '🇮🇩', placeholder: '812-3456-7890' },
  { code: 'TH', name: 'Thailand', dialCode: '+66', flag: '🇹🇭', placeholder: '81 234 5678' },
  { code: 'VN', name: 'Vietnam', dialCode: '+84', flag: '🇻🇳', placeholder: '91 234 5678' },
  { code: 'PH', name: 'Philippines', dialCode: '+63', flag: '🇵🇭', placeholder: '917 123 4567' }
];

export const DEFAULT_COUNTRY: CountryInfo = COUNTRIES[0]; // India (+91)

export function getCountryByCode(code?: string): CountryInfo {
  if (!code) return DEFAULT_COUNTRY;
  const upper = code.trim().toUpperCase();
  const match = COUNTRIES.find((c) => c.code === upper);
  return match || DEFAULT_COUNTRY;
}

export function getCountryByDialCode(dialCode?: string): CountryInfo {
  if (!dialCode) return DEFAULT_COUNTRY;
  const clean = dialCode.trim();
  const match = COUNTRIES.find((c) => c.dialCode === clean);
  return match || DEFAULT_COUNTRY;
}

/**
 * Synchronous country detection based on user's cached location,
 * coordinate bounds (e.g. India bounding box), browser timezone, and locale.
 */
export function detectUserCountrySync(): CountryInfo {
  if (typeof window === 'undefined') return DEFAULT_COUNTRY;

  try {
    // 1. Manually saved or previously detected preference
    const saved = localStorage.getItem('ab_user_country_code');
    if (saved) {
      const found = COUNTRIES.find((c) => c.code === saved.toUpperCase());
      if (found) return found;
    }

    // 2. Check location string if present
    const locStr = (
      localStorage.getItem('ab_search_location') ||
      localStorage.getItem('userLocation') ||
      ''
    ).toLowerCase();

    if (locStr) {
      if (
        locStr.includes('india') ||
        locStr.includes('tamil nadu') ||
        locStr.includes('chennai') ||
        locStr.includes('bangalore') ||
        locStr.includes('bengaluru') ||
        locStr.includes('mumbai') ||
        locStr.includes('delhi') ||
        locStr.includes('hyderabad') ||
        locStr.includes('kolkata') ||
        locStr.includes('pune') ||
        locStr.includes('kochi') ||
        locStr.includes('kerala') ||
        locStr.includes('karnataka') ||
        locStr.includes('maharashtra') ||
        locStr.includes('gujarat') ||
        locStr.includes('rajasthan') ||
        locStr.includes('chandigarh') ||
        locStr.includes('goa') ||
        locStr.includes('guduvancheri') ||
        locStr.includes('tambaram')
      ) {
        return getCountryByCode('IN');
      }
      if (locStr.includes('emirates') || locStr.includes('dubai') || locStr.includes('abu dhabi') || locStr.includes('sharjah') || locStr.includes('uae')) {
        return getCountryByCode('AE');
      }
      if (locStr.includes('united kingdom') || locStr.includes('london') || locStr.includes('manchester') || locStr.includes('birmingham') || locStr.includes('uk')) {
        return getCountryByCode('GB');
      }
      if (locStr.includes('united states') || locStr.includes('usa') || locStr.includes('new york') || locStr.includes('california') || locStr.includes('texas')) {
        return getCountryByCode('US');
      }
      if (locStr.includes('singapore')) {
        return getCountryByCode('SG');
      }
      if (locStr.includes('australia') || locStr.includes('sydney') || locStr.includes('melbourne')) {
        return getCountryByCode('AU');
      }
      if (locStr.includes('canada') || locStr.includes('toronto') || locStr.includes('vancouver')) {
        return getCountryByCode('CA');
      }
      if (locStr.includes('malaysia') || locStr.includes('kuala lumpur')) {
        return getCountryByCode('MY');
      }
      if (locStr.includes('saudi') || locStr.includes('riyadh')) {
        return getCountryByCode('SA');
      }
      if (locStr.includes('qatar') || locStr.includes('doha')) {
        return getCountryByCode('QA');
      }
    }

    // 3. Check coordinates if available
    const latStr = localStorage.getItem('userLat') || localStorage.getItem('ab_search_lat');
    const lngStr = localStorage.getItem('userLng') || localStorage.getItem('ab_search_lng');
    if (latStr && lngStr) {
      const lat = parseFloat(latStr);
      const lng = parseFloat(lngStr);
      if (!isNaN(lat) && !isNaN(lng)) {
        // India bounding box (approx lat 6°N - 37.5°N, lng 68°E - 97.5°E)
        if (lat >= 6.0 && lat <= 37.5 && lng >= 68.0 && lng <= 97.5) {
          return getCountryByCode('IN');
        }
        // UAE bounding box
        if (lat >= 22.5 && lat <= 26.5 && lng >= 51.0 && lng <= 56.5) {
          return getCountryByCode('AE');
        }
        // Singapore
        if (lat >= 1.15 && lat <= 1.48 && lng >= 103.6 && lng <= 104.05) {
          return getCountryByCode('SG');
        }
        // UK
        if (lat >= 49.5 && lat <= 61.0 && lng >= -8.5 && lng <= 2.0) {
          return getCountryByCode('GB');
        }
        // US
        if (lat >= 24.5 && lat <= 49.5 && lng >= -125.0 && lng <= -66.5) {
          return getCountryByCode('US');
        }
        // Australia
        if (lat >= -44.0 && lat <= -10.0 && lng >= 112.0 && lng <= 154.0) {
          return getCountryByCode('AU');
        }
        // Canada
        if (lat >= 42.0 && lat <= 70.0 && lng >= -141.0 && lng <= -52.0) {
          return getCountryByCode('CA');
        }
      }
    }

    // 4. Timezone mapping
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz) {
      if (tz.includes('Kolkata') || tz.includes('Calcutta') || tz.includes('India')) return getCountryByCode('IN');
      if (tz.includes('Dubai')) return getCountryByCode('AE');
      if (tz.includes('Singapore')) return getCountryByCode('SG');
      if (tz.includes('London')) return getCountryByCode('GB');
      if (tz.includes('New_York') || tz.includes('Chicago') || tz.includes('Los_Angeles') || tz.includes('Denver') || tz.includes('Phoenix')) return getCountryByCode('US');
      if (tz.includes('Toronto') || tz.includes('Vancouver') || tz.includes('Edmonton') || tz.includes('Montreal')) return getCountryByCode('CA');
      if (tz.includes('Sydney') || tz.includes('Melbourne') || tz.includes('Brisbane') || tz.includes('Perth')) return getCountryByCode('AU');
      if (tz.includes('Kuala_Lumpur')) return getCountryByCode('MY');
      if (tz.includes('Riyadh')) return getCountryByCode('SA');
      if (tz.includes('Qatar')) return getCountryByCode('QA');
      if (tz.includes('Colombo')) return getCountryByCode('LK');
      if (tz.includes('Kathmandu')) return getCountryByCode('NP');
      if (tz.includes('Dhaka')) return getCountryByCode('BD');
      if (tz.includes('Berlin') || tz.includes('Frankfurt')) return getCountryByCode('DE');
      if (tz.includes('Paris')) return getCountryByCode('FR');
      if (tz.includes('Tokyo')) return getCountryByCode('JP');
      if (tz.includes('Auckland')) return getCountryByCode('NZ');
    }

    // 5. Browser Locale Language hint (e.g. en-IN, en-US)
    if (typeof navigator !== 'undefined' && navigator.language) {
      const parts = navigator.language.split('-');
      if (parts.length > 1) {
        const countryFromLang = COUNTRIES.find((c) => c.code === parts[1].toUpperCase());
        if (countryFromLang) return countryFromLang;
      }
    }
  } catch {}

  return DEFAULT_COUNTRY;
}

/**
 * Asynchronously detects user country using GPS coordinates reverse-geocode or IP API with fast fallback.
 */
export async function detectUserCountry(): Promise<CountryInfo> {
  const syncCountry = detectUserCountrySync();
  if (typeof window === 'undefined') return syncCountry;

  // If already explicitly stored, return immediately
  const cached = localStorage.getItem('ab_user_country_code');
  if (cached) {
    const match = COUNTRIES.find((c) => c.code === cached.toUpperCase());
    if (match) return match;
  }

  // 1. Try reverse geocoding if lat/lng are already available
  const latStr = localStorage.getItem('userLat') || localStorage.getItem('ab_search_lat');
  const lngStr = localStorage.getItem('userLng') || localStorage.getItem('ab_search_lng');
  if (latStr && lngStr) {
    const lat = parseFloat(latStr);
    const lng = parseFloat(lngStr);
    if (!isNaN(lat) && !isNaN(lng)) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 2000);
        const geoRes = await fetch(
          `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`,
          { signal: controller.signal }
        );
        clearTimeout(timeout);
        if (geoRes.ok) {
          const geoData = await geoRes.json();
          if (geoData?.countryCode) {
            const found = COUNTRIES.find((c) => c.code === geoData.countryCode.toUpperCase());
            if (found) {
              localStorage.setItem('ab_user_country_code', found.code);
              return found;
            }
          }
        }
      } catch {}
    }
  }

  // 2. Fast IP Geolocation fallback
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    const res = await fetch('https://api.country.is/', { signal: controller.signal });
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      if (data && data.country) {
        const found = COUNTRIES.find((c) => c.code === data.country.toUpperCase());
        if (found) {
          localStorage.setItem('ab_user_country_code', found.code);
          return found;
        }
      }
    }
  } catch {}

  // Save the detected sync country so future calls are instant
  if (syncCountry && syncCountry.code) {
    localStorage.setItem('ab_user_country_code', syncCountry.code);
  }

  return syncCountry;
}

/**
 * Splits a full raw phone number into CountryInfo and national number.
 * e.g. "+91 98401 23456" -> { country: India, nationalNumber: "9840123456" }
 * e.g. "9840123456" -> { country: defaultCountry, nationalNumber: "9840123456" }
 */
export function splitPhoneNumber(
  rawPhone?: string,
  fallbackCountry?: CountryInfo
): { country: CountryInfo; nationalNumber: string } {
  const effectiveFallback = fallbackCountry || detectUserCountrySync();
  if (!rawPhone || !rawPhone.trim()) {
    return { country: effectiveFallback, nationalNumber: '' };
  }

  const trimmed = rawPhone.trim();

  // If it starts with '+', search matching country by dial code (longest first)
  if (trimmed.startsWith('+')) {
    const sorted = [...COUNTRIES].sort((a, b) => b.dialCode.length - a.dialCode.length);
    for (const c of sorted) {
      if (trimmed.startsWith(c.dialCode)) {
        const national = trimmed.slice(c.dialCode.length).replace(/[\s\-\(\)]/g, '');
        return { country: c, nationalNumber: national };
      }
    }
  }

  // If it starts with 91 and has 12 digits (e.g. 919840123456)
  const cleanDigits = trimmed.replace(/\D/g, '');
  if (cleanDigits.length === 12 && cleanDigits.startsWith('91')) {
    return { country: getCountryByCode('IN'), nationalNumber: cleanDigits.slice(2) };
  }

  // Otherwise assume national number with fallback country
  return { country: effectiveFallback, nationalNumber: cleanDigits };
}

/**
 * Combines country dial code with national number cleanly:
 * e.g. "+91 9840123456"
 */
export function formatFullPhoneNumber(dialCode: string, nationalNumber: string): string {
  const digits = nationalNumber.replace(/\D/g, '');
  if (!digits) return '';
  return `${dialCode.trim()} ${digits}`;
}

export const INDIAN_DIAL_CODE = '+91';

export function getIndianPhoneDigits(rawPhone: string): string | null {
  const phone = rawPhone.trim();
  const digits = phone.replace(/\D/g, '');
  const hasInternationalPrefix = /^\(?\s*\+/.test(phone) || digits.startsWith('00');
  if (hasInternationalPrefix) {
    const internationalDigits = digits.startsWith('00') ? digits.slice(2) : digits;
    return internationalDigits.startsWith('91') ? internationalDigits.slice(2) : null;
  }
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export function normalizeIndianPhoneNumber(rawPhone: string): string {
  const digits = getIndianPhoneDigits(rawPhone);
  return digits?.length === 10 ? formatFullPhoneNumber(INDIAN_DIAL_CODE, digits) : '';
}

/**
 * Formats a phone number for display across the application, guaranteeing country code representation.
 * Uses India as the default for stored numbers without a country code.
 * e.g. "7305260551" -> "+91 73052 60551"
 * e.g. "+91 7305260551" -> "+91 73052 60551"
 */
export function formatDisplayPhoneNumber(rawPhone?: string, defaultDialCode?: string): string {
  if (!rawPhone || !rawPhone.trim()) return '';

  const fallback = defaultDialCode 
    ? getCountryByDialCode(defaultDialCode)
    : getCountryByCode('IN');

  const { country, nationalNumber } = splitPhoneNumber(rawPhone, fallback);

  if (!nationalNumber) return rawPhone;

  // Format 10-digit Indian / US numbers with readable grouping
  if (nationalNumber.length === 10) {
    return `${country.dialCode} ${nationalNumber.slice(0, 5)} ${nationalNumber.slice(5)}`;
  }

  return `${country.dialCode} ${nationalNumber}`;
}
