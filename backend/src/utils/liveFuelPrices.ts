// Daily live Indian retail petrol price sync (stale-while-revalidate, 0ms request latency).
// Fetches once on server boot and whenever the IST calendar day rolls over; HTTP requests
// always read instantaneously from memory and never block on upstream network calls.

const GOODRETURNS_URL = 'https://www.goodreturns.in/petrol-price.html';
const REFRESH_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours
const FETCH_TIMEOUT_MS = 7000;

export interface LiveFuelSnapshot {
  cityPrices: Record<string, number>;
  statePrices: Record<string, number>;
  updatedDate: string | null; // YYYY-MM-DD (IST)
  fetchedAt: string | null;
  source: 'live' | 'fallback';
}

const CITY_NAME_ALIASES: Record<string, string> = {
  bangalore: 'bengaluru',
  'new delhi': 'delhi',
  gurgaon: 'gurugram',
  trivandrum: 'thiruvananthapuram',
  calcutta: 'kolkata',
  bombay: 'mumbai',
  madras: 'chennai',
};

const STATE_NAME_ALIASES: Record<string, string> = {
  chhatisgarh: 'chhattisgarh',
  pondicherry: 'puducherry',
  orissa: 'odisha',
  'jammu & kashmir': 'jammu and kashmir',
  'andaman & nicobar': 'andaman and nicobar',
  'nct of delhi': 'delhi',
};

const KNOWN_STATE_NAMES = new Set([
  'andaman and nicobar',
  'andhra pradesh',
  'arunachal pradesh',
  'assam',
  'bihar',
  'chandigarh',
  'chhattisgarh',
  'dadra and nagar haveli and daman and diu',
  'delhi',
  'goa',
  'gujarat',
  'haryana',
  'himachal pradesh',
  'jammu and kashmir',
  'jharkhand',
  'karnataka',
  'kerala',
  'ladakh',
  'lakshadweep',
  'madhya pradesh',
  'maharashtra',
  'manipur',
  'meghalaya',
  'mizoram',
  'nagaland',
  'odisha',
  'puducherry',
  'punjab',
  'rajasthan',
  'sikkim',
  'tamil nadu',
  'telangana',
  'tripura',
  'uttar pradesh',
  'uttarakhand',
  'west bengal',
]);

let cityPrices = new Map<string, number>();
let statePrices = new Map<string, number>();
let updatedDate: string | null = null;
let fetchedAt: string | null = null;
let inFlight: Promise<boolean> | null = null;
let lastAttemptMs = 0;
let intervalHandle: ReturnType<typeof setInterval> | null = null;

export function getIstDateKey(now = new Date()): string {
  // IST is UTC+05:30
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function normalizeKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function isValidRetailPetrolPrice(val: number): boolean {
  return Number.isFinite(val) && val >= 70 && val <= 160;
}

export async function refreshLiveFuelPrices(force = false): Promise<boolean> {
  const todayIst = getIstDateKey();
  if (!force && updatedDate === todayIst && statePrices.size >= 15) {
    return true;
  }
  if (!force && Date.now() - lastAttemptMs < 10 * 60 * 1000) {
    return updatedDate !== null;
  }
  if (inFlight) return inFlight;

  lastAttemptMs = Date.now();
  inFlight = (async () => {
    try {
      const res = await fetch(GOODRETURNS_URL, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) return false;
      const html = await res.text();
      const re =
        /<td[^>]*>\s*<a[^>]+href="\/petrol-price-in-[^"]+\.html"[^>]*>([^<]+)<\/a>\s*<\/td>\s*<td[^>]*>[^<]*(?:&#x20b9;|&#8377;|₹|Rs\.?)\s*(\d{2,3}(?:\.\d{1,2})?)/gi;

      const nextCities = new Map<string, number>();
      const nextStates = new Map<string, number>();

      for (const match of html.matchAll(re)) {
        const rawLabel = normalizeKey(match[1] || '');
        const price = Math.round(Number(match[2]) * 100) / 100;
        if (!rawLabel || !isValidRetailPetrolPrice(price)) continue;

        const canonicalState = STATE_NAME_ALIASES[rawLabel] || rawLabel;
        if (KNOWN_STATE_NAMES.has(canonicalState)) {
          nextStates.set(canonicalState, price);
        }

        const canonicalCity = CITY_NAME_ALIASES[rawLabel] || rawLabel;
        nextCities.set(rawLabel, price);
        nextCities.set(canonicalCity, price);
      }

      if (nextStates.size >= 15 || nextCities.size >= 15) {
        cityPrices = nextCities;
        statePrices = nextStates;
        updatedDate = getIstDateKey();
        fetchedAt = new Date().toISOString();
        console.log(
          `[Fuel Sync] Updated ${nextCities.size} city / ${nextStates.size} state live petrol prices (${updatedDate}).`
        );
        return true;
      }
      return false;
    } catch (err: any) {
      console.warn('[Fuel Sync] Daily live petrol fetch notice:', err?.message || err);
      return false;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

export function ensureLiveFuelPricesFresh(): void {
  const todayIst = getIstDateKey();
  if (updatedDate !== todayIst || statePrices.size < 15) {
    void refreshLiveFuelPrices(false);
  }
}

export function startLiveFuelPriceSync(): void {
  if (intervalHandle) return;
  void refreshLiveFuelPrices(true);
  intervalHandle = setInterval(() => {
    void refreshLiveFuelPrices(false);
  }, REFRESH_CHECK_INTERVAL_MS);
  if (typeof intervalHandle.unref === 'function') {
    intervalHandle.unref();
  }
}

export function getLiveCityFuelPrice(cityName: string): number | undefined {
  const key = normalizeKey(cityName);
  return cityPrices.get(key) ?? cityPrices.get(CITY_NAME_ALIASES[key] || '');
}

export function getLiveStateFuelPrice(stateName: string): number | undefined {
  const key = normalizeKey(stateName);
  return statePrices.get(key) ?? statePrices.get(STATE_NAME_ALIASES[key] || '');
}

export function getLiveFuelSnapshot(): LiveFuelSnapshot {
  return {
    cityPrices: Object.fromEntries(cityPrices.entries()),
    statePrices: Object.fromEntries(statePrices.entries()),
    updatedDate,
    fetchedAt,
    source: updatedDate ? 'live' : 'fallback',
  };
}
