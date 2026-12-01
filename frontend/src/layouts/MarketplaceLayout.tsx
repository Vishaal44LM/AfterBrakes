import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { WishlistProvider } from '../context/WishlistContext';
import { DeliveryProvider } from '../context/DeliveryContext';
import DeliveryMapModal from '../components/explore/DeliveryMapModal';

export default function MarketplaceLayout() {
  useEffect(() => {
    const timer = setTimeout(() => {
      void import('../components/explore/DeliveryMap').catch(() => {});
    }, 80);
    return () => clearTimeout(timer);
  }, []);

  return (
    <WishlistProvider>
      <DeliveryProvider>
        <DeliveryMapModal />
        <Outlet />
      </DeliveryProvider>
    </WishlistProvider>
  );
}
