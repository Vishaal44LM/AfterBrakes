import axios from 'axios';
import { reverseGeocodeDetails } from '../services/deliveryService';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

export type PoolingVehicleKind = 'car' | 'bike' | 'scooty';

export const DEFAULT_MILEAGE_KMPL: Record<PoolingVehicleKind, number> = {
  car: 16,
  bike: 45,
  scooty: 42,
};

export const MIN_MILEAGE_KMPL: Record<PoolingVehicleKind, number> = {
  car: 8,
  bike: 20,
  scooty: 20,
};

const MILEAGE_STORAGE_KEY = 'ab_pooling_mileage_by_type_v1';

export function readSavedMileageKmplOrEmpty(vehicleType: PoolingVehicleKind): number | null {
  const minKmpl = MIN_MILEAGE_KMPL[vehicleType];
  try {
    const raw = localStorage.getItem(MILEAGE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<PoolingVehicleKind, number>>;
      const val = Number(parsed?.[vehicleType]);
      if (Number.isFinite(val) && val >= minKmpl && val <= 120) {
        return Math.round(val * 10) / 10;
      }
    }
  } catch {}
  return null;
}

export function readSavedMileageKmpl(vehicleType: PoolingVehicleKind): number {
  return readSavedMileageKmplOrEmpty(vehicleType) ?? DEFAULT_MILEAGE_KMPL[vehicleType];
}

export function saveMileageKmpl(vehicleType: PoolingVehicleKind, kmpl: number): void {
  const minKmpl = MIN_MILEAGE_KMPL[vehicleType];
  if (!Number.isFinite(kmpl) || kmpl < minKmpl || kmpl > 120) return;
  try {
    const raw = localStorage.getItem(MILEAGE_STORAGE_KEY);
    const prev = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    localStorage.setItem(
      MILEAGE_STORAGE_KEY,
      JSON.stringify({ ...prev, [vehicleType]: Math.round(kmpl * 10) / 10 })
    );
  } catch {}
}

export interface CityFuelInfo {
  city: string;
  pricePerLitre: number;
}

interface CityFuelEntry {
  city: string;
  basePrice: number;
  lat: number;
  lng: number;
  radiusKm: number;
  aliases: string[];
}

// Authoritative Indian city retail petrol prices (INR/litre) + coordinates for accurate city matching
const INDIAN_CITY_PETROL_PRICES: CityFuelEntry[] = [
  { city: 'Chennai', basePrice: 100.80, lat: 13.0827, lng: 80.2707, radiusKm: 52, aliases: ['chennai', 'potheri', 'kattangulathur', 'kattankulathur', 'guduvancheri', 'urapakkam', 'tambaram', 'chengalpattu', 'kanchipuram', 'velachery', 'adyar', 'anna nagar', 'guindy', 'chromepet', 'sholinganallur', 'omr', 'avadi', 'perungalathur', 'kelambakkam', 'siruseri', 'ambattur', 'sriperumbudur', 'srm', 'vit chennai'] },
  { city: 'Puducherry', basePrice: 96.26, lat: 11.9416, lng: 79.8083, radiusKm: 28, aliases: ['puducherry', 'pondicherry', 'pondy', 'auroville'] },
  { city: 'Vellore', basePrice: 101.55, lat: 12.9165, lng: 79.1325, radiusKm: 32, aliases: ['vellore', 'katpadi', 'vit vellore'] },
  { city: 'Coimbatore', basePrice: 101.64, lat: 11.0168, lng: 76.9558, radiusKm: 38, aliases: ['coimbatore', 'peelamedu', 'gandhipuram', 'saravanampatti', 'pollachi'] },
  { city: 'Madurai', basePrice: 102.18, lat: 9.9252, lng: 78.1198, radiusKm: 32, aliases: ['madurai', 'thirumangalam'] },
  { city: 'Tiruchirappalli', basePrice: 101.42, lat: 10.7905, lng: 78.7047, radiusKm: 32, aliases: ['trichy', 'tiruchirappalli', 'thuvakudi', 'srirangam'] },
  { city: 'Salem', basePrice: 101.68, lat: 11.6643, lng: 78.1460, radiusKm: 30, aliases: ['salem', 'mettur'] },
  { city: 'Erode', basePrice: 101.52, lat: 11.3410, lng: 77.7172, radiusKm: 28, aliases: ['erode', 'perundurai'] },
  { city: 'Tiruppur', basePrice: 101.48, lat: 11.1085, lng: 77.3411, radiusKm: 28, aliases: ['tiruppur', 'tirupur'] },
  { city: 'Thanjavur', basePrice: 101.70, lat: 10.7870, lng: 79.1378, radiusKm: 28, aliases: ['thanjavur', 'kumbakonam'] },
  { city: 'Tirunelveli', basePrice: 102.05, lat: 8.7139, lng: 77.7567, radiusKm: 28, aliases: ['tirunelveli', 'palayamkottai'] },
  { city: 'Hosur', basePrice: 102.35, lat: 12.7409, lng: 77.8253, radiusKm: 22, aliases: ['hosur', 'krishnagiri'] },
  { city: 'Bengaluru', basePrice: 102.92, lat: 12.9716, lng: 77.5946, radiusKm: 48, aliases: ['bengaluru', 'bangalore', 'electronic city', 'whitefield', 'koramangala', 'indiranagar', 'marathahalli', 'yelahanka', 'hebbal', 'hsr layout', 'btm', 'jayanagar'] },
  { city: 'Mysuru', basePrice: 102.56, lat: 12.2958, lng: 76.6394, radiusKm: 30, aliases: ['mysuru', 'mysore'] },
  { city: 'Mangaluru', basePrice: 102.14, lat: 12.9141, lng: 74.8560, radiusKm: 38, aliases: ['mangaluru', 'mangalore', 'manipal', 'udupi', 'surathkal'] },
  { city: 'Hubballi', basePrice: 103.10, lat: 15.3647, lng: 75.1240, radiusKm: 32, aliases: ['hubballi', 'hubli', 'dharwad', 'belagavi', 'belgaum'] },
  { city: 'Mumbai', basePrice: 103.50, lat: 19.0760, lng: 72.8777, radiusKm: 52, aliases: ['mumbai', 'andheri', 'bandra', 'powai', 'dadar', 'navi mumbai', 'thane', 'vashi', 'borivali', 'kurla'] },
  { city: 'Pune', basePrice: 104.04, lat: 18.5204, lng: 73.8567, radiusKm: 42, aliases: ['pune', 'hinjewadi', 'kothrud', 'wakad', 'pimpri', 'chinchwad', 'lohegaon', 'baner'] },
  { city: 'Nagpur', basePrice: 103.96, lat: 21.1458, lng: 79.0882, radiusKm: 34, aliases: ['nagpur'] },
  { city: 'Nashik', basePrice: 104.12, lat: 19.9975, lng: 73.7898, radiusKm: 32, aliases: ['nashik'] },
  { city: 'Hyderabad', basePrice: 107.46, lat: 17.3850, lng: 78.4867, radiusKm: 48, aliases: ['hyderabad', 'secunderabad', 'gachibowli', 'madhapur', 'hitec', 'kukatpally', 'jubilee hills', 'banjara hills'] },
  { city: 'Warangal', basePrice: 107.25, lat: 17.9689, lng: 79.5941, radiusKm: 30, aliases: ['warangal', 'hanamkonda', 'kazipet'] },
  { city: 'Visakhapatnam', basePrice: 108.35, lat: 17.6868, lng: 83.2185, radiusKm: 36, aliases: ['visakhapatnam', 'vizag'] },
  { city: 'Vijayawada', basePrice: 109.10, lat: 16.5062, lng: 80.6480, radiusKm: 34, aliases: ['vijayawada', 'guntur', 'amaravati'] },
  { city: 'Tirupati', basePrice: 109.40, lat: 13.6288, lng: 79.4192, radiusKm: 28, aliases: ['tirupati', 'tirumala'] },
  { city: 'New Delhi', basePrice: 94.77, lat: 28.6139, lng: 77.2090, radiusKm: 28, aliases: ['new delhi', 'delhi', 'dwarka', 'rohini', 'saket', 'hauz khas', 'connaught'] },
  { city: 'Noida', basePrice: 94.87, lat: 28.5355, lng: 77.3910, radiusKm: 26, aliases: ['noida', 'greater noida', 'ghaziabad'] },
  { city: 'Gurugram', basePrice: 95.25, lat: 28.4595, lng: 77.0266, radiusKm: 26, aliases: ['gurugram', 'gurgaon', 'faridabad', 'manesar'] },
  { city: 'Lucknow', basePrice: 94.69, lat: 26.8467, lng: 80.9462, radiusKm: 34, aliases: ['lucknow', 'gomti nagar'] },
  { city: 'Kanpur', basePrice: 94.75, lat: 26.4499, lng: 80.3319, radiusKm: 32, aliases: ['kanpur'] },
  { city: 'Varanasi', basePrice: 95.10, lat: 25.3176, lng: 82.9739, radiusKm: 30, aliases: ['varanasi', 'banaras'] },
  { city: 'Agra', basePrice: 94.56, lat: 27.1767, lng: 78.0081, radiusKm: 28, aliases: ['agra'] },
  { city: 'Chandigarh', basePrice: 94.30, lat: 30.7333, lng: 76.7794, radiusKm: 28, aliases: ['chandigarh', 'mohali', 'panchkula'] },
  { city: 'Ludhiana', basePrice: 97.62, lat: 30.9010, lng: 75.8573, radiusKm: 30, aliases: ['ludhiana', 'jalandhar', 'patiala'] },
  { city: 'Amritsar', basePrice: 97.80, lat: 31.6340, lng: 74.8723, radiusKm: 30, aliases: ['amritsar'] },
  { city: 'Kolkata', basePrice: 105.01, lat: 22.5726, lng: 88.3639, radiusKm: 42, aliases: ['kolkata', 'howrah', 'salt lake', 'new town', 'dumdum'] },
  { city: 'Kharagpur', basePrice: 105.20, lat: 22.3460, lng: 87.2320, radiusKm: 28, aliases: ['kharagpur', 'iit kgp'] },
  { city: 'Ahmedabad', basePrice: 94.65, lat: 23.0225, lng: 72.5714, radiusKm: 38, aliases: ['ahmedabad', 'gandhinagar'] },
  { city: 'Surat', basePrice: 94.55, lat: 21.1702, lng: 72.8311, radiusKm: 34, aliases: ['surat'] },
  { city: 'Vadodara', basePrice: 94.48, lat: 22.3072, lng: 73.1812, radiusKm: 30, aliases: ['vadodara', 'baroda'] },
  { city: 'Rajkot', basePrice: 94.42, lat: 22.3039, lng: 70.8022, radiusKm: 30, aliases: ['rajkot'] },
  { city: 'Jaipur', basePrice: 104.72, lat: 26.9124, lng: 75.7873, radiusKm: 36, aliases: ['jaipur'] },
  { city: 'Jodhpur', basePrice: 104.88, lat: 26.2389, lng: 73.0243, radiusKm: 30, aliases: ['jodhpur'] },
  { city: 'Udaipur', basePrice: 105.30, lat: 24.5854, lng: 73.7125, radiusKm: 28, aliases: ['udaipur', 'pilani'] },
  { city: 'Kota', basePrice: 104.58, lat: 25.2138, lng: 75.8648, radiusKm: 28, aliases: ['kota'] },
  { city: 'Kochi', basePrice: 107.48, lat: 9.9312, lng: 76.2673, radiusKm: 38, aliases: ['kochi', 'ernakulam', 'aluva', 'kakkanad', 'edappally'] },
  { city: 'Thiruvananthapuram', basePrice: 107.56, lat: 8.5241, lng: 76.9366, radiusKm: 34, aliases: ['thiruvananthapuram', 'trivandrum', 'technopark'] },
  { city: 'Kozhikode', basePrice: 106.45, lat: 11.2588, lng: 75.7804, radiusKm: 32, aliases: ['kozhikode', 'calicut', 'nit calicut'] },
  { city: 'Thrissur', basePrice: 106.82, lat: 10.5276, lng: 76.2144, radiusKm: 28, aliases: ['thrissur'] },
  { city: 'Bhopal', basePrice: 106.52, lat: 23.2599, lng: 77.4126, radiusKm: 34, aliases: ['bhopal'] },
  { city: 'Indore', basePrice: 106.48, lat: 22.7196, lng: 75.8577, radiusKm: 34, aliases: ['indore'] },
  { city: 'Bhubaneswar', basePrice: 101.11, lat: 20.2961, lng: 85.8245, radiusKm: 34, aliases: ['bhubaneswar', 'cuttack', 'rourkela'] },
  { city: 'Patna', basePrice: 105.53, lat: 25.5941, lng: 85.1376, radiusKm: 34, aliases: ['patna'] },
  { city: 'Ranchi', basePrice: 97.81, lat: 23.3441, lng: 85.3096, radiusKm: 32, aliases: ['ranchi', 'jamshedpur'] },
  { city: 'Raipur', basePrice: 100.44, lat: 21.2514, lng: 81.6296, radiusKm: 32, aliases: ['raipur', 'bhilai'] },
  { city: 'Guwahati', basePrice: 98.19, lat: 26.1445, lng: 91.7362, radiusKm: 34, aliases: ['guwahati'] },
  { city: 'Dehradun', basePrice: 93.45, lat: 30.3165, lng: 78.0322, radiusKm: 34, aliases: ['dehradun', 'roorkee'] },
  { city: 'Goa', basePrice: 96.56, lat: 15.4909, lng: 73.8278, radiusKm: 38, aliases: ['goa', 'panaji', 'margao', 'vasco'] },
];

const STATE_FUEL_PRICES: Array<{ keys: string[]; defaultCity: string; price: number }> = [
  { keys: ['tamil nadu', 'tn'], defaultCity: 'Tamil Nadu', price: 101.40 },
  { keys: ['puducherry', 'pondicherry'], defaultCity: 'Puducherry', price: 96.26 },
  { keys: ['karnataka'], defaultCity: 'Karnataka', price: 102.92 },
  { keys: ['maharashtra'], defaultCity: 'Maharashtra', price: 103.85 },
  { keys: ['telangana'], defaultCity: 'Telangana', price: 107.46 },
  { keys: ['andhra pradesh'], defaultCity: 'Andhra Pradesh', price: 108.90 },
  { keys: ['kerala'], defaultCity: 'Kerala', price: 107.20 },
  { keys: ['delhi'], defaultCity: 'New Delhi', price: 94.77 },
  { keys: ['uttar pradesh'], defaultCity: 'Uttar Pradesh', price: 94.82 },
  { keys: ['haryana'], defaultCity: 'Haryana', price: 95.25 },
  { keys: ['punjab'], defaultCity: 'Punjab', price: 97.45 },
  { keys: ['chandigarh'], defaultCity: 'Chandigarh', price: 94.30 },
  { keys: ['west bengal'], defaultCity: 'West Bengal', price: 105.01 },
  { keys: ['gujarat'], defaultCity: 'Gujarat', price: 94.65 },
  { keys: ['rajasthan'], defaultCity: 'Rajasthan', price: 104.72 },
  { keys: ['madhya pradesh'], defaultCity: 'Madhya Pradesh', price: 106.50 },
  { keys: ['odisha', 'orissa'], defaultCity: 'Odisha', price: 101.11 },
  { keys: ['bihar'], defaultCity: 'Bihar', price: 105.53 },
  { keys: ['jharkhand'], defaultCity: 'Jharkhand', price: 97.81 },
  { keys: ['chhattisgarh'], defaultCity: 'Chhattisgarh', price: 100.44 },
  { keys: ['assam'], defaultCity: 'Assam', price: 98.19 },
  { keys: ['uttarakhand'], defaultCity: 'Uttarakhand', price: 93.45 },
  { keys: ['goa'], defaultCity: 'Goa', price: 96.56 },
];

function rawHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function matchStatePrice(text: string): { defaultCity: string; price: number } | undefined {
  const lower = text.toLowerCase();
  for (const s of STATE_FUEL_PRICES) {
    if (s.keys.some(k => k.length > 2 ? lower.includes(k) : new RegExp(`\\b${k}\\b`, 'i').test(lower))) {
      return s;
    }
  }
  return undefined;
}

function matchPinPrefix(text: string): { city: string; price: number } | undefined {
  const pinMatch = text.match(/\b([1-8]\d{5})\b/);
  if (!pinMatch) return undefined;
  const pin = pinMatch[1];
  const p2 = pin.slice(0, 2);
  if (pin.startsWith('605')) return { city: 'Puducherry', price: 96.26 };
  if (pin.startsWith('600') || pin.startsWith('601') || pin.startsWith('602') || pin.startsWith('603')) {
    return { city: 'Chennai', price: 100.80 };
  }
  if (pin.startsWith('641')) return { city: 'Coimbatore', price: 101.64 };
  if (pin.startsWith('625')) return { city: 'Madurai', price: 102.18 };
  if (pin.startsWith('620')) return { city: 'Tiruchirappalli', price: 101.42 };
  if (pin.startsWith('632')) return { city: 'Vellore', price: 101.55 };
  if (pin.startsWith('560')) return { city: 'Bengaluru', price: 102.92 };
  if (pin.startsWith('400')) return { city: 'Mumbai', price: 103.50 };
  if (pin.startsWith('411')) return { city: 'Pune', price: 104.04 };
  if (pin.startsWith('500')) return { city: 'Hyderabad', price: 107.46 };
  if (pin.startsWith('110')) return { city: 'New Delhi', price: 94.77 };
  if (pin.startsWith('700')) return { city: 'Kolkata', price: 105.01 };
  if (pin.startsWith('380')) return { city: 'Ahmedabad', price: 94.65 };
  if (pin.startsWith('302')) return { city: 'Jaipur', price: 104.72 };
  if (pin.startsWith('682')) return { city: 'Kochi', price: 107.48 };
  if (p2 >= '60' && p2 <= '64') return { city: 'Tamil Nadu', price: 101.40 };
  if (p2 >= '56' && p2 <= '59') return { city: 'Karnataka', price: 102.92 };
  if (p2 >= '40' && p2 <= '44') return { city: 'Maharashtra', price: 103.85 };
  if (p2 === '50') return { city: 'Telangana', price: 107.46 };
  if (p2 >= '51' && p2 <= '53') return { city: 'Andhra Pradesh', price: 108.90 };
  if (p2 >= '67' && p2 <= '69') return { city: 'Kerala', price: 107.20 };
  if (p2 >= '70' && p2 <= '74') return { city: 'West Bengal', price: 105.01 };
  if (p2 >= '36' && p2 <= '39') return { city: 'Gujarat', price: 94.65 };
  if (p2 >= '30' && p2 <= '34') return { city: 'Rajasthan', price: 104.72 };
  if (p2 >= '20' && p2 <= '28') return { city: 'Uttar Pradesh', price: 94.82 };
  if (p2 === '12' || p2 === '13') return { city: 'Haryana', price: 95.25 };
  return undefined;
}

export function resolveIndianCityFuelInstant(params: {
  fromText?: string;
  toText?: string;
  coords?: { lat: number; lng: number };
  reverseCity?: string;
  reverseState?: string;
}): CityFuelInfo {
  hydrateDailyFuelCache();
  const applyLive = (base: CityFuelInfo): CityFuelInfo => {
    const cityKey = `${base.city.toLowerCase()}|`;
    const direct = remoteFuelCache.get(cityKey);
    if (direct) return direct;
    const revStateKey = params.reverseState ? `state:${params.reverseState.trim().toLowerCase()}` : '';
    const byState = revStateKey ? remoteFuelCache.get(revStateKey) : undefined;
    if (byState && base.city === 'India Avg') return { city: params.reverseCity?.trim() || byState.city, pricePerLitre: byState.pricePerLitre };
    for (const [k, v] of remoteFuelCache.entries()) {
      if (k.startsWith(`${base.city.toLowerCase()}|`)) return v;
    }
    return base;
  };
  const combinedFromFirst = `${params.fromText || ''} ${params.toText || ''}`.trim();

  // 1. Coordinate match within known Indian city metro radius
  if (params.coords && Number.isFinite(params.coords.lat) && Number.isFinite(params.coords.lng)) {
    let best: { entry: CityFuelEntry; dist: number } | null = null;
    for (const entry of INDIAN_CITY_PETROL_PRICES) {
      const dist = rawHaversineKm(params.coords.lat, params.coords.lng, entry.lat, entry.lng);
      if (dist <= entry.radiusKm && (!best || dist < best.dist)) {
        best = { entry, dist };
      }
    }
    if (best) {
      return applyLive({ city: best.entry.city, pricePerLitre: best.entry.basePrice });
    }
  }

  // 2. Match explicit reverse-geocoded city or state
  const revCityLower = (params.reverseCity || '').trim().toLowerCase();
  if (revCityLower) {
    for (const entry of INDIAN_CITY_PETROL_PRICES) {
      if (entry.aliases.some(a => revCityLower.includes(a)) || revCityLower.includes(entry.city.toLowerCase())) {
        return applyLive({ city: entry.city, pricePerLitre: entry.basePrice });
      }
    }
    const stateHit = matchStatePrice(params.reverseState || '');
    return applyLive({
      city: params.reverseCity!.trim(),
      pricePerLitre: stateHit ? stateHit.price : 101.50,
    });
  }

  // 3. Prioritize matching fromLocation text first, then combined text
  for (const textCandidate of [params.fromText || '', params.toText || '', combinedFromFirst]) {
    const lower = textCandidate.toLowerCase();
    if (!lower) continue;
    for (const entry of INDIAN_CITY_PETROL_PRICES) {
      if (entry.aliases.some(alias => lower.includes(alias))) {
        return applyLive({ city: entry.city, pricePerLitre: entry.basePrice });
      }
    }
  }

  // 4. PIN code or state name fallback
  const pinMatch = matchPinPrefix(combinedFromFirst);
  if (pinMatch) {
    return applyLive({ city: pinMatch.city, pricePerLitre: pinMatch.price });
  }

  const stateHit = matchStatePrice(`${params.reverseState || ''} ${combinedFromFirst}`);
  if (stateHit) {
    return applyLive({ city: stateHit.defaultCity, pricePerLitre: stateHit.price });
  }

  return { city: 'India Avg', pricePerLitre: 101.50 };
}

let liveWarmStarted = false;
export function warmLiveFuelPrices(): void {
  hydrateDailyFuelCache();
  if (liveWarmStarted) return;
  liveWarmStarted = true;
  if (remoteFuelCache.size > 0) return; // Already synced for today (IST)
  void axios
    .get(`${API_URL}/pooling/fuel-prices/live`, { timeout: 3000 })
    .then((res) => {
      if (!res.data?.success || res.data.source !== 'live') return;
      const cityPrices = (res.data.cityPrices || {}) as Record<string, number>;
      const statePrices = (res.data.statePrices || {}) as Record<string, number>;
      let wrote = false;
      for (const [city, price] of Object.entries(cityPrices)) {
        if (Number.isFinite(price) && price >= 70 && price <= 160) {
          remoteFuelCache.set(`${city.toLowerCase()}|`, { city, pricePerLitre: Number(price) });
          wrote = true;
        }
      }
      for (const [st, price] of Object.entries(statePrices)) {
        if (Number.isFinite(price) && price >= 70 && price <= 160) {
          remoteFuelCache.set(`state:${st.toLowerCase()}`, { city: st, pricePerLitre: Number(price) });
          remoteFuelCache.set(`${st.toLowerCase()}|`, { city: st, pricePerLitre: Number(price) });
          wrote = true;
        }
      }
      if (wrote) persistDailyFuelCache();
    })
    .catch(() => {
      liveWarmStarted = false;
    });
}

const FUEL_CACHE_STORAGE_KEY = 'ab_live_fuel_cache_v1';

function getTodayIstDateKey(): string {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

interface DailyFuelCache {
  date: string;
  entries: Record<string, CityFuelInfo>;
}

const remoteFuelCache = new Map<string, CityFuelInfo>();
let hydratedCacheDate = '';

function hydrateDailyFuelCache() {
  const today = getTodayIstDateKey();
  if (hydratedCacheDate === today) return;
  hydratedCacheDate = today;
  remoteFuelCache.clear();
  try {
    const raw = localStorage.getItem(FUEL_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as DailyFuelCache;
    if (parsed?.date === today && parsed.entries && typeof parsed.entries === 'object') {
      for (const [k, v] of Object.entries(parsed.entries)) {
        if (v && Number.isFinite(v.pricePerLitre) && v.pricePerLitre >= 70 && v.pricePerLitre <= 160) {
          remoteFuelCache.set(k, v);
        }
      }
    }
  } catch {}
}

function persistDailyFuelCache() {
  try {
    const payload: DailyFuelCache = {
      date: getTodayIstDateKey(),
      entries: Object.fromEntries(remoteFuelCache.entries()),
    };
    localStorage.setItem(FUEL_CACHE_STORAGE_KEY, JSON.stringify(payload));
  } catch {}
}

export async function resolveAccurateCityFuelInfo(params: {
  fromText?: string;
  toText?: string;
  coords?: { lat: number; lng: number };
  signal?: AbortSignal;
}): Promise<CityFuelInfo> {
  hydrateDailyFuelCache();
  let reverseCity = '';
  let reverseState = '';

  const instant = resolveIndianCityFuelInstant({
    fromText: params.fromText,
    toText: params.toText,
    coords: params.coords,
  });

  // If coords exist and instant didn't match a known metro centroid, reverse geocode for real city/state
  if (params.coords && instant.city === 'India Avg') {
    try {
      const details = await reverseGeocodeDetails(params.coords.lat, params.coords.lng);
      if (params.signal?.aborted) return instant;
      reverseCity = details.city || '';
      reverseState = details.state || '';
    } catch {}
  }

  const localResolved = resolveIndianCityFuelInstant({
    fromText: params.fromText,
    toText: params.toText,
    coords: params.coords,
    reverseCity,
    reverseState,
  });

  const cacheKey = `${localResolved.city.toLowerCase()}|${reverseState.toLowerCase()}`;
  const cached = remoteFuelCache.get(cacheKey);
  if (cached) return cached;

  try {
    const res = await axios.get(`${API_URL}/pooling/fuel-price`, {
      params: {
        city: localResolved.city !== 'India Avg' ? localResolved.city : reverseCity,
        state: reverseState,
        location: params.fromText || params.toText || '',
        lat: params.coords?.lat,
        lng: params.coords?.lng,
      },
      signal: params.signal,
      timeout: 2500,
    });
    if (res.data?.success && Number.isFinite(Number(res.data.pricePerLitre))) {
      const result: CityFuelInfo = {
        city: String(res.data.city || localResolved.city).trim() || localResolved.city,
        pricePerLitre: Number(res.data.pricePerLitre),
      };
      // Only cache for the full IST day when it came from live daily sync so fallback values re-check smoothly
      if (res.data.source === 'live') {
        remoteFuelCache.set(cacheKey, result);
        persistDailyFuelCache();
      }
      return result;
    }
  } catch {
    // Graceful instant fallback already calculated cleanly
  }

  return localResolved;
}

export function calculateRoadAdjustedHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const straightKm = rawHaversineKm(lat1, lng1, lat2, lng2);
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

/** One person's share of the trip's fuel: the host and every seat on offer pay the same. Mirrors the server. */
export function calculateFuelShareInr(
  distanceKm: number,
  mileageKmpl: number,
  fuelPricePerLitre: number,
  totalSeats: number
): number {
  const safeDistance = Math.max(0.5, distanceKm);
  const safeMileage = Math.max(4, Math.min(120, mileageKmpl));
  const litresUsed = safeDistance / safeMileage;
  const seats = Math.max(1, Math.min(6, Math.round(totalSeats) || 1));
  const share = Math.round((litresUsed * fuelPricePerLitre) / (seats + 1));
  return Math.min(1000, Math.max(1, share));
}
