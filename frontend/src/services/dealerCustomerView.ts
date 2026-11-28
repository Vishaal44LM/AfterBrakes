import axios from 'axios';
import type { Dealer } from './exploreService';
import {
  DEALERSHIP_COVER_WIDTH, EAGER_LISTING_PHOTOS, LISTING_PHOTO_WIDTH, preloadImage, resizePhoto,
} from '../utils/imagePreload';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

type DealerCustomerViewLoad = {
  token: string;
  branchId: string | null;
  request: Promise<Dealer | null>;
  dealer?: Dealer;
  expiresAt: number;
};

let dealerCustomerView: DealerCustomerViewLoad | undefined;
const DEALER_VIEW_CACHE_MS = 20_000;

function currentDealerCustomerView() {
  const entry = dealerCustomerView;
  if (entry?.token === localStorage.getItem('token') && entry.branchId === localStorage.getItem('ab_active_branch_id')) {
    return entry;
  }
}

export function readDealerCustomerView() {
  const entry = currentDealerCustomerView();
  if (entry && Date.now() < entry.expiresAt) return entry.dealer;
}

export function getDealerCustomerView(): Promise<Dealer | null> {
  const current = currentDealerCustomerView();
  if (current && Date.now() < current.expiresAt) return current.request;

  const token = localStorage.getItem('token');
  if (!token) return Promise.resolve(null);
  const branchId = localStorage.getItem('ab_active_branch_id');
  const request = axios.get<Dealer>(`${API_URL}/dealer/customer-view`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(branchId ? { 'x-branch-id': branchId } : {}),
    },
    timeout: 15_000,
    validateStatus: status => status === 200 || status === 403,
  }).then(response => {
    if (currentDealerCustomerView() !== entry) return null;
    if (response.status === 403) {
      dealerCustomerView = undefined;
      return null;
    }
    const dealer = response.data;
    if (!Array.isArray(dealer?.cars)) throw new Error('Invalid dealership catalog');
    entry.dealer = dealer;
    entry.expiresAt = Date.now() + DEALER_VIEW_CACHE_MS;
    if (dealer.image) preloadImage(resizePhoto(dealer.image, DEALERSHIP_COVER_WIDTH), 'auto');
    for (const car of dealer.cars.slice(0, EAGER_LISTING_PHOTOS)) {
      const photo = car.photos?.[0];
      if (photo) preloadImage(resizePhoto(photo, LISTING_PHOTO_WIDTH), 'auto');
    }
    return dealer;
  }).catch(error => {
    if (dealerCustomerView === entry) dealerCustomerView = undefined;
    throw error;
  });
  const entry: DealerCustomerViewLoad = { token, branchId, request, expiresAt: Infinity };
  dealerCustomerView = entry;
  return request;
}
