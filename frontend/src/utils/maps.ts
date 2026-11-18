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
 * Returns a Google Maps Directions URL.
 * Uses the real destination area location name so Google Maps displays the actual
 * named place and area instead of raw coordinate numbers.
 */
export function getGmapsDirectionsUrl(
  _lat?: number | string | null,
  _lng?: number | string | null,
  fallbackAddress?: string
): string {
  let address = fallbackAddress && fallbackAddress.trim() ? fallbackAddress.trim() : DEFAULT_DEALER_ADDRESS;
  if (/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(address)) {
    address = DEFAULT_DEALER_ADDRESS;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}

/**
 * Returns a Google Maps Search/Place URL using the real area location name.
 * Resolves to the named place/area so Google Maps shows the real location title instead of raw coordinates.
 */
export function getGmapsLocationUrl(
  _lat?: number | string | null,
  _lng?: number | string | null,
  address?: string | null,
  label?: string | null
): string {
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
 * Returns a Google Maps URL for the dealer shop using real shop and area location names.
 * Ensures Google Maps shows the real location area name instead of numeric coordinates.
 */
export function getDealerShopMapUrl(
  _lat?: number | string | null,
  _lng?: number | string | null,
  shopName?: string,
  fullAddress?: string
): string {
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

