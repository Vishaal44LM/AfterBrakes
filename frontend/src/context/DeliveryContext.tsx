import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { calculateHaversineDistanceKm } from '../services/deliveryService';

export interface DeliveryLocation {
  address: string;
  lat: number;
  lng: number;
}

export interface EligibilityResult {
  eligible: boolean;
  distanceKm: number | null;
  deliveryDistanceKm: number | null;
  pickupDistanceKm: number | null;
  deliveryEligible: boolean;
  pickupEligible: boolean;
  status: 'unavailable' | 'eligible' | 'ineligible';
  message?: string;
}

interface DeliveryContextType {
  deliveryLocation: DeliveryLocation | null;
  setDeliveryLocation: (loc: DeliveryLocation | null, dealerCoords?: { lat: number; lng: number }) => void;
  pickupLocation: DeliveryLocation | null;
  setPickupLocation: (loc: DeliveryLocation | null, dealerCoords?: { lat: number; lng: number }) => void;
  sameAsDelivery: boolean;
  setSameAsDelivery: (same: boolean, dealerCoords?: { lat: number; lng: number }) => void;
  isDeliverySelected: boolean;
  setIsDeliverySelected: (selected: boolean) => void;
  deliveryFee: number;
  locationAlert: string | null;
  dismissLocationAlert: () => void;
  getDistanceToDealer: (dealerCoords?: { lat: number; lng: number }) => number | null;
  checkDealerEligibility: (dealerCoords?: { lat: number; lng: number }) => EligibilityResult;
  isMapModalOpen: boolean;
  activeDealerCoords: { lat: number; lng: number } | null;
  activeMapTab: 'delivery' | 'pickup';
  setActiveMapTab: (tab: 'delivery' | 'pickup') => void;
  openMapModal: (dealerCoords?: { lat: number; lng: number }, initialTab?: 'delivery' | 'pickup') => void;
  closeMapModal: () => void;
  confirmLocations: (dealerCoords?: { lat: number; lng: number }) => boolean;
}

const DeliveryContext = createContext<DeliveryContextType | undefined>(undefined);

export function DeliveryProvider({ children }: { children: ReactNode }) {
  const [deliveryLocation, setDeliveryLocationState] = useState<DeliveryLocation | null>(() => {
    try {
      const saved = localStorage.getItem('ab_delivery_location');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [pickupLocation, setPickupLocationState] = useState<DeliveryLocation | null>(() => {
    try {
      const saved = localStorage.getItem('ab_pickup_location');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [sameAsDelivery, setSameAsDeliveryState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('ab_same_as_delivery');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const [isDeliverySelected, setIsDeliverySelectedState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ab_delivery_selected') === 'true';
    } catch {
      return false;
    }
  });

  const [locationAlert, setLocationAlert] = useState<string | null>(null);
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);
  const [activeDealerCoords, setActiveDealerCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [activeMapTab, setActiveMapTab] = useState<'delivery' | 'pickup'>('delivery');

  // Fallback to browser geolocation or default area if not set yet
  useEffect(() => {
    if (!deliveryLocation) {
      const userLat = localStorage.getItem('userLat');
      const userLng = localStorage.getItem('userLng');
      if (userLat && userLng) {
        const lat = parseFloat(userLat);
        const lng = parseFloat(userLng);
        if (!isNaN(lat) && !isNaN(lng)) {
          const initialLoc: DeliveryLocation = {
            address: 'Current Location',
            lat,
            lng
          };
          setDeliveryLocationState(initialLoc);
          localStorage.setItem('ab_delivery_location', JSON.stringify(initialLoc));
        }
      }
    }
  }, []);

  const setDeliveryLocation = (loc: DeliveryLocation | null, dealerCoords?: { lat: number; lng: number }) => {
    setDeliveryLocationState(loc);
    if (loc) {
      localStorage.setItem('ab_delivery_location', JSON.stringify(loc));
      if (sameAsDelivery) {
        setPickupLocationState(loc);
        localStorage.setItem('ab_pickup_location', JSON.stringify(loc));
      }
    } else {
      localStorage.removeItem('ab_delivery_location');
      if (sameAsDelivery) {
        setPickupLocationState(null);
        localStorage.removeItem('ab_pickup_location');
      }
    }

    if (dealerCoords && loc) {
      const dist = calculateHaversineDistanceKm(loc.lat, loc.lng, dealerCoords.lat, dealerCoords.lng);
      if (dist > 5.0 && isDeliverySelected) {
        setIsDeliverySelectedState(false);
        localStorage.setItem('ab_delivery_selected', 'false');
        setLocationAlert(`Delivery location updated to ${dist} km away (exceeds 5 km limit). Delivery & Pickup has been removed.`);
      } else if (dist <= 5.0 && locationAlert) {
        setLocationAlert(null);
      }
    }
  };

  const setPickupLocation = (loc: DeliveryLocation | null, dealerCoords?: { lat: number; lng: number }) => {
    setPickupLocationState(loc);
    if (loc) {
      localStorage.setItem('ab_pickup_location', JSON.stringify(loc));
    } else {
      localStorage.removeItem('ab_pickup_location');
    }

    if (dealerCoords && loc) {
      const dist = calculateHaversineDistanceKm(loc.lat, loc.lng, dealerCoords.lat, dealerCoords.lng);
      if (dist > 5.0 && isDeliverySelected) {
        setIsDeliverySelectedState(false);
        localStorage.setItem('ab_delivery_selected', 'false');
        setLocationAlert(`Return pickup location is ${dist} km away (exceeds 5 km limit). Delivery & Pickup has been removed.`);
      } else if (dist <= 5.0 && locationAlert) {
        setLocationAlert(null);
      }
    }
  };

  const setSameAsDelivery = (same: boolean, dealerCoords?: { lat: number; lng: number }) => {
    setSameAsDeliveryState(same);
    localStorage.setItem('ab_same_as_delivery', same ? 'true' : 'false');
    if (same && deliveryLocation) {
      setPickupLocationState(deliveryLocation);
      localStorage.setItem('ab_pickup_location', JSON.stringify(deliveryLocation));
    }
  };

  const setIsDeliverySelected = (selected: boolean) => {
    setIsDeliverySelectedState(selected);
    localStorage.setItem('ab_delivery_selected', selected ? 'true' : 'false');
  };

  const dismissLocationAlert = () => {
    setLocationAlert(null);
  };

  const effectivePickup = sameAsDelivery ? deliveryLocation : (pickupLocation || deliveryLocation);

  const getDistanceToDealer = (dealerCoords?: { lat: number; lng: number }): number | null => {
    if (!deliveryLocation || !dealerCoords) return null;
    return calculateHaversineDistanceKm(
      deliveryLocation.lat,
      deliveryLocation.lng,
      dealerCoords.lat,
      dealerCoords.lng
    );
  };

  const checkDealerEligibility = (dealerCoords?: { lat: number; lng: number }): EligibilityResult => {
    if (!deliveryLocation || !dealerCoords) {
      return { 
        eligible: false, 
        distanceKm: null, 
        deliveryDistanceKm: null, 
        pickupDistanceKm: null, 
        deliveryEligible: false, 
        pickupEligible: false, 
        status: 'unavailable' 
      };
    }

    const delDist = calculateHaversineDistanceKm(
      deliveryLocation.lat,
      deliveryLocation.lng,
      dealerCoords.lat,
      dealerCoords.lng
    );

    const pickLoc = effectivePickup || deliveryLocation;
    const pickDist = calculateHaversineDistanceKm(
      pickLoc.lat,
      pickLoc.lng,
      dealerCoords.lat,
      dealerCoords.lng
    );

    const deliveryEligible = delDist <= 5.0;
    const pickupEligible = pickDist <= 5.0;
    const eligible = deliveryEligible && pickupEligible;

    let message = 'Delivery & Pickup Available within 0–5 km of the rental dealer.';
    if (!deliveryEligible && !pickupEligible) {
      message = `Both delivery (${delDist} km) and return pickup (${pickDist} km) exceed 5 km limit.`;
    } else if (!deliveryEligible) {
      message = `Delivery location is ${delDist} km away (exceeds 5 km limit).`;
    } else if (!pickupEligible) {
      message = `Return pickup location is ${pickDist} km away (exceeds 5 km limit).`;
    }

    return {
      eligible,
      distanceKm: Math.max(delDist, pickDist),
      deliveryDistanceKm: delDist,
      pickupDistanceKm: pickDist,
      deliveryEligible,
      pickupEligible,
      status: eligible ? 'eligible' : 'ineligible',
      message
    };
  };

  const openMapModal = (dealerCoords?: { lat: number; lng: number }, initialTab: 'delivery' | 'pickup' = 'delivery') => {
    if (dealerCoords) setActiveDealerCoords(dealerCoords);
    setActiveMapTab(initialTab);
    setIsMapModalOpen(true);
  };

  const closeMapModal = () => {
    setIsMapModalOpen(false);
  };

  const confirmLocations = (dealerCoords?: { lat: number; lng: number }): boolean => {
    const coords = dealerCoords || activeDealerCoords;
    if (coords) {
      const eligibility = checkDealerEligibility(coords);
      if (eligibility.eligible) {
        setIsDeliverySelectedState(true);
        localStorage.setItem('ab_delivery_selected', 'true');
        setLocationAlert(null);
        closeMapModal();
        return true;
      } else {
        setLocationAlert(eligibility.message || 'Locations exceed the 5 km delivery limit.');
        setIsDeliverySelectedState(false);
        localStorage.setItem('ab_delivery_selected', 'false');
        closeMapModal();
        return false;
      }
    } else {
      // No dealer specified yet, just save locations and close
      closeMapModal();
      return true;
    }
  };

  const deliveryFee = isDeliverySelected ? 350 : 0;

  return (
    <DeliveryContext.Provider
      value={{
        deliveryLocation,
        setDeliveryLocation,
        pickupLocation: effectivePickup,
        setPickupLocation,
        sameAsDelivery,
        setSameAsDelivery,
        isDeliverySelected,
        setIsDeliverySelected,
        deliveryFee,
        locationAlert,
        dismissLocationAlert,
        getDistanceToDealer,
        checkDealerEligibility,
        isMapModalOpen,
        activeDealerCoords,
        activeMapTab,
        setActiveMapTab,
        openMapModal,
        closeMapModal,
        confirmLocations
      }}
    >
      {children}
    </DeliveryContext.Provider>
  );
}

export function useDelivery() {
  const context = useContext(DeliveryContext);
  if (!context) {
    throw new Error('useDelivery must be used within a DeliveryProvider');
  }
  return context;
}
