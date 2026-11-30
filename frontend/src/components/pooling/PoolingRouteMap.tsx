import { useEffect, useRef, useState } from 'react';
import { reverseGeocodeLocation, getUserLiveCoordinates } from '../../services/deliveryService';
import { useLeaflet } from '../../utils/leaflet';

export interface MapPinPoint {
  lat: number;
  lng: number;
  address?: string;
}

interface PoolingRouteMapProps {
  mode: 'host' | 'passenger';
  fromPoint: MapPinPoint | null;
  toPoint: MapPinPoint | null;
  activeHostTarget?: 'from' | 'to';
  onSelectHostTarget?: (target: 'from' | 'to') => void;
  onChangeFromPoint?: (point: MapPinPoint) => void;
  onChangeToPoint?: (point: MapPinPoint) => void;
  activePassengerTarget?: 'pickup' | 'drop';
  onSelectPassengerTarget?: (target: 'pickup' | 'drop') => void;
  passengerPoint?: MapPinPoint | null;
  onChangePassengerPoint?: (point: MapPinPoint, wasClamped: boolean) => void;
  passengerDropPoint?: MapPinPoint | null;
  onChangePassengerDropPoint?: (point: MapPinPoint, wasClamped: boolean) => void;
  fromLabel?: string;
  toLabel?: string;
  heightClass?: string;
}

function compactGeoLabel(address: string, lat: number, lng: number): string {
  const parts = String(address || '')
    .split(',')
    .map(p => p.trim())
    .filter(p => p && !/^\d{6}$/.test(p) && p.toLowerCase() !== 'india');
  if (parts.length > 0) return parts.slice(0, 2).join(', ');
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

/**
 * Constrains a passenger pickup pin strictly along the corridor between `from` (t=0) and `to` (t=1),
 * never extending before `from` or past `to`.
 */
export function clampPointOnWay(
  lat: number,
  lng: number,
  from: MapPinPoint,
  to: MapPinPoint,
): { lat: number; lng: number; wasClamped: boolean } {
  const midLatRad = (((from.lat + to.lat) / 2) * Math.PI) / 180;
  const kmLat = 111.32;
  const kmLng = Math.max(20, 111.32 * Math.cos(midLatRad));

  const ax = 0;
  const ay = 0;
  const bx = (to.lng - from.lng) * kmLng;
  const by = (to.lat - from.lat) * kmLat;
  const px = (lng - from.lng) * kmLng;
  const py = (lat - from.lat) * kmLat;

  const lenSq = bx * bx + by * by;
  if (lenSq < 1e-6) {
    return { lat: from.lat, lng: from.lng, wasClamped: true };
  }

  const routeKm = Math.sqrt(lenSq);
  const tRaw = (px * bx + py * by) / lenSq;
  const t = Math.max(0, Math.min(1, tRaw));
  const cx = ax + t * bx;
  const cy = ay + t * by;

  const dx = px - cx;
  const dy = py - cy;
  const perpKm = Math.sqrt(dx * dx + dy * dy);
  const maxCorridorKm = Math.max(0.25, Math.min(1.5, routeKm * 0.12));

  let fx = cx;
  let fy = cy;
  let clamped = tRaw < 0 || tRaw > 1;

  if (perpKm > 1e-6) {
    if (perpKm > maxCorridorKm) {
      const scale = maxCorridorKm / perpKm;
      fx = cx + dx * scale;
      fy = cy + dy * scale;
      clamped = true;
    } else {
      fx = cx + dx;
      fy = cy + dy;
    }
  }

  return {
    lat: from.lat + fy / kmLat,
    lng: from.lng + fx / kmLng,
    wasClamped: clamped,
  };
}

function makePinIcon(L: any, text: string, bg: string, fg: string, border = '#FFFFFF') {
  return L.divIcon({
    className: 'pooling-map-pin',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
        <div style="background:${bg};color:${fg};padding:4px 9px;border-radius:14px;border:2px solid ${border};box-shadow:0 6px 16px rgba(0,0,0,0.45);font-size:10px;font-weight:800;font-family:Manrope,sans-serif;white-space:nowrap;">
          ${text}
        </div>
        <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${border};margin-top:-1px;"></div>
      </div>
    `,
    iconSize: [72, 34],
    iconAnchor: [36, 34],
  });
}

export default function PoolingRouteMap({
  mode,
  fromPoint,
  toPoint,
  activeHostTarget = 'from',
  onSelectHostTarget,
  onChangeFromPoint,
  onChangeToPoint,
  activePassengerTarget = 'pickup',
  onSelectPassengerTarget,
  passengerPoint,
  onChangePassengerPoint,
  passengerDropPoint,
  onChangePassengerDropPoint,
  fromLabel,
  toLabel,
  heightClass = 'h-48',
}: PoolingRouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const fromMarkerRef = useRef<any>(null);
  const toMarkerRef = useRef<any>(null);
  const passengerMarkerRef = useRef<any>(null);
  const passengerDropMarkerRef = useRef<any>(null);
  const routeLineRef = useRef<any>(null);
  const corridorLineRef = useRef<any>(null);
  const revRef = useRef(0);
  const mapStatus = useLeaflet();
  const [clampedHint, setClampedHint] = useState(false);

  const propsRef = useRef({
    mode,
    fromPoint,
    toPoint,
    activeHostTarget,
    activePassengerTarget,
    onChangeFromPoint,
    onChangeToPoint,
    onChangePassengerPoint,
    onChangePassengerDropPoint,
  });
  propsRef.current = {
    mode,
    fromPoint,
    toPoint,
    activeHostTarget,
    activePassengerTarget,
    onChangeFromPoint,
    onChangeToPoint,
    onChangePassengerPoint,
    onChangePassengerDropPoint,
  };

  const applyTapCoordinate = async (
    lat: number,
    lng: number,
    explicitTarget?: 'from' | 'to' | 'pickup' | 'drop'
  ) => {
    const p = propsRef.current;
    const rev = ++revRef.current;

    if (p.mode === 'host') {
      const target = explicitTarget === 'to' || explicitTarget === 'from' ? explicitTarget : p.activeHostTarget;
      const immediatePoint: MapPinPoint = { lat, lng };
      if (target === 'from') p.onChangeFromPoint?.(immediatePoint);
      else p.onChangeToPoint?.(immediatePoint);

      try {
        const raw = await reverseGeocodeLocation(lat, lng);
        if (rev !== revRef.current) return;
        const clean = compactGeoLabel(raw, lat, lng);
        if (target === 'from') p.onChangeFromPoint?.({ lat, lng, address: clean });
        else p.onChangeToPoint?.({ lat, lng, address: clean });
      } catch {
        // Keep coordinates even if reverse geocode fails
      }
      return;
    }

    if (p.mode === 'passenger' && p.fromPoint && p.toPoint) {
      const target =
        explicitTarget === 'pickup' || explicitTarget === 'drop'
          ? explicitTarget
          : p.activePassengerTarget;
      const clamped = clampPointOnWay(lat, lng, p.fromPoint, p.toPoint);
      setClampedHint(clamped.wasClamped);

      const fallbackCoordLabel = `${clamped.lat.toFixed(4)}, ${clamped.lng.toFixed(4)}`;
      if (target === 'drop' && p.onChangePassengerDropPoint) {
        if (passengerDropMarkerRef.current) {
          passengerDropMarkerRef.current.setLatLng([clamped.lat, clamped.lng]);
        }
        p.onChangePassengerDropPoint({ lat: clamped.lat, lng: clamped.lng, address: fallbackCoordLabel }, clamped.wasClamped);
        try {
          const raw = await reverseGeocodeLocation(clamped.lat, clamped.lng);
          if (rev !== revRef.current) return;
          const clean = compactGeoLabel(raw, clamped.lat, clamped.lng);
          p.onChangePassengerDropPoint({ lat: clamped.lat, lng: clamped.lng, address: clean }, clamped.wasClamped);
        } catch {
          // Keep clamped coords
        }
      } else {
        if (passengerMarkerRef.current) {
          passengerMarkerRef.current.setLatLng([clamped.lat, clamped.lng]);
        }
        p.onChangePassengerPoint?.({ lat: clamped.lat, lng: clamped.lng, address: fallbackCoordLabel }, clamped.wasClamped);
        try {
          const raw = await reverseGeocodeLocation(clamped.lat, clamped.lng);
          if (rev !== revRef.current) return;
          const clean = compactGeoLabel(raw, clamped.lat, clamped.lng);
          p.onChangePassengerPoint?.({ lat: clamped.lat, lng: clamped.lng, address: clean }, clamped.wasClamped);
        } catch {
          // Keep clamped coords
        }
      }
    }
  };

  // Initialize Leaflet map once
  useEffect(() => {
    const L = (window as any).L;
    if (mapStatus !== 'ready' || !L || !containerRef.current || mapRef.current) return;

    const live = getUserLiveCoordinates();
    const center = fromPoint || toPoint || live;
    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom: 13,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e: any) => {
      void applyTapCoordinate(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      fromMarkerRef.current = null;
      toMarkerRef.current = null;
      passengerMarkerRef.current = null;
      passengerDropMarkerRef.current = null;
      routeLineRef.current = null;
      corridorLineRef.current = null;
    };
  }, [mapStatus]);

  // Synchronize pins, route line, and viewport bounds cleanly
  useEffect(() => {
    const L = (window as any).L;
    const map = mapRef.current;
    if (!L || !map) return;

    // From Marker
    if (fromPoint) {
      const icon = makePinIcon(L, 'From', '#2B5CE0', '#FFFFFF');
      if (!fromMarkerRef.current) {
        const marker = L.marker([fromPoint.lat, fromPoint.lng], {
          icon,
          draggable: mode === 'host',
          zIndexOffset: 600,
        }).addTo(map);
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          void applyTapCoordinate(pos.lat, pos.lng, 'from');
        });
        fromMarkerRef.current = marker;
      } else {
        fromMarkerRef.current.setLatLng([fromPoint.lat, fromPoint.lng]);
        fromMarkerRef.current.setIcon(icon);
      }
    } else if (fromMarkerRef.current) {
      map.removeLayer(fromMarkerRef.current);
      fromMarkerRef.current = null;
    }

    // To Marker
    if (toPoint) {
      const icon = makePinIcon(L, 'To', '#111111', '#FFFFFF', '#FFFFFF');
      if (!toMarkerRef.current) {
        const marker = L.marker([toPoint.lat, toPoint.lng], {
          icon,
          draggable: mode === 'host',
          zIndexOffset: 600,
        }).addTo(map);
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          void applyTapCoordinate(pos.lat, pos.lng, 'to');
        });
        toMarkerRef.current = marker;
      } else {
        toMarkerRef.current.setLatLng([toPoint.lat, toPoint.lng]);
        toMarkerRef.current.setIcon(icon);
      }
    } else if (toMarkerRef.current) {
      map.removeLayer(toMarkerRef.current);
      toMarkerRef.current = null;
    }

    // Route & Corridor Polylines
    if (routeLineRef.current) {
      map.removeLayer(routeLineRef.current);
      routeLineRef.current = null;
    }
    if (corridorLineRef.current) {
      map.removeLayer(corridorLineRef.current);
      corridorLineRef.current = null;
    }
    if (fromPoint && toPoint) {
      corridorLineRef.current = L.polyline(
        [
          [fromPoint.lat, fromPoint.lng],
          [toPoint.lat, toPoint.lng],
        ],
        { color: '#2B5CE0', weight: 18, opacity: 0.18, interactive: false }
      ).addTo(map);

      routeLineRef.current = L.polyline(
        [
          [fromPoint.lat, fromPoint.lng],
          [toPoint.lat, toPoint.lng],
        ],
        { color: '#2B5CE0', weight: 3.5, dashArray: '6, 6', interactive: false }
      ).addTo(map);
    }

    // Passenger On-The-Way Pickup Marker
    if (mode === 'passenger' && passengerPoint) {
      const icon = makePinIcon(L, 'Your Pickup', '#FFFFFF', '#111827', '#2B5CE0');
      if (!passengerMarkerRef.current) {
        const marker = L.marker([passengerPoint.lat, passengerPoint.lng], {
          icon,
          draggable: true,
          zIndexOffset: 1000,
        }).addTo(map);
        marker.on('drag', () => {
          const p = propsRef.current;
          if (!p.fromPoint || !p.toPoint) return;
          const pos = marker.getLatLng();
          const checked = clampPointOnWay(pos.lat, pos.lng, p.fromPoint, p.toPoint);
          if (checked.wasClamped) {
            marker.setLatLng([checked.lat, checked.lng]);
          }
        });
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          void applyTapCoordinate(pos.lat, pos.lng, 'pickup');
        });
        passengerMarkerRef.current = marker;
      } else {
        passengerMarkerRef.current.setLatLng([passengerPoint.lat, passengerPoint.lng]);
      }
    } else if (passengerMarkerRef.current) {
      map.removeLayer(passengerMarkerRef.current);
      passengerMarkerRef.current = null;
    }

    // Passenger On-The-Way Drop Marker
    if (mode === 'passenger' && passengerDropPoint) {
      const icon = makePinIcon(L, 'Your Drop', '#111827', '#FFFFFF', '#2B5CE0');
      if (!passengerDropMarkerRef.current) {
        const marker = L.marker([passengerDropPoint.lat, passengerDropPoint.lng], {
          icon,
          draggable: true,
          zIndexOffset: 990,
        }).addTo(map);
        marker.on('drag', () => {
          const p = propsRef.current;
          if (!p.fromPoint || !p.toPoint) return;
          const pos = marker.getLatLng();
          const checked = clampPointOnWay(pos.lat, pos.lng, p.fromPoint, p.toPoint);
          if (checked.wasClamped) {
            marker.setLatLng([checked.lat, checked.lng]);
          }
        });
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          void applyTapCoordinate(pos.lat, pos.lng, 'drop');
        });
        passengerDropMarkerRef.current = marker;
      } else {
        passengerDropMarkerRef.current.setLatLng([passengerDropPoint.lat, passengerDropPoint.lng]);
      }
    } else if (passengerDropMarkerRef.current) {
      map.removeLayer(passengerDropMarkerRef.current);
      passengerDropMarkerRef.current = null;
    }

    // Fit bounds cleanly when both pins exist, else center on whichever exists
    if (fromPoint && toPoint) {
      const bounds = L.latLngBounds([
        [fromPoint.lat, fromPoint.lng],
        [toPoint.lat, toPoint.lng],
        ...(passengerPoint ? [[passengerPoint.lat, passengerPoint.lng]] : []),
        ...(passengerDropPoint ? [[passengerDropPoint.lat, passengerDropPoint.lng]] : []),
      ]);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    } else if (fromPoint) {
      map.setView([fromPoint.lat, fromPoint.lng], 14);
    } else if (toPoint) {
      map.setView([toPoint.lat, toPoint.lng], 14);
    }
  }, [mapStatus, mode, fromPoint?.lat, fromPoint?.lng, toPoint?.lat, toPoint?.lng, passengerPoint?.lat, passengerPoint?.lng, passengerDropPoint?.lat, passengerDropPoint?.lng]);

  return (
    <div className="relative z-0 isolate space-y-2">
      {mode === 'host' && (
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex p-0.5 bg-[#111111] border border-gray-800 rounded-xl">
            <button
              type="button"
              onClick={() => onSelectHostTarget?.('from')}
              className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                activeHostTarget === 'from' ? 'bg-[#2B5CE0] text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Pin From
            </button>
            <button
              type="button"
              onClick={() => onSelectHostTarget?.('to')}
              className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                activeHostTarget === 'to' ? 'bg-[#2B5CE0] text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Pin To
            </button>
          </div>
          <span className="text-[11px] text-gray-400">Tap map to pin</span>
        </div>
      )}

      {mode === 'passenger' && onChangePassengerDropPoint && (
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex p-0.5 bg-[#111111] border border-gray-800 rounded-xl">
            <button
              type="button"
              onClick={() => onSelectPassengerTarget?.('pickup')}
              className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                activePassengerTarget === 'pickup' ? 'bg-[#2B5CE0] text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Pin Pickup
            </button>
            <button
              type="button"
              onClick={() => onSelectPassengerTarget?.('drop')}
              className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                activePassengerTarget === 'drop' ? 'bg-[#2B5CE0] text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Pin Drop
            </button>
          </div>
          <span className="text-[11px] text-[#60A5FA] font-semibold">
            {clampedHint ? 'Kept on route' : 'Tap route'}
          </span>
        </div>
      )}

      {mode === 'passenger' && !onChangePassengerDropPoint && (fromLabel || toLabel) && (
        <div className="flex items-center justify-between text-[11px] text-gray-300 px-0.5">
          <span className="truncate font-semibold">
            {fromLabel || 'From'} → {toLabel || 'To'}
          </span>
          <span className="text-[#60A5FA] font-semibold shrink-0 ml-2">
            {clampedHint ? 'Kept on route' : 'Tap route to pin'}
          </span>
        </div>
      )}

      <div className={`relative z-0 isolate w-full ${heightClass} rounded-2xl overflow-hidden border border-gray-800 bg-[#141418]`}>
        <div ref={containerRef} className="w-full h-full z-0" />
        {mapStatus === 'loading' && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#141418] text-xs text-gray-400">
            Loading map…
          </div>
        )}
        {mapStatus === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#141418] text-xs text-gray-400">
            Map unavailable
          </div>
        )}
      </div>
    </div>
  );
}
