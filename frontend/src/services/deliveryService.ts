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
  lon2: number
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
  return Math.round(R * c * 10) / 10;
}

// Backend enforcement with client fallback
export async function validateDeliveryEligibility(
  deliveryLat: number,
  deliveryLng: number,
  pickupLat?: number,
  pickupLng?: number,
  dealerId?: string,
  dealerLat?: number,
  dealerLng?: number
): Promise<DeliveryEligibilityResult> {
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
      dealerLng
    }, { timeout: 3000 });

    return {
      eligible: res.data.eligible,
      distanceKm: res.data.distanceKm,
      deliveryDistanceKm: res.data.deliveryDistanceKm,
      pickupDistanceKm: res.data.pickupDistanceKm,
      deliveryEligible: res.data.deliveryEligible,
      pickupEligible: res.data.pickupEligible,
      fee: res.data.fee,
      maxDistanceKm: res.data.maxDistanceKm || 5.0,
      message: res.data.message
    };
  } catch (err) {
    // If backend endpoint is offline or unavailable, enforce strictly on client
    if (dealerLat !== undefined && dealerLng !== undefined) {
      const delDist = calculateHaversineDistanceKm(deliveryLat, deliveryLng, dealerLat, dealerLng);
      const pickDist = calculateHaversineDistanceKm(actualPickupLat, actualPickupLng, dealerLat, dealerLng);
      const delEligible = delDist <= 5.0;
      const pickEligible = pickDist <= 5.0;
      const eligible = delEligible && pickEligible;
      
      let msg = 'Delivery & Pickup Available within 0–5 km of the rental dealer.';
      if (!delEligible && !pickEligible) {
        msg = `Both delivery (${delDist} km) and return pickup (${pickDist} km) exceed 5 km limit.`;
      } else if (!delEligible) {
        msg = `Delivery location is ${delDist} km away (exceeds 5 km limit).`;
      } else if (!pickEligible) {
        msg = `Return pickup location is ${pickDist} km away (exceeds 5 km limit).`;
      }

      return {
        eligible,
        distanceKm: Math.max(delDist, pickDist),
        deliveryDistanceKm: delDist,
        pickupDistanceKm: pickDist,
        deliveryEligible: delEligible,
        pickupEligible: pickEligible,
        fee: eligible ? 350 : 0,
        maxDistanceKm: 5.0,
        message: msg
      };
    }

    return {
      eligible: false,
      distanceKm: null,
      deliveryDistanceKm: null,
      pickupDistanceKm: null,
      fee: 0,
      maxDistanceKm: 5.0,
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

  // 1. Photon geocoder (handles fuzzy matching for India streets, apartments, landmarks)
  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(cleanQuery)}&limit=10`;
    const res = await axios.get(photonUrl, { timeout: 3500 });
    if (res.data?.features?.length > 0) {
      for (const f of res.data.features) {
        const p = f.properties;
        const isIndia = p.countrycode === 'IN' || p.country?.toLowerCase() === 'india';
        if (isIndia && f.geometry?.coordinates?.length >= 2) {
          const lon = f.geometry.coordinates[0];
          const lat = f.geometry.coordinates[1];
          const labelParts = [
            p.name,
            p.street,
            p.city || p.district || p.suburb,
            p.state || p.county
          ].filter(Boolean);
          const displayName = labelParts.length > 0 ? labelParts.join(', ') : p.name || cleanQuery;
          addResult(displayName, lat, lon);
        }
      }
    }
  } catch (e) {
    console.error('Photon search error:', e);
  }

  // 2. Nominatim fallback if fewer than 4 results
  if (results.length < 4) {
    try {
      const nomRes = await axios.get(`https://nominatim.openstreetmap.org/search`, {
        params: {
          format: 'json',
          q: cleanQuery,
          countrycodes: 'in',
          limit: 6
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
          const parts = item.display_name.split(',').slice(0, 3).map((s: string) => s.trim());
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

// Reverse geocoding when pinning or dragging on map
export async function reverseGeocodeLocation(lat: number, lon: number): Promise<string> {
  try {
    const res = await axios.get(`https://nominatim.openstreetmap.org/reverse`, {
      params: {
        format: 'json',
        lat,
        lon
      },
      headers: {
        'Accept-Language': 'en'
      }
    });

    if (res.data && res.data.display_name) {
      const parts = res.data.display_name.split(',');
      return parts.slice(0, 3).join(',').trim();
    }
    return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  } catch (e) {
    console.error('Reverse geocode error:', e);
    return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  }
}
