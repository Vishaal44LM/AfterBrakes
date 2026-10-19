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
 * Helper: parse lat/lng to numbers and validate.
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
 * When exact coordinates are available, uses lat,lng so Google Maps drops the
 * precise pin at the in-app map pointer location (not an approximate town centre).
 * Falls back to a text address only when coordinates are absent.
 */
export function getGmapsDirectionsUrl(
  lat?: number | string | null,
  lng?: number | string | null,
  fallbackAddress?: string
): string {
  const { numLat, numLng, hasCoords } = parseCoords(lat, lng);

  // Prefer exact coordinates — places a precise pin on Google Maps
  if (hasCoords) {
    return `https://www.google.com/maps/dir/?api=1&destination=${numLat},${numLng}`;
  }

  // Fall back to textual address if no valid coordinates
  const address =
    fallbackAddress && fallbackAddress.trim() ? fallbackAddress.trim() : DEFAULT_DEALER_ADDRESS;

  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}

/**
 * Returns a Google Maps Search/Place URL.
 * When exact coordinates are available, uses query=lat,lng so Google Maps drops
 * the precise pin at the in-app map pointer location (not an approximate town centre).
 * Falls back to a text address only when coordinates are absent.
 */
export function getGmapsLocationUrl(
  lat?: number | string | null,
  lng?: number | string | null,
  address?: string | null,
  label?: string | null
): string {
  const { numLat, numLng, hasCoords } = parseCoords(lat, lng);

  // Prefer exact coordinates — places a precise pin on Google Maps
  if (hasCoords) {
    if (label && label.trim()) {
      return `https://www.google.com/maps?q=${numLat},${numLng}+(${encodeURIComponent(label.trim())})`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${numLat},${numLng}`;
  }

  // Fall back to textual address if no valid coordinates
  let placeName = '';
  if (address && typeof address === 'string' && address.trim()) {
    const trimmed = address.trim();
    // Don't use raw coordinate strings as text queries (they resolve to town centroids)
    if (!/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(trimmed)) {
      placeName = trimmed;
    }
  }

  if (!placeName) {
    placeName = DEFAULT_DEALER_ADDRESS;
  }

  const query = label && label.trim() ? `${label.trim()}, ${placeName}` : placeName;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/**
 * Returns an accurate Google Maps URL that pinpoints the EXACT dealer shop location.
 * When exact coordinates are available:
 * Uses https://www.google.com/maps?q=lat,lng+(ShopName)
 * This drops a precise pin at the dealer's exact shop coordinates with the shop name labeled,
 * preventing Google Maps from defaulting to a common town/neighborhood centroid.
 *
 * When coordinates are absent:
 * Uses https://www.google.com/maps/search/?api=1&query=ShopName,+DetailedAddress
 * targeting the specific shop instead of a generic town/city name.
 */
export function getDealerShopMapUrl(
  lat?: number | string | null,
  lng?: number | string | null,
  shopName?: string,
  fullAddress?: string
): string {
  const { numLat, numLng, hasCoords } = parseCoords(lat, lng);
  const name = shopName && shopName.trim() ? shopName.trim() : 'Dealer Shop';

  if (hasCoords) {
    return `https://www.google.com/maps?q=${numLat},${numLng}+(${encodeURIComponent(name)})`;
  }

  // Build the most specific address query possible to avoid common locality centroids
  let address = fullAddress && fullAddress.trim() ? fullAddress.trim() : '';
  if (!address || address === 'Chennai' || address === 'Nandhivaram, Chennai') {
    address = DEFAULT_DEALER_ADDRESS;
  }

  const query = `${name}, ${address}`;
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

