import axios from 'axios';
import type { Dealer } from './exploreService';
import { DEMO_VEHICLE_IDS, type DealerProfile, type VehicleListing } from './dealerService';
import {
  DEALERSHIP_COVER_WIDTH, EAGER_LISTING_PHOTOS, LISTING_PHOTO_WIDTH, preloadImage, resizePhoto,
} from '../utils/imagePreload';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

type PreviewScope = {
  token: string;
  branchId: string | null;
};

type DealerCustomerViewLoad = PreviewScope & {
  request?: Promise<Dealer | null | undefined>;
  dealer?: Dealer;
};

let dealerCustomerView: DealerCustomerViewLoad | undefined;
let dashboardPreview: (PreviewScope & { dealer: Dealer }) | undefined;

function readScope() {
  const token = localStorage.getItem('token');
  return token ? { token, branchId: localStorage.getItem('ab_active_branch_id') } : undefined;
}

function matchesScope(entry: PreviewScope | undefined, scope: PreviewScope) {
  return entry?.token === scope.token && entry.branchId === scope.branchId;
}

function warmPhotos(dealer: Dealer) {
  if (dealer.image) preloadImage(resizePhoto(dealer.image, DEALERSHIP_COVER_WIDTH), 'auto');
  for (const car of dealer.cars.slice(0, EAGER_LISTING_PHOTOS)) {
    const photo = car.photos?.[0];
    if (photo) preloadImage(resizePhoto(photo, LISTING_PHOTO_WIDTH), 'auto');
  }
}

type PreviewProfile = DealerProfile & { vehicles?: VehicleListing[] };

function buildPreview(scope: PreviewScope, profile: PreviewProfile, vehicles?: VehicleListing[]): Dealer | undefined {
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const legacyOwner = (!profile.userId || profile.userId === 'current-user')
    && user?.email && profile.email?.trim().toLowerCase() === String(user.email).trim().toLowerCase();
  if (!profile.id || profile.applicationStatus !== 'APPROVED' || user?.applicationStatus === 'PENDING_REVIEW'
    || (scope.branchId && scope.branchId !== profile.id)
    || (!(user?.id && profile.userId === user.id) && !legacyOwner)) return;

  const location = [profile.locality, profile.city].filter(Boolean).join(', ') || profile.fullAddress || '';
  const address = profile.fullAddress || location || profile.street;
  const coordinates = { lat: profile.latitude, lng: profile.longitude };
  const name = profile.businessName || 'After Brakes Partner';
  const cars = (vehicles ?? profile.vehicles ?? [])
    .filter(vehicle => vehicle?.dealerId === profile.id && !DEMO_VEHICLE_IDS.has(vehicle.id)
      && (!vehicle.listingStatus || vehicle.listingStatus === 'APPROVED')
      && String(vehicle.availabilityStatus || '').toUpperCase() !== 'UNLISTED')
    .map(vehicle => ({
      id: vehicle.id,
      dealerId: profile.id,
      dealerName: name,
      dealerAddress: address,
      dealerCoordinates: coordinates,
      manufacturer: vehicle.manufacturer,
      model: vehicle.model,
      variant: vehicle.variant,
      vehicleType: vehicle.vehicleType || 'car',
      cc: vehicle.cc,
      year: vehicle.year,
      fuelType: vehicle.fuelType,
      transmission: vehicle.transmission,
      seats: vehicle.seats,
      airConditioning: vehicle.airConditioning,
      hasAc: vehicle.hasAc,
      pricePerDay: Number(vehicle.pricePerDay) || 0,
      discountedPrice: Number(vehicle.discountedPrice) || undefined,
      depositAmount: Number(vehicle.depositAmount) || undefined,
      unavailableDates: vehicle.unavailableDates,
      availabilityStatus: vehicle.availabilityStatus,
      bikeDeliveryEnabled: vehicle.bikeDeliveryEnabled,
      deliveryOption: vehicle.deliveryOption || 'delivery_and_pickup',
      photos: vehicle.photos ?? [],
      rcNumber: vehicle.rcNumber,
      isSanitized: vehicle.isSanitized,
      sanitizationPolicy: vehicle.sanitizationPolicy,
    }));
  return {
    id: profile.id,
    name,
    locality: profile.locality, city: profile.city, state: profile.state, pincode: profile.pincode, addressConfirmed: profile.addressConfirmed,
    location,
    address,
    fullAddress: address,
    coordinates,
    rating: profile.rating ?? 0,
    ratingCount: profile.ratingCount,
    image: profile.shopPhoto || cars[0]?.photos[0] || '',
    startingPrice: cars.length ? cars.reduce((lowest, car) => Math.min(lowest, car.pricePerDay), Infinity) : 0,
    cars,
  };
}

export function rememberDealerCustomerView(profile: DealerProfile, vehicles?: VehicleListing[]) {
  const scope = readScope();
  if (!scope) return;
  try {
    const dealer = buildPreview(scope, profile, vehicles);
    if (dealer) {
      dashboardPreview = { ...scope, dealer };
      warmPhotos(dealer);
    }
  } catch {}
}

export function readDealerCustomerView() {
  const scope = readScope();
  if (!scope) return;
  if (matchesScope(dashboardPreview, scope)) return dashboardPreview?.dealer;
  if (matchesScope(dealerCustomerView, scope) && dealerCustomerView?.dealer) return dealerCustomerView.dealer;
  try {
    const profile: PreviewProfile | null = JSON.parse(localStorage.getItem('ab_dealer_profile') || 'null');
    if (!profile) return;
    const cachedVehicles: VehicleListing[] | null = JSON.parse(localStorage.getItem('ab_dealer_vehicles') || 'null');
    return buildPreview(scope, profile, Array.isArray(cachedVehicles) ? cachedVehicles : undefined);
  } catch {
    return undefined;
  }
}

export function getDealerCustomerView(): Promise<Dealer | null | undefined> {
  const scope = readScope();
  if (!scope) return Promise.resolve(null);
  const current = matchesScope(dealerCustomerView, scope) ? dealerCustomerView : undefined;
  if (current?.request) return current.request;
  const { token, branchId } = scope;
  const entry: DealerCustomerViewLoad = { ...scope, dealer: current?.dealer };
  const request = axios.get<Dealer>(`${API_URL}/dealer/customer-view`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(branchId ? { 'x-branch-id': branchId } : {}),
    },
    timeout: 15_000,
    validateStatus: status => status === 200 || status === 401 || status === 403,
  }).then(response => {
    const currentScope = readScope();
    if (dealerCustomerView !== entry || currentScope?.token !== token) return;
    if (response.status !== 200) {
      dealerCustomerView = undefined;
      dashboardPreview = undefined;
      return null;
    }
    const dealer = response.data;
    if (!Array.isArray(dealer?.cars)) throw new Error('Invalid dealership catalog');
    if (currentScope.branchId !== branchId && currentScope.branchId !== dealer.id) return getDealerCustomerView();
    entry.branchId = currentScope.branchId;
    entry.dealer = dealer;
    if (matchesScope(dashboardPreview, currentScope)) dashboardPreview = undefined;
    warmPhotos(dealer);
    return dealer;
  }).finally(() => {
    entry.request = undefined;
  });
  entry.request = request;
  dealerCustomerView = entry;
  return request;
}
