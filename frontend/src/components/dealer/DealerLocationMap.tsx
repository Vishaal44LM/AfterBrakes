import { useEffect, useRef, useState } from 'react';
import { reverseGeocodeDetails, type GeocodeAddressDetails } from '../../services/deliveryService';
import { HIGH_ACCURACY_GEO_OPTIONS } from '../../utils/maps';
import { useLeaflet } from '../../utils/leaflet';

interface DealerLocationMapProps {
  onResolving: (resolving: boolean) => void;
  initialLat: number;
  initialLng: number;
  addressString?: string;
  onLocationChange: (lat: number, lng: number, addressDetails?: GeocodeAddressDetails) => void;
}

export default function DealerLocationMap({
  onResolving,
  initialLat,
  initialLng,
  addressString = '',
  onLocationChange
}: DealerLocationMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapStatus = useLeaflet();
  const mapInstanceRef = useRef<any>(null);
  const businessMarkerRef = useRef<any>(null);
  const groundCircleRef = useRef<any>(null);
  const [currentAddress, setCurrentAddress] = useState<string>(addressString);
  const geocodeRevision = useRef(0);
  const [isGeocoding, setIsGeocoding] = useState<boolean>(false);

  useEffect(() => {
    if (addressString) {
      setCurrentAddress(addressString);
    }
  }, [addressString]);

  // Update spot location coordinates, reverse geocode, and notify parent
  const updateSpotLocation = async (lat: number, lng: number) => {
    if (businessMarkerRef.current) {
      businessMarkerRef.current.setLatLng([lat, lng]);
    }
    if (groundCircleRef.current) {
      groundCircleRef.current.setLatLng([lat, lng]);
    }

    const revision = ++geocodeRevision.current;
    onLocationChange(lat, lng);
    onResolving(true);
    setIsGeocoding(true);
    try {
      const details = await reverseGeocodeDetails(lat, lng);
      if (revision !== geocodeRevision.current || !details.fullAddress) return;
      setCurrentAddress(details.fullAddress);
      onLocationChange(lat, lng, details);
    } finally {
      if (revision === geocodeRevision.current) {
        setIsGeocoding(false);
        onResolving(false);
      }
    }
  };

  useEffect(() => {
    if (mapStatus !== 'ready' || !mapContainerRef.current) return;

    const L = (window as any).L;
    if (!L) {
      console.warn('Leaflet library not ready');
      return;
    }

    const safeLat = initialLat && !isNaN(initialLat) ? initialLat : 13.0418;
    const safeLng = initialLng && !isNaN(initialLng) ? initialLng : 80.2341;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [safeLat, safeLng],
        zoom: 16,
        zoomControl: false,
        attributionControl: false
      });

      // 100% Free OpenStreetMap Tiles - No API key needed!
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);

      // Ground target circle at exact coordinates
      const groundCircle = L.circleMarker([safeLat, safeLng], {
        radius: 7,
        fillColor: '#2B5CE0',
        fillOpacity: 0.85,
        color: '#FFFFFF',
        weight: 2.5
      }).addTo(map);
      groundCircleRef.current = groundCircle;

      // Dealer Garage Pin Icon
      // Anchor at (22, 52): directly at the sharp downward tip of the needle
      const garageIcon = L.divIcon({
        className: 'dealer-garage-pin',
        html: `
          <div style="position: relative; width: 44px; height: 52px; display: flex; flex-direction: column; align-items: center;">
            <div style="width: 44px; height: 44px; background: #161616; border: 2.5px solid #FFFFFF; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 8px 24px rgba(0,0,0,0.6); cursor: grab;">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="white">
                <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/>
              </svg>
            </div>
            <div style="width: 0; height: 0; border-left: 7px solid transparent; border-right: 7px solid transparent; border-top: 8px solid #161616; margin-top: -1px; filter: drop-shadow(0 2px 2px rgba(0,0,0,0.4));"></div>
          </div>
        `,
        iconSize: [44, 52],
        iconAnchor: [22, 52]
      });

      const marker = L.marker([safeLat, safeLng], {
        icon: garageIcon,
        draggable: true,
        autoPan: true
      }).addTo(map);

      // Tooltip above pin
      marker.bindTooltip('Dealer Garage', {
        permanent: true,
        direction: 'top',
        offset: [0, -52],
        className: 'dealer-garage-tooltip'
      });

      // Drag listener on pin
      marker.on('dragend', async () => {
        const pos = marker.getLatLng();
        await updateSpotLocation(pos.lat, pos.lng);
        map.panTo(pos);
      });

      // Click anywhere on map to reposition pin
      map.on('click', async (e: any) => {
        if (e?.latlng) {
          await updateSpotLocation(e.latlng.lat, e.latlng.lng);
          map.panTo(e.latlng);
        }
      });

      businessMarkerRef.current = marker;
      mapInstanceRef.current = map;

      // Invalidate size after mount so all tiles render seamlessly
      setTimeout(() => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
          mapInstanceRef.current.setView([safeLat, safeLng], 16);
        }
      }, 150);
    } else {
      // Update marker and center if props change externally
      mapInstanceRef.current.setView([safeLat, safeLng], mapInstanceRef.current.getZoom() || 16);
      if (businessMarkerRef.current) {
        businessMarkerRef.current.setLatLng([safeLat, safeLng]);
      }
      if (groundCircleRef.current) {
        groundCircleRef.current.setLatLng([safeLat, safeLng]);
      }
    }

  }, [initialLat, initialLng, mapStatus]);

  useEffect(() => () => {
    geocodeRevision.current++;
    onResolving(false);
    mapInstanceRef.current?.remove();
    mapInstanceRef.current = null;
  }, []);

  // Zoom controls
  const handleZoomIn = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomIn();
    }
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomOut();
    }
  };

  // Recenter to current GPS or initial spot
  const handleUseCurrentGPS = async () => {
    try {
      if (navigator.geolocation && mapInstanceRef.current) {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            if (mapInstanceRef.current) {
              mapInstanceRef.current.setView([lat, lng], 17);
              await updateSpotLocation(lat, lng);
            }
          },
          (err) => {
            console.warn('GPS recenter error:', err.message);
          },
          HIGH_ACCURACY_GEO_OPTIONS
        );
      }
    } catch (e) {
      console.warn('GPS recenter error:', e);
    }
  };

  return (
    <div className="relative z-0 isolate w-full h-[340px] rounded-2xl overflow-hidden border border-gray-700/80 shadow-lg bg-[#181818]">
      {/* Map Canvas */}
      <div ref={mapContainerRef} className="w-full h-full z-0" />
      {mapStatus !== 'ready' && (
        <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-gray-300">
          {mapStatus === 'error' ? 'Map unavailable. Reopen to try again.' : 'Loading map…'}
        </div>
      )}

      {/* Floating Address Pill matching reference */}
      <div className="absolute top-3 left-3 right-3 z-10 pointer-events-none">
        <div className="bg-[#111111]/95 backdrop-blur-md border border-gray-700/80 rounded-2xl px-4 py-2.5 shadow-xl flex items-center gap-2.5 pointer-events-auto">
          <svg className="w-4 h-4 text-[#2B5CE0] shrink-0" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
          </svg>
          <div className="flex-1 min-w-0">
            <span className="text-xs text-white font-semibold truncate block">
              {isGeocoding ? 'Updating garage address...' : (currentAddress || 'Drag pin or click map to set garage location')}
            </span>
          </div>
        </div>
      </div>

      {/* Floating hint at bottom center */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
        <div className="bg-[#111111]/90 backdrop-blur-sm border border-gray-700/80 rounded-full px-3.5 py-1 text-[11px] font-semibold text-gray-200 shadow-lg whitespace-nowrap">
          Drag pin or click map to reposition
        </div>
      </div>

      {/* Floating controls in bottom right */}
      <div className="absolute bottom-3 right-3 z-10 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleUseCurrentGPS}
          title="Use current GPS location"
          className="w-8 h-8 rounded-lg bg-[#111111]/90 hover:bg-[#222222] text-white border border-gray-700/80 flex items-center justify-center shadow-md transition-colors"
        >
          <svg className="w-4 h-4 text-[#2B5CE0]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="3 11 22 2 13 21 11 13 3 11" fill="currentColor" />
          </svg>
        </button>
        <button
          type="button"
          onClick={handleZoomIn}
          title="Zoom in"
          className="w-8 h-8 rounded-lg bg-[#111111]/90 hover:bg-[#222222] text-white border border-gray-700/80 font-bold text-sm flex items-center justify-center shadow-md transition-colors"
        >
          +
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          title="Zoom out"
          className="w-8 h-8 rounded-lg bg-[#111111]/90 hover:bg-[#222222] text-white border border-gray-700/80 font-bold text-sm flex items-center justify-center shadow-md transition-colors"
        >
          −
        </button>
      </div>
    </div>
  );
}
