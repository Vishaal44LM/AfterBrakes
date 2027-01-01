import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Car } from '../components/explore/CarCard';
import type { Dealer } from '../services/exploreService';

interface Wishlist {
  cars: Car[];
  dealers: Dealer[];
}

type Change = { kind: 'car'; id: string; item: Car | null } | { kind: 'dealer'; id: string; item: Dealer | null };

interface WishlistContextType {
  wishlistCars: Car[];
  toggleWishlistCar: (car: Car) => void;
  isCarInWishlist: (carId: string) => boolean;
  wishlistDealers: Dealer[];
  toggleWishlistDealer: (dealer: Dealer) => void;
  isDealerInWishlist: (dealerId: string) => boolean;
  refreshWishlist: () => Promise<void>;
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

function readCache(key: string) {
  const empty: { value: Wishlist; pending: Change[] } = { value: { cars: [], dealers: [] }, pending: [] };
  if (!key) return empty;
  try {
    const stored = localStorage.getItem(key);
    if (stored) return JSON.parse(stored) as typeof empty;
    const cars: Car[] = JSON.parse(localStorage.getItem('wishlist_cars') || '[]');
    const dealers: Dealer[] = JSON.parse(localStorage.getItem('wishlist_dealers') || '[]');
    const pending: Change[] = [
      ...cars.map(item => ({ kind: 'car' as const, id: item.id, item })),
      ...dealers.map(item => ({ kind: 'dealer' as const, id: item.id, item })),
    ];
    return { value: { cars, dealers }, pending };
  } catch {
    return empty;
  }
}

function updateItems<T extends { id: string }>(items: T[], id: string, item: T | null) {
  if (!item) return items.filter(existing => existing.id !== id);
  const index = items.findIndex(existing => existing.id === id);
  return index < 0 ? [...items, item] : items.map((existing, i) => i === index ? item : existing);
}

function applyChange(value: Wishlist, change: Change): Wishlist {
  return change.kind === 'car'
    ? { ...value, cars: updateItems(value.cars, change.id, change.item) }
    : { ...value, dealers: updateItems(value.dealers, change.id, change.item) };
}

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const email = localStorage.getItem('auth_email')?.trim().toLowerCase();
  const key = email && localStorage.getItem('token') ? `ab_wishlist:${email}` : '';
  return <AccountWishlistProvider key={key} storageKey={key}>{children}</AccountWishlistProvider>;
}

function AccountWishlistProvider({ storageKey, children }: { storageKey: string; children: React.ReactNode }) {
  const [initial] = useState(() => readCache(storageKey));
  const [wishlist, setWishlist] = useState(initial.value);
  const current = useRef(initial.value);
  const pending = useRef(initial.pending);
  const activeRequest = useRef<AbortController | null>(null);
  const navigate = useNavigate();

  function save(value: Wishlist) {
    current.current = value;
    setWishlist(value);
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ value, pending: pending.current }));
      localStorage.removeItem('wishlist_cars');
      localStorage.removeItem('wishlist_dealers');
    } catch {}
  }

  async function sync() {
    const token = localStorage.getItem('token');
    if (!storageKey || !token || activeRequest.current) return;
    const request = new AbortController();
    activeRequest.current = request;
    const options = { headers: { Authorization: `Bearer ${token}` }, signal: request.signal };
    let synced = false;
    try {
      while (pending.current.length) {
        const batch = pending.current.slice(0, 100);
        const response = await fetch(`${API_URL}/dealer/customer/wishlist`, {
          ...options,
          method: 'PATCH',
          headers: { ...options.headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ changes: batch }),
        });
        if (!response.ok || request.signal.aborted) return;
        pending.current = pending.current.slice(batch.length);
        save(current.current);
      }
      const response = await fetch(`${API_URL}/dealer/customer/wishlist`, options);
      if (!response.ok) return;
      const remote = await response.json();
      if (!request.signal.aborted && Array.isArray(remote?.cars) && Array.isArray(remote?.dealers)) {
        save(pending.current.reduce(applyChange, remote));
        synced = true;
      }
    } catch {
      // Keep offline changes in this account's cache to retry on focus.
    } finally {
      if (activeRequest.current === request) activeRequest.current = null;
      if (synced && pending.current.length) void sync();
    }
  }

  useEffect(() => {
    if (pending.current.length) save(current.current);
    void sync();
    const refresh = () => { if (document.visibilityState === 'visible') void sync(); };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    return () => {
      activeRequest.current?.abort();
      activeRequest.current = null;
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [storageKey]);

  function toggle(change: Change) {
    if (!localStorage.getItem('token')) {
      // Signed out on a shared shop page: log in first, then come back, the same as booking from there
      try { sessionStorage.setItem('ab_post_auth_redirect', window.location.pathname); } catch {}
      navigate('/auth');
      return;
    }
    if (!storageKey) return;
    pending.current.push(change);
    save(applyChange(current.current, change));
    void sync();
  }

  const isCarInWishlist = (id: string) => current.current.cars.some(item => item.id === id);
  const isDealerInWishlist = (id: string) => current.current.dealers.some(item => item.id === id);

  return (
    <WishlistContext.Provider value={{
      wishlistCars: wishlist.cars,
      toggleWishlistCar: car => toggle({ kind: 'car', id: car.id, item: isCarInWishlist(car.id) ? null : car }),
      isCarInWishlist,
      wishlistDealers: wishlist.dealers,
      toggleWishlistDealer: dealer => toggle({ kind: 'dealer', id: dealer.id, item: isDealerInWishlist(dealer.id) ? null : dealer }),
      isDealerInWishlist,
      refreshWishlist: sync,
    }}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (context === undefined) throw new Error('useWishlist must be used within a WishlistProvider');
  return context;
}
