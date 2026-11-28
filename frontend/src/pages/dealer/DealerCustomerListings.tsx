import { useState } from 'react';
import { DealerListings } from '../../components/explore/DealerView';
import { VehicleDetails } from '../../components/explore/CarDetailModal';
import type { Dealer } from '../../services/exploreService';

export default function DealerCustomerListings({ dealer, onBack }: { dealer: Dealer; onBack: () => void }) {
  const [vehicleId, setVehicleId] = useState<string>();
  const vehicle = dealer.cars.find(car => car.id === vehicleId);
  return (
    <>
      <DealerListings dealer={dealer} onBack={onBack} onCarClick={car => setVehicleId(car.id)} />
      {vehicle && <VehicleDetails key={vehicle.id} car={vehicle} onClose={() => setVehicleId(undefined)} />}
    </>
  );
}
