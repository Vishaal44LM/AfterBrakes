import { useEffect, useRef, useState } from 'react';
import { useDelivery } from '../../context/DeliveryContext';
import { searchDeliveryLocations, reverseGeocodeLocation, calculateHaversineDistanceKm } from '../../services/deliveryService';

interface DeliveryMapProps {
  dealerCoords?: { lat: number; lng: number };
  dealerName?: string;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

export default function DeliveryMap({
  dealerCoords,
  dealerName,
  isExpanded = false,
  onToggleExpand
}: DeliveryMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const deliveryMarkerRef = useRef<any>(null);
  const pickupMarkerRef = useRef<any>(null);
  const radiusCircleRef = useRef<any>(null);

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

  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Array<{ display_name: string; lat: number; lon: number }>>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Active target location being viewed/edited
  const activeLocation = activeMapTab === 'delivery' ? deliveryLocation : pickupLocation;

  // Default coordinate: dealer or current location or Chennai central
  const defaultLat = activeLocation?.lat || deliveryLocation?.lat || dealerCoords?.lat || 13.0418;
  const defaultLng = activeLocation?.lng || deliveryLocation?.lng || dealerCoords?.lng || 80.2341;

  // Create custom pin icons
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

  // Initialize or update Leaflet map
  useEffect(() => {
    const L = (window as any).L;
    if (!L || !mapContainerRef.current) return;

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

      // Delivery pin (Black)
      const delIcon = createPinIcon('#111111', sameAsDelivery ? 'Delivery & Pickup' : 'Delivery');
      const delMarker = L.marker([defaultLat, defaultLng], {
        icon: delIcon,
        draggable: true
      }).addTo(map);

      delMarker.on('dragend', async () => {
        const pos = delMarker.getLatLng();
        const address = await reverseGeocodeLocation(pos.lat, pos.lng);
        setDeliveryLocation({ address, lat: pos.lat, lng: pos.lng }, dealerCoords);
      });

      map.on('click', async (e: any) => {
        const { lat, lng } = e.latlng;
        const address = await reverseGeocodeLocation(lat, lng);

        if (activeMapTab === 'delivery') {
          delMarker.setLatLng([lat, lng]);
          setDeliveryLocation({ address, lat, lng }, dealerCoords);
        } else {
          if (pickupMarkerRef.current) pickupMarkerRef.current.setLatLng([lat, lng]);
          setPickupLocation({ address, lat, lng }, dealerCoords);
        }
      });

      // 5km radius circle around dealer
      if (dealerCoords) {
        const circle = L.circle([dealerCoords.lat, dealerCoords.lng], {
          radius: 5000,
          color: '#2B5CE0',
          weight: 1.5,
          fillColor: '#2B5CE0',
          fillOpacity: 0.08,
          dashArray: '4, 4'
        }).addTo(map);
        radiusCircleRef.current = circle;
      }

      mapInstanceRef.current = map;
      deliveryMarkerRef.current = delMarker;
    } else {
      setTimeout(() => {
        mapInstanceRef.current.invalidateSize();
      }, 150);
    }
  }, [dealerCoords, isExpanded]);

  // Update markers when locations or sameAsDelivery change
  useEffect(() => {
    const L = (window as any).L;
    if (!L || !mapInstanceRef.current || !deliveryMarkerRef.current) return;

    // Delivery marker position & icon
    if (deliveryLocation) {
      deliveryMarkerRef.current.setLatLng([deliveryLocation.lat, deliveryLocation.lng]);
      const delLabel = sameAsDelivery ? 'Delivery & Pickup' : 'Delivery';
      deliveryMarkerRef.current.setIcon(createPinIcon('#111111', delLabel));
    }

    // Pickup marker management
    if (!sameAsDelivery && pickupLocation) {
      if (!pickupMarkerRef.current) {
        const pickIcon = createPinIcon('#2B5CE0', 'Return Pickup');
        const pickMarker = L.marker([pickupLocation.lat, pickupLocation.lng], {
          icon: pickIcon,
          draggable: true
        }).addTo(mapInstanceRef.current);

        pickMarker.on('dragend', async () => {
          const pos = pickMarker.getLatLng();
          const address = await reverseGeocodeLocation(pos.lat, pos.lng);
          setPickupLocation({ address, lat: pos.lat, lng: pos.lng }, dealerCoords);
        });

        pickupMarkerRef.current = pickMarker;
      } else {
        pickupMarkerRef.current.setLatLng([pickupLocation.lat, pickupLocation.lng]);
        pickupMarkerRef.current.setIcon(createPinIcon('#2B5CE0', 'Return Pickup'));
      }
    } else if (sameAsDelivery && pickupMarkerRef.current) {
      mapInstanceRef.current.removeLayer(pickupMarkerRef.current);
      pickupMarkerRef.current = null;
    }

    // Pan map to active tab location
    const targetLoc = activeMapTab === 'delivery' ? deliveryLocation : (pickupLocation || deliveryLocation);
    if (targetLoc) {
      mapInstanceRef.current.panTo([targetLoc.lat, targetLoc.lng]);
    }
  }, [deliveryLocation, pickupLocation, sameAsDelivery, activeMapTab]);

  // Debounced search for manual address entry
  useEffect(() => {
    if (!searchQuery || searchQuery.trim().length < 3) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      const results = await searchDeliveryLocations(searchQuery);
      setSuggestions(results);
      setIsSearching(false);
    }, 450);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSelectSuggestion = (item: { display_name: string; lat: number; lon: number }) => {
    setShowSuggestions(false);
    setSearchQuery('');
    const shortAddress = item.display_name.split(',').slice(0, 3).join(',').trim();

    if (activeMapTab === 'delivery') {
      setDeliveryLocation({
        address: shortAddress,
        lat: item.lat,
        lng: item.lon
      }, dealerCoords);

      if (mapInstanceRef.current && deliveryMarkerRef.current) {
        mapInstanceRef.current.flyTo([item.lat, item.lon], 15);
        deliveryMarkerRef.current.setLatLng([item.lat, item.lon]);
      }
    } else {
      setPickupLocation({
        address: shortAddress,
        lat: item.lat,
        lng: item.lon
      }, dealerCoords);

      if (mapInstanceRef.current && pickupMarkerRef.current) {
        mapInstanceRef.current.flyTo([item.lat, item.lon], 15);
        pickupMarkerRef.current.setLatLng([item.lat, item.lon]);
      }
    }
  };

  const eligibility = checkDealerEligibility(dealerCoords);

  const deliveryDistance = deliveryLocation && dealerCoords
    ? calculateHaversineDistanceKm(deliveryLocation.lat, deliveryLocation.lng, dealerCoords.lat, dealerCoords.lng)
    : null;

  const returnPickupDistance = (pickupLocation || deliveryLocation) && dealerCoords
    ? calculateHaversineDistanceKm(
        (pickupLocation || deliveryLocation)!.lat,
        (pickupLocation || deliveryLocation)!.lng,
        dealerCoords.lat,
        dealerCoords.lng
      )
    : null;

  return (
    <div className="w-full flex flex-col font-sans">
      {/* Tab Switcher: Delivery vs Return Pickup */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-2">
          <div className="flex bg-[#2A2A2A] p-1 rounded-xl border border-gray-700/80">
            <button
              type="button"
              onClick={() => setActiveMapTab('delivery')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeMapTab === 'delivery'
                  ? 'bg-[#2B5CE0] text-white shadow-sm'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Delivery Location
            </button>
            <button
              type="button"
              onClick={() => {
                if (sameAsDelivery) {
                  setSameAsDelivery(false, dealerCoords);
                }
                setActiveMapTab('pickup');
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeMapTab === 'pickup'
                  ? 'bg-[#2B5CE0] text-white shadow-sm'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Return Pickup Location
            </button>
          </div>

          {/* Same as Delivery Checkbox */}
          <label className="flex items-center gap-1.5 cursor-pointer text-xs text-gray-300 select-none">
            <input
              type="checkbox"
              checked={sameAsDelivery}
              onChange={(e) => {
                setSameAsDelivery(e.target.checked, dealerCoords);
                if (e.target.checked) {
                  setActiveMapTab('delivery');
                }
              }}
              className="w-3.5 h-3.5 rounded border-gray-600 bg-gray-800 text-[#2B5CE0] focus:ring-[#2B5CE0]"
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
      <div className={`relative w-full ${isExpanded ? 'h-[420px]' : 'h-64 sm:h-72'} rounded-3xl overflow-hidden border border-gray-700/80 shadow-xl bg-[#1A1A1A]`}>
        <div ref={mapContainerRef} className="w-full h-full z-0" />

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
                placeholder={activeMapTab === 'delivery' ? 'Search location in India or enter address' : 'Search return pickup location'}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                className="bg-transparent text-xs sm:text-sm text-white placeholder-gray-400 focus:outline-none w-full font-medium"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="text-gray-400 hover:text-white text-xs px-1"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Suggestions Dropdown — shows all Indian locations with Range exceeded condition */}
            {showSuggestions && searchQuery.trim().length >= 2 && (
              <div className="absolute left-0 right-0 mt-1 bg-[#1E1E1E] border border-gray-700 rounded-2xl shadow-2xl max-h-56 overflow-y-auto z-30">
                {isSearching ? (
                  <div className="px-4 py-2.5 text-xs text-gray-400">Searching locations in India...</div>
                ) : suggestions.length > 0 ? (
                  suggestions.map((item, idx) => {
                    const distToDealer = dealerCoords
                      ? calculateHaversineDistanceKm(item.lat, item.lon, dealerCoords.lat, dealerCoords.lng)
                      : null;
                    const isExceeded = distToDealer !== null && distToDealer > 5.0;

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectSuggestion(item)}
                        className="w-full text-left px-4 py-2.5 hover:bg-gray-800 border-b border-gray-800 last:border-0 text-xs text-gray-200 flex items-center justify-between gap-2"
                      >
                        <span className="truncate">{item.display_name}</span>
                        {distToDealer !== null && (
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${isExceeded ? 'text-amber-400 bg-amber-500/10' : 'text-emerald-400 bg-emerald-500/10'}`}>
                            {isExceeded ? `Range exceeded (${distToDealer} km)` : `${distToDealer} km`}
                          </span>
                        )}
                      </button>
                    );
                  })
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSelectSuggestion({ display_name: `${searchQuery}, India`, lat: defaultLat, lon: defaultLng })}
                    className="w-full text-left px-4 py-2.5 hover:bg-gray-800 text-xs text-blue-400 flex items-center justify-between"
                  >
                    <span>Use address: "{searchQuery}"</span>
                    <span className="text-[10px] text-gray-400">Set pin</span>
                  </button>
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
      </div>

      {/* Real-time Distance and Range status bar */}
      {dealerCoords && (
        <div className="mt-2.5 space-y-1 text-xs px-1">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-[#242424] p-2 rounded-xl border border-gray-700/80">
            <div className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${eligibility.deliveryEligible ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              <span className="text-gray-300 font-medium">
                Delivery: <strong className={eligibility.deliveryEligible ? 'text-white' : 'text-amber-300'}>{deliveryDistance !== null ? `${deliveryDistance} km` : 'Pending'}</strong>
                {deliveryDistance !== null && (eligibility.deliveryEligible ? ' (Within range)' : ' (Range exceeded)')}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${eligibility.pickupEligible ? 'bg-emerald-400' : 'bg-amber-400'}`} />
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
