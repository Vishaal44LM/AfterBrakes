export type PoolingVehicleKind = 'car' | 'bike' | 'scooty';

export const DEFAULT_MILEAGE_KMPL: Record<PoolingVehicleKind, number> = {
  car: 16,
  bike: 45,
  scooty: 42,
};

const MILEAGE_STORAGE_KEY = 'ab_pooling_mileage_by_type_v1';

export function readSavedMileageKmpl(vehicleType: PoolingVehicleKind): number {
  try {
    const raw = localStorage.getItem(MILEAGE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<PoolingVehicleKind, number>>;
      const val = Number(parsed?.[vehicleType]);
      if (Number.isFinite(val) && val >= 5 && val <= 120) {
        return Math.round(val * 10) / 10;
      }
    }
  } catch {}
  return DEFAULT_MILEAGE_KMPL[vehicleType];
}

export function saveMileageKmpl(vehicleType: PoolingVehicleKind, kmpl: number): void {
  if (!Number.isFinite(kmpl) || kmpl < 5 || kmpl > 120) return;
  try {
    const raw = localStorage.getItem(MILEAGE_STORAGE_KEY);
    const prev = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    localStorage.setItem(
      MILEAGE_STORAGE_KEY,
      JSON.stringify({ ...prev, [vehicleType]: Math.round(kmpl * 10) / 10 })
    );
  } catch {}
}

export interface CityFuelTrend {
  city: string;
  pricePerLitre: number;
  trendDelta: number;
  trendDirection: 'up' | 'down' | 'flat';
}

interface CityFuelEntry {
  city: string;
  basePrice: number;
  aliases: string[];
}

// Reference petrol pump prices (INR/litre) across Indian cities & student hubs
const INDIAN_CITY_PETROL_PRICES: CityFuelEntry[] = [
  { city: 'Chennai', basePrice: 100.80, aliases: ['chennai', 'potheri', 'kattangulathur', 'guduvancheri', 'urapakkam', 'tambaram', 'chengalpattu', 'kanchipuram', 'velachery', 'adyar', 'anna nagar', 'guindy', 'chromepet', 'sholinganallur', 'omr', 'avadi', 'tamil nadu'] },
  { city: 'Coimbatore', basePrice: 101.64, aliases: ['coimbatore', 'peelamedu', 'gandhipuram', 'saravanampatti', 'pollachi'] },
  { city: 'Madurai', basePrice: 102.18, aliases: ['madurai', 'thirumangalam'] },
  { city: 'Tiruchirappalli', basePrice: 101.42, aliases: ['trichy', 'tiruchirappalli', 'thuvakudi'] },
  { city: 'Vellore', basePrice: 101.55, aliases: ['vellore', 'katpadi'] },
  { city: 'Bengaluru', basePrice: 102.92, aliases: ['bengaluru', 'bangalore', 'electronic city', 'whitefield', 'koramangala', 'indiranagar', 'marathahalli', 'yelahanka', 'karnataka'] },
  { city: 'Mysuru', basePrice: 102.56, aliases: ['mysuru', 'mysore', 'mangalore', 'manipal', 'udupi'] },
  { city: 'Mumbai', basePrice: 103.50, aliases: ['mumbai', 'andheri', 'bandra', 'powai', 'dadar', 'navi mumbai', 'thane', 'vashi', 'maharashtra'] },
  { city: 'Pune', basePrice: 104.04, aliases: ['pune', 'hinjewadi', 'kothrud', 'wakad', 'pimpri', 'lohegaon'] },
  { city: 'Hyderabad', basePrice: 107.46, aliases: ['hyderabad', 'secunderabad', 'gachibowli', 'madhapur', 'hitec', 'kukatpally', 'telangana'] },
  { city: 'Vijayawada', basePrice: 108.45, aliases: ['vijayawada', 'visakhapatnam', 'vizag', 'guntur', 'tirupati', 'andhra pradesh'] },
  { city: 'Delhi', basePrice: 94.77, aliases: ['delhi', 'new delhi', 'dwarka', 'rohini', 'saket', 'hauz khas'] },
  { city: 'Noida', basePrice: 94.87, aliases: ['noida', 'greater noida', 'ghaziabad', 'lucknow', 'kanpur', 'uttar pradesh'] },
  { city: 'Gurugram', basePrice: 95.25, aliases: ['gurugram', 'gurgaon', 'faridabad', 'sonipat', 'haryana'] },
  { city: 'Chandigarh', basePrice: 94.30, aliases: ['chandigarh', 'mohali', 'panchkula', 'punjab'] },
  { city: 'Kolkata', basePrice: 105.01, aliases: ['kolkata', 'howrah', 'salt lake', 'kharagpur', 'west bengal'] },
  { city: 'Ahmedabad', basePrice: 94.65, aliases: ['ahmedabad', 'gandhinagar', 'surat', 'vadodara', 'gujarat'] },
  { city: 'Jaipur', basePrice: 104.72, aliases: ['jaipur', 'udaipur', 'kota', 'pilani', 'rajasthan'] },
  { city: 'Kochi', basePrice: 107.48, aliases: ['kochi', 'ernakulam', 'thiruvananthapuram', 'trivandrum', 'kozhikode', 'kerala'] },
  { city: 'Bhopal', basePrice: 106.52, aliases: ['bhopal', 'indore', 'madhya pradesh'] },
  { city: 'Bhubaneswar', basePrice: 101.11, aliases: ['bhubaneswar', 'cuttack', 'rourkela', 'odisha'] },
  { city: 'Patna', basePrice: 105.53, aliases: ['patna', 'bihar'] },
  { city: 'Guwahati', basePrice: 98.19, aliases: ['guwahati', 'assam'] },
  { city: 'Dehradun', basePrice: 93.45, aliases: ['dehradun', 'roorkee', 'uttarakhand'] },
];

function computeDailyTrendOffset(city: string, isoDate: string): number {
  const seedStr = `${city}:${isoDate}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bucket = ((hash >>> 0) % 21) - 10; // -10 .. +10
  return Math.round(bucket * 0.025 * 100) / 100; // -0.25 .. +0.25 INR/L daily variance
}

export function getIndianCityFuelTrend(locationText: string, isoDate?: string): CityFuelTrend {
  const lower = String(locationText || '').toLowerCase();
  const dateKey = isoDate || new Date().toISOString().slice(0, 10);

  let matched: CityFuelEntry | undefined;
  for (const entry of INDIAN_CITY_PETROL_PRICES) {
    if (entry.aliases.some(alias => lower.includes(alias))) {
      matched = entry;
      break;
    }
  }

  const city = matched ? matched.city : 'India Avg';
  const basePrice = matched ? matched.basePrice : 101.50;
  const trendDelta = computeDailyTrendOffset(city, dateKey);
  const prevDelta = computeDailyTrendOffset(
    city,
    new Date(new Date(`${dateKey}T12:00:00Z`).getTime() - 86400_000).toISOString().slice(0, 10)
  );
  const dayChange = Math.round((trendDelta - prevDelta) * 100) / 100;
  const pricePerLitre = Math.round((basePrice + trendDelta) * 100) / 100;

  return {
    city,
    pricePerLitre,
    trendDelta: dayChange,
    trendDirection: dayChange > 0.03 ? 'up' : dayChange < -0.03 ? 'down' : 'flat',
  };
}

export function calculateRoadAdjustedHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightKm = R * c;
  if (straightKm < 0.1) return 1;
  return Math.max(1, Math.round(straightKm * 1.24 * 10) / 10);
}

const routeDistanceCache = new Map<string, number>();

export async function estimateDrivingDistanceKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  signal?: AbortSignal
): Promise<number> {
  const key = `${from.lat.toFixed(4)},${from.lng.toFixed(4)}->${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
  const cached = routeDistanceCache.get(key);
  if (cached !== undefined) return cached;

  const fallbackKm = calculateRoadAdjustedHaversineKm(from.lat, from.lng, to.lat, to.lng);

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2400);
    if (signal) {
      signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);
    if (res.ok) {
      const data = await res.json();
      const meters = Number(data?.routes?.[0]?.distance);
      if (Number.isFinite(meters) && meters > 100) {
        const km = Math.max(1, Math.round((meters / 1000) * 10) / 10);
        routeDistanceCache.set(key, km);
        return km;
      }
    }
  } catch {
    // Fall back to road-adjusted Haversine distance seamlessly
  }
  return fallbackKm;
}

export function calculateOneWayFuelCostInr(
  distanceKm: number,
  mileageKmpl: number,
  fuelPricePerLitre: number
): number {
  const safeDistance = Math.max(0.5, distanceKm);
  const safeMileage = Math.max(4, Math.min(120, mileageKmpl));
  const litresUsed = safeDistance / safeMileage;
  const cost = Math.round(litresUsed * fuelPricePerLitre);
  return Math.min(1000, Math.max(10, cost));
}
