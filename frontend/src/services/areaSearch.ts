import axios from 'axios';

export interface AreaSuggestion {
  name: string;
  address?: string;
  lat: number;
  lng: number;
}

interface PhotonFeature {
  geometry?: { coordinates?: number[] };
  properties?: {
    name?: string;
    housenumber?: string;
    street?: string;
    suburb?: string;
    city?: string;
    district?: string;
    state?: string;
  };
}

const cache = new Map<string, { expiresAt: number; areas: AreaSuggestion[] }>();

export async function findAreas(query: string, signal?: AbortSignal): Promise<AreaSuggestion[]> {
  const text = query.trim().replace(/\s+/g, ' ');
  const key = text.toLowerCase();
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.areas;

  const { data } = await axios.get<{ features: PhotonFeature[] }>('https://photon.komoot.io/api/', {
    params: { q: text, countrycode: 'IN', limit: 6 },
    signal,
    timeout: 2000,
  });
  const unique = new Map<string, AreaSuggestion>();
  for (const feature of data.features || []) {
    const [lng, lat] = feature.geometry?.coordinates ?? [];
    const properties = feature.properties;
    const city = properties?.city || properties?.district;
    const street = [properties?.housenumber, properties?.street].filter(Boolean).join(' ');
    const name = [...new Set([properties?.name || street, city, properties?.state].filter(Boolean))].join(', ');
    const address = [...new Set([properties?.name, street, properties?.suburb, city, properties?.state].filter(Boolean))].join(', ');
    const key = address || name;
    if (name && Number.isFinite(lat) && Number.isFinite(lng) && !unique.has(key)) unique.set(key, { name, address, lat, lng });
  }
  const areas = Array.from(unique.values());
  if (cache.size >= 40) cache.delete(cache.keys().next().value!);
  cache.set(key, { expiresAt: Date.now() + 5 * 60_000, areas });
  return areas;
}
