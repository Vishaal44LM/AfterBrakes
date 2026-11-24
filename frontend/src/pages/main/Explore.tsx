import { lazy, startTransition, Suspense, useState, useEffect, useRef } from 'react';
import { SlidersHorizontal, Search, Calendar } from 'lucide-react';
import SearchModal from '../../components/explore/SearchModal';
import FilterModal from '../../components/explore/FilterModal';
import DealerCard from '../../components/explore/DealerCard';
import DealerView from '../../components/explore/DealerView';
import CarDetailModal from '../../components/explore/CarDetailModal';
import type { Car } from '../../components/explore/CarCard';
import type { Dealer } from '../../services/exploreService';
import { searchDealers } from '../../services/exploreService';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import { ExploreResultsSkeleton, useDelayedLoading } from '../../components/common/Skeletons';
import heroArtwork from '../../../public/assets/explore-truck.webp?inline';

const BookingModal = lazy(() => import('../../components/explore/BookingModal'));

// Keep the current tab's catalog available across route changes.
let recentDealers: Dealer[] | undefined;

export default function Explore() {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const openSearch = () => setIsSearchOpen(true);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  
  const [location, setLocation] = useState(() => sessionStorage.getItem('explore_location') || '');
  const [startDate, setStartDate] = useState(() => sessionStorage.getItem('explore_startDate') || '');
  const [endDate, setEndDate] = useState(() => sessionStorage.getItem('explore_endDate') || '');
  const [startTime, setStartTime] = useState(() => sessionStorage.getItem('explore_startTime') || '');
  const [endTime, setEndTime] = useState(() => sessionStorage.getItem('explore_endTime') || '');
  const [vehicleType, setVehicleType] = useState<'cars' | 'bikes'>(() => {
    return (sessionStorage.getItem('explore_vehicle_type') as 'cars' | 'bikes') || 
           (localStorage.getItem('ab_search_vehicle_type') as 'cars' | 'bikes') || 
           'cars';
  });
  const [filters, setFilters] = useState<any>(() => JSON.parse(sessionStorage.getItem('explore_filters') || '{}'));
  
  const [dealers, setDealers] = useState<Dealer[]>(() => recentDealers ?? []);
  const [loading, setLoading] = useState(false);
  const searchRequest = useRef<AbortController | null>(null);
  const [searchError, setSearchError] = useState(false);
  const showSkeleton = useDelayedLoading(loading, 300);
  const [hasSearched, setHasSearched] = useState(() => sessionStorage.getItem('explore_hasSearched') === 'true');

  // Synchronize vehicleType from sessionStorage/localStorage when modals change
  useEffect(() => {
    const stored = (sessionStorage.getItem('explore_vehicle_type') as 'cars' | 'bikes') || 
                   (localStorage.getItem('ab_search_vehicle_type') as 'cars' | 'bikes') || 
                   'cars';
    if (stored !== vehicleType) {
      setVehicleType(stored);
    }
  }, [isSearchOpen, isFilterOpen]);

  async function loadResults(
    loc: string,
    start: string,
    end: string,
    activeFilters: Record<string, unknown>,
    coords?: { lat: number; lng: number },
    background = false,
  ) {
    searchRequest.current?.abort();
    const request = new AbortController();
    searchRequest.current = request;
    if (!background) setLoading(true);
    setSearchError(false);
    try {
      const results = await searchDealers(loc, start, end, activeFilters, coords, request.signal);
      if (request.signal.aborted) return;
      recentDealers = results;
      startTransition(() => {
        setDealers(results);
        setLoading(false);
      });
    } catch {
      if (!request.signal.aborted) {
        setSearchError(true);
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    if (location && startDate && endDate && hasSearched) {
      void loadResults(location, startDate, endDate, { ...filters, vehicleType, startTime, endTime }, undefined, recentDealers !== undefined);
    }
    return () => searchRequest.current?.abort();
  }, []);

  useEffect(() => {
    sessionStorage.setItem('explore_location', location);
    sessionStorage.setItem('explore_startDate', startDate);
    sessionStorage.setItem('explore_endDate', endDate);
    sessionStorage.setItem('explore_startTime', startTime);
    sessionStorage.setItem('explore_endTime', endTime);
    sessionStorage.setItem('explore_filters', JSON.stringify(filters));
    sessionStorage.setItem('explore_hasSearched', hasSearched.toString());
  }, [location, startDate, endDate, startTime, endTime, filters, hasSearched]);

  const [selectedDealer, setSelectedDealer] = useState<Dealer | null>(null);
  const [detailCar, setDetailCar] = useState<Car | null>(null);
  const [bookingCar, setBookingCar] = useState<Car | null>(null);

  const performSearch = async (
    loc: string, 
    start: string, 
    end: string, 
    sTime: string = startTime, 
    eTime: string = endTime, 
    activeFilters: any = filters,
    userCoords?: { lat: number; lng: number },
    vType: 'cars' | 'bikes' = vehicleType
  ) => {
    setLocation(loc);
    if (loc) {
      const previousLocation = localStorage.getItem('ab_search_location');
      if (previousLocation?.trim().toLowerCase() !== loc.trim().toLowerCase()) {
        localStorage.removeItem('ab_search_lat');
        localStorage.removeItem('ab_search_lng');
      }
      localStorage.setItem('ab_search_location', loc);
      localStorage.setItem('userLocation', loc);
    }
    if (userCoords) {
      localStorage.setItem('ab_search_lat', userCoords.lat.toString());
      localStorage.setItem('ab_search_lng', userCoords.lng.toString());
    }
    setStartDate(start);
    setEndDate(end);
    setStartTime(sTime);
    setEndTime(eTime);
    setHasSearched(true);
    setVehicleType(vType);
    sessionStorage.setItem('explore_vehicle_type', vType);
    
    if (!loc || !start || !end) {
      return; // Wait for full criteria
    }

    await loadResults(loc, start, end, { ...activeFilters, vehicleType: vType, startTime: sTime, endTime: eTime }, userCoords);
  };

  const handleApplyFilters = (newFilters: any) => {
    setFilters(newFilters);
    setIsFilterOpen(false);
    if (location && startDate && endDate) {
      performSearch(location, startDate, endDate, startTime, endTime, newFilters, undefined, vehicleType);
    }
  };

  const formatDateDisplay = () => {
    if (!startDate) return 'Select dates';
    if (endDate && endDate !== startDate) {
      return `${formatDateDDMMYYYY(startDate)} – ${formatDateDDMMYYYY(endDate)}`;
    }
    return formatDateDDMMYYYY(startDate);
  };

  const formatTimeDisplay = () => {
    if (!startDate || !startTime) return '';
    if (endTime && endTime !== startTime) {
      return `• ${startTime} – ${endTime}`;
    }
    return `• ${startTime}`;
  };

  const getDaysCount = () => {
    if (!startDate || !endDate) return 1;
    const [y1, m1, d1] = startDate.split('-').map(Number);
    const [y2, m2, d2] = endDate.split('-').map(Number);
    const t1 = new Date(y1, m1 - 1, d1).getTime();
    const t2 = new Date(y2, m2 - 1, d2).getTime();
    return Math.max(1, Math.round((t2 - t1) / (1000 * 3600 * 24)));
  };

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-white">
      {/* Sticky Header - only shown when searched */}
      {hasSearched && (
        <div 
          className="sticky top-0 z-40 bg-[#1E1E1E]/95 backdrop-blur-md px-5 pb-3 border-b border-gray-800"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <div className="max-w-md mx-auto w-full space-y-2 sm:space-y-0">
            {!location || !startDate || !endDate ? (
              /* Single Search Bar on Find your ride page */
              <div className="flex justify-center">
                <button 
                  onClick={openSearch}
                  className="bg-[#2A2A2A] border border-gray-700 rounded-full px-8 py-3 flex items-center justify-center gap-3 shadow-lg hover:bg-[#333333] active:scale-[0.985] transition-all duration-150 h-14 min-w-[200px] cursor-pointer group"
                >
                  <Search size={22} className="text-white shrink-0" />
                  <span className="text-gray-200 font-semibold text-base tracking-wide">
                    Search
                  </span>
                </button>
              </div>
            ) : (
              /* Header Bar: Date/Time Pill & Filters Button centered */
              <div className="flex items-center justify-center gap-2.5">
                {/* Separate Card for Date & Time */}
                <button 
                  onClick={openSearch}
                  className="bg-[#2A2A2A] border border-gray-700 rounded-full px-4 py-2 flex items-center justify-center gap-2 shadow-lg transition-all duration-150 hover:bg-[#333333] active:scale-[0.985] h-12 min-w-0 group cursor-pointer"
                >
                  <Calendar size={17} className="text-white shrink-0" />
                  <span className="text-gray-200 font-semibold text-xs sm:text-sm truncate">
                    {formatDateDisplay()}
                  </span>
                  {formatTimeDisplay() && (
                    <span className="text-white font-medium text-xs whitespace-nowrap shrink-0">
                      {formatTimeDisplay()}
                    </span>
                  )}
                  {startDate && endDate && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#1E1E1E] text-gray-300 border border-gray-700 shrink-0 ml-1">
                      {getDaysCount()}d
                    </span>
                  )}
                </button>

                {/* Filters Button */}
                <button 
                  onClick={(e) => {
                    (e.currentTarget as HTMLButtonElement).blur();
                    setIsFilterOpen(true);
                  }}
                  className="w-11 h-11 flex items-center justify-center text-gray-300 hover:text-white transition-all active:scale-[0.98] shrink-0 cursor-pointer"
                  aria-label="Filters"
                >
                  <SlidersHorizontal size={20} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      
      {/* Main Content Area */}
      <div 
        className="max-w-md mx-auto w-full px-5 py-4 pb-8"
        style={!hasSearched ? { paddingTop: 'calc(env(safe-area-inset-top, 0px) + 2rem)' } : undefined}
      >
        {!hasSearched ? (
          <div className="flex flex-col items-center justify-center min-h-[70vh] text-center px-4 select-none">
            <div className="relative w-full max-w-[290px] sm:max-w-[320px] aspect-[700/430] flex items-center justify-center mb-6 select-none">
              <svg
                viewBox="0 0 700 430"
                className="absolute inset-0 w-full h-full pointer-events-none"
                role="img"
                aria-label="Find your ride"
                data-search-open={isSearchOpen}
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  <image id="explore-truck-art" href={heroArtwork} width="700" height="430" />
                  <path id="explore-truck-outline" d="M117 213 237 202 248 142 258 132 415 132 450 190 462 200 575 210 587 240 584 361 114 361Z" />
                  <mask id="explore-truck-ground" maskUnits="userSpaceOnUse" x="0" y="0" width="700" height="430">
                    <rect width="700" height="430" fill="white" />
                    <use href="#explore-truck-outline" fill="black" />
                  </mask>
                  <clipPath id="explore-truck-body">
                    <use href="#explore-truck-outline" />
                  </clipPath>
                  <clipPath id="explore-truck-rear-tyre">
                    <circle cx="174" cy="317" r="23" />
                  </clipPath>
                  <clipPath id="explore-truck-front-tyre">
                    <circle cx="388" cy="320" r="25" />
                  </clipPath>
                </defs>

                <use href="#explore-truck-art" mask="url(#explore-truck-ground)" />
                <g className="explore-truck-bounce">
                  <use href="#explore-truck-art" clipPath="url(#explore-truck-body)" />
                  <g clipPath="url(#explore-truck-rear-tyre)">
                    <use href="#explore-truck-art" className="explore-truck-spin" style={{ transformOrigin: '174px 317px' }} />
                  </g>
                  <g clipPath="url(#explore-truck-front-tyre)">
                    <use href="#explore-truck-art" className="explore-truck-spin" style={{ transformOrigin: '388px 320px' }} />
                  </g>
                </g>

                {/* Left spark quotes - perfectly symmetric */}
                <line x1="106" y1="48" x2="132" y2="68" stroke="white" strokeWidth="7" strokeLinecap="round" />
                <line x1="102" y1="86" x2="132" y2="86" stroke="white" strokeWidth="7" strokeLinecap="round" />

                {/* Right spark quotes - perfectly symmetric */}
                <line x1="610" y1="48" x2="584" y2="68" stroke="white" strokeWidth="7" strokeLinecap="round" />
                <line x1="614" y1="86" x2="584" y2="86" stroke="white" strokeWidth="7" strokeLinecap="round" />

                {/* Vibrant Blue Card with Smooth Rounded Edges */}
                <rect x="148" y="22" width="420" height="104" rx="26" fill="#2B5CE0" />

                {/* Razor-Sharp Vector Text */}
                <text
                  x="358"
                  y="86"
                  fill="white"
                  fontFamily="Manrope, sans-serif"
                  fontSize="38"
                  fontWeight="800"
                  textAnchor="middle"
                  letterSpacing="-0.01em"
                >
                  ₹0 platform fee
                </text>
              </svg>
            </div>

            {/* Find your ride . Title */}
            <h1 className="text-[32px] sm:text-4xl font-bold mb-7 text-white tracking-tight">
              Find your ride <span className="inline-block">.</span>
            </h1>

            {/* Pill Search Button */}
            <button 
              onClick={openSearch}
              className="bg-[#242424] hover:bg-[#2C2C2C] border border-white/10 rounded-full px-8 py-3.5 flex items-center justify-center gap-3 shadow-2xl active:scale-[0.985] transition-all duration-150 min-w-[210px] cursor-pointer group"
            >
              <Search size={20} className="text-white shrink-0" />
              <span className="text-white font-medium text-base tracking-wide">
                Search
              </span>
            </button>
          </div>
        ) : (
          <>
            {/* Search Criteria Validation */}
            {(!location || !startDate || !endDate) ? (
              <div className="text-center pt-20">
                <p className="text-gray-400 text-lg">Please select a location and both pickup and return dates.</p>
                <button 
                  onClick={openSearch}
                  className="mt-4 text-[#2B5CE0] font-bold underline"
                >
                  Complete Search Criteria
                </button>
              </div>
            ) : (
              <>
                {showSkeleton ? (
                  <ExploreResultsSkeleton />
                ) : (
                  <>
                    <div className="mb-4">
                      <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-0.5">Available near</span>
                      <h2 className="text-base sm:text-lg font-bold text-white leading-snug">{location}</h2>
                    </div>
                    
                    {searchError && (
                      <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-gray-700 px-3 py-2 text-sm text-gray-300">
                        Could not load search results.
                        <button type="button" onClick={() => void performSearch(location, startDate, endDate)} className="font-semibold text-blue-400">
                          Retry
                        </button>
                      </div>
                    )}
                    {dealers.length === 0 && (searchError || loading) ? null : dealers.length === 0 ? (
                      <div className="text-center bg-[#2A2A2A] rounded-2xl py-8 px-6 border border-gray-700 max-w-md mx-auto">
                        <h3 className="text-xl font-bold mb-2 text-white">
                          {vehicleType === 'bikes' ? 'No bike rentals found' : 'No car dealers found'}
                        </h3>
                        <p className="text-sm text-gray-400 leading-relaxed">
                          Try changing your location, dates, or filters.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-4">
                        {dealers.map(dealer => (
                          <DealerCard 
                            key={dealer.id} 
                            dealer={dealer}
                            onClick={() => setSelectedDealer(dealer)} 
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>

      <SearchModal 
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        initialVehicleType={vehicleType}
        onSearch={(loc, start, end, sTime, eTime, coords, vType) => {
          const resolvedType = vType || vehicleType;
          if (vType) {
            sessionStorage.setItem('explore_vehicle_type', vType);
            setVehicleType(vType);
            if (vType !== vehicleType) {
              setFilters((prev: any) => ({
                ...prev,
                seats: '',
                manufacturer: '',
                model: '',
                maxPrice: vType === 'bikes' ? 5000 : 20000
              }));
            }
          }
          performSearch(loc, start, end, sTime || '', eTime || '', filters, coords, resolvedType);
        }}
      />

      <FilterModal 
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        onApply={handleApplyFilters}
        currentFilters={filters}
        vehicleType={vehicleType}
      />

      {selectedDealer && (
        <DealerView 
          dealer={dealers.find(dealer => dealer.id === selectedDealer.id) || selectedDealer}
          onBack={() => setSelectedDealer(null)}
          onCarClick={(car) => setDetailCar(car)}
        />
      )}

      {detailCar && !bookingCar && (
        <CarDetailModal 
          car={detailCar}
          onClose={() => setDetailCar(null)}
          onBook={() => {
            setBookingCar(detailCar);
          }}
        />
      )}

      {bookingCar && (
        <Suspense fallback={<div role="status" className="fixed inset-x-0 bottom-0 z-50 bg-[#242424] p-4 text-center text-sm text-gray-200">Loading booking…</div>}>
          <BookingModal car={bookingCar} startDate={startDate} endDate={endDate} startTime={startTime} endTime={endTime} onClose={() => setBookingCar(null)} />
        </Suspense>
      )}
    </div>
  );
}
