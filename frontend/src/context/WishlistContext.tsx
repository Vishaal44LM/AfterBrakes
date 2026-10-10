import { createContext, useContext, useState, useEffect } from 'react';
import type { Car } from '../components/explore/CarCard';
import type { Dealer } from '../services/exploreService';

interface WishlistContextType {
  wishlistCars: Car[];
  toggleWishlistCar: (car: Car) => void;
  isCarInWishlist: (carId: string) => boolean;
  
  wishlistDealers: Dealer[];
  toggleWishlistDealer: (dealer: Dealer) => void;
  isDealerInWishlist: (dealerId: string) => boolean;
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const [wishlistCars, setWishlistCars] = useState<Car[]>(() => {
    const saved = localStorage.getItem('wishlist_cars');
    return saved ? JSON.parse(saved) : [];
  });
  
  const [wishlistDealers, setWishlistDealers] = useState<Dealer[]>(() => {
    const saved = localStorage.getItem('wishlist_dealers');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('wishlist_cars', JSON.stringify(wishlistCars));
  }, [wishlistCars]);

  useEffect(() => {
    localStorage.setItem('wishlist_dealers', JSON.stringify(wishlistDealers));
  }, [wishlistDealers]);

  const toggleWishlistCar = (car: Car) => {
    setWishlistCars(prev => {
      const exists = prev.find(c => c.id === car.id);
      if (exists) {
        return prev.filter(c => c.id !== car.id);
      }
      return [...prev, car];
    });
  };

  const isCarInWishlist = (carId: string) => {
    return wishlistCars.some(c => c.id === carId);
  };

  const toggleWishlistDealer = (dealer: Dealer) => {
    setWishlistDealers(prev => {
      const exists = prev.find(d => d.id === dealer.id);
      if (exists) {
        return prev.filter(d => d.id !== dealer.id);
      }
      return [...prev, dealer];
    });
  };

  const isDealerInWishlist = (dealerId: string) => {
    return wishlistDealers.some(d => d.id === dealerId);
  };

  return (
    <WishlistContext.Provider value={{
      wishlistCars,
      toggleWishlistCar,
      isCarInWishlist,
      wishlistDealers,
      toggleWishlistDealer,
      isDealerInWishlist
    }}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (context === undefined) {
    throw new Error('useWishlist must be used within a WishlistProvider');
  }
  return context;
}
