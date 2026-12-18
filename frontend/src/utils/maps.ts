/**
 * Unified Google Maps and Geolocation Utilities
 * Provides accurate coordinate-based links for navigation, searching, and dealer directions.
 * Uses exact lat,lng coordinates in URLs to place a precise pin on Google Maps,
 * matching the exact location pointer set on the in-app map.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

// Default hub: After Brakes Garage, Nandhivaram, Guduvancheri, Chennai
export const DEFAULT_DEALER_COORDS: LatLng = {
  lat: 12.8534106,
  lng: 80.0680474
};

export const DEFAULT_DEALER_ADDRESS = 'Nandhivaram, Guduvancheri, Chennai, Tamil Nadu 603202';

/**
 * Helper: parse lat/lng to numbers and validate coordinates.
 */
function parseCoords(
  lat?: number | string | null,
  lng?: number | string | null
): { numLat: number; numLng: number; hasCoords: boolean } {
  const numLat = typeof lat === 'string' ? parseFloat(lat) : (lat ?? NaN);
  const numLng = typeof lng === 'string' ? parseFloat(lng) : (lng ?? NaN);
  const hasCoords =
    !isNaN(numLat) && !isNaN(numLng) && numLat !== 0 && numLng !== 0;
  return { numLat, numLng, hasCoords };
}

/**
 * Returns a Google Maps Directions URL.
 * When coordinates are present, routes directly to the exact pin location.
 */
export function getGmapsDirectionsUrl(
  lat?: number | string | null,
  lng?: number | string | null,
  fallbackAddress?: string
): string {
  const { numLat, numLng, hasCoords } = parseCoords(lat, lng);
  if (hasCoords) {
    return `https://www.google.com/maps/dir/?api=1&destination=${numLat},${numLng}`;
  }

  let address = fallbackAddress && fallbackAddress.trim() ? fallbackAddress.trim() : DEFAULT_DEALER_ADDRESS;
  if (/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(address)) {
    address = DEFAULT_DEALER_ADDRESS;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}

/**
 * Returns a Google Maps Search/Place URL that drops an exact pin pointer marker at the location.
 */
export function getGmapsLocationUrl(
  lat?: number | string | null,
  lng?: number | string | null,
  address?: string | null,
  label?: string | null
): string {
  const { numLat, numLng, hasCoords } = parseCoords(lat, lng);
  if (hasCoords) {
    return `https://www.google.com/maps?q=${numLat},${numLng}`;
  }

  let placeName = address && typeof address === 'string' && address.trim() ? address.trim() : '';
  if (!placeName || /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(placeName)) {
    placeName = DEFAULT_DEALER_ADDRESS;
  }

  const cleanLabel = label && label.trim() ? label.trim() : '';
  const query = cleanLabel && !placeName.toLowerCase().includes(cleanLabel.toLowerCase())
    ? `${cleanLabel}, ${placeName}`
    : placeName;

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/**
 * Returns a Google Maps URL for the dealer shop that points to the exact accurate pointer location.
 */
export function getDealerShopMapUrl(
  lat?: number | string | null,
  lng?: number | string | null,
  shopName?: string,
  fullAddress?: string
): string {
  const { numLat, numLng, hasCoords } = parseCoords(lat, lng);
  if (hasCoords) {
    return `https://www.google.com/maps?q=${numLat},${numLng}`;
  }

  const name = shopName && shopName.trim() ? shopName.trim() : 'After Brakes';
  let address = fullAddress && fullAddress.trim() ? fullAddress.trim() : DEFAULT_DEALER_ADDRESS;
  if (!address || /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(address)) {
    address = DEFAULT_DEALER_ADDRESS;
  }

  const query = address.toLowerCase().includes(name.toLowerCase())
    ? address
    : `${name}, ${address}`;

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/**
 * High-accuracy geolocation options for browser navigator.geolocation
 */
export const HIGH_ACCURACY_GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 15000
};

const STATE_OR_COUNTRY_TAIL_RE =
  /^(india|tamil\s*nadu|karnataka|kerala|maharashtra|telangana|andhra\s*pradesh|delhi|new\s*delhi|gujarat|rajasthan|west\s*bengal|uttar\s*pradesh|haryana|punjab|goa|puducherry|pondicherry|chandigarh|odisha|bihar|assam|madhya\s*pradesh|jharkhand|chhattisgarh|uttarakhand|himachal\s*pradesh|jammu\s*(?:&|and)\s*kashmir|arunachal\s*pradesh|manipur|meghalaya|mizoram|nagaland|sikkim|tripura|ladakh|lakshadweep|andaman\s*(?:&|and)\s*nicobar(?:\s*islands)?|dadra\s*(?:&|and)\s*nagar\s*haveli|daman\s*(?:&|and)\s*diu|\d{6})$/i;

/**
 * Condenses verbose geocoder addresses (e.g. "Urapakkam, Chennai Metropolitan Area, Tamil Nadu")
 * into clean, readable 1-2 part place labels ("Urapakkam, Chennai").
 */
export function formatCompactPlace(raw?: string | null): string {
  if (!raw || !raw.trim()) return '';
  if (/^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(raw.trim())) return 'Pinned Location';

  const parts = raw
    .split(',')
    .map((p) =>
      p
        .replace(/\bmetropolitan\s+(area|region)\b/gi, '')
        .replace(/\burban\s+agglomeration\b/gi, '')
        .replace(/\bdistrict\b/gi, '')
        .replace(/\s+\d{6}\b/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
    )
    .filter((p) => p.length > 0 && !STATE_OR_COUNTRY_TAIL_RE.test(p));

  const unique: string[] = [];
  for (const part of parts) {
    const lower = part.toLowerCase();
    const isDup = unique.some((u) => {
      const uLower = u.toLowerCase();
      return (
        uLower === lower ||
        (uLower.length > 3 && lower.includes(uLower)) ||
        (lower.length > 3 && uLower.includes(lower))
      );
    });
    if (!isDup) unique.push(part);
  }

  if (unique.length === 0) {
    return raw.split(',')[0]?.trim() || raw.trim();
  }
  return unique.slice(0, 2).join(', ');
}

