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

async function fetchPhotonAreas(
  query: string,
  bias: { lat: number; lon: number },
  signal?: AbortSignal
): Promise<AreaSuggestion[]> {
  try {
    const { data } = await axios.get<{ features?: PhotonFeature[] }>('https://photon.komoot.io/api/', {
      params: {
        q: query,
        limit: 12,
        lang: 'en',
        lat: bias.lat,
        lon: bias.lon,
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

      const street = [p?.housenumber, p?.street].filter(Boolean).join(' ');
      const locality = p?.locality || p?.suburb;
      const city = p?.city || p?.district || p?.county;
      const primary = p?.name || street || locality || city;
      if (!primary) continue;

      const name = Array.from(new Set([primary, locality && locality !== primary ? locality : '', city && city !== primary ? city : ''].filter(Boolean)))
        .slice(0, 3)
        .join(', ');
      const address = Array.from(new Set([p?.name, street, locality, city, p?.state].filter(Boolean))).join(', ');
      out.push({ name, address, lat, lng });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchNominatimAreas(query: string, signal?: AbortSignal): Promise<AreaSuggestion[]> {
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

      const a = item.address as Record<string, string | undefined> | undefined;
      const primary =
        item.name ||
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
        a?.city;

      const fallbackParts = String(item.display_name || '')
        .split(',')
        .map(s => s.trim())
        .filter(s => s && s.toLowerCase() !== 'india');

      const locality = a?.neighbourhood || a?.suburb || a?.residential || a?.quarter || a?.village || a?.town;
      const city = a?.city || a?.state_district || a?.county;
      const nameParts = Array.from(
        new Set([primary, locality, city].filter(Boolean) as string[])
      ).slice(0, 3);

      const name = nameParts.length > 0 ? nameParts.join(', ') : fallbackParts.slice(0, 3).join(', ');
      if (!name) continue;
      const address = fallbackParts.slice(0, 4).join(', ') || name;
      out.push({ name, address, lat, lng });
    }
    return out;
  } catch {
    return [];
  }
}

export async function findAreas(query: string, signal?: AbortSignal): Promise<AreaSuggestion[]> {
  const text = query.trim().replace(/\s+/g, ' ');
  if (text.length < 2) return [];
  const key = text.toLowerCase();
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.areas;

  const curated = matchCuratedAreas(text);
  const bias = getBiasCoords();

  const [photonRes, nominatimRes] = await Promise.all([
    fetchPhotonAreas(text, bias, signal),
    fetchNominatimAreas(text, signal),
  ]);

  if (signal?.aborted) return curated;

  let combined = [...curated, ...photonRes, ...nominatimRes];

  // Broaden query with India suffix if specific local street returned too few results
  if (combined.length < 3 && !key.includes('india')) {
    const indiaRes = await fetchNominatimAreas(`${text}, India`, signal);
    combined = [...combined, ...indiaRes];
  }

  // Fallback on trailing area token when compound landmark + street misses exact match
  if (combined.length === 0 && text.includes(' ')) {
    const words = text.split(' ').filter(w => w.length >= 2);
    if (words.length >= 2) {
      const subQuery = words.slice(-2).join(' ');
      const subRes = await fetchPhotonAreas(subQuery, bias, signal);
      combined = [...combined, ...subRes];
    }
  }

  const deduped: AreaSuggestion[] = [];
  const seenKeys = new Set<string>();
  for (const item of combined) {
    const labelKey = item.name.trim().toLowerCase();
    const coordKey = `${item.lat.toFixed(3)},${item.lng.toFixed(3)}:${labelKey.slice(0, 12)}`;
    if (seenKeys.has(labelKey) || seenKeys.has(coordKey)) continue;
    seenKeys.add(labelKey);
    seenKeys.add(coordKey);
    deduped.push(item);
    if (deduped.length >= 10) break;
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

const collegeCache = new Map<string, string[]>();

export async function findColleges(query: string, signal?: AbortSignal): Promise<string[]> {
  const clean = query.trim().replace(/\s+/g, ' ');
  if (clean.length < 2) return [];
  const key = clean.toLowerCase();
  const hit = collegeCache.get(key);
  if (hit) return hit;

  const tokens = key.split(/\s+/).filter(Boolean);
  const localMatches = CURATED_COLLEGES.filter((c) => {
    const lc = c.toLowerCase();
    return tokens.every((t) => lc.includes(t));
  });

  let remoteMatches: string[] = [];
  if (localMatches.length < 5) {
    try {
      const { data } = await axios.get<NominatimItem[]>('https://nominatim.openstreetmap.org/search', {
        params: {
          format: 'jsonv2',
          q: `${clean} college university`,
          countrycodes: 'in',
          addressdetails: 1,
          limit: 8,
        },
        headers: { 'Accept-Language': 'en' },
        signal,
        timeout: 4000,
      });
      if (Array.isArray(data)) {
        remoteMatches = data
          .map((item) => {
            const rawName = item.name || item.address?.amenity || item.display_name?.split(',')[0] || '';
            const city = item.address?.city || item.address?.town || item.address?.state_district || '';
            const trimmed = rawName.trim();
            if (!trimmed) return '';
            return city && !trimmed.toLowerCase().includes(city.toLowerCase()) ? `${trimmed}, ${city}` : trimmed;
          })
          .filter(Boolean);
      }
    } catch {
      // Ignore network errors and rely on curated matches
    }
  }

  const merged = Array.from(new Set([...localMatches, ...remoteMatches])).slice(0, 8);
  if (merged.length > 0) {
    if (collegeCache.size >= 60) {
      const oldest = collegeCache.keys().next().value;
      if (oldest) collegeCache.delete(oldest);
    }
    collegeCache.set(key, merged);
  }
  return merged;
}
