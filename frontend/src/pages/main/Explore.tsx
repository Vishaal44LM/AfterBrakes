import { useState, useEffect } from 'react';
import { SlidersHorizontal, Search } from 'lucide-react';
import SearchModal from '../../components/explore/SearchModal';
import FilterModal from '../../components/explore/FilterModal';
import DealerCard from '../../components/explore/DealerCard';
import DealerView from '../../components/explore/DealerView';
import CarDetailModal from '../../components/explore/CarDetailModal';
import type { Car } from '../../components/explore/CarCard';
import type { Dealer } from '../../services/exploreService';
import BookingModal from '../../components/explore/BookingModal';
import { searchDealers } from '../../services/exploreService';

export default function Explore() {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  
  const [location, setLocation] = useState(() => sessionStorage.getItem('explore_location') || '');
  const [startDate, setStartDate] = useState(() => sessionStorage.getItem('explore_startDate') || '');
  const [endDate, setEndDate] = useState(() => sessionStorage.getItem('explore_endDate') || '');
  const [startTime, setStartTime] = useState(() => sessionStorage.getItem('explore_startTime') || '9:00 AM');
  const [endTime, setEndTime] = useState(() => sessionStorage.getItem('explore_endTime') || '6:00 PM');
  const [filters, setFilters] = useState<any>(() => JSON.parse(sessionStorage.getItem('explore_filters') || '{}'));
  
  const [dealers, setDealers] = useState<Dealer[]>(() => JSON.parse(sessionStorage.getItem('explore_dealers') || '[]'));
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(() => sessionStorage.getItem('explore_hasSearched') === 'true');

  useEffect(() => {
    sessionStorage.setItem('explore_location', location);
    sessionStorage.setItem('explore_startDate', startDate);
    sessionStorage.setItem('explore_endDate', endDate);
    sessionStorage.setItem('explore_startTime', startTime);
    sessionStorage.setItem('explore_endTime', endTime);
    sessionStorage.setItem('explore_filters', JSON.stringify(filters));
    sessionStorage.setItem('explore_dealers', JSON.stringify(dealers));
    sessionStorage.setItem('explore_hasSearched', hasSearched.toString());
  }, [location, startDate, endDate, startTime, endTime, filters, dealers, hasSearched]);

  const [selectedDealer, setSelectedDealer] = useState<Dealer | null>(null);
  const [detailCar, setDetailCar] = useState<Car | null>(null);
  const [bookingCar, setBookingCar] = useState<Car | null>(null);

  const performSearch = async (
    loc: string, 
    start: string, 
    end: string, 
    sTime: string = startTime, 
    eTime: string = endTime, 
    activeFilters: any = filters
  ) => {
    setLocation(loc);
    setStartDate(start);
    setEndDate(end);
    setStartTime(sTime);
    setEndTime(eTime);
    setHasSearched(true);
    
    if (!loc || !start || !end) {
      return; // Wait for full criteria
    }

    setLoading(true);
    try {
      const results = await searchDealers(loc, start, end, activeFilters);
      setDealers(results);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleApplyFilters = (newFilters: any) => {
    setFilters(newFilters);
    setIsFilterOpen(false);
    if (location && startDate && endDate) {
      performSearch(location, startDate, endDate, startTime, endTime, newFilters);
    }
  };

  const formatSearchLabel = () => {
    if (!location) return 'Start searching';
    let label = location;
    if (startDate) {
      const s = new Date(startDate);
      label += ` • ${s.getDate()} ${s.toLocaleString('default', { month: 'short' })}`;
      if (startTime) {
        label += ` (${startTime})`;
      }
    }
    return label;
  };

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-white">
      {/* Sticky Header */}
      <div className="sticky top-0 z-40 bg-[#1E1E1E]/95 backdrop-blur-md px-4 py-4 border-b border-gray-800">
        <div className="flex items-center justify-center gap-3 max-w-[360px] mx-auto">
          <button 
            onClick={() => setIsSearchOpen(true)}
            className="flex-1 bg-[#2A2A2A] border border-gray-700 rounded-full p-2 pl-4 pr-4 flex items-center shadow-lg transition-transform hover:bg-[#333333] active:scale-95 h-14"
          >
            <Search size={20} className="text-gray-400 mr-3 shrink-0" />
            <div className="flex items-center overflow-hidden w-full h-full">
              <span className="text-gray-200 font-semibold truncate text-[15px] w-full text-left">{formatSearchLabel()}</span>
            </div>
          </button>
          
          <button 
            onClick={() => setIsFilterOpen(true)}
            className="w-14 h-14 bg-[#2A2A2A] border border-gray-700 rounded-full flex items-center justify-center shadow-lg text-gray-200 hover:bg-[#333333] transition-colors shrink-0"
          >
            <SlidersHorizontal size={20} />
          </button>
        </div>
      </div>
      
      {/* Main Content Area */}
      <div className="p-4 sm:p-6 pb-8">
        {!hasSearched ? (
          <div className="flex flex-col items-center justify-center pt-24 text-center px-4">
            <h1 className="text-3xl sm:text-4xl font-bold mb-4">Find your ride</h1>
            <p className="text-gray-400 mb-8 max-w-sm">Search by location and dates to find the best rental cars near you.</p>
            <button 
              onClick={() => setIsSearchOpen(true)}
              className="bg-[#2B5CE0] hover:bg-blue-700 text-white font-bold py-3.5 px-8 rounded-full transition-colors shadow-lg"
            >
              Start searching
            </button>
          </div>
        ) : (
          <>
            {/* Search Criteria Validation */}
            {(!location || !startDate || !endDate) ? (
              <div className="text-center pt-20">
                <p className="text-gray-400 text-lg">Please select a location and both pickup and return dates.</p>
                <button 
                  onClick={() => setIsSearchOpen(true)}
                  className="mt-4 text-[#2B5CE0] font-bold underline"
                >
                  Complete Search Criteria
                </button>
              </div>
            ) : (
              <>
                {loading ? (
                  <div className="flex justify-center items-center h-64">
                    <div className="w-10 h-10 border-4 border-gray-600 border-t-[#2B5CE0] rounded-full animate-spin" />
                  </div>
                ) : (
                  <>
                    <div className="mb-6">
                      <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest block mb-1">Available near</span>
                      <h2 className="text-2xl font-bold text-white leading-tight">{location}</h2>
                    </div>
                    
                    {dealers.length === 0 ? (
                      <div className="text-center pt-16 bg-[#2A2A2A] rounded-2xl p-8 border border-gray-700">
                        <h3 className="text-xl font-bold mb-2">No car dealers found</h3>
                        <p className="text-gray-400 mb-6">Try changing your location, dates, or filters.</p>
                        <button 
                          onClick={() => { setIsFilterOpen(true); setIsSearchOpen(false); }}
                          className="bg-[#2B5CE0] hover:bg-blue-600 text-white font-semibold py-2.5 px-6 rounded-lg transition-colors"
                        >
                          Change Filters
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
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
        onSearch={(loc, start, end, sTime, eTime) => performSearch(loc, start, end, sTime || '9:00 AM', eTime || '6:00 PM')}
      />

      <FilterModal 
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        onApply={handleApplyFilters}
      />

      {selectedDealer && (
        <DealerView 
          dealer={selectedDealer}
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
        <BookingModal 
          car={bookingCar}
          startDate={startDate}
          endDate={endDate}
          startTime={startTime}
          endTime={endTime}
          onClose={() => setBookingCar(null)}
        />
      )}
    </div>
  );
}
