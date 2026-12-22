import axios from 'axios';

export interface AreaSuggestion {
  name: string;
  address?: string;
  category?: string;
  lat: number;
  lng: number;
}

interface PhotonFeature {
  geometry?: { coordinates?: number[] };
  properties?: {
    name?: string;
    osm_key?: string;
    osm_value?: string;
    housenumber?: string;
    street?: string;
    locality?: string;
    district?: string;
    suburb?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
    countrycode?: string;
  };
}

interface NominatimItem {
  lat: string;
  lon: string;
  display_name?: string;
  name?: string;
  category?: string;
  type?: string;
  namedetails?: Record<string, string>;
  address?: {
    amenity?: string;
    building?: string;
    road?: string;
    neighbourhood?: string;
    suburb?: string;
    residential?: string;
    quarter?: string;
    hamlet?: string;
    village?: string;
    town?: string;
    city?: string;
    state_district?: string;
    county?: string;
    state?: string;
    postcode?: string;
    country_code?: string;
  };
}

interface ArcGisCandidate {
  address?: string;
  score?: number;
  location?: { x?: number; y?: number };
  attributes?: {
    ShortLabel?: string;
    PlaceName?: string;
    Type?: string;
    City?: string;
    Subregion?: string;
    Region?: string;
    Addr_type?: string;
    Place_addr?: string;
  };
}

// Local curated index for instant offline/zero-latency nook-and-corner & campus suggestions
const CURATED_INDIA_AREAS: AreaSuggestion[] = [
  // Campuses, hostels, gates & southern Chennai corridor
  { name: 'SRM University (KTR Main Gate), Potheri', address: 'Potheri, Kattankulathur, Chengalpattu, Tamil Nadu', lat: 12.8231, lng: 80.0444 },
  { name: 'SRM Arch Gate, Potheri', address: 'SRM Nagar, Potheri, Kattankulathur, Tamil Nadu', lat: 12.8204, lng: 80.0389 },
  { name: 'Potheri Railway Station, SRM Nagar', address: 'Potheri, Kattankulathur, Chengalpattu, Tamil Nadu', lat: 12.8209, lng: 80.0372 },
  { name: 'Estancia IT Park / Abode Valley, Potheri', address: 'Potheri, Vallancheri, Chengalpattu, Tamil Nadu', lat: 12.8278, lng: 80.0498 },
  { name: 'Vallancheri, Guduvancheri', address: 'Vallancheri, Kattankulathur, Chengalpattu, Tamil Nadu', lat: 12.8305, lng: 80.0542 },
  { name: 'Nandhivaram, Guduvancheri', address: 'Nandhivaram, Guduvancheri, Chengalpattu, Tamil Nadu', lat: 12.8456, lng: 80.0606 },
  { name: 'SIS Safaa / Mahalakshmi Nagar, Guduvancheri', address: 'Nandhivaram, Guduvancheri, Tamil Nadu 603202', lat: 12.8534, lng: 80.0680 },
  { name: 'Guduvancheri Bus Stand & Railway Station', address: 'GST Road, Guduvancheri, Chengalpattu, Tamil Nadu', lat: 12.8439, lng: 80.0615 },
  { name: 'Urapakkam, GST Road', address: 'Urapakkam, Chengalpattu, Tamil Nadu', lat: 12.8669, lng: 80.0725 },
  { name: 'Kilambakkam Bus Terminus (KCBT)', address: 'Kilambakkam, Vandalur, Chennai, Tamil Nadu', lat: 12.8719, lng: 80.0772 },
  { name: 'Vandalur Zoo / Crescent University, Vandalur', address: 'Vandalur, Kelambakkam Road, Chennai, Tamil Nadu', lat: 12.8794, lng: 80.0815 },
  { name: 'Perungalathur, GST Road', address: 'Perungalathur, Tambaram, Chennai, Tamil Nadu', lat: 12.9052, lng: 80.0956 },
  { name: 'Tambaram Railway Station & Bus Stand', address: 'West Tambaram, Chennai, Tamil Nadu', lat: 12.9259, lng: 80.1169 },
  { name: 'MIT Gate, Chromepet', address: 'Radha Nagar, Chromepet, Chennai, Tamil Nadu', lat: 12.9482, lng: 80.1398 },
  { name: 'Chromepet, GST Road', address: 'Chromepet, Chennai, Tamil Nadu', lat: 12.9516, lng: 80.1411 },
  { name: 'Pallavaram, GST Road', address: 'Pallavaram, Chennai, Tamil Nadu', lat: 12.9675, lng: 80.1491 },
  { name: 'Chennai International Airport (MAA), Meenambakkam', address: 'Tirusulam, Chennai, Tamil Nadu', lat: 12.9941, lng: 80.1709 },
  { name: 'Maraimalai Nagar, Chengalpattu', address: 'Maraimalai Nagar, GST Road, Tamil Nadu', lat: 12.7933, lng: 80.0252 },
  { name: 'Mahindra World City, Paranur', address: 'Mahindra World City, Chengalpattu, Tamil Nadu', lat: 12.7429, lng: 80.0029 },
  { name: 'Chengalpattu Junction', address: 'Chengalpattu, Tamil Nadu', lat: 12.6921, lng: 79.9770 },
  { name: 'Orathur, Kundrathur', address: 'Orathur, Kundrathur, Kancheepuram, Tamil Nadu', lat: 12.8952, lng: 80.0525 },
  { name: 'Adhanur, Guduvancheri', address: 'Adhanur, Kundrathur, Chengalpattu, Tamil Nadu', lat: 12.8750, lng: 80.0400 },
  { name: 'Neelamangalam, Guduvancheri', address: 'Neelamangalam, Chengalpattu, Tamil Nadu', lat: 12.8580, lng: 80.0450 },
  { name: 'Padappai, Sriperumbudur', address: 'Padappai, Kancheepuram, Tamil Nadu', lat: 12.8910, lng: 80.0150 },
  { name: 'Mudichur, West Tambaram', address: 'Mudichur, Tambaram, Chennai, Tamil Nadu', lat: 12.9080, lng: 80.0650 },
  { name: 'Mannivakkam, Vandalur', address: 'Mannivakkam, Vandalur, Chennai, Tamil Nadu', lat: 12.8850, lng: 80.0550 },
  // Chennai OMR / Core / Campuses / Transit
  { name: 'VIT Chennai Campus, Kelambakkam', address: 'Vandalur-Kelambakkam Road, Melakottaiyur, Chennai', lat: 12.8406, lng: 80.1534 },
  { name: 'Kelambakkam, OMR', address: 'Kelambakkam, Chengalpattu, Tamil Nadu', lat: 12.7852, lng: 80.2206 },
  { name: 'SSN College of Engineering, Kalavakkam', address: 'Rajiv Gandhi Salai (OMR), Kalavakkam, Tamil Nadu', lat: 12.7510, lng: 80.1973 },
  { name: 'Hindustan Institute (HITS), Padur', address: 'Padur, Kelambakkam, OMR, Chennai', lat: 12.8012, lng: 80.2244 },
  { name: 'Sathyabama University, Semmancheri', address: 'Jeppiaar Nagar, OMR, Chennai, Tamil Nadu', lat: 12.8729, lng: 80.2261 },
  { name: 'Sholinganallur Junction, OMR', address: 'Sholinganallur, Chennai, Tamil Nadu', lat: 12.9010, lng: 80.2279 },
  { name: 'Navalur, OMR', address: 'Navalur, OMR, Chennai, Tamil Nadu', lat: 12.8459, lng: 80.2265 },
  { name: 'Siruseri SIPCOT IT Park, OMR', address: 'Siruseri, Chennai, Tamil Nadu', lat: 12.8260, lng: 80.2194 },
  { name: 'Thoraipakkam, OMR', address: 'Thoraipakkam, Chennai, Tamil Nadu', lat: 12.9416, lng: 80.2362 },
  { name: 'Perungudi, OMR', address: 'Perungudi, Chennai, Tamil Nadu', lat: 12.9654, lng: 80.2461 },
  { name: 'Velachery Railway Station / Vijayanagar', address: 'Velachery, Chennai, Tamil Nadu', lat: 12.9815, lng: 80.2180 },
  { name: 'Phoenix Marketcity, Velachery', address: 'Velachery Main Road, Chennai, Tamil Nadu', lat: 12.9915, lng: 80.2166 },
  { name: 'IIT Madras Main Gate, Guindy', address: 'Sardar Patel Road, Adyar, Chennai, Tamil Nadu', lat: 13.0063, lng: 80.2425 },
  { name: 'Anna University (CEG), Guindy', address: 'Sardar Patel Road, Guindy, Chennai, Tamil Nadu', lat: 13.0109, lng: 80.2354 },
  { name: 'Guindy Metro & Railway Station', address: 'Guindy, Chennai, Tamil Nadu', lat: 13.0087, lng: 80.2127 },
  { name: 'Adyar, LB Road', address: 'Adyar, Chennai, Tamil Nadu', lat: 13.0012, lng: 80.2565 },
  { name: 'Thiruvanmiyur, ECR', address: 'Thiruvanmiyur, Chennai, Tamil Nadu', lat: 12.9830, lng: 80.2594 },
  { name: 'Besant Nagar / Elliot Beach', address: 'Besant Nagar, Chennai, Tamil Nadu', lat: 13.0002, lng: 80.2668 },
  { name: 'T. Nagar Bus Terminus / Panagal Park', address: 'Thyagaraya Nagar, Chennai, Tamil Nadu', lat: 13.0418, lng: 80.2341 },
  { name: 'Nungambakkam / Loyola College', address: 'Nungambakkam, Chennai, Tamil Nadu', lat: 13.0626, lng: 80.2337 },
  { name: 'Anna Nagar Tower / Roundtana', address: 'Anna Nagar, Chennai, Tamil Nadu', lat: 13.0850, lng: 80.2101 },
  { name: 'Koyambedu Bus Terminus (CMBT)', address: 'Koyambedu, Chennai, Tamil Nadu', lat: 13.0694, lng: 80.2054 },
  { name: 'Porur Junction', address: 'Porur, Chennai, Tamil Nadu', lat: 13.0382, lng: 80.1565 },
  { name: 'Chennai Egmore Railway Station', address: 'Egmore, Chennai, Tamil Nadu', lat: 13.0778, lng: 80.2615 },
  { name: 'MGR Chennai Central Railway Station', address: 'Park Town, Chennai, Tamil Nadu', lat: 13.0827, lng: 80.2755 },
  { name: 'Marina Beach, Triplicane', address: 'Kamarajar Salai, Chennai, Tamil Nadu', lat: 13.0500, lng: 80.2824 },
  // Major university & city hubs
  { name: 'VIT Vellore Main Gate, Katpadi', address: 'Tiruvalam Road, Katpadi, Vellore, Tamil Nadu', lat: 12.9692, lng: 79.1559 },
  { name: 'Katpadi Junction Railway Station', address: 'Katpadi, Vellore, Tamil Nadu', lat: 12.9718, lng: 79.1382 },
  { name: 'Pondicherry University, Kalapet', address: 'ECR, Kalapet, Puducherry', lat: 12.0169, lng: 79.8548 },
  { name: 'PSG College of Technology, Peelamedu', address: 'Peelamedu, Coimbatore, Tamil Nadu', lat: 11.0247, lng: 77.0028 },
  { name: 'NIT Trichy, Thuvakudi', address: 'Tanjore Main Road, Tiruchirappalli, Tamil Nadu', lat: 10.7589, lng: 78.8132 },
  { name: 'SRM Ramapuram Campus', address: 'Bharathi Salai, Ramapuram, Chennai, Tamil Nadu', lat: 13.0320, lng: 80.1806 },
  { name: 'SRM Vadapalani Campus', address: 'Vadapalani, Chennai, Tamil Nadu', lat: 13.0513, lng: 80.2105 },
  { name: 'Sri Ramachandra University (SRIHER), Porur', address: 'Mount Poonamallee High Road, Porur, Chennai', lat: 13.0394, lng: 80.1436 },
  { name: 'Madras Christian College (MCC), East Tambaram', address: 'Tambaram East, Chennai, Tamil Nadu', lat: 12.9213, lng: 80.1221 },
];

const cache = new Map<string, { expiresAt: number; areas: AreaSuggestion[] }>();

function getBiasCoords(): { lat: number; lon: number } {
  try {
    const searchLat = parseFloat(localStorage.getItem('ab_search_lat') || '');
    const searchLng = parseFloat(localStorage.getItem('ab_search_lng') || '');
    if (Number.isFinite(searchLat) && Number.isFinite(searchLng) && searchLat !== 0) {
      return { lat: searchLat, lon: searchLng };
    }
    const userLat = parseFloat(localStorage.getItem('userLat') || '');
    const userLng = parseFloat(localStorage.getItem('userLng') || '');
    if (Number.isFinite(userLat) && Number.isFinite(userLng) && userLat !== 0) {
      return { lat: userLat, lon: userLng };
    }
  } catch {}
  return { lat: 12.92, lon: 80.12 };
}

function matchCuratedAreas(query: string): AreaSuggestion[] {
  const clean = query.trim().toLowerCase();
  if (!clean) return [];
  const tokens = clean.split(/\s+/).filter(Boolean);
  const scored: { item: AreaSuggestion; score: number }[] = [];

  for (const item of CURATED_INDIA_AREAS) {
    const haystack = `${item.name} ${item.address || ''}`.toLowerCase();
    const everyTokenMatches = tokens.every(t => haystack.includes(t));
    if (!everyTokenMatches) continue;
    let score = 1;
    if (item.name.toLowerCase().startsWith(clean)) score += 5;
    else if (item.name.toLowerCase().includes(clean)) score += 3;
    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 6).map(s => s.item);
}

export function findInstantCuratedArea(query: string): AreaSuggestion | undefined {
  const clean = query.trim();
  if (clean.length < 2) return undefined;
  return matchCuratedAreas(clean)[0];
}

const POI_LABEL_MAP: Record<string, string> = {
  supermarket: 'Supermarket',
  grocery: 'Grocery',
  department_store: 'Department Store',
  convenience: 'Store',
  mall: 'Shopping Mall',
  clothes: 'Clothing Store',
  electronics: 'Electronics Shop',
  bakery: 'Bakery',
  pharmacy: 'Pharmacy',
  cinema: 'Cinema',
  theatre: 'Theatre',
  restaurant: 'Restaurant',
  fast_food: 'Fast Food',
  cafe: 'Cafe',
  food_court: 'Food Court',
  ice_cream: 'Cafe',
  hotel: 'Hotel',
  hospital: 'Hospital',
  clinic: 'Clinic',
  college: 'College',
  university: 'University',
  school: 'School',
  bus_station: 'Bus Station',
  station: 'Station',
  marketplace: 'Market',
  fuel: 'Fuel Station',
  bank: 'Bank',
  gym: 'Gym',
};

const POI_HINT_TYPES = new Set([
  'supermarket', 'grocery', 'shopping center', 'mall', 'department_store', 'convenience',
  'clothes', 'clothing store', 'electronics', 'specialty store', 'bakery', 'pharmacy',
  'cinema', 'theatre', 'performing arts', 'other arts and entertainment', 'arts and entertainment',
  'restaurant', 'indian food', 'vegetarian food', 'fast food', 'fast_food', 'cafe', 'coffee shop',
  'chinese food', 'sandwich shop', 'pizza', 'ice cream', 'food court', 'food_court',
  'hotel', 'hospital', 'clinic', 'college', 'university', 'train station', 'bus station',
  'tourist attraction', 'market', 'marketplace', 'convenience store',
]);

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatPoiCategory(rawType?: string, osmKey?: string): string | undefined {
  const t = String(rawType || '').trim();
  if (!t) return undefined;
  const low = t.toLowerCase();
  if (POI_LABEL_MAP[low]) return POI_LABEL_MAP[low];
  if (low === 'other arts and entertainment' || low === 'performing arts') return 'Theatre / Cinema';
  if (low === 'shopping center') return 'Shopping Mall';
  if (
    low === 'poi' ||
    low === 'streetaddress' ||
    low === 'pointaddress' ||
    low === 'streetname' ||
    low === 'locality' ||
    low === 'sublocality' ||
    low === 'sector' ||
    low === 'city' ||
    low === 'postal' ||
    low === 'building' ||
    low === 'residential' ||
    low === 'residential area' ||
    low === 'administrative' ||
    low === 'yes'
  ) {
    return undefined;
  }
  if (osmKey === 'shop') return 'Shop';
  if (t.length <= 24) return t;
  return undefined;
}

function formatAddressWithCategory(rawAddress: string, category?: string): string {
  const addr = rawAddress.trim();
  if (!category) return addr;
  if (!addr) return category;
  if (addr.toLowerCase().includes(category.toLowerCase())) return addr;
  return `${category} • ${addr}`;
}

function isNonLatinScript(s: string): boolean {
  return /[^\u0020-\u007F\u00C0-\u024F\u2000-\u206F]/.test(s);
}

async function fetchArcGisAreas(
  query: string,
  bias: { lat: number; lon: number },
  signal?: AbortSignal
): Promise<AreaSuggestion[]> {
  try {
    const wantsParking = /\bparking\b/i.test(query);
    const { data } = await axios.get<{ candidates?: ArcGisCandidate[] }>(
      'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates',
      {
        params: {
          f: 'json',
          SingleLine: query,
          countryCode: 'IND',
          location: `${bias.lon},${bias.lat}`,
          category: 'POI,Address,Postal,Populated Place',
          outFields: 'ShortLabel,PlaceName,Type,City,Subregion,Region,Addr_type,Place_addr',
          maxLocations: 12,
        },
        signal,
        timeout: 4500,
      }
    );
    const out: AreaSuggestion[] = [];
    for (const c of data?.candidates || []) {
      const lat = Number(c.location?.y);
      const lng = Number(c.location?.x);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      if (typeof c.score === 'number' && c.score < 68) continue;

      const attr = c.attributes || {};
      const rawType = String(attr.Type || attr.Addr_type || '').trim();
      if (!wantsParking && /parking/i.test(rawType)) continue;

      const primary = String(attr.ShortLabel || attr.PlaceName || c.address || '').trim();
      if (!primary) continue;

      const placeAddr = String(attr.Place_addr || '').trim();
      const addrParts = placeAddr
        .split(',')
        .map(s => s.trim())
        .filter(s => s && !/^\d{6}$/.test(s) && s.toLowerCase() !== 'india' && s.toLowerCase() !== 'ind');
      const cityHint = addrParts.find(p => p.toLowerCase() !== primary.toLowerCase()) || attr.City || attr.Subregion || '';
      const name =
        cityHint && !primary.toLowerCase().includes(cityHint.toLowerCase())
          ? `${primary}, ${cityHint}`
          : primary;

      const category = formatPoiCategory(rawType);
      const address = formatAddressWithCategory(addrParts.slice(0, 4).join(', ') || primary, category);
      out.push({ name, address, ...(category ? { category } : {}), lat, lng });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchPhotonAreas(
  query: string,
  bias: { lat: number; lon: number },
  signal?: AbortSignal
): Promise<AreaSuggestion[]> {
  try {
    const wantsParking = /\bparking\b/i.test(query);
    const { data } = await axios.get<{ features?: PhotonFeature[] }>('https://photon.komoot.io/api/', {
      params: {
        q: query,
        limit: 12,
        lang: 'en',
        lat: bias.lat,
        lon: bias.lon,
        bbox: '68.1,6.5,97.4,35.6',
      },
      signal,
      timeout: 4500,
    });
    const out: AreaSuggestion[] = [];
    for (const feature of data?.features || []) {
      const [lng, lat] = feature.geometry?.coordinates ?? [];
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const p = feature.properties;
      const cc = (p?.countrycode || '').toUpperCase();
      const country = (p?.country || '').toLowerCase();
      if (cc && cc !== 'IN' && country && country !== 'india') continue;
      if (!wantsParking && p?.osm_value === 'parking') continue;

      const street = [p?.housenumber, p?.street].filter(Boolean).join(' ');
      const locality = p?.locality || p?.suburb;
      const city = p?.city || p?.district || p?.county;
      const primary = p?.name || street || locality || city;
      if (!primary) continue;

      const name = Array.from(
        new Set([primary, locality && locality !== primary ? locality : '', city && city !== primary ? city : ''].filter(Boolean))
      )
        .slice(0, 2)
        .join(', ');
      const category = formatPoiCategory(p?.osm_value, p?.osm_key);
      const rawAddress = Array.from(new Set([street, locality, city, p?.state].filter(Boolean))).join(', ') || name;
      const address = formatAddressWithCategory(rawAddress, category);
      out.push({ name, address, ...(category ? { category } : {}), lat, lng });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchNominatimAreas(
  query: string,
  bias: { lat: number; lon: number },
  signal?: AbortSignal
): Promise<AreaSuggestion[]> {
  try {
    const wantsParking = /\bparking\b/i.test(query);
    const viewbox = `${(bias.lon - 0.6).toFixed(4)},${(bias.lat + 0.6).toFixed(4)},${(bias.lon + 0.6).toFixed(4)},${(bias.lat - 0.6).toFixed(4)}`;
    const { data } = await axios.get<NominatimItem[]>('https://nominatim.openstreetmap.org/search', {
      params: {
        format: 'jsonv2',
        q: query,
        countrycodes: 'in',
        addressdetails: 1,
        namedetails: 1,
        dedupe: 1,
        limit: 10,
        viewbox,
        bounded: 0,
      },
      headers: {
        'Accept-Language': 'en',
      },
      signal,
      timeout: 5000,
    });
    if (!Array.isArray(data)) return [];

    const out: AreaSuggestion[] = [];
    for (const item of data) {
      const lat = parseFloat(item.lat);
      const lng = parseFloat(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      if (!wantsParking && item.type === 'parking') continue;

      const a = item.address as Record<string, string | undefined> | undefined;
      const englishName = item.namedetails?.['name:en'] || item.namedetails?.['official_name:en'];
      const rawPrimary =
        englishName ||
        (item.name && !isNonLatinScript(item.name) ? item.name : '') ||
        a?.amenity ||
        a?.shop ||
        a?.restaurant ||
        a?.supermarket ||
        a?.tourism ||
        a?.leisure ||
        a?.office ||
        a?.building ||
        a?.road ||
        a?.neighbourhood ||
        a?.residential ||
        a?.suburb ||
        a?.village ||
        a?.town ||
        a?.city ||
        item.name;

      const fallbackParts = String(item.display_name || '')
        .split(',')
        .map(s => s.trim())
        .filter(s => s && s.toLowerCase() !== 'india' && !/^\d{6}$/.test(s));

      const locality = a?.neighbourhood || a?.suburb || a?.residential || a?.quarter || a?.village || a?.town;
      const city = a?.city || a?.state_district || a?.county;
      const nameParts = Array.from(
        new Set([rawPrimary, locality, city].filter(Boolean) as string[])
      ).slice(0, 2);

      const name = nameParts.length > 0 ? nameParts.join(', ') : fallbackParts.slice(0, 2).join(', ');
      if (!name) continue;
      const category = formatPoiCategory(item.type, item.category);
      const rawAddress = fallbackParts.slice(0, 4).join(', ') || name;
      const address = formatAddressWithCategory(rawAddress, category);
      out.push({ name, address, ...(category ? { category } : {}), lat, lng });
    }
    return out;
  } catch {
    return [];
  }
}

const GENERIC_POI_QUERIES = new Set([
  'shop', 'shops', 'store', 'stores', 'supermarket', 'super market', 'grocery',
  'mall', 'malls', 'shopping mall', 'cinema', 'cinemas', 'theatre', 'theatres', 'theater', 'theaters',
  'restaurant', 'restaurants', 'hotel', 'hotels', 'cafe', 'cafes', 'bakery', 'pharmacy',
]);

function rankSuggestion(
  item: AreaSuggestion,
  queryLower: string,
  tokens: string[],
  bias: { lat: number; lon: number },
  isCurated: boolean
): number {
  const nameLower = item.name.toLowerCase();
  const primaryLower = nameLower.split(',')[0].trim();
  const fullLower = `${item.name} ${item.address || ''}`.toLowerCase();
  const isGeneric = GENERIC_POI_QUERIES.has(queryLower);
  let score = isCurated ? 35 : 0;

  if (!isGeneric) {
    if (primaryLower === queryLower) score += 60;
    else if (primaryLower.startsWith(queryLower)) score += 40;
    else if (primaryLower.includes(queryLower)) score += 28;
    else if (nameLower.includes(queryLower)) score += 18;
    else if (fullLower.includes(queryLower)) score += 10;
  } else if (fullLower.includes(queryLower)) {
    score += 10;
  }

  const matchedTokens = tokens.filter(t => fullLower.includes(t)).length;
  score += matchedTokens * 12;
  if (tokens.length > 0 && matchedTokens === tokens.length) score += isGeneric ? 8 : 20;

  const distKm = haversineKm(bias.lat, bias.lon, item.lat, item.lng);
  if (distKm <= 5) score += isGeneric ? 55 : 32;
  else if (distKm <= 15) score += isGeneric ? 40 : 24;
  else if (distKm <= 35) score += isGeneric ? 24 : 16;
  else if (distKm <= 80) score += 8;
  else if (distKm > 400) score -= 12;

  if (item.category && POI_HINT_TYPES.has(item.category.toLowerCase())) {
    score += 6;
  }
  if (isNonLatinScript(primaryLower)) {
    score -= 20;
  }

  return score;
}

export async function findAreas(query: string, signal?: AbortSignal): Promise<AreaSuggestion[]> {
  const text = query.trim().replace(/\s+/g, ' ');
  if (text.length < 2) return [];
  const key = text.toLowerCase();
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.areas;

  const curated = matchCuratedAreas(text);
  const bias = getBiasCoords();
  const tokens = key.split(/\s+/).filter(t => t.length >= 2);

  const [arcRes, photonRes, nominatimRes] = await Promise.all([
    fetchArcGisAreas(text, bias, signal),
    fetchPhotonAreas(text, bias, signal),
    fetchNominatimAreas(text, bias, signal),
  ]);

  if (signal?.aborted) return curated;

  const curatedSet = new Set(curated);
  let combined: AreaSuggestion[] = [...curated, ...arcRes, ...photonRes, ...nominatimRes];

  // Broaden query with India suffix if specific local venue/street returned too few results
  if (combined.length < 3 && !key.includes('india')) {
    const indiaRes = await fetchNominatimAreas(`${text}, India`, bias, signal);
    combined = [...combined, ...indiaRes];
  }

  // Fallback on trailing area token when compound landmark + street misses exact match
  if (combined.length === 0 && text.includes(' ')) {
    const words = text.split(' ').filter(w => w.length >= 2);
    if (words.length >= 2) {
      const subQuery = words.slice(-2).join(' ');
      const [subArc, subPhoton] = await Promise.all([
        fetchArcGisAreas(subQuery, bias, signal),
        fetchPhotonAreas(subQuery, bias, signal),
      ]);
      combined = [...combined, ...subArc, ...subPhoton];
    }
  }

  // Rank by text relevance + proximity to user + POI richness
  const ranked = combined
    .map((item) => ({
      item,
      score: rankSuggestion(item, key, tokens, bias, curatedSet.has(item)),
    }))
    .sort((a, b) => b.score - a.score);

  // Deduplicate by primary name + 200m coordinate grid so distinct branches of chains (KFC, DMart, Zudio, Reliance Smart) remain visible
  const deduped: AreaSuggestion[] = [];
  const seenGrid = new Set<string>();
  const seenExact = new Set<string>();
  for (const { item } of ranked) {
    const primaryKey = item.name.split(',')[0].trim().toLowerCase();
    const gridKey = `${Math.round(item.lat * 500)},${Math.round(item.lng * 500)}:${primaryKey.slice(0, 14)}`;
    const exactKey = `${item.name.trim().toLowerCase()}@${item.lat.toFixed(3)},${item.lng.toFixed(3)}`;
    if (seenExact.has(exactKey) || seenGrid.has(gridKey)) continue;
    seenExact.add(exactKey);
    seenGrid.add(gridKey);
    deduped.push(item);
    if (deduped.length >= 12) break;
  }

  if (deduped.length > 0) {
    if (cache.size >= 80) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    cache.set(key, { expiresAt: Date.now() + 5 * 60_000, areas: deduped });
  }

  return deduped;
}

const CURATED_COLLEGES: string[] = [
  'SRM Institute of Science and Technology (Kattankulathur)',
  'SRM Institute of Science and Technology (Ramapuram)',
  'SRM Institute of Science and Technology (Vadapalani)',
  'VIT Vellore (Vellore Institute of Technology)',
  'VIT Chennai Campus',
  'VIT-AP University, Amaravati',
  'Anna University (CEG Campus, Guindy)',
  'Madras Institute of Technology (MIT, Chromepet)',
  'IIT Madras (Indian Institute of Technology Madras)',
  'IIT Bombay',
  'IIT Delhi',
  'IIT Kanpur',
  'IIT Kharagpur',
  'IIT Roorkee',
  'IIT Hyderabad',
  'IIT Guwahati',
  'NIT Trichy (National Institute of Technology Tiruchirappalli)',
  'NIT Surathkal (NITK)',
  'NIT Warangal',
  'NIT Calicut',
  'SSN College of Engineering, Kalavakkam',
  'Sathyabama Institute of Science and Technology, Chennai',
  'Hindustan Institute of Technology and Science (HITS), Padur',
  'B.S. Abdur Rahman Crescent Institute of Science and Technology',
  'Loyola College, Chennai',
  'Madras Christian College (MCC), Tambaram',
  'Presidency College, Chennai',
  'Stella Maris College, Chennai',
  'Ethiraj College for Women, Chennai',
  'PSG College of Technology, Coimbatore',
  'Coimbatore Institute of Technology (CIT)',
  'Kumaraguru College of Technology (KCT), Coimbatore',
  'Amrita Vishwa Vidyapeetham, Coimbatore',
  'SASTRA Deemed University, Thanjavur',
  'Karunya Institute of Technology and Sciences, Coimbatore',
  'Saveetha Engineering College / University, Thandalam',
  'Sri Sivasubramaniya Nadar (SSN) College of Engineering',
  'Vel Tech Rangarajan Dr. Sagunthala R&D Institute, Avadi',
  'Sri Sairam Engineering College, West Tambaram',
  'Sri Venkateswara College of Engineering (SVCE), Sriperumbudur',
  'Rajalakshmi Engineering College (REC), Thandalam',
  'Panimalar Engineering College, Poonamallee',
  "St. Joseph's College of Engineering, OMR Chennai",
  'Sri Ramachandra Institute of Higher Education and Research (SRIHER)',
  'Meenakshi Sundararajan Engineering College, Kodambakkam',
  'Thiagarajar College of Engineering (TCE), Madurai',
  'Vellammal Engineering College, Surapet',
  'Bharath Institute of Higher Education and Research (BIHER)',
  'Dr. M.G.R. Educational and Research Institute, Maduravoyal',
  'Pondicherry University, Kalapet',
  'Pondicherry Engineering College (Puducherry Technological University)',
  'BITS Pilani',
  'BITS Pilani K K Birla Goa Campus',
  'BITS Pilani Hyderabad Campus',
  'Manipal Institute of Technology (MAHE)',
  'Christ University, Bengaluru',
  'Jain University, Bengaluru',
  'RV College of Engineering (RVCE), Bengaluru',
  'PES University, Bengaluru',
  'BMS College of Engineering, Bengaluru',
  'MS Ramaiah Institute of Technology, Bengaluru',
  'IISc Bengaluru (Indian Institute of Science)',
  'University of Delhi (DU)',
  'Jawaharlal Nehru University (JNU), New Delhi',
  'Jamia Millia Islamia, New Delhi',
  'Delhi Technological University (DTU)',
  'Netaji Subhas University of Technology (NSUT), Delhi',
  'IIIT Hyderabad',
  'IIITDM Kancheepuram',
  'University of Madras',
  'University of Mumbai',
  'COEP Technological University, Pune',
  'Symbiosis International University, Pune',
  'Savitribai Phule Pune University',
  'Jadavpur University, Kolkata',
  'Banaras Hindu University (BHU), Varanasi',
  'Aligarh Muslim University (AMU)',
  'Osmania University, Hyderabad',
  'JNTU Hyderabad',
  'Andhra University, Visakhapatnam',
  'Lovely Professional University (LPU)',
  'Chandigarh University',
  'Thapar Institute of Engineering and Technology, Patiala',
  'Shiv Nadar University, Chennai',
  'Shiv Nadar University, Delhi NCR',
  'Krea University, Sri City',
  'Ashoka University, Sonipat',
];

interface OpenAlexInstitution {
  display_name?: string;
  type?: string;
  geo?: {
    city?: string;
    region?: string;
  };
}

const COLLEGE_KEYWORD_RE =
  /\b(college|university|institute|institution|polytechnic|academy|vidyapeeth|vidyalaya|vishwavidyalaya|engineering|medical|dental|nursing|pharmacy|law|arts|science|commerce|education|b\.?ed|m\.?ed|iti|campus|school of)\b/i;

const K12_SCHOOL_RE =
  /\b(high school|higher secondary|secondary school|public school|primary school|matric|matriculation|cbse|icse|convent|montessori|kindergarten|play school|middle school|vidya mandir|kendriya vidyalaya|jawahar navodaya)\b/i;

function formatCollegeLabel(rawName: string, city?: string, state?: string): string {
  const cleanName = rawName.replace(/\s+/g, ' ').trim();
  if (!cleanName) return '';
  const lowName = cleanName.toLowerCase();
  const cleanCity = String(city || '').replace(/\s+/g, ' ').trim();
  const cleanState = String(state || '').replace(/\s+/g, ' ').trim();

  const parts = [cleanName];
  if (cleanCity && !lowName.includes(cleanCity.toLowerCase())) {
    parts.push(cleanCity);
  } else if (!cleanCity && cleanState && !lowName.includes(cleanState.toLowerCase())) {
    parts.push(cleanState);
  }
  return parts.join(', ');
}

function collegeDedupKey(label: string): string {
  const base = label
    .split(',')[0]
    .toLowerCase()
    .replace(/\b(of|and|the|for)\b/g, ' ')
    .replace(/[^a-z0-9]/g, '');
  const cityPart = (label.split(',')[1] || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${base}|${cityPart.slice(0, 8)}`;
}

async function fetchOpenAlexColleges(
  query: string,
  signal?: AbortSignal
): Promise<Array<{ label: string; scoreBoost: number }>> {
  try {
    const { data } = await axios.get<{ results?: OpenAlexInstitution[] }>(
      'https://api.openalex.org/institutions',
      {
        params: {
          search: query,
          filter: 'country_code:IN',
          'per-page': 10,
        },
        signal,
        timeout: 4500,
      }
    );
    const out: Array<{ label: string; scoreBoost: number }> = [];
    for (const inst of data?.results || []) {
      const name = String(inst.display_name || '').trim();
      if (!name) continue;
      if (inst.type && inst.type !== 'education' && !COLLEGE_KEYWORD_RE.test(name)) continue;
      const label = formatCollegeLabel(name, inst.geo?.city, inst.geo?.region);
      if (label) out.push({ label, scoreBoost: 24 });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchArcGisColleges(
  query: string,
  wantsSchool: boolean,
  signal?: AbortSignal
): Promise<Array<{ label: string; scoreBoost: number }>> {
  try {
    const { data } = await axios.get<{ candidates?: ArcGisCandidate[] }>(
      'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates',
      {
        params: {
          f: 'json',
          SingleLine: query,
          countryCode: 'IND',
          category: 'College,University,Education',
          outFields: 'ShortLabel,PlaceName,Type,City,Subregion,Region,Place_addr',
          maxLocations: 10,
        },
        signal,
        timeout: 4500,
      }
    );
    const out: Array<{ label: string; scoreBoost: number }> = [];
    for (const c of data?.candidates || []) {
      if (typeof c.score === 'number' && c.score < 68) continue;
      const attr = c.attributes || {};
      const name = String(attr.ShortLabel || attr.PlaceName || c.address || '').trim();
      if (!name) continue;
      const type = String(attr.Type || '').toLowerCase();
      if (!wantsSchool && (type === 'school' || K12_SCHOOL_RE.test(name)) && !COLLEGE_KEYWORD_RE.test(name.replace(/\bschool\b/gi, ''))) {
        continue;
      }
      const city = attr.City || attr.Subregion || '';
      const label = formatCollegeLabel(name, city, attr.Region);
      if (label) out.push({ label, scoreBoost: type.includes('college') || type.includes('university') ? 10 : 4 });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchPhotonColleges(
  query: string,
  signal?: AbortSignal
): Promise<Array<{ label: string; scoreBoost: number }>> {
  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=10&lang=en&bbox=68.1,6.5,97.4,35.6&osm_tag=amenity:college&osm_tag=amenity:university`;
    const { data } = await axios.get<{ features?: PhotonFeature[] }>(url, {
      signal,
      timeout: 4500,
    });
    const out: Array<{ label: string; scoreBoost: number }> = [];
    for (const f of data?.features || []) {
      const p = f.properties;
      const cc = (p?.countrycode || '').toUpperCase();
      const country = (p?.country || '').toLowerCase();
      if (cc && cc !== 'IN' && country && country !== 'india') continue;
      const name = String(p?.name || '').trim();
      if (!name || isNonLatinScript(name)) continue;
      const city = p?.city || p?.district || p?.county || p?.locality || '';
      const label = formatCollegeLabel(name, city, p?.state);
      if (label) out.push({ label, scoreBoost: 10 });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchNominatimColleges(
  query: string,
  wantsSchool: boolean,
  signal?: AbortSignal
): Promise<Array<{ label: string; scoreBoost: number }>> {
  try {
    const { data } = await axios.get<NominatimItem[]>('https://nominatim.openstreetmap.org/search', {
      params: {
        format: 'jsonv2',
        q: query,
        countrycodes: 'in',
        addressdetails: 1,
        namedetails: 1,
        dedupe: 1,
        limit: 10,
      },
      headers: { 'Accept-Language': 'en' },
      signal,
      timeout: 4500,
    });
    if (!Array.isArray(data)) return [];
    const out: Array<{ label: string; scoreBoost: number }> = [];
    for (const item of data) {
      const englishName = item.namedetails?.['name:en'] || item.namedetails?.['official_name:en'];
      const rawName = (
        englishName ||
        (item.name && !isNonLatinScript(item.name) ? item.name : '') ||
        item.address?.amenity ||
        item.display_name?.split(',')[0] ||
        ''
      ).trim();
      if (!rawName || isNonLatinScript(rawName)) continue;

      const isEduType = item.type === 'university' || item.type === 'college';
      if (!isEduType && !COLLEGE_KEYWORD_RE.test(rawName)) continue;
      if (!wantsSchool && !isEduType && K12_SCHOOL_RE.test(rawName)) continue;

      const city = item.address?.city || item.address?.town || item.address?.state_district || item.address?.county || '';
      const label = formatCollegeLabel(rawName, city, item.address?.state);
      if (label) out.push({ label, scoreBoost: isEduType ? 9 : 4 });
    }
    return out;
  } catch {
    return [];
  }
}

const collegeCache = new Map<string, { expiresAt: number; items: string[] }>();

export async function findColleges(query: string, signal?: AbortSignal): Promise<string[]> {
  const clean = query.trim().replace(/\s+/g, ' ');
  if (clean.length < 2) return [];
  const key = clean.toLowerCase();
  const hit = collegeCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.items;

  const tokens = key.split(/\s+/).filter(t => t.length >= 2);
  const wantsSchool = /\bschool\b/i.test(clean);

  const localMatches = CURATED_COLLEGES.filter((c) => {
    const lc = c.toLowerCase();
    return tokens.every((t) => lc.includes(t));
  }).map((label) => ({ label, scoreBoost: 12 }));

  const [openAlexRes, arcRes, photonRes, nomRes] = await Promise.all([
    fetchOpenAlexColleges(clean, signal),
    fetchArcGisColleges(clean, wantsSchool, signal),
    fetchPhotonColleges(clean, signal),
    fetchNominatimColleges(clean, wantsSchool, signal),
  ]);

  if (signal?.aborted) {
    return localMatches.map(m => m.label).slice(0, 12);
  }

  let combined = [...localMatches, ...openAlexRes, ...arcRes, ...photonRes, ...nomRes];

  // Fallback with "college" hint for very short district/town/acronym queries returning few results
  if (combined.length < 3 && !COLLEGE_KEYWORD_RE.test(clean)) {
    const [extraArc, extraNom] = await Promise.all([
      fetchArcGisColleges(`${clean} college`, wantsSchool, signal),
      fetchNominatimColleges(`${clean} college`, wantsSchool, signal),
    ]);
    combined = [...combined, ...extraArc, ...extraNom];
  }

  const scored = combined
    .map((entry) => {
      const low = entry.label.toLowerCase();
      const base = low.split(',')[0].trim();
      let score = entry.scoreBoost;
      if (base === key) score += 50;
      else if (base.startsWith(key)) score += 32;
      else if (base.includes(key)) score += 22;
      else if (low.includes(key)) score += 12;

      const matchedTokens = tokens.filter(t => low.includes(t)).length;
      score += matchedTokens * 10;
      if (tokens.length > 0 && matchedTokens === tokens.length) score += 18;
      if (/\b(department|unit|gate|hostel|canteen|parking|block|lab|ground|playground|stadium|under construction|medical unit)\b/i.test(base)) {
        score -= 22;
      }
      return { label: entry.label, score };
    })
    .sort((a, b) => b.score - a.score);

  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const item of scored) {
    const dKey = collegeDedupKey(item.label);
    if (!dKey || dKey === '|' || seen.has(dKey)) continue;
    seen.add(dKey);
    deduped.push(item.label);
    if (deduped.length >= 12) break;
  }

  if (deduped.length > 0) {
    if (collegeCache.size >= 80) {
      const oldest = collegeCache.keys().next().value;
      if (oldest) collegeCache.delete(oldest);
    }
    collegeCache.set(key, { expiresAt: Date.now() + 10 * 60_000, items: deduped });
  }
  return deduped;
}
