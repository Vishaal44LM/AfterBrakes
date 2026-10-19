import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { calculateHaversineDistanceKm, getUserLiveCoordinates, reverseGeocodeLocation } from '../services/deliveryService';
import { DEFAULT_DEALER_COORDS } from '../utils/maps';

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
  activeDealerName: string | null;
  activeMapTab: 'delivery' | 'pickup';
  setActiveMapTab: (tab: 'delivery' | 'pickup') => void;
  openMapModal: (dealerCoords?: { lat: number; lng: number }, initialTab?: 'delivery' | 'pickup', dealerName?: string) => void;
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
  const [activeDealerName, setActiveDealerName] = useState<string | null>(null);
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

  const clampToRadius = (lat: number, lng: number, targetDealer?: { lat: number; lng: number } | null): { lat: number; lng: number } => {
    let dealer = targetDealer || activeDealerCoords;
    if (!dealer) {
      try {
        const p = localStorage.getItem('ab_dealer_profile');
        if (p) {
          const parsed = JSON.parse(p);
          if (parsed.latitude && parsed.longitude) {
            dealer = { lat: Number(parsed.latitude), lng: Number(parsed.longitude) };
          }
        }
      } catch {}
    }
    if (!dealer) {
      dealer = { lat: DEFAULT_DEALER_COORDS.lat, lng: DEFAULT_DEALER_COORDS.lng };
    }
    const dist = calculateHaversineDistanceKm(dealer.lat, dealer.lng, lat, lng);
    if (dist <= 5.0) return { lat, lng };
    const ratio = 4.95 / dist;
    return {
      lat: dealer.lat + (lat - dealer.lat) * ratio,
      lng: dealer.lng + (lng - dealer.lng) * ratio
    };
  };

  // Keep any existing loaded locations strictly clamped within 5km of the dealer
  useEffect(() => {
    if (deliveryLocation) {
      const clamped = clampToRadius(deliveryLocation.lat, deliveryLocation.lng);
      if (clamped.lat !== deliveryLocation.lat || clamped.lng !== deliveryLocation.lng) {
        const fixed = { ...deliveryLocation, lat: clamped.lat, lng: clamped.lng };
        setDeliveryLocationState(fixed);
        localStorage.setItem('ab_delivery_location', JSON.stringify(fixed));
      }
    }
    if (pickupLocation) {
      const clamped = clampToRadius(pickupLocation.lat, pickupLocation.lng);
      if (clamped.lat !== pickupLocation.lat || clamped.lng !== pickupLocation.lng) {
        const fixed = { ...pickupLocation, lat: clamped.lat, lng: clamped.lng };
        setPickupLocationState(fixed);
        localStorage.setItem('ab_pickup_location', JSON.stringify(fixed));
      }
    }
  }, [activeDealerCoords]);

  const setDeliveryLocation = (loc: DeliveryLocation | null, dealerCoords?: { lat: number; lng: number }) => {
    let finalLoc = loc;
    if (loc) {
      const clamped = clampToRadius(loc.lat, loc.lng, dealerCoords);
      finalLoc = { ...loc, lat: clamped.lat, lng: clamped.lng };
    }

    setDeliveryLocationState(finalLoc);
    if (finalLoc) {
      localStorage.setItem('ab_delivery_location', JSON.stringify(finalLoc));
      if (sameAsDelivery) {
        setPickupLocationState(finalLoc);
        localStorage.setItem('ab_pickup_location', JSON.stringify(finalLoc));
      }
    } else {
      localStorage.removeItem('ab_delivery_location');
      if (sameAsDelivery) {
        setPickupLocationState(null);
        localStorage.removeItem('ab_pickup_location');
      }
    }

    if (locationAlert) {
      setLocationAlert(null);
    }
  };

  const setPickupLocation = (loc: DeliveryLocation | null, dealerCoords?: { lat: number; lng: number }) => {
    let finalLoc = loc;
    if (loc) {
      const clamped = clampToRadius(loc.lat, loc.lng, dealerCoords);
      finalLoc = { ...loc, lat: clamped.lat, lng: clamped.lng };
    }

    setPickupLocationState(finalLoc);
    if (finalLoc) {
      localStorage.setItem('ab_pickup_location', JSON.stringify(finalLoc));
    } else {
      localStorage.removeItem('ab_pickup_location');
    }

    if (locationAlert) {
      setLocationAlert(null);
    }
  };

  const setSameAsDelivery = (same: boolean, dealerCoords?: { lat: number; lng: number }) => {
    setSameAsDeliveryState(same);
    localStorage.setItem('ab_same_as_delivery', same ? 'true' : 'false');
    if (same && deliveryLocation) {
      setPickupLocationState(deliveryLocation);
      localStorage.setItem('ab_pickup_location', JSON.stringify(deliveryLocation));
    } else if (!same) {
      // Unchecked same for pickup: guarantee pickup location starts strictly within 5km radius
      const baseLoc = pickupLocation || deliveryLocation;
      if (baseLoc) {
        const clamped = clampToRadius(baseLoc.lat, baseLoc.lng, dealerCoords);
        const validLoc = { ...baseLoc, lat: clamped.lat, lng: clamped.lng };
        setPickupLocationState(validLoc);
        localStorage.setItem('ab_pickup_location', JSON.stringify(validLoc));
      }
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

    let message = 'Available within 5 km of dealer.';
    if (!deliveryEligible && !pickupEligible) {
      message = `Exceeds 5 km limit (${delDist} km)`;
    } else if (!deliveryEligible) {
      message = `Delivery exceeds 5 km limit (${delDist} km)`;
    } else if (!pickupEligible) {
      message = `Return exceeds 5 km limit (${pickDist} km)`;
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

  const openMapModal = (dealerCoords?: { lat: number; lng: number }, initialTab: 'delivery' | 'pickup' = 'delivery', dealerName?: string) => {
    let resolvedCoords = dealerCoords;
    if (!resolvedCoords) {
      try {
        const p = localStorage.getItem('ab_dealer_profile');
        if (p) {
          const parsed = JSON.parse(p);
          if (parsed.latitude && parsed.longitude) {
            resolvedCoords = { lat: Number(parsed.latitude), lng: Number(parsed.longitude) };
          }
        }
      } catch {}
    }
    setActiveDealerCoords(resolvedCoords || { lat: 12.834, lng: 80.065 });
    if (dealerName) {
      setActiveDealerName(dealerName);
    } else {
      try {
        const p = localStorage.getItem('ab_dealer_profile');
        if (p) setActiveDealerName(JSON.parse(p).businessName || 'After Brakes Partner');
      } catch {}
    }
    setActiveMapTab(initialTab);

    // Every time user opens the map: default delivery location to live location clamped to 5km limit
    const targetDealer = resolvedCoords || { lat: 12.834, lng: 80.065 };
    const live = getUserLiveCoordinates();
    const clampedLive = clampToRadius(live.lat, live.lng, targetDealer);
    const liveLoc: DeliveryLocation = {
      address: 'Current Location',
      lat: clampedLive.lat,
      lng: clampedLive.lng
    };
    setDeliveryLocationState(liveLoc);
    localStorage.setItem('ab_delivery_location', JSON.stringify(liveLoc));

    if (sameAsDelivery) {
      setPickupLocationState(liveLoc);
      localStorage.setItem('ab_pickup_location', JSON.stringify(liveLoc));
    } else {
      const currentPick = pickupLocation || liveLoc;
      const clampedPick = clampToRadius(currentPick.lat, currentPick.lng, targetDealer);
      const fixedPick = { ...currentPick, lat: clampedPick.lat, lng: clampedPick.lng };
      setPickupLocationState(fixedPick);
      localStorage.setItem('ab_pickup_location', JSON.stringify(fixedPick));
    }

    // Resolve clean street/area address via reverse geocode
    reverseGeocodeLocation(clampedLive.lat, clampedLive.lng).then(address => {
      const detailedLoc: DeliveryLocation = {
        address,
        lat: clampedLive.lat,
        lng: clampedLive.lng
      };
      setDeliveryLocationState(detailedLoc);
      localStorage.setItem('ab_delivery_location', JSON.stringify(detailedLoc));
      if (sameAsDelivery) {
        setPickupLocationState(detailedLoc);
        localStorage.setItem('ab_pickup_location', JSON.stringify(detailedLoc));
      }
    }).catch(() => {});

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
        activeDealerName,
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
