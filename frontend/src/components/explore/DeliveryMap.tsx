import { useEffect, useRef, useState } from 'react';
import { useDelivery } from '../../context/DeliveryContext';
import { findAreas, type AreaSuggestion } from '../../services/areaSearch';
import { 
  reverseGeocodeLocation, 
  calculateHaversineDistanceKm,
  getUserLiveCoordinates 
} from '../../services/deliveryService';
import { DEFAULT_DEALER_COORDS, HIGH_ACCURACY_GEO_OPTIONS } from '../../utils/maps';
import { useLeaflet } from '../../utils/leaflet';

interface DeliveryMapProps {
  dealerCoords?: { lat: number; lng: number };
  dealerName?: string;
  radiusKm?: number;
  isExpanded?: boolean;
  showStatusDots?: boolean;
  onToggleExpand?: () => void;
}

export default function DeliveryMap({
  dealerCoords,
  dealerName,
  radiusKm = 5,
  isExpanded = false,
  showStatusDots = true,
  onToggleExpand
}: DeliveryMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapStatus = useLeaflet();
  const mapInstanceRef = useRef<any>(null);
  const deliveryMarkerRef = useRef<any>(null);
  const pickupMarkerRef = useRef<any>(null);
  const radiusCircleRef = useRef<any>(null);
  const liveLocationMarkerRef = useRef<any>(null);
  const liveAccuracyCircleRef = useRef<any>(null);
  const hasCustomPushedPinRef = useRef<boolean>(false);

  const {
    deliveryLocation,
    setDeliveryLocation,
    pickupLocation,
    setPickupLocation,
    sameAsDelivery,
    setSameAsDelivery,
    activeMapTab,
    setActiveMapTab,
    checkDealerEligibility
  } = useDelivery();

  const handover = useRef({ activeMapTab, setDeliveryLocation, setPickupLocation });
  handover.current = { activeMapTab, setDeliveryLocation, setPickupLocation };
  const pinRevision = useRef({ delivery: 0, pickup: 0 });
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<AreaSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  // User live location state — defaults to active GPS/cached coordinates
  const [liveCoords, setLiveCoords] = useState<{ lat: number; lng: number; accuracy?: number }>(() => {
    const coords = getUserLiveCoordinates();
    return { lat: coords.lat, lng: coords.lng, accuracy: 35 };
  });

  // Effective dealer coordinates: passed from props, or read from active dealer profile, or default hub
  const effectiveDealerCoords = dealerCoords || (() => {
    try {
      const p = localStorage.getItem('ab_dealer_profile');
      if (p) {
        const parsed = JSON.parse(p);
        if (parsed.latitude && parsed.longitude) {
          return { lat: Number(parsed.latitude), lng: Number(parsed.longitude) };
        }
      }
    } catch {}
    return { lat: DEFAULT_DEALER_COORDS.lat, lng: DEFAULT_DEALER_COORDS.lng };
  })();

  const effectiveDealerName = dealerName || (() => {
    try {
      const p = localStorage.getItem('ab_dealer_profile');
      if (p) return JSON.parse(p).businessName || 'Dealer Shop';
    } catch {}
    return 'Dealer Shop';
  })();

  // Clamps coordinates so marker physically CANNOT move outside the service radius
  const clampToDealerRadius = (lat: number, lng: number): { lat: number; lng: number; clamped: boolean } => {
    const dist = calculateHaversineDistanceKm(effectiveDealerCoords.lat, effectiveDealerCoords.lng, lat, lng, true);
    if (dist <= radiusKm) {
      return { lat, lng, clamped: false };
    }
    const ratio = (radiusKm - 0.01) / dist;
    const clampedLat = effectiveDealerCoords.lat + (lat - effectiveDealerCoords.lat) * ratio;
    const clampedLng = effectiveDealerCoords.lng + (lng - effectiveDealerCoords.lng) * ratio;
    return { lat: clampedLat, lng: clampedLng, clamped: true };
  };

  // Default coordinate: clamped within service radius
  const initialClamped = clampToDealerRadius(liveCoords.lat, liveCoords.lng);
  const defaultLat = initialClamped.lat;
  const defaultLng = initialClamped.lng;

  // Create custom pin icons for Delivery and Pickup
  const createPinIcon = (color: string, label: string) => {
    const L = (window as any).L;
    if (!L) return null;
    return L.divIcon({
      className: 'custom-map-pin',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
          <div style="background:${color};color:white;min-width:38px;height:38px;padding:0 8px;border-radius:19px;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 24px rgba(0,0,0,0.45);border:2.5px solid #ffffff;font-size:11px;font-weight:700;font-family:Manrope,sans-serif;white-space:nowrap;gap:4px;">
            ${label}
          </div>
          <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid ${color};margin-top:-2px;"></div>
        </div>
      `,
      iconSize: [42, 46],
      iconAnchor: [21, 46]
    });
  };

  // Dealer Shop Location Marker
  const createDealerShopIcon = (name: string) => {
    const L = (window as any).L;
    if (!L) return null;
    return L.divIcon({
      className: 'dealer-shop-marker',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
          <div style="background:#2B5CE0;color:white;min-width:44px;padding:5px 12px;border-radius:20px;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 24px rgba(0,0,0,0.5);border:2px solid #ffffff;font-size:11px;font-weight:800;font-family:Manrope,sans-serif;white-space:nowrap;gap:5px;">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
            ${name}
          </div>
          <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:7px solid #2B5CE0;margin-top:-1px;"></div>
        </div>
      `,
      iconSize: [140, 42],
      iconAnchor: [70, 42]
    });
  };

  // Google Maps style round live location pointer icon
  const createLiveLocationIcon = () => {
    const L = (window as any).L;
    if (!L) return null;
    return L.divIcon({
      className: 'gmaps-live-marker-container',
      html: `
        <div style="position:relative;width:40px;height:40px;display:flex;align-items:center;justify-content:center;cursor:pointer;">
          <!-- Google Maps pulsating blue radar wave halo -->
          <div class="gmaps-pulse-ring" style="position:absolute;width:38px;height:38px;border-radius:50%;background:rgba(66,133,244,0.38);pointer-events:none;"></div>
          <!-- Concentric soft glow layer -->
          <div style="position:absolute;width:24px;height:24px;border-radius:50%;background:rgba(66,133,244,0.22);pointer-events:none;"></div>
          <!-- Authentic GMaps white ring with deep Google Blue core dot -->
          <div style="position:relative;width:17px;height:17px;border-radius:50%;background:#1A73E8;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.45);z-index:2;"></div>
        </div>
      `,
      iconSize: [40, 40],
      iconAnchor: [20, 20]
    });
  };

  const activeMapTabRef = useRef(activeMapTab);
  activeMapTabRef.current = activeMapTab;
  const dealerCoordsLat = effectiveDealerCoords.lat;
  const dealerCoordsLng = effectiveDealerCoords.lng;

  // Request browser live geolocation and track live position changes
  useEffect(() => {
    if (!navigator.geolocation) return;
    let active = true;

    const handlePos = async (pos: GeolocationPosition) => {
      if (!active) return;
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const accuracy = pos.coords.accuracy;
      setLiveCoords({ lat, lng, accuracy });
      try {
        localStorage.setItem('userLat', String(lat));
        localStorage.setItem('userLng', String(lng));
      } catch {}

      // If user hasn't manually moved pin away to a custom spot, keep delivery marker on live location (clamped to service)
      if (!hasCustomPushedPinRef.current) {
        const clamped = clampToDealerRadius(lat, lng);
        if (deliveryMarkerRef.current && activeMapTabRef.current === 'delivery') {
          deliveryMarkerRef.current.setLatLng([clamped.lat, clamped.lng]);
        }
        if (mapInstanceRef.current) {
          mapInstanceRef.current.panTo([clamped.lat, clamped.lng]);
        }
        const address = await reverseGeocodeLocation(clamped.lat, clamped.lng);
        if (!active || hasCustomPushedPinRef.current) return;
        setDeliveryLocation({ address, lat: clamped.lat, lng: clamped.lng }, effectiveDealerCoords, radiusKm);
      }
    };

    navigator.geolocation.getCurrentPosition(
      handlePos,
      (err) => {
        console.log('Live location note:', err.message);
      },
      HIGH_ACCURACY_GEO_OPTIONS
    );

    const watchId = navigator.geolocation.watchPosition(
      handlePos,
      () => {},
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    );

    return () => {
      active = false;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [radiusKm, dealerCoordsLat, dealerCoordsLng]);

  // Initialize or update Leaflet map
  useEffect(() => {
    const L = (window as any).L;
    if (mapStatus !== 'ready' || !L || !mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [defaultLat, defaultLng],
        zoom: 14,
        zoomControl: false,
        attributionControl: false
      });

      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap contributors'
      }).addTo(map);

      // 1. Dealer Shop Location Marker (always shown clearly to customer)
      const shopIcon = createDealerShopIcon(effectiveDealerName);
      const shopMarker = L.marker([effectiveDealerCoords.lat, effectiveDealerCoords.lng], {
        icon: shopIcon,
        interactive: true,
        zIndexOffset: 1200
      }).addTo(map);

      shopMarker.bindTooltip(`${effectiveDealerName} (Vehicle Garage)`, {
        direction: 'top',
        offset: [0, -14],
        className: 'gmaps-live-tooltip'
      });

      // 2. service Radius Restriction Boundary circle around dealer shop
      const circle = L.circle([effectiveDealerCoords.lat, effectiveDealerCoords.lng], {
        radius: radiusKm * 1000,
        color: '#2B5CE0',
        weight: 2,
        fillColor: '#2B5CE0',
        fillOpacity: 0.1,
        dashArray: '6, 6',
        interactive: false
      }).addTo(map);
      radiusCircleRef.current = circle;

      // 3. Live Location Marker (round pulsating Google Maps dot) - placed at live location
      const liveIcon = createLiveLocationIcon();
      const liveMarker = L.marker([liveCoords.lat, liveCoords.lng], {
        icon: liveIcon,
        zIndexOffset: 1000,
        interactive: true
      }).addTo(map);

      liveMarker.bindTooltip('Your Live Location', {
        direction: 'top',
        offset: [0, -12],
        className: 'gmaps-live-tooltip'
      });

      liveMarker.on('click', async () => {
        hasCustomPushedPinRef.current = false;
        const clamped = clampToDealerRadius(liveMarker.getLatLng().lat, liveMarker.getLatLng().lng);
        const address = await reverseGeocodeLocation(clamped.lat, clamped.lng);
        if (handover.current.activeMapTab === 'delivery') {
          if (deliveryMarkerRef.current) deliveryMarkerRef.current.setLatLng([clamped.lat, clamped.lng]);
          handover.current.setDeliveryLocation({ address, lat: clamped.lat, lng: clamped.lng }, effectiveDealerCoords, radiusKm);
        } else {
          if (pickupMarkerRef.current) pickupMarkerRef.current.setLatLng([clamped.lat, clamped.lng]);
          handover.current.setPickupLocation({ address, lat: clamped.lat, lng: clamped.lng }, effectiveDealerCoords, radiusKm);
        }
        map.panTo([clamped.lat, clamped.lng]);
      });

      // 4. Accuracy circle
      const accuracyCircle = L.circle([liveCoords.lat, liveCoords.lng], {
        radius: Math.min(Math.max(liveCoords.accuracy || 35, 25), 120),
        color: '#4285F4',
        weight: 1,
        opacity: 0.35,
        fillColor: '#4285F4',
        fillOpacity: 0.08,
        interactive: false
      }).addTo(map);

      // 5. Delivery pin (Black) - restricted within service radius of dealer shop
      const delIcon = createPinIcon('#111111', sameAsDelivery ? 'Delivery & Pickup' : 'Delivery');
      const delMarker = L.marker([defaultLat, defaultLng], {
        icon: delIcon,
        draggable: true,
        zIndexOffset: 2000
      }).addTo(map);

      // Restrict dragging strictly within service boundary
      delMarker.on('drag', () => {
        const pos = delMarker.getLatLng();
        const check = clampToDealerRadius(pos.lat, pos.lng);
        if (check.clamped) {
          delMarker.setLatLng([check.lat, check.lng]);
        }
      });

      delMarker.on('dragend', async () => {
        hasCustomPushedPinRef.current = true;
        const pos = delMarker.getLatLng();
        const check = clampToDealerRadius(pos.lat, pos.lng);
        if (check.clamped) {
          delMarker.setLatLng([check.lat, check.lng]);
        }
        const address = await reverseGeocodeLocation(check.lat, check.lng);
        handover.current.setDeliveryLocation({ address, lat: check.lat, lng: check.lng }, effectiveDealerCoords, radiusKm);
      });

      map.on('click', async (e: any) => {
        hasCustomPushedPinRef.current = true;
        const tab = handover.current.activeMapTab;
        const revision = ++pinRevision.current[tab];
        const point = clampToDealerRadius(e.latlng.lat, e.latlng.lng);
        const marker = tab === 'delivery' ? delMarker : pickupMarkerRef.current;
        marker?.setLatLng([point.lat, point.lng]);
        const address = await reverseGeocodeLocation(point.lat, point.lng);
        if (mapInstanceRef.current !== map || revision !== pinRevision.current[tab]) return;
        const setLocation = tab === 'delivery' ? handover.current.setDeliveryLocation : handover.current.setPickupLocation;
        setLocation({ address, lat: point.lat, lng: point.lng }, effectiveDealerCoords, radiusKm);
      });

      mapInstanceRef.current = map;
      deliveryMarkerRef.current = delMarker;
      liveLocationMarkerRef.current = liveMarker;
      liveAccuracyCircleRef.current = accuracyCircle;

      // Fit map to show both dealer shop and service radius clearly
      try {
        map.fitBounds(circle.getBounds(), { padding: [25, 25] });
      } catch {}

      // Ensure deliveryLocation is initialized
      if (!deliveryLocation || (deliveryLocation.lat !== defaultLat && !hasCustomPushedPinRef.current)) {
        reverseGeocodeLocation(defaultLat, defaultLng).then(address => {
          if (mapInstanceRef.current === map && !hasCustomPushedPinRef.current) {
            setDeliveryLocation({ address, lat: defaultLat, lng: defaultLng }, effectiveDealerCoords, radiusKm);
          }
        });
      }
    } else {
      setTimeout(() => {
        mapInstanceRef.current?.invalidateSize();
      }, 150);
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        deliveryMarkerRef.current = null;
        pickupMarkerRef.current = null;
        liveLocationMarkerRef.current = null;
        liveAccuracyCircleRef.current = null;
        radiusCircleRef.current = null;
      }
    };
  }, [radiusKm, dealerCoordsLat, dealerCoordsLng, mapStatus]);

  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const t = setTimeout(() => {
      mapInstanceRef.current?.invalidateSize();
    }, 150);
    return () => clearTimeout(t);
  }, [isExpanded]);

  // Update markers when locations or sameAsDelivery change
  useEffect(() => {
    const L = (window as any).L;
    if (!L || !mapInstanceRef.current || !deliveryMarkerRef.current) return;

    // Delivery marker position & icon
    if (deliveryLocation) {
      const clampedDel = clampToDealerRadius(deliveryLocation.lat, deliveryLocation.lng);
      deliveryMarkerRef.current.setLatLng([clampedDel.lat, clampedDel.lng]);
      const delLabel = sameAsDelivery ? 'Delivery & Pickup' : 'Delivery';
      deliveryMarkerRef.current.setIcon(createPinIcon('#111111', delLabel));
    }

    // Pickup marker management: strictly clamped within service radius of dealer shop
    if (!sameAsDelivery && (pickupLocation || deliveryLocation)) {
      const currentLoc = pickupLocation || deliveryLocation!;
      const clampedPick = clampToDealerRadius(currentLoc.lat, currentLoc.lng);
      const pickLat = clampedPick.lat;
      const pickLng = clampedPick.lng;

      if (!pickupMarkerRef.current) {
        const pickIcon = createPinIcon('#2B5CE0', 'Return Pickup');
        const pickMarker = L.marker([pickLat, pickLng], {
          icon: pickIcon,
          draggable: true,
          zIndexOffset: 1800
        }).addTo(mapInstanceRef.current);

        // Strict boundary restriction while dragging Return Pickup
        pickMarker.on('drag', () => {
          const pos = pickMarker.getLatLng();
          const check = clampToDealerRadius(pos.lat, pos.lng);
          if (check.clamped) {
            pickMarker.setLatLng([check.lat, check.lng]);
          }
        });

        pickMarker.on('dragend', async () => {
          hasCustomPushedPinRef.current = true;
          const pos = pickMarker.getLatLng();
          const check = clampToDealerRadius(pos.lat, pos.lng);
          if (check.clamped) {
            pickMarker.setLatLng([check.lat, check.lng]);
          }
          const address = await reverseGeocodeLocation(check.lat, check.lng);
          setPickupLocation({ address, lat: check.lat, lng: check.lng }, effectiveDealerCoords, radiusKm);
        });

        pickupMarkerRef.current = pickMarker;
      } else {
        pickupMarkerRef.current.setLatLng([pickLat, pickLng]);
        pickupMarkerRef.current.setIcon(createPinIcon('#2B5CE0', 'Return Pickup'));
      }

      // If pickupLocation was missing or out of bounds, synchronize back to state
      if (!pickupLocation || clampedPick.clamped) {
        reverseGeocodeLocation(pickLat, pickLng).then(address => {
          setPickupLocation({ address, lat: pickLat, lng: pickLng }, effectiveDealerCoords, radiusKm);
        });
      }
    } else if (sameAsDelivery && pickupMarkerRef.current) {
      mapInstanceRef.current.removeLayer(pickupMarkerRef.current);
      pickupMarkerRef.current = null;
    }

    // Only pan if user has explicitly dragged or selected a location
    if (hasCustomPushedPinRef.current) {
      const targetLoc = activeMapTab === 'delivery' ? deliveryLocation : (pickupLocation || deliveryLocation);
      if (targetLoc && mapInstanceRef.current) {
        const clampedTarget = clampToDealerRadius(targetLoc.lat, targetLoc.lng);
        mapInstanceRef.current.panTo([clampedTarget.lat, clampedTarget.lng]);
      }
    }
  }, [deliveryLocation, pickupLocation, sameAsDelivery, activeMapTab, effectiveDealerCoords.lat, effectiveDealerCoords.lng, mapStatus]);

  // Synchronize Google Maps style live location pointer and accuracy halo on map
  useEffect(() => {
    const L = (window as any).L;
    if (!L || !mapInstanceRef.current || !liveCoords) return;

    const map = mapInstanceRef.current;
    const { lat, lng, accuracy } = liveCoords;

    // 1. Accuracy Circle (soft GMaps light-blue circle)
    if (accuracy && accuracy <= 500) {
      if (!liveAccuracyCircleRef.current) {
        liveAccuracyCircleRef.current = L.circle([lat, lng], {
          radius: Math.min(Math.max(accuracy, 25), 150),
          color: '#4285F4',
          weight: 1,
          opacity: 0.35,
          fillColor: '#4285F4',
          fillOpacity: 0.08,
          interactive: false
        }).addTo(map);
      } else {
        liveAccuracyCircleRef.current.setLatLng([lat, lng]);
        liveAccuracyCircleRef.current.setRadius(Math.min(Math.max(accuracy, 25), 150));
      }
    }

    // 2. Live Location Marker (round pulsating Google Maps dot)
    if (!liveLocationMarkerRef.current) {
      const liveIcon = createLiveLocationIcon();
      const marker = L.marker([lat, lng], {
        icon: liveIcon,
        zIndexOffset: 1000,
        interactive: true
      }).addTo(map);

      marker.bindTooltip('Your Live Location', {
        direction: 'top',
        offset: [0, -12],
        className: 'gmaps-live-tooltip'
      });

      marker.on('click', async () => {
        hasCustomPushedPinRef.current = false;
        const clamped = clampToDealerRadius(lat, lng);
        const address = await reverseGeocodeLocation(clamped.lat, clamped.lng);
        if (activeMapTab === 'delivery') {
          if (deliveryMarkerRef.current) deliveryMarkerRef.current.setLatLng([clamped.lat, clamped.lng]);
          setDeliveryLocation({ address, lat: clamped.lat, lng: clamped.lng }, effectiveDealerCoords, radiusKm);
        } else {
          if (pickupMarkerRef.current) pickupMarkerRef.current.setLatLng([clamped.lat, clamped.lng]);
          setPickupLocation({ address, lat: clamped.lat, lng: clamped.lng }, effectiveDealerCoords, radiusKm);
        }
        map.panTo([clamped.lat, clamped.lng]);
      });

      liveLocationMarkerRef.current = marker;
    } else {
      liveLocationMarkerRef.current.setLatLng([lat, lng]);
    }
  }, [liveCoords, activeMapTab, effectiveDealerCoords]);

  // Center on user live location immediately and reset delivery pointer to live location (clamped to service limit)
  const handleLocateMe = async () => {
    setIsLocating(true);
    hasCustomPushedPinRef.current = false;

    // 1. Instant fly: if coordinates are already known or cached, re-center immediately (0ms delay)
    if (liveCoords && mapInstanceRef.current) {
      const clamped = clampToDealerRadius(liveCoords.lat, liveCoords.lng);
      mapInstanceRef.current.flyTo([clamped.lat, clamped.lng], 16, { animate: true, duration: 0.6 });
      if (activeMapTab === 'delivery') {
        if (deliveryMarkerRef.current) deliveryMarkerRef.current.setLatLng([clamped.lat, clamped.lng]);
      } else {
        if (pickupMarkerRef.current) pickupMarkerRef.current.setLatLng([clamped.lat, clamped.lng]);
      }
      const address = await reverseGeocodeLocation(clamped.lat, clamped.lng);
      if (activeMapTab === 'delivery') {
        setDeliveryLocation({ address, lat: clamped.lat, lng: clamped.lng }, effectiveDealerCoords, radiusKm);
      } else {
        setPickupLocation({ address, lat: clamped.lat, lng: clamped.lng }, effectiveDealerCoords, radiusKm);
      }
    }

    if (!navigator.geolocation) {
      setIsLocating(false);
      return;
    }

    // 2. Fast background refresh using fresh GPS fix
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = pos.coords.accuracy;
        setLiveCoords({ lat, lng, accuracy });
        try {
          localStorage.setItem('userLat', String(lat));
          localStorage.setItem('userLng', String(lng));
        } catch {}

        const clamped = clampToDealerRadius(lat, lng);
        if (mapInstanceRef.current) {
          mapInstanceRef.current.flyTo([clamped.lat, clamped.lng], 16, { animate: true, duration: 0.6 });
        }
        if (activeMapTab === 'delivery') {
          if (deliveryMarkerRef.current) deliveryMarkerRef.current.setLatLng([clamped.lat, clamped.lng]);
        } else {
          if (pickupMarkerRef.current) pickupMarkerRef.current.setLatLng([clamped.lat, clamped.lng]);
        }
        const address = await reverseGeocodeLocation(clamped.lat, clamped.lng);
        if (activeMapTab === 'delivery') {
          setDeliveryLocation({ address, lat: clamped.lat, lng: clamped.lng }, effectiveDealerCoords, radiusKm);
        } else {
          setPickupLocation({ address, lat: clamped.lat, lng: clamped.lng }, effectiveDealerCoords, radiusKm);
        }
        setIsLocating(false);
      },
      (err) => {
        console.warn('Geolocation fast lookup fallback:', err.message);
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );

    setTimeout(() => {
      setIsLocating(false);
    }, 500);
  };

  // Debounced search for manual address entry
  useEffect(() => {
    const query = searchQuery.trim();
    if (!showSuggestions || query.length < 3) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    const request = new AbortController();
    setIsSearching(true);
    setSearchFailed(false);
    const timer = setTimeout(async () => {
      try {
        const results = await findAreas(query, request.signal);
        if (!request.signal.aborted) setSuggestions(results);
      } catch {
        if (!request.signal.aborted) setSearchFailed(true);
      } finally {
        if (!request.signal.aborted) setIsSearching(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [searchQuery, showSuggestions]);

  const handleSelectSuggestion = (item: AreaSuggestion) => {
    const { lat, lng } = item;
    if (calculateHaversineDistanceKm(lat, lng, effectiveDealerCoords.lat, effectiveDealerCoords.lng, true) > radiusKm) return;
    setShowSuggestions(false);
    setSearchQuery('');
    hasCustomPushedPinRef.current = true;
    const location = { address: item.address || item.name, lat, lng };

    if (activeMapTab === 'delivery') {
      setDeliveryLocation(location, effectiveDealerCoords, radiusKm);

      if (mapInstanceRef.current && deliveryMarkerRef.current) {
        mapInstanceRef.current.flyTo([lat, lng], 15);
        deliveryMarkerRef.current.setLatLng([lat, lng]);
      }
    } else {
      setPickupLocation(location, effectiveDealerCoords, radiusKm);

      if (mapInstanceRef.current && pickupMarkerRef.current) {
        mapInstanceRef.current.flyTo([lat, lng], 15);
        pickupMarkerRef.current.setLatLng([lat, lng]);
      }
    }
  };

  const eligibility = checkDealerEligibility(effectiveDealerCoords, radiusKm);

  const deliveryDistance = deliveryLocation && effectiveDealerCoords
    ? calculateHaversineDistanceKm(deliveryLocation.lat, deliveryLocation.lng, effectiveDealerCoords.lat, effectiveDealerCoords.lng)
    : null;

  const returnPickupDistance = (pickupLocation || deliveryLocation) && effectiveDealerCoords
    ? calculateHaversineDistanceKm(
        (pickupLocation || deliveryLocation)!.lat,
        (pickupLocation || deliveryLocation)!.lng,
        effectiveDealerCoords.lat,
        effectiveDealerCoords.lng
      )
    : null;

  return (
    <div className="w-full flex flex-col font-sans">
      {/* Tab Switcher: Delivery vs Return Pickup */}
      <div className="mb-3">
        <div className="mb-3 flex flex-col items-start gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex w-full bg-[#2A2A2A] p-1 rounded-xl border border-gray-700/80 sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveMapTab('delivery')}
              className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all sm:px-3.5 ${
                activeMapTab === 'delivery'
                  ? 'bg-[#2B5CE0] text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Delivery Location
            </button>
            <button
              type="button"
              onClick={() => {
                if (sameAsDelivery) {
                  setSameAsDelivery(false, effectiveDealerCoords, radiusKm);
                }
                setActiveMapTab('pickup');
              }}
              className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all sm:px-3.5 ${
                activeMapTab === 'pickup'
                  ? 'bg-[#2B5CE0] text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Return Pickup Location
            </button>
          </div>

          {/* Same as Delivery Checkbox */}
          <label className="flex min-h-8 items-center gap-2 px-1 cursor-pointer text-xs text-gray-300 select-none">
            <input
              type="checkbox"
              checked={sameAsDelivery}
              onChange={(e) => {
                setSameAsDelivery(e.target.checked, effectiveDealerCoords, radiusKm);
                if (e.target.checked) {
                  setActiveMapTab('delivery');
                }
              }}
              className="h-4 w-4 shrink-0 accent-[#2B5CE0]"
            />
            <span className="text-[11px] font-medium text-gray-300">Same for pickup</span>
          </label>
        </div>

        {/* Selected Address Header (emojis and Editing Return text removed) */}
        <div className="bg-[#242424] p-2.5 px-3 rounded-xl border border-gray-700 flex items-center justify-between">
          <div className="truncate mr-2">
            <span className="text-[10px] uppercase font-bold text-gray-400 block tracking-wider">
              {activeMapTab === 'delivery' ? 'Dropoff to you' : 'Return pickup from you'}
            </span>
            <span className="text-xs sm:text-sm font-bold text-white truncate block">
              {activeMapTab === 'delivery'
                ? (deliveryLocation?.address || 'Select delivery location on map')
                : (sameAsDelivery
                    ? (deliveryLocation?.address ? `${deliveryLocation.address} (Same as delivery)` : 'Same as delivery location')
                    : (pickupLocation?.address || 'Select return pickup location on map'))}
            </span>
          </div>
        </div>
      </div>

      {/* Map Box */}
      <div className={`relative z-0 isolate w-full ${isExpanded ? 'h-[420px]' : 'h-64 sm:h-72'} rounded-3xl overflow-hidden border border-gray-700/80 shadow-xl bg-[#1A1A1A]`}>
        <div ref={mapContainerRef} className="w-full h-full z-0" />
        {mapStatus !== 'ready' && (
          <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-gray-300">
            {mapStatus === 'error' ? 'Map unavailable. Reopen to try again.' : 'Loading map…'}
          </div>
        )}

        {/* Floating Search Pill at top */}
        <div className="absolute top-3 left-3 right-14 z-20">
          <div className="relative">
            <div className="flex items-center gap-2 bg-[#1E1E1E]/90 hover:bg-[#1E1E1E] backdrop-blur-md px-3.5 py-2 rounded-full border border-gray-600/70 shadow-lg transition-colors">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                <circle cx="11" cy="11" r="8"/>
                <path d="m21 21-4.3-4.3"/>
              </svg>
              <input
                type="text"
                aria-label="Search delivery or pickup address"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSuggestions([]);
                  setSearchFailed(false);
                  setIsSearching(e.target.value.trim().length >= 3);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                onKeyDown={event => { if (event.key === 'Escape') setShowSuggestions(false); }}
                className="bg-transparent text-xs sm:text-sm text-white placeholder-gray-400 focus:outline-none w-full font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear address search"
                  onClick={() => setSearchQuery('')}
                  className="text-gray-400 hover:text-white text-xs px-1"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Suggestions Dropdown — shows all Indian locations with Range exceeded condition */}
            {showSuggestions && searchQuery.trim().length >= 3 && (
              <div className="absolute left-0 right-0 mt-1 bg-[#1E1E1E] border border-gray-700 rounded-2xl shadow-2xl max-h-56 overflow-y-auto z-30">
                {isSearching ? (
                  <div role="status" className="px-4 py-2.5 text-xs text-gray-400">Searching addresses…</div>
                ) : searchFailed ? (
                  <div role="status" className="px-4 py-2.5 text-xs text-gray-400">Address search is unavailable. Set the pin on the map.</div>
                ) : suggestions.length > 0 ? (
                  suggestions.map(item => {
                    const distToDealer = effectiveDealerCoords
                      ? calculateHaversineDistanceKm(item.lat, item.lng, effectiveDealerCoords.lat, effectiveDealerCoords.lng, true)
                      : null;
                    const isExceeded = distToDealer !== null && distToDealer > radiusKm;

                    return (
                      <button
                        key={item.address || item.name}
                        type="button"
                        disabled={isExceeded}
                        onClick={() => handleSelectSuggestion(item)}
                        className="w-full text-left px-4 py-2.5 enabled:hover:bg-gray-800 disabled:cursor-not-allowed border-b border-gray-800 last:border-0 text-xs text-gray-200 flex items-center justify-between gap-2"
                      >
                        <span className="truncate">{item.address || item.name}</span>
                        {distToDealer !== null && (
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${isExceeded ? 'text-amber-400 bg-amber-500/10' : 'text-emerald-400 bg-emerald-500/10'}`}>
                            {isExceeded ? `Range exceeded (${distToDealer.toFixed(1)} km)` : `${distToDealer.toFixed(1)} km`}
                          </span>
                        )}
                      </button>
                    );
                  })
                ) : (
                  <div role="status" className="px-4 py-2.5 text-xs text-gray-400">No addresses found. Try another search or set the pin on the map.</div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Floating Circular Expand Button at top-right */}
        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            title={isExpanded ? 'Minimize map' : 'Expand map for precise pinning'}
            className="absolute top-3 right-3 z-20 w-10 h-10 rounded-full bg-[#1E1E1E]/90 hover:bg-[#2A2A2A] backdrop-blur-md border border-gray-600/70 shadow-lg flex items-center justify-center text-white transition-transform active:scale-95"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            </svg>
          </button>
        )}

        {/* Tip Badge at bottom */}
        <div className="absolute bottom-2.5 left-3 z-10 pointer-events-none">
          <span className="text-[10px] font-semibold tracking-wide text-gray-800 bg-white/90 backdrop-blur-md px-2.5 py-1 rounded-full shadow-sm">
            Tap map or drag pin to adjust {activeMapTab === 'delivery' ? 'delivery' : 'pickup'} point
          </span>
        </div>

        {/* Floating Google Maps Style Locate Me Button */}
        <button
          type="button"
          onClick={handleLocateMe}
          title="Center on my location"
          className="absolute bottom-2.5 right-3 z-20 w-10 h-10 rounded-full bg-white hover:bg-gray-100 active:scale-90 shadow-md shadow-black/20 border border-gray-200 flex items-center justify-center transition-all group"
        >
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke={liveCoords ? '#2B5CE0' : '#4B5563'}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`transition-colors group-hover:stroke-[#2B5CE0] ${isLocating ? 'animate-spin' : ''}`}
          >
            <circle cx="12" cy="12" r="7" />
            <line x1="12" y1="1" x2="12" y2="5" />
            <line x1="12" y1="19" x2="12" y2="23" />
            <line x1="1" y1="12" x2="5" y2="12" />
            <line x1="19" y1="12" x2="23" y2="12" />
            {liveCoords && <circle cx="12" cy="12" r="2.5" fill="#2B5CE0" />}
          </svg>
        </button>
      </div>

      {/* Real-time Distance and Range status bar */}
      {effectiveDealerCoords && (
        <div className="mt-2.5 space-y-1 text-xs px-1">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-[#242424] p-2 rounded-xl border border-gray-700/80">
            <div className="flex items-center gap-1.5">
              {showStatusDots && <span aria-hidden className={`w-2 h-2 rounded-full ${eligibility.deliveryEligible ? 'bg-emerald-400' : 'bg-amber-400'}`} />}
              <span className="text-gray-300 font-medium">
                Delivery: <strong className={eligibility.deliveryEligible ? 'text-white' : 'text-amber-300'}>{deliveryDistance !== null ? `${deliveryDistance} km` : 'Pending'}</strong>
                {deliveryDistance !== null && (eligibility.deliveryEligible ? ' (Within range)' : ' (Range exceeded)')}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {showStatusDots && <span aria-hidden className={`w-2 h-2 rounded-full ${eligibility.pickupEligible ? 'bg-emerald-400' : 'bg-amber-400'}`} />}
              <span className="text-gray-300 font-medium">
                Return Pickup: <strong className={eligibility.pickupEligible ? 'text-white' : 'text-amber-300'}>{returnPickupDistance !== null ? `${returnPickupDistance} km` : 'Pending'}</strong>
                {returnPickupDistance !== null && (eligibility.pickupEligible ? ' (Within range)' : ' (Range exceeded)')}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
