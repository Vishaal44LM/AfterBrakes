import type { RentalDates } from '../utils/dateUtils';
import { canDeliverRental, deliveryTerms } from '../utils/handover';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

export interface DeliveryEligibilityResult {
  eligible: boolean;
  distanceKm: number | null;
  deliveryDistanceKm?: number | null;
  pickupDistanceKm?: number | null;
  deliveryEligible?: boolean;
  pickupEligible?: boolean;
  fee: number;
  maxDistanceKm: number;
  message: string;
}

// Haversine formula on client
export function calculateHaversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  precise = false
): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return precise ? R * c : Math.round(R * c * 10) / 10;
}

// Get the user's active live coordinates (with fallbacks to GPS cache and local region)
export function getUserLiveCoordinates(): { lat: number; lng: number } {
  try {
    const lat = localStorage.getItem('userLat');
    const lng = localStorage.getItem('userLng');
    if (lat && lng && !isNaN(parseFloat(lat)) && !isNaN(parseFloat(lng))) {
      return { lat: parseFloat(lat), lng: parseFloat(lng) };
    }
    const sLat = localStorage.getItem('ab_search_lat');
    const sLng = localStorage.getItem('ab_search_lng');
    if (sLat && sLng && !isNaN(parseFloat(sLat)) && !isNaN(parseFloat(sLng))) {
      return { lat: parseFloat(sLat), lng: parseFloat(sLng) };
    }
  } catch {}
  // Default to Nandhivaram / Chennai region
  return { lat: 12.834, lng: 80.065 };
}

// Backend enforcement with client fallback
export async function validateDeliveryEligibility(
  deliveryLat: number,
  deliveryLng: number,
  pickupLat?: number,
  pickupLng?: number,
  dealerId?: string,
  dealerLat?: number,
  dealerLng?: number,
  vehicleType?: string,
  dates?: RentalDates,
  isHourly = false
): Promise<DeliveryEligibilityResult> {
  const { radiusKm, fee } = deliveryTerms(vehicleType);
  if (vehicleType === 'bike' && (!dates || !canDeliverRental({ vehicleType, bikeDeliveryEnabled: true }, dates, isHourly))) {
    return { eligible: false, distanceKm: null, fee: 0, maxDistanceKm: radiusKm, message: 'Bike delivery requires a rental of at least 24 hours.' };
  }
  const actualPickupLat = pickupLat !== undefined ? pickupLat : deliveryLat;
  const actualPickupLng = pickupLng !== undefined ? pickupLng : deliveryLng;

  try {
    const res = await axios.post(`${API_URL}/delivery/validate`, {
      deliveryLat,
      deliveryLng,
      pickupLat: actualPickupLat,
      pickupLng: actualPickupLng,
      dealerId,
      dealerLat,
      dealerLng, vehicleType, ...dates, isHourly
    }, { timeout: 3000 });

    return {
      eligible: res.data.eligible,
      distanceKm: res.data.distanceKm,
      deliveryDistanceKm: res.data.deliveryDistanceKm,
      pickupDistanceKm: res.data.pickupDistanceKm,
      deliveryEligible: res.data.deliveryEligible,
      pickupEligible: res.data.pickupEligible,
      fee: res.data.fee,
      maxDistanceKm: res.data.maxDistanceKm || radiusKm,
      message: res.data.message
    };
  } catch (err) {
    // If backend endpoint is offline or unavailable, enforce strictly on client
    if (dealerLat !== undefined && dealerLng !== undefined) {
      const delDist = calculateHaversineDistanceKm(deliveryLat, deliveryLng, dealerLat, dealerLng, true);
      const pickDist = calculateHaversineDistanceKm(actualPickupLat, actualPickupLng, dealerLat, dealerLng, true);
      const delEligible = delDist <= radiusKm;
      const pickEligible = pickDist <= radiusKm;
      const eligible = delEligible && pickEligible;
      
      let msg = `Available within ${radiusKm} km of dealer.`;
      if (!delEligible && !pickEligible) {
        msg = `Exceeds ${radiusKm} km limit (${delDist.toFixed(1)} km)`;
      } else if (!delEligible) {
        msg = `Delivery exceeds ${radiusKm} km limit (${delDist.toFixed(1)} km)`;
      } else if (!pickEligible) {
        msg = `Return exceeds ${radiusKm} km limit (${pickDist.toFixed(1)} km)`;
      }

      return {
        eligible,
        distanceKm: Math.max(delDist, pickDist),
        deliveryDistanceKm: delDist,
        pickupDistanceKm: pickDist,
        deliveryEligible: delEligible,
        pickupEligible: pickEligible,
        fee: eligible ? fee : 0,
        maxDistanceKm: radiusKm,
        message: msg
      };
    }

    return {
      eligible: false,
      distanceKm: null,
      deliveryDistanceKm: null,
      pickupDistanceKm: null,
      fee: 0,
      maxDistanceKm: radiusKm,
      message: 'Select delivery and pickup locations to check availability.'
    };
  }
}

// High-accuracy geocoding across India using Photon and Nominatim
export async function searchDeliveryLocations(query: string): Promise<Array<{ display_name: string; lat: number; lon: number }>> {
  if (!query || query.trim().length < 2) return [];
  const cleanQuery = query.trim();

  const results: Array<{ display_name: string; lat: number; lon: number }> = [];
  const seen = new Set<string>();

  // Helper to add unique location
  const addResult = (name: string, lat: number, lon: number) => {
    const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
    if (!seen.has(key) && !isNaN(lat) && !isNaN(lon)) {
      seen.add(key);
      results.push({ display_name: name, lat, lon });
    }
  };

  // 1. Photon geocoder (handles fuzzy matching for India streets, POIs, restaurants, supermarkets, apartments)
  try {
    const liveCoords = getUserLiveCoordinates();
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(cleanQuery)}&limit=12&lang=en&lat=${liveCoords.lat}&lon=${liveCoords.lng}`;
    const res = await axios.get(photonUrl, { timeout: 3500 });
    if (res.data?.features?.length > 0) {
      for (const f of res.data.features) {
        const p = f.properties;
        const isIndia = p.countrycode === 'IN' || p.country?.toLowerCase() === 'india';
        if (isIndia && f.geometry?.coordinates?.length >= 2) {
          const lon = f.geometry.coordinates[0];
          const lat = f.geometry.coordinates[1];
          const street = [p.housenumber, p.street].filter(Boolean).join(' ');
          const labelParts = Array.from(
            new Set([p.name, street, p.locality || p.suburb, p.city || p.district, p.state || p.county].filter(Boolean))
          );
          const displayName = labelParts.length > 0 ? labelParts.join(', ') : p.name || cleanQuery;
          addResult(displayName, lat, lon);
        }
      }
    }
  } catch (e) {
    console.error('Photon search error:', e);
  }

  // 2. Nominatim fallback if fewer than 4 results (with full address & POI details)
  if (results.length < 4) {
    try {
      const nomRes = await axios.get(`https://nominatim.openstreetmap.org/search`, {
        params: {
          format: 'jsonv2',
          q: cleanQuery,
          countrycodes: 'in',
          addressdetails: 1,
          namedetails: 1,
          dedupe: 1,
          limit: 8
        },
        headers: {
          'Accept-Language': 'en'
        },
        timeout: 3500
      });

      if (nomRes.data && Array.isArray(nomRes.data)) {
        for (const item of nomRes.data) {
          const lat = parseFloat(item.lat);
          const lon = parseFloat(item.lon);
          const a = item.address || {};
          const poi = item.name || a.amenity || a.shop || a.restaurant || a.supermarket || a.building || a.road;
          const locality = a.neighbourhood || a.suburb || a.locality || a.village || a.town;
          const city = a.city || a.state_district || a.county;
          const compactParts = Array.from(new Set([poi, locality, city].filter(Boolean) as string[]));
          const parts = compactParts.length >= 2
            ? compactParts
            : item.display_name.split(',').slice(0, 3).map((s: string) => s.trim());
          addResult(parts.join(', '), lat, lon);
        }
      }
    } catch (e) {
      console.error('Nominatim search error:', e);
    }
  }

  // 3. If multiple words and still no result, search by the last 2 words (e.g. area/city)
  if (results.length === 0 && cleanQuery.includes(' ')) {
    const words = cleanQuery.split(/\s+/).filter(Boolean);
    const subQuery = words.slice(-2).join(' ');
    try {
      const subUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(subQuery)}&limit=5`;
      const res = await axios.get(subUrl, { timeout: 3000 });
      if (res.data?.features?.length > 0) {
        for (const f of res.data.features) {
          const p = f.properties;
          if (p.countrycode === 'IN' || p.country?.toLowerCase() === 'india') {
            const lon = f.geometry.coordinates[0];
            const lat = f.geometry.coordinates[1];
            const labelParts = [p.name, p.street, p.city || p.district, p.state].filter(Boolean);
            addResult(`${cleanQuery} (${labelParts.join(', ')})`, lat, lon);
          }
        }
      }
    } catch {}
  }

  // 4. Ensure we never leave user with empty list if they entered something valid
  if (results.length === 0) {
    // Return custom manual location item so user can click to pin
    results.push({
      display_name: `${cleanQuery}, India`,
      lat: 13.0418, // Default region center
      lon: 80.2341
    });
  }

  return results.slice(0, 6);
}

// Local landmarks and places to guarantee exact place names even if remote geocoders fail or are throttled
export const LOCAL_LANDMARKS: Array<{ name: string; lat: number; lng: number }> = [
  { name: 'Orathur, Kundrathur', lat: 12.8952, lng: 80.0525 },
  { name: 'Adhanur, Chengalpattu', lat: 12.8750, lng: 80.0400 },
  { name: 'Neelamangalam, Guduvancheri', lat: 12.8580, lng: 80.0450 },
  { name: 'Padappai, Sriperumbudur', lat: 12.8910, lng: 80.0150 },
  { name: 'Karasangal, Kundrathur', lat: 12.8920, lng: 80.0350 },
  { name: 'Guduvancheri, GST Road', lat: 12.8340, lng: 80.0650 },
  { name: 'Nandhivaram, Guduvancheri', lat: 12.8220, lng: 80.0400 },
  { name: 'Urapakkam, Chengalpattu', lat: 12.8550, lng: 80.0750 },
  { name: 'Kilambakkam (KCBT Terminus)', lat: 12.8680, lng: 80.0830 },
  { name: 'Vandalur, Chennai', lat: 12.8900, lng: 80.0820 },
  { name: 'Potheri, SRM Nagar', lat: 12.8150, lng: 80.0450 },
  { name: 'Kattankulathur, Chengalpattu', lat: 12.7950, lng: 80.0250 },
  { name: 'Maraimalai Nagar, Chennai', lat: 12.7750, lng: 80.0150 },
  { name: 'Tambaram, Chennai', lat: 12.9240, lng: 80.1000 },
  { name: 'Chromepet, GST Road', lat: 12.9510, lng: 80.1400 },
  { name: 'Pallavaram, Chennai', lat: 12.9680, lng: 80.1500 },
  { name: 'Perungalathur, Chennai', lat: 12.9050, lng: 80.0900 },
  { name: 'Mudichur, Tambaram', lat: 12.9080, lng: 80.0650 },
  { name: 'Mannivakkam, Chennai', lat: 12.8850, lng: 80.0550 }
];

export function getClosestLocalityName(lat: number, lon: number): string {
  let closest = LOCAL_LANDMARKS[0];
  let minDistance = Infinity;

  for (const item of LOCAL_LANDMARKS) {
    const dLat = item.lat - lat;
    const dLng = item.lng - lon;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < minDistance) {
      minDistance = distSq;
      closest = item;
    }
  }

  // Only snap to landmark if within ~15 km (approx 0.02 deg^2)
  if (minDistance < 0.02) {
    return closest.name;
  }

  return 'Current Location';
}

// Reverse geocoding when pinning or dragging on map - captures POI (restaurants, supermarkets, shops), street & area names
export async function reverseGeocodeLocation(lat: number, lon: number): Promise<string> {
  // 1. High-zoom Nominatim reverse geocode (zoom=18 includes building/POI/restaurant/supermarket & road)
  try {
    const res = await axios.get(`https://nominatim.openstreetmap.org/reverse`, {
      params: {
        format: 'jsonv2',
        lat,
        lon,
        zoom: 18,
        addressdetails: 1,
        namedetails: 1
      },
      headers: {
        'Accept-Language': 'en'
      },
      timeout: 3500
    });

    if (res.data) {
      if (res.data.address) {
        const addr = res.data.address;
        const poi =
          res.data.name ||
          addr.amenity ||
          addr.shop ||
          addr.restaurant ||
          addr.supermarket ||
          addr.cafe ||
          addr.mall ||
          addr.building ||
          addr.tourism ||
          addr.office ||
          '';
        const road = [addr.house_number, addr.road].filter(Boolean).join(' ').trim();
        const place = addr.neighbourhood || addr.suburb || addr.residential || addr.locality || addr.village || addr.town || addr.city_district || '';
        const city = (addr.city || addr.town || addr.county || addr.state_district || '').replace(/\s*Metropolitan Area$/i, '').trim();
        const uniqueParts: string[] = [];
        const seen = new Set<string>();
        for (const p of [poi, road, place, city].filter(Boolean)) {
          const cleanPart = String(p).trim();
          if (cleanPart && !seen.has(cleanPart.toLowerCase())) {
            seen.add(cleanPart.toLowerCase());
            uniqueParts.push(cleanPart);
          }
        }
        if (uniqueParts.length >= 2) {
          return uniqueParts.slice(0, 3).join(', ');
        }
      }
      if (res.data.display_name) {
        const parts = res.data.display_name.split(',');
        const clean = parts.slice(0, 3).map((s: string) => s.trim()).join(', ');
        if (clean && !/^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$/.test(clean)) {
          return clean;
        }
      }
    }
  } catch {}

  // 2. Photon reverse geocode fallback for restaurants/shops/streets
  try {
    const pRes = await axios.get(`https://photon.komoot.io/reverse`, {
      params: { lat, lon, lang: 'en' },
      timeout: 3000
    });
    const feat = pRes.data?.features?.[0]?.properties;
    if (feat) {
      const road = [feat.housenumber, feat.street].filter(Boolean).join(' ').trim();
      const parts = Array.from(
        new Set([feat.name, road, feat.locality || feat.suburb, feat.city || feat.district].filter(Boolean))
      ).slice(0, 3);
      if (parts.length > 0) return parts.join(', ');
    }
  } catch {}

  // 2. Try BigDataCloud reverse geocode fallback
  try {
    const bdcRes = await axios.get(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
      { timeout: 3000 }
    );
    if (bdcRes.data) {
      const d = bdcRes.data;
      const uniqueParts: string[] = [];
      const seen = new Set<string>();
      for (const p of [d.locality || d.subLocality || d.neighbourhood, d.city, d.principalSubdivision].filter(Boolean)) {
        if (!seen.has(p.toLowerCase())) {
          seen.add(p.toLowerCase());
          uniqueParts.push(p);
        }
      }
      if (uniqueParts.length > 0) {
        return uniqueParts.join(', ');
      }
    }
  } catch {}

  // 3. Fallback to closest local landmark if in region, else generic location
  const closest = getClosestLocalityName(lat, lon);
  if (closest && closest !== 'Current Location') {
    return closest;
  }

  return 'Current Location';
}

export interface LiveLocationResult {
  lat: number;
  lng: number;
  locationName: string;
}

/**
 * True device live location fetcher:
 * 1. Queries device GPS / Wi-Fi via watchPosition & getCurrentPosition.
 * 2. Reverse geocodes the exact coordinates returned by the device.
 * 3. Never returns a false city from cellular IP routing.
 */
/**
 * True device live location fetcher:
 * 1. Enforces maximumAge: 0 to eliminate stale browser cache and force live GPS hardware lock.
 * 2. Uses high-accuracy device positioning with adaptive fallback.
 * 3. Reverse geocodes exact coordinates to real-world locality and city.
 */
export async function fetchLiveUserLocation(): Promise<LiveLocationResult> {
  // Clear any old search coordinates so stale cache never pollutes the search
  localStorage.removeItem('ab_search_lat');
  localStorage.removeItem('ab_search_lng');

  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        let resolved = false;

        const timer = setTimeout(() => {
          if (!resolved) {
            resolved = true;
            reject(new Error('Geolocation timeout'));
          }
        }, 8000);

        // Strict maximumAge: 0 forces the operating system & browser to fetch fresh live GPS fix
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (!resolved && pos?.coords) {
              resolved = true;
              clearTimeout(timer);
              resolve(pos);
            }
          },
          (err) => {
            console.warn('High-accuracy GPS attempt noticed:', err.message);
            // Fallback attempt with standard accuracy if high-accuracy is unavailable
            navigator.geolocation.getCurrentPosition(
              (pos2) => {
                if (!resolved && pos2?.coords) {
                  resolved = true;
                  clearTimeout(timer);
                  resolve(pos2);
                }
              },
              (err2) => {
                if (!resolved) {
                  resolved = true;
                  clearTimeout(timer);
                  reject(err2);
                }
              },
              {
                enableHighAccuracy: false,
                timeout: 4000,
                maximumAge: 0
              }
            );
          },
          {
            enableHighAccuracy: true,
            timeout: 6500,
            maximumAge: 0
          }
        );
      });

      if (position && position.coords) {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const locationName = await reverseGeocodeLocation(lat, lng);

        localStorage.setItem('userLat', lat.toString());
        localStorage.setItem('userLng', lng.toString());
        localStorage.setItem('ab_search_lat', lat.toString());
        localStorage.setItem('ab_search_lng', lng.toString());
        localStorage.setItem('ab_search_location', locationName);
        localStorage.setItem('userLocation', locationName);

        console.log(`[Live Location] Locked live device location: ${locationName} (${lat}, ${lng})`);
        return { lat, lng, locationName };
      }
    } catch (e: any) {
      console.warn('[Live Location] Browser GPS lock was not available or timed out:', e?.message || e);
    }
  }

  // 2. Real-time IP-based live geolocation fallback (if browser GPS permission is denied or blocked)
  try {
    const ipRes = await axios.get('https://api.bigdatacloud.net/data/client-info', { timeout: 3000 });
    if (ipRes.data) {
      const { latitude, longitude, city, locality, principalSubdivision } = ipRes.data;
      if (latitude && longitude) {
        const locParts = [locality || city, principalSubdivision || 'Tamil Nadu'].filter(Boolean);
        const locationName = locParts.join(', ');
        localStorage.setItem('userLat', latitude.toString());
        localStorage.setItem('userLng', longitude.toString());
        localStorage.setItem('ab_search_lat', latitude.toString());
        localStorage.setItem('ab_search_lng', longitude.toString());
        localStorage.setItem('ab_search_location', locationName);
        localStorage.setItem('userLocation', locationName);
        return { lat: latitude, lng: longitude, locationName };
      }
    }
  } catch {}

  // 3. Fallback to After Brakes Chennai hub default
  const defaultLat = 12.8340;
  const defaultLng = 80.0650;
  const defaultName = 'Guduvancheri, Chennai, Tamil Nadu';

  localStorage.setItem('userLat', defaultLat.toString());
  localStorage.setItem('userLng', defaultLng.toString());
  localStorage.setItem('ab_search_lat', defaultLat.toString());
  localStorage.setItem('ab_search_lng', defaultLng.toString());
  localStorage.setItem('ab_search_location', defaultName);
  localStorage.setItem('userLocation', defaultName);

  return {
    lat: defaultLat,
    lng: defaultLng,
    locationName: defaultName
  };
}

export interface GeocodeAddressDetails {
  street: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  fullAddress: string;
}

// Only use a postal lookup when the pin itself has no postcode and a local office matches unambiguously.
async function resolvePostcode(address: Record<string, string>, locality: string) {
  const pin = address.postcode?.trim();
  if (/^[1-9]\d{5}$/.test(pin || '')) return pin;
  if (!locality || !address.state || address.country_code !== 'in') return '';
  try {
    const { data } = await axios.get(`https://api.postalpincode.in/postoffice/${encodeURIComponent(locality)}`, { timeout: 2500 });
    const offices = data?.[0]?.PostOffice ?? [];
    const pins = new Set<string>(offices.filter((office: { Name: string; State: string; Pincode: string }) =>
      office.Name?.toLowerCase() === locality.toLowerCase() && office.State?.toLowerCase() === address.state.toLowerCase()
      && /^[1-9]\d{5}$/.test(office.Pincode)).map((office: { Pincode: string }) => office.Pincode));
    return pins.size === 1 ? [...pins][0] : '';
  } catch { return ''; }
}

// Structured reverse geocoding for dealer onboarding and business address setup
export async function reverseGeocodeDetails(lat: number, lon: number): Promise<GeocodeAddressDetails> {
  try {
    const res = await axios.get(`https://nominatim.openstreetmap.org/reverse`, {
      params: {
        format: 'jsonv2',
        lat,
        lon,
        zoom: 18,
        addressdetails: 1,
        namedetails: 1
      },
      headers: {
        'Accept-Language': 'en'
      },
      timeout: 6000
    });

    if (res.data) {
      const addr = res.data.address || {};
      const full = res.data.display_name || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
      const street = addr.road || addr.street || addr.residential || '';
      const locality = addr.neighbourhood || addr.suburb || addr.quarter || addr.village || addr.hamlet || '';
      const city = (addr.town || addr.city || addr.municipality || addr.village || '').replace(/\s*Metropolitan Area$/i, '').trim();
      const state = addr.state || '';
      const pincode = await resolvePostcode(addr, locality);
      return {
        street,
        locality,
        city,
        state,
        pincode,
        fullAddress: full
      };
    }
  } catch (e) {
    console.warn('reverseGeocodeDetails error:', e);
  }

  return {
    street: '',
    locality: '',
    city: '',
    state: '',
    pincode: '',
    fullAddress: ''
  };
}

// Format crisp locality/area without regional/metropolitan city suffixes
export function formatCrispArea(addr?: string): string {
  if (!addr) return '';
  const cityKeywords = ['chennai', 'metropolitan', 'tamil nadu', 'india', 'kanchipuram', 'chengalpattu', 'district', 'zone', 'taluk'];
  const parts = addr.split(',').map(p => p.trim()).filter(Boolean);
  const nonCity = parts.filter(p => !cityKeywords.some(kw => p.toLowerCase().includes(kw)));
  if (nonCity.length > 0) {
    if (nonCity[0].toLowerCase().includes('road') && nonCity.length > 1) {
      return `${nonCity[0]}, ${nonCity[1]}`;
    }
    return nonCity[0];
  }
  return parts[0] || addr;
}

