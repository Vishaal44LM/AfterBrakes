import { Outlet } from 'react-router-dom';
import { WishlistProvider } from '../context/WishlistContext';
import { DeliveryProvider } from '../context/DeliveryContext';
import DeliveryMapModal from '../components/explore/DeliveryMapModal';

export default function MarketplaceLayout() {
  return (
    <WishlistProvider>
      <DeliveryProvider>
        <DeliveryMapModal />
        <Outlet />
      </DeliveryProvider>
    </WishlistProvider>
  );
}
