import { useState, useEffect, useRef } from 'react';
import { findAreas } from '../../services/areaSearch';
import type { AreaSuggestion } from '../../services/areaSearch';
import { Navigation } from 'lucide-react';
import { fetchLiveUserLocation } from '../../services/deliveryService';
import { calculatePricingDuration } from '../../utils/pricing';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import { setExploreMode } from '../../services/poolingService';
import carArtwork from '../../../public/assets/car-select.webp?inline';
import bikeArtwork from '../../../public/assets/bike-select.webp?inline';
import scooterArtwork from '../../../public/assets/scooty-select.webp?inline';

export default function SearchModal({
  isOpen,
  onClose,
  onSearch,
  onPoolingSearch,
  initialVehicleType,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSearch: (
    location: string,
    startDate: string,
    endDate: string,
    startTime?: string,
    endTime?: string,
    coords?: { lat: number; lng: number },
    vehicleType?: 'cars' | 'bikes'
  ) => void;
  onPoolingSearch?: (params: {
    from: string;
    to: string;
    date: string;
    fromCoords?: { lat: number; lng: number };
    toCoords?: { lat: number; lng: number };
  }) => void;
  initialVehicleType?: 'cars' | 'bikes';
}) {
  useEffect(() => {
    for (const src of [carArtwork, bikeArtwork, scooterArtwork]) {
      const image = new Image();
      image.decoding = 'async';
      image.src = src;
      void image.decode().catch(() => {});
    }
  }, []);

  const [searchMode, setSearchMode] = useState<'rentals' | 'pooling' | null>(null);
  const sliderTrackRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ clientX: number; baseRatio: number; moved: boolean } | null>(null);
  const [dragRatio, setDragRatio] = useState<number | null>(null); // -1 (left/rentals) .. 0 (middle) .. 1 (right/pooling)

  const handleModeChange = (nextMode: 'rentals' | 'pooling' | null) => {
    setSearchMode(nextMode);
    if (nextMode) {
      setExploreMode(nextMode);
    }
  };

  const modeToRatio = (mode: 'rentals' | 'pooling' | null) =>
    mode === 'rentals' ? -1 : mode === 'pooling' ? 1 : 0;

  // Rentals state
  const [vehicleType, setVehicleType] = useState<'cars' | 'bikes' | null>(() => {
    return (localStorage.getItem('ab_search_vehicle_type') as 'cars' | 'bikes') || initialVehicleType || 'cars';
  });
  const [location, setLocation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const endDate = returnDate || startDate;
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<AreaSuggestion[]>([]);
  const [selectedArea, setSelectedArea] = useState<AreaSuggestion | null>(null);
  const [suggestionError, setSuggestionError] = useState(false);
  const locationRevision = useRef(0);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  // Pooling state (From & To + Date)
  const [fromLocation, setFromLocation] = useState('');
  const [toLocation, setToLocation] = useState('');
  const [fromArea, setFromArea] = useState<AreaSuggestion | null>(null);
  const [toArea, setToArea] = useState<AreaSuggestion | null>(null);
  const [activePoolField, setActivePoolField] = useState<'from' | 'to' | null>(null);
  const [poolSuggestions, setPoolSuggestions] = useState<AreaSuggestion[]>([]);
  const [isSearchingPool, setIsSearchingPool] = useState(false);
  const [poolSuggestionError, setPoolSuggestionError] = useState(false);
  const [isLocatingFrom, setIsLocatingFrom] = useState(false);
  const [poolDate, setPoolDate] = useState('');

  const [currentMonth, setCurrentMonth] = useState(new Date());

  const formatDateDisplay = (dateStr: string) => formatDateDDMMYYYY(dateStr);

  // Reset What? slider to middle by default whenever modal opens
  useEffect(() => {
    if (isOpen) {
      setSearchMode(null);
      setDragRatio(null);
    }
  }, [isOpen]);

  // Rentals location suggestions
  useEffect(() => {
    const query = location.trim();
    if (!isOpen || searchMode !== 'rentals' || !showSuggestions || query.length < 3 || selectedArea?.name === location) {
      setIsSearching(false);
      return;
    }

    const request = new AbortController();
    setIsSearching(true);
    setSuggestionError(false);
    const timer = setTimeout(async () => {
      try {
        const areas = await findAreas(query, request.signal);
        if (!request.signal.aborted) {
          setSuggestions(Array.from(new Map(areas.map(area => [area.name, area])).values()));
        }
      } catch {
        if (!request.signal.aborted) setSuggestionError(true);
      } finally {
        if (!request.signal.aborted) setIsSearching(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [isOpen, searchMode, location, selectedArea, showSuggestions]);

  // Pooling From / To suggestions
  useEffect(() => {
    if (!isOpen || searchMode !== 'pooling' || !activePoolField) {
      setIsSearchingPool(false);
      return;
    }
    const rawValue = activePoolField === 'from' ? fromLocation : toLocation;
    const selected = activePoolField === 'from' ? fromArea : toArea;
    const query = rawValue.trim();
    if (query.length < 3 || selected?.name === rawValue) {
      setIsSearchingPool(false);
      return;
    }

    const request = new AbortController();
    setIsSearchingPool(true);
    setPoolSuggestionError(false);
    const timer = setTimeout(async () => {
      try {
        const areas = await findAreas(query, request.signal);
        if (!request.signal.aborted) {
          setPoolSuggestions(Array.from(new Map(areas.map(area => [area.name, area])).values()));
        }
      } catch {
        if (!request.signal.aborted) setPoolSuggestionError(true);
      } finally {
        if (!request.signal.aborted) setIsSearchingPool(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [isOpen, searchMode, activePoolField, fromLocation, toLocation, fromArea, toArea]);

  useEffect(() => {
    if (!isOpen) {
      locationRevision.current++;
      setIsLocating(false);
      setIsLocatingFrom(false);
    }
  }, [isOpen]);

  const handleNearby = async () => {
    const revision = ++locationRevision.current;
    setIsLocating(true);
    try {
      const result = await fetchLiveUserLocation();
      if (locationRevision.current !== revision || !result?.locationName) return;
      setLocation(result.locationName);
      setSelectedArea({ name: result.locationName, lat: result.lat, lng: result.lng });
      setShowSuggestions(false);
    } catch (error) {
      console.warn('Could not use nearby location', error);
    } finally {
      if (locationRevision.current === revision) setIsLocating(false);
    }
  };

  const handleNearbyFrom = async () => {
    const revision = ++locationRevision.current;
    setIsLocatingFrom(true);
    try {
      const result = await fetchLiveUserLocation();
      if (locationRevision.current !== revision || !result?.locationName) return;
      setFromLocation(result.locationName);
      setFromArea({ name: result.locationName, lat: result.lat, lng: result.lng });
      setActivePoolField(null);
    } catch (error) {
      console.warn('Could not use nearby location', error);
    } finally {
      if (locationRevision.current === revision) setIsLocatingFrom(false);
    }
  };

  const isWhatValid = Boolean(vehicleType === 'cars' || vehicleType === 'bikes');
  const isWhereValid = Boolean(location && location.trim().length > 0);
  const isWhenValid = Boolean(startDate);
  const isRentalsValid = isWhatValid && isWhereValid && isWhenValid;

  const isPoolingWhereValid = Boolean(fromLocation.trim().length > 0 && toLocation.trim().length > 0);
  const isPoolingWhenValid = Boolean(poolDate);
  const isPoolingValid = isPoolingWhereValid && isPoolingWhenValid;

  const isRentalsSelected = searchMode === 'rentals';
  const isFormValid =
    searchMode === 'pooling'
      ? isPoolingValid
      : searchMode === 'rentals'
      ? isRentalsValid
      : false;

  const handleSearch = () => {
    if (searchMode === 'pooling') {
      if (!isPoolingValid || !onPoolingSearch) return;
      const fromQuery = fromLocation.trim();
      const toQuery = toLocation.trim();
      const fArea = fromArea?.name === fromLocation ? fromArea : undefined;
      const tArea = toArea?.name === toLocation ? toArea : undefined;
      setActivePoolField(null);
      setExploreMode('pooling');
      onClose();
      onPoolingSearch({
        from: fromQuery,
        to: toQuery,
        date: poolDate,
        fromCoords: fArea ? { lat: fArea.lat, lng: fArea.lng } : undefined,
        toCoords: tArea ? { lat: tArea.lat, lng: tArea.lng } : undefined,
      });
      return;
    }

    if (!isRentalsValid || !vehicleType) return;
    const query = location.trim();
    const area = selectedArea?.name === location
      ? selectedArea
      : suggestions.find(item => item.name.toLowerCase() === query.toLowerCase()) || suggestions[0];
    const coords = area ? { lat: area.lat, lng: area.lng } : undefined;
    locationRevision.current++;
    setShowSuggestions(false);
    setExploreMode('rentals');
    onClose();
    onSearch(query, startDate, endDate, undefined, undefined, coords, vehicleType);
  };

  const pricingDuration = calculatePricingDuration(
    startDate,
    endDate,
    undefined,
    undefined,
    vehicleType || 'cars'
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm">
      <div
        className="w-full sm:max-w-md bg-[#1E1E1E] rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[92dvh] sm:max-h-[88dvh] overflow-hidden border border-gray-700 shadow-2xl"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="p-4 flex items-center justify-between border-b border-gray-700 bg-[#2A2A2A]">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-bold bg-gray-700 rounded-full hover:bg-gray-600 text-white transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            onClick={() => {
              if (searchMode === 'pooling') {
                setFromLocation('');
                setToLocation('');
                setFromArea(null);
                setToArea(null);
                setPoolDate('');
              } else {
                setVehicleType(null);
                setLocation('');
                setStartDate('');
                setReturnDate('');
                localStorage.removeItem('ab_search_vehicle_type');
                localStorage.removeItem('ab_search_lat');
                localStorage.removeItem('ab_search_lng');
                localStorage.removeItem('ab_search_start_time');
                localStorage.removeItem('ab_search_end_time');
              }
            }}
            className="text-sm font-medium text-gray-300 hover:text-white transition-colors cursor-pointer"
          >
            Clear all
          </button>
        </div>

        <div className="p-3.5 sm:p-4 overflow-y-auto flex-1 space-y-3 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {/* What? — Left-top label + Squared 3-position Sliding Switch (Middle by default; Left = Rentals, Right = Pooling) */}
          <div className="bg-[#2A2A2A] rounded-2xl shadow-lg p-4 border border-gray-700">
            <h2 className="text-lg font-bold text-white mb-2.5">What?</h2>
            {(() => {
              const activeRatio = dragRatio !== null ? dragRatio : modeToRatio(searchMode);
              const thumbLeftPercent = ((activeRatio + 1) / 2) * 66.6667;
              return (
                <div
                  ref={sliderTrackRef}
                  role="group"
                  aria-label="Slide left for Rentals or right for Pooling"
                  onPointerDown={(e) => {
                    try {
                      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                    } catch {}
                    const base = modeToRatio(searchMode);
                    dragStartRef.current = {
                      clientX: e.clientX,
                      baseRatio: base,
                      moved: false,
                    };
                    setDragRatio(base);
                  }}
                  onPointerMove={(e) => {
                    const drag = dragStartRef.current;
                    const track = sliderTrackRef.current;
                    if (!drag || !track) return;
                    const dx = e.clientX - drag.clientX;
                    if (Math.abs(dx) > 6) drag.moved = true;
                    const halfTravel = Math.max(40, track.clientWidth / 3);
                    const nextRatio = Math.max(-1, Math.min(1, drag.baseRatio + dx / halfTravel));
                    setDragRatio(nextRatio);
                  }}
                  onPointerUp={(e) => {
                    try {
                      (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
                    } catch {}
                    const drag = dragStartRef.current;
                    const track = sliderTrackRef.current;
                    if (!drag || !track) {
                      dragStartRef.current = null;
                      setDragRatio(null);
                      return;
                    }
                    if (!drag.moved) {
                      const rect = track.getBoundingClientRect();
                      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
                      if (relX < 0.36) handleModeChange('rentals');
                      else if (relX > 0.64) handleModeChange('pooling');
                      else handleModeChange(null);
                    } else {
                      const ratio = dragRatio ?? drag.baseRatio;
                      if (ratio <= -0.35) handleModeChange('rentals');
                      else if (ratio >= 0.35) handleModeChange('pooling');
                      else handleModeChange(null);
                    }
                    dragStartRef.current = null;
                    setDragRatio(null);
                  }}
                  onPointerCancel={() => {
                    dragStartRef.current = null;
                    setDragRatio(null);
                  }}
                  className="w-full h-12 bg-[#1A1A1A] border border-gray-700 rounded-xl p-1 relative grid grid-cols-3 items-center select-none touch-none cursor-grab active:cursor-grabbing overflow-hidden"
                >
                  {/* Squared Sliding Bar */}
                  <div
                    aria-hidden="true"
                    className={`absolute top-1 bottom-1 w-[calc(33.333%-4px)] rounded-lg bg-[#2B5CE0] shadow-md flex items-center justify-center pointer-events-none ${
                      dragRatio !== null ? 'transition-none' : 'transition-all duration-200 ease-out'
                    }`}
                    style={{
                      left: `calc(${thumbLeftPercent}% + 2px)`,
                    }}
                  >
                    {Math.abs(activeRatio) < 0.35 && (
                      <div className="flex items-center gap-1 opacity-90">
                        <span className="w-0.5 h-3.5 rounded-full bg-white/80" />
                        <span className="w-0.5 h-4 rounded-full bg-white" />
                        <span className="w-0.5 h-3.5 rounded-full bg-white/80" />
                      </div>
                    )}
                  </div>

                  <span
                    className={`relative z-10 text-sm font-bold text-center transition-colors pointer-events-none ${
                      activeRatio <= -0.35 ? 'text-white' : 'text-gray-300'
                    }`}
                  >
                    Rentals
                  </span>
                  <span
                    aria-hidden="true"
                    className="relative z-10 text-[10px] font-semibold uppercase tracking-wider text-center text-gray-500 pointer-events-none"
                  />
                  <span
                    className={`relative z-10 text-sm font-bold text-center transition-colors pointer-events-none ${
                      activeRatio >= 0.35 ? 'text-white' : 'text-gray-300'
                    }`}
                  >
                    Pooling
                  </span>
                </div>
              );
            })()}
          </div>

          {/* Which? — Enabled only when Rentals (left) is slid */}
          <div
            aria-disabled={!isRentalsSelected}
            className={`bg-[#2A2A2A] rounded-2xl shadow-lg p-4 border border-gray-700 transition-opacity ${
              isRentalsSelected ? 'opacity-100' : 'opacity-35 pointer-events-none select-none'
            }`}
          >
            <h2 className="text-lg font-bold text-white mb-2.5">Which?</h2>
            <div className="grid grid-cols-2 gap-3">
              {/* Cars Option */}
              <button
                type="button"
                disabled={!isRentalsSelected}
                onClick={() => {
                  setVehicleType('cars');
                  localStorage.setItem('ab_search_vehicle_type', 'cars');
                  sessionStorage.setItem('explore_vehicle_type', 'cars');
                }}
                className={`h-20 sm:h-24 py-2 px-3 rounded-2xl border transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center overflow-hidden group ${
                  isRentalsSelected && vehicleType === 'cars'
                    ? 'bg-[#2B5CE0] border-transparent text-white shadow-md shadow-black/40'
                    : 'bg-[#1C1C1C] border-gray-700 text-gray-300 hover:border-gray-600 hover:bg-[#222222]'
                }`}
              >
                <div className="w-full h-full flex items-center justify-center overflow-hidden">
                  <img
                    src={carArtwork}
                    alt="Cars"
                    decoding="async"
                    className="w-auto h-full max-h-[72px] sm:max-h-[84px] object-contain filter drop-shadow-md transform scale-[1.38] sm:scale-[1.42] transition-transform"
                  />
                </div>
              </button>

              {/* Bikes Option with Bike and Scooty together */}
              <button
                type="button"
                disabled={!isRentalsSelected}
                onClick={() => {
                  setVehicleType('bikes');
                  localStorage.setItem('ab_search_vehicle_type', 'bikes');
                  sessionStorage.setItem('explore_vehicle_type', 'bikes');
                }}
                className={`h-20 sm:h-24 py-2 px-3 rounded-2xl border transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center group ${
                  isRentalsSelected && vehicleType === 'bikes'
                    ? 'bg-[#2B5CE0] border-transparent text-white shadow-md shadow-black/40'
                    : 'bg-[#1C1C1C] border-gray-700 text-gray-300 hover:border-gray-600 hover:bg-[#222222]'
                }`}
              >
                <div className="w-full h-full flex items-center justify-center gap-2 p-1">
                  <img
                    src={bikeArtwork}
                    alt="Bike"
                    decoding="async"
                    className="max-h-14 sm:max-h-16 max-w-[48%] object-contain filter drop-shadow-md"
                  />
                  <img
                    src={scooterArtwork}
                    alt="Scooty"
                    decoding="async"
                    className="max-h-14 sm:max-h-16 max-w-[48%] object-contain filter drop-shadow-md"
                  />
                </div>
              </button>
            </div>
          </div>

          {searchMode === 'pooling' ? (
            /* Where? (Pooling — From & To alone + old Nearby button) */
            <div className="bg-[#2A2A2A] rounded-2xl shadow-lg p-4 border border-gray-700 space-y-2.5">
              <h2 className="text-lg font-bold text-white">Where?</h2>

              {/* From Input */}
              <div className="relative">
                <input
                  type="text"
                  placeholder="From"
                  value={fromLocation}
                  onChange={e => {
                    locationRevision.current++;
                    setIsLocatingFrom(false);
                    setFromLocation(e.target.value);
                    setFromArea(null);
                    setPoolSuggestions([]);
                    setPoolSuggestionError(false);
                    setActivePoolField('from');
                  }}
                  onFocus={() => setActivePoolField('from')}
                  className="w-full px-4 py-3 bg-[#1A1A1A] border border-gray-700 rounded-2xl text-white placeholder-gray-500 focus:outline-none focus:border-[#2b5ce0] font-medium transition-colors"
                />

                {activePoolField === 'from' && fromLocation.trim().length >= 3 && fromArea?.name !== fromLocation && (
                  <div className="absolute z-20 w-full mt-1 bg-[#1A1A1A] border border-gray-700 rounded-xl shadow-lg max-h-44 overflow-y-auto">
                    {isSearchingPool ? (
                      <div className="px-4 py-2.5 text-xs text-gray-400 flex items-center gap-2">
                        <div className="w-3.5 h-3.5 border-2 border-gray-600 border-t-[#2B5CE0] rounded-full animate-spin" />
                        Searching areas...
                      </div>
                    ) : poolSuggestionError ? (
                      <div className="px-4 py-2.5 text-xs text-gray-400">Suggestions unavailable.</div>
                    ) : poolSuggestions.length > 0 ? (
                      poolSuggestions.map(city => (
                        <button
                          key={city.name}
                          type="button"
                          onClick={() => {
                            setFromLocation(city.name);
                            setFromArea(city);
                            setActivePoolField(null);
                          }}
                          className="w-full text-left px-4 py-2.5 hover:bg-gray-700 border-b border-gray-700 last:border-0 text-xs font-medium text-gray-200"
                        >
                          {city.name}
                        </button>
                      ))
                    ) : (
                      <div className="px-4 py-2.5 text-xs text-gray-400">No matching areas found</div>
                    )}
                  </div>
                )}
              </div>

              {/* To Input */}
              <div className="relative">
                <input
                  type="text"
                  placeholder="To"
                  value={toLocation}
                  onChange={e => {
                    setToLocation(e.target.value);
                    setToArea(null);
                    setPoolSuggestions([]);
                    setPoolSuggestionError(false);
                    setActivePoolField('to');
                  }}
                  onFocus={() => setActivePoolField('to')}
                  className="w-full px-4 py-3 bg-[#1A1A1A] border border-gray-700 rounded-2xl text-white placeholder-gray-500 focus:outline-none focus:border-[#2b5ce0] font-medium transition-colors"
                />

                {activePoolField === 'to' && toLocation.trim().length >= 3 && toArea?.name !== toLocation && (
                  <div className="absolute z-20 w-full mt-1 bg-[#1A1A1A] border border-gray-700 rounded-xl shadow-lg max-h-44 overflow-y-auto">
                    {isSearchingPool ? (
                      <div className="px-4 py-2.5 text-xs text-gray-400 flex items-center gap-2">
                        <div className="w-3.5 h-3.5 border-2 border-gray-600 border-t-[#2B5CE0] rounded-full animate-spin" />
                        Searching areas...
                      </div>
                    ) : poolSuggestionError ? (
                      <div className="px-4 py-2.5 text-xs text-gray-400">Suggestions unavailable.</div>
                    ) : poolSuggestions.length > 0 ? (
                      poolSuggestions.map(city => (
                        <button
                          key={city.name}
                          type="button"
                          onClick={() => {
                            setToLocation(city.name);
                            setToArea(city);
                            setActivePoolField(null);
                          }}
                          className="w-full text-left px-4 py-2.5 hover:bg-gray-700 border-b border-gray-700 last:border-0 text-xs font-medium text-gray-200"
                        >
                          {city.name}
                        </button>
                      ))
                    ) : (
                      <div className="px-4 py-2.5 text-xs text-gray-400">No matching areas found</div>
                    )}
                  </div>
                )}
              </div>

              {/* Old Nearby Button */}
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={handleNearbyFrom}
                  disabled={isLocatingFrom}
                  className="flex items-center gap-4 w-full p-2.5 hover:bg-gray-700/60 rounded-2xl transition-colors text-left group border border-transparent hover:border-gray-700 cursor-pointer"
                >
                  <div className="w-12 h-12 bg-[#2b5ce0] group-hover:bg-[#234ec0] text-white rounded-2xl flex items-center justify-center shrink-0 transition-colors shadow-md shadow-black/40">
                    {isLocatingFrom ? (
                      <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    ) : (
                      <Navigation size={20} className="text-white" strokeWidth={2.2} />
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">Nearby location</h3>
                    <p className="text-sm text-gray-400">{isLocatingFrom ? 'Locating your device...' : "Find what's around you"}</p>
                  </div>
                </button>
              </div>
            </div>
          ) : (
            /* Where? (Rentals — Search + Nearby; dimmed until left-slid) */
            <div
              aria-disabled={!isRentalsSelected}
              className={`bg-[#2A2A2A] rounded-2xl shadow-lg p-4 border border-gray-700 transition-opacity ${
                isRentalsSelected ? 'opacity-100' : 'opacity-35 pointer-events-none select-none'
              }`}
            >
              <h2 className="text-lg font-bold text-white mb-2.5">Where?</h2>
              <div className="relative">
                <input
                  type="text"
                  disabled={!isRentalsSelected}
                  placeholder="Search"
                  value={location}
                  onChange={e => {
                    locationRevision.current++;
                    setIsLocating(false);
                    setLocation(e.target.value);
                    setSelectedArea(null);
                    setSuggestions([]);
                    setSuggestionError(false);
                    setIsSearching(e.target.value.trim().length >= 3);
                    setShowSuggestions(true);
                  }}
                  onFocus={() => setShowSuggestions(true)}
                  className="w-full px-4 py-3 bg-[#1A1A1A] border border-gray-700 rounded-2xl text-white placeholder-gray-500 focus:outline-none focus:border-[#2b5ce0] font-medium transition-colors"
                />

                {isRentalsSelected && showSuggestions && location.trim().length >= 3 && selectedArea?.name !== location && (
                  <div className="absolute z-10 w-full mt-1 bg-[#1A1A1A] border border-gray-700 rounded-xl shadow-lg max-h-56 overflow-y-auto">
                    {isSearching ? (
                      <div className="px-4 py-3 text-sm text-gray-400 flex items-center gap-2">
                        <div className="w-4 h-4 border-2 border-gray-600 border-t-[#2B5CE0] rounded-full animate-spin" />
                        Searching areas...
                      </div>
                    ) : suggestionError ? (
                      <div className="px-4 py-3 text-sm text-gray-400">Suggestions are unavailable. You can still search.</div>
                    ) : suggestions.length > 0 ? (
                      suggestions.map(city => (
                        <button
                          key={city.name}
                          type="button"
                          onClick={() => {
                            locationRevision.current++;
                            setIsLocating(false);
                            setLocation(city.name);
                            setSelectedArea(city);
                            setShowSuggestions(false);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-gray-700 border-b border-gray-700 last:border-0 text-sm font-medium text-gray-200"
                        >
                          {city.name}
                        </button>
                      ))
                    ) : (
                      <div className="px-4 py-3 text-sm text-gray-400">No matching areas found</div>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-3">
                <button
                  type="button"
                  disabled={!isRentalsSelected || isLocating}
                  onClick={handleNearby}
                  className="flex items-center gap-4 w-full p-2.5 hover:bg-gray-700/60 rounded-2xl transition-colors text-left group border border-transparent hover:border-gray-700 cursor-pointer"
                >
                  <div className="w-12 h-12 bg-[#2b5ce0] group-hover:bg-[#234ec0] text-white rounded-2xl flex items-center justify-center shrink-0 transition-colors shadow-md shadow-black/40">
                    {isLocating ? (
                      <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    ) : (
                      <Navigation size={20} className="text-white" strokeWidth={2.2} />
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">Nearby location</h3>
                    <p className="text-sm text-gray-400">{isLocating ? 'Locating your device...' : "Find what's around you"}</p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* When? Card */}
          <div
            aria-disabled={searchMode === null}
            className={`bg-[#2A2A2A] rounded-2xl shadow-lg p-4 border border-gray-700 transition-opacity ${
              searchMode === null ? 'opacity-35 pointer-events-none select-none' : 'opacity-100'
            }`}
          >
            <div className="flex justify-between items-center mb-2.5">
              <h2 className="text-lg font-bold text-white">When?</h2>
              {(searchMode === 'pooling' ? poolDate : startDate) && (
                <button
                  type="button"
                  onClick={() => {
                    if (searchMode === 'pooling') {
                      setPoolDate('');
                    } else {
                      setStartDate('');
                      setReturnDate('');
                    }
                  }}
                  className="text-xs font-semibold text-white hover:text-gray-300 transition-colors"
                >
                  Clear dates
                </button>
              )}
            </div>

            <div className="mb-4 p-3 bg-[#1A1A1A] rounded-2xl border border-gray-700/80 font-sans">
              {searchMode === 'pooling' ? (
                poolDate ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-0.5">
                        Ride Date
                      </span>
                      <span className="text-sm sm:text-base font-bold text-white truncate block">
                        {formatDateDisplay(poolDate)}
                      </span>
                    </div>
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#2B5CE0] text-white shrink-0 shadow-sm">
                      Pooling
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-xs text-gray-400">
                    <span>No travel date selected</span>
                    <span className="text-gray-500">Pick your ride date</span>
                  </div>
                )
              ) : startDate ? (
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-0.5">
                      Selected Schedule
                    </span>
                    <span className="text-sm sm:text-base font-bold text-white truncate block">
                      {formatDateDisplay(startDate)}
                      {endDate === startDate ? ' (1 Day Trip)' : ` — ${formatDateDisplay(endDate)}`}
                    </span>
                  </div>
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#2B5CE0] text-white shrink-0 shadow-sm">
                    {pricingDuration.durationDays} {pricingDuration.durationDays === 1 ? 'day' : 'days'}
                  </span>
                </div>
              ) : (
                <div className="flex items-center justify-between text-xs text-gray-400">
                  <span>No dates selected</span>
                  <span className="text-gray-500">Pick a date or date range</span>
                </div>
              )}
            </div>

            {/* Calendar */}
            <div className="max-w-[320px] mx-auto">
              {(() => {
                const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
                const getFirstDayOfMonth = (year: number, month: number) => {
                  const day = new Date(year, month, 1).getDay();
                  return day === 0 ? 6 : day - 1;
                };

                const year = currentMonth.getFullYear();
                const month = currentMonth.getMonth();
                const daysInMonth = getDaysInMonth(year, month);
                const firstDay = getFirstDayOfMonth(year, month);

                const today = new Date();
                today.setHours(0, 0, 0, 0);

                const handleDateClick = (date: string) => {
                  if (searchMode === 'pooling') {
                    setPoolDate(date);
                    return;
                  }
                  if (!startDate || returnDate || date <= startDate) {
                    setStartDate(date);
                    setReturnDate('');
                  } else {
                    setReturnDate(date);
                  }
                };

                const days = [];
                for (let i = 0; i < firstDay; i++) {
                  days.push(<div key={`empty-${i}`} aria-hidden />);
                }

                for (let d = 1; d <= daysInMonth; d++) {
                  const cellDate = new Date(year, month, d);
                  cellDate.setHours(0, 0, 0, 0);
                  const tzoffset = cellDate.getTimezoneOffset() * 60000;
                  const formattedDate = new Date(cellDate.getTime() - tzoffset).toISOString().slice(0, 10);

                  const isPast = cellDate < today;
                  const isStart = searchMode === 'pooling' ? poolDate === formattedDate : startDate === formattedDate;
                  const isEnd = searchMode === 'pooling' ? poolDate === formattedDate : endDate === formattedDate;
                  const isBetween = searchMode === 'rentals' && startDate && endDate && formattedDate > startDate && formattedDate < endDate;

                  let bgClass = 'bg-transparent text-gray-300 hover:border hover:border-gray-600 rounded-full';
                  if (isPast) {
                    bgClass = 'text-gray-600 font-medium line-through decoration-gray-600 cursor-not-allowed';
                  } else if (isStart && isEnd) {
                    bgClass = 'bg-[#2B5CE0] text-white font-bold rounded-full';
                  } else if (isStart) {
                    bgClass = 'bg-[#2B5CE0] text-white font-bold rounded-l-full';
                  } else if (isEnd) {
                    bgClass = 'bg-[#2B5CE0] text-white font-bold rounded-r-full';
                  } else if (isBetween) {
                    bgClass = 'bg-[#2B5CE0]/30 text-white font-semibold rounded-none w-full border-y border-[#2B5CE0]/20';
                  } else {
                    bgClass += ' font-semibold';
                  }

                  days.push(
                    <button
                      key={d}
                      type="button"
                      disabled={isPast}
                      aria-label={cellDate.toLocaleDateString('en-IN', { dateStyle: 'full' })}
                      aria-pressed={Boolean(isStart || isEnd)}
                      onClick={() => handleDateClick(formattedDate)}
                      className={`h-10 w-full min-w-0 sm:h-11 flex items-center justify-center text-sm transition-all ${bgClass}`}
                    >
                      {d}
                    </button>
                  );
                }

                return (
                  <>
                    <div className="flex justify-between items-center mb-6 px-2">
                      <h3 className="font-bold text-[17px] text-white">
                        {currentMonth.toLocaleString('default', { month: 'long' })} {year}
                      </h3>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setCurrentMonth(new Date(year, month - 1))}
                          className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-800 transition-colors text-gray-400"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCurrentMonth(new Date(year, month + 1))}
                          className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-800 transition-colors text-gray-400"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-7 gap-y-1 gap-x-0 mb-6 justify-items-center">
                      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, i) => (
                        <div key={i} className="h-10 w-full min-w-0 sm:h-11 flex items-center justify-center text-[11px] text-gray-500 font-semibold mb-2">
                          {day}
                        </div>
                      ))}
                      {days}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>

        <div className="p-4 bg-[#2A2A2A] border-t border-gray-700 flex items-center justify-between gap-3">
          <div className="text-xs text-gray-400 truncate flex-1 min-w-0 pr-2">
            {searchMode === null ? (
              <span className="text-white font-medium">Slide What? left or right</span>
            ) : searchMode === 'pooling' ? (
              !isPoolingWhereValid ? (
                <span className="text-white font-medium">Enter From &amp; To</span>
              ) : !isPoolingWhenValid ? (
                <span className="text-white font-medium">Pick a date</span>
              ) : (
                <span className="text-white truncate font-medium">
                  {fromLocation} → {toLocation} &bull; {formatDateDisplay(poolDate)}
                </span>
              )
            ) : !isWhatValid ? (
              <span className="text-white font-medium">Select vehicle</span>
            ) : !isWhereValid ? (
              <span className="text-white font-medium">Enter location</span>
            ) : !isWhenValid ? (
              <span className="text-white font-medium">Pick a date</span>
            ) : (
              <span className="text-white truncate font-medium">
                {location} &bull; {formatDateDisplay(startDate)}{endDate !== startDate ? ` – ${formatDateDisplay(endDate)}` : ''}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={!isFormValid}
            onClick={(e) => {
              (e.currentTarget as HTMLButtonElement).blur();
              handleSearch();
            }}
            className={`font-semibold py-3 px-6 rounded-xl flex items-center gap-2 transition-all duration-150 text-sm shrink-0 ${
              isFormValid
                ? 'bg-[#2B5CE0] hover:bg-blue-600 active:scale-[0.985] text-white cursor-pointer shadow-md shadow-black/40'
                : 'bg-[#242424] text-gray-500 cursor-not-allowed opacity-40 border border-gray-700 shadow-none'
            }`}
            aria-disabled={!isFormValid}
          >
            {searchMode === null
              ? 'Search'
              : searchMode === 'pooling'
              ? 'Search Rides'
              : `Search ${vehicleType === 'bikes' ? 'Bikes' : vehicleType === 'cars' ? 'Cars' : 'Vehicles'}`}
          </button>
        </div>
      </div>
    </div>
  );
}
