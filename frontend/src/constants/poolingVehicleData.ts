import { INDIAN_BIKE_MODELS, INDIAN_CAR_MODELS } from './carData';

export type PoolingVehicleKind = 'car' | 'bike' | 'scooty';

const EXCLUDED_LUXURY_CAR_BRANDS = new Set([
  'BMW',
  'Mercedes-Benz',
  'Audi',
  'Rolls-Royce',
  'Aston Martin',
  'Tesla',
  'Porsche',
  'Lamborghini',
  'Ferrari',
  'Bentley',
  'Maserati',
  'Bugatti',
  'Maybach',
  'Jaguar',
  'Land Rover',
  'Lexus',
  'Volvo',
  'Mini',
  'McLaren',
]);

const EXCLUDED_LUXURY_CAR_MODELS = new Set([
  'Vellfire',
  'Land Cruiser 300',
  'Carnival',
  'EV9',
  'EV6',
  'Ioniq 5',
]);

const EXCLUDED_EXOTIC_BIKE_MODELS = new Set([
  'Hayabusa',
  'Katana',
  'Africa Twin',
  'V-Strom 800DE',
  'XL750 Transalp',
  'CBR 650R',
]);

const SCOOTER_ONLY_BRANDS = new Set([
  'Vespa',
  'Ather',
  'Ola Electric',
  'Hero Electric',
  'Okinawa',
  'Ampere',
  'River',
  'Simple Energy',
  'Bounce',
  'BGauss',
  'Kinetic Green',
  'Pure EV',
  'Komaki',
  'Lectrix',
]);

const SCOOTER_KEYWORDS = [
  'activa',
  'dio',
  'grazia',
  'aviator',
  'navi',
  'cliq',
  'jupiter',
  'ntorq',
  'scooty',
  'wego',
  'iqube',
  'tvs x',
  'xl100',
  'access',
  'burgman',
  'avenis',
  'swish',
  'lets',
  'destini',
  'pleasure',
  'maestro',
  'duet',
  'vida',
  'aerox',
  'rayzr',
  'ray zr',
  'ray 113',
  'ray z',
  'fascino',
  'cygnus',
  'chetak',
  'kristal',
  'sr 125',
  'sr 160',
  'sxr',
  'gusto',
  'rodeo',
  'duro',
];

function isScooterModel(brand: string, model: string): boolean {
  if (SCOOTER_ONLY_BRANDS.has(brand)) return true;
  const lower = model.toLowerCase();
  return SCOOTER_KEYWORDS.some((kw) => lower.includes(kw));
}

function buildPoolingCarModels(): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const [brand, models] of Object.entries(INDIAN_CAR_MODELS)) {
    if (EXCLUDED_LUXURY_CAR_BRANDS.has(brand)) continue;
    const filtered = models.filter((m) => !EXCLUDED_LUXURY_CAR_MODELS.has(m));
    if (filtered.length > 0) result[brand] = filtered;
  }
  if (!result['Citroen']) {
    result['Citroen'] = ['C3', 'C3 Aircross', 'eC3', 'Basalt'];
  }
  return result;
}

function buildTwoWheelerModels(): {
  bikes: Record<string, string[]>;
  scooties: Record<string, string[]>;
} {
  const bikes: Record<string, string[]> = {};
  const scooties: Record<string, string[]> = {};

  for (const [brand, models] of Object.entries(INDIAN_BIKE_MODELS)) {
    if (brand === 'BMW') continue;
    const bikeList: string[] = [];
    const scootyList: string[] = [];

    for (const model of models) {
      if (EXCLUDED_EXOTIC_BIKE_MODELS.has(model)) continue;
      if (isScooterModel(brand, model)) scootyList.push(model);
      else bikeList.push(model);
    }

    if (bikeList.length > 0) bikes[brand] = bikeList;
    if (scootyList.length > 0) scooties[brand] = scootyList;
  }

  return { bikes, scooties };
}

export const POOLING_CAR_MODELS = buildPoolingCarModels();
const TWO_WHEELER_MODELS = buildTwoWheelerModels();
export const POOLING_BIKE_MODELS = TWO_WHEELER_MODELS.bikes;
export const POOLING_SCOOTY_MODELS = TWO_WHEELER_MODELS.scooties;

export function getPoolingVehicleCatalog(type: PoolingVehicleKind): Record<string, string[]> {
  if (type === 'scooty') return POOLING_SCOOTY_MODELS;
  if (type === 'bike') return POOLING_BIKE_MODELS;
  return POOLING_CAR_MODELS;
}

export function getPoolingManufacturers(type: PoolingVehicleKind): string[] {
  return Object.keys(getPoolingVehicleCatalog(type));
}

export function getPoolingModels(type: PoolingVehicleKind, manufacturer: string): string[] {
  if (!manufacturer) return [];
  return getPoolingVehicleCatalog(type)[manufacturer] || [];
}
