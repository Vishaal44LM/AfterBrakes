import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { SlidersHorizontal, Search, Calendar, ShieldCheck, Clock, MapPin, Phone, Mail, ChevronRight } from 'lucide-react';
import SearchModal from '../../components/explore/SearchModal';
import FilterModal from '../../components/explore/FilterModal';
import DealerCard from '../../components/explore/DealerCard';
import DealerView from '../../components/explore/DealerView';
import CarDetailModal from '../../components/explore/CarDetailModal';
import type { Car } from '../../components/explore/CarCard';
import type { Dealer } from '../../services/exploreService';
import BookingModal from '../../components/explore/BookingModal';
import { searchDealers } from '../../services/exploreService';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import { ExploreResultsSkeleton, useDelayedLoading } from '../../components/common/Skeletons';

interface FeaturedVehicleItem {
  id: string;
  name: string;
  type: 'cars' | 'bikes';
  image: string;
  pricePerDay: number;
  specs: string;
  deposit: number;
}

const FEATURED_CATALOG: FeaturedVehicleItem[] = [
  {
    id: 'f1',
    name: 'Maruti Suzuki Swift VXi',
    type: 'cars',
    image: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&q=80&w=600',
    pricePerDay: 1499,
    specs: 'Manual • 5 Seater • Petrol',
    deposit: 2000,
  },
  {
    id: 'f2',
    name: 'Hyundai i20 Sportz',
    type: 'cars',
    image: 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&q=80&w=600',
    pricePerDay: 1799,
    specs: 'Automatic • 5 Seater • Petrol',
    deposit: 2000,
  },
  {
    id: 'f3',
    name: 'Mahindra Thar 4x4 Hardtop',
    type: 'cars',
    image: 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&q=80&w=600',
    pricePerDay: 2999,
    specs: 'Manual • 4 Seater • Diesel 4WD',
    deposit: 3000,
  },
  {
    id: 'f4',
    name: 'Honda Activa 6G',
    type: 'bikes',
    image: '/assets/scooty-select.png',
    pricePerDay: 499,
    specs: 'Automatic • 110cc • 2 Helmets Included',
    deposit: 1000,
  },
  {
    id: 'f5',
    name: 'Royal Enfield Hunter 350',
    type: 'bikes',
    image: '/assets/bike-select.png',
    pricePerDay: 899,
    specs: 'Manual • 350cc Cruiser • Dual ABS',
    deposit: 1500,
  },
  {
    id: 'f6',
    name: 'Yamaha MT-15 V2',
    type: 'bikes',
    image: '/assets/bike-select.png',
    pricePerDay: 999,
    specs: 'Manual • 155cc Sport • Liquid Cooled',
    deposit: 1500,
  },
];

export default function Explore() {
  const navigate = useNavigate();
  const [catalogCategory, setCatalogCategory] = useState<'cars' | 'bikes'>('cars');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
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
  
  const [dealers, setDealers] = useState<Dealer[]>(() => {
    try {
      const raw = sessionStorage.getItem('explore_dealers');
      const sStart = sessionStorage.getItem('explore_startDate');
      const sEnd = sessionStorage.getItem('explore_endDate');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];

      let list = parsed.filter((d: any) => d.id !== 'd1' && d.id !== 'd2' && d.id !== 'd3' && !d.name?.includes('Chennai City Motors') && !d.name?.includes('Anna Nagar Rentals') && !d.name?.includes('Nandhi Speed Rentals'));

      list = list.map((d: any) => ({
        ...d,
        cars: Array.isArray(d.cars) ? d.cars.filter((c: any) => {
          if (String(c.availabilityStatus || '').toUpperCase() === 'MAINTENANCE') return false;
          if (sStart && sEnd && c.isBooked) return false;
          return true;
        }) : []
      })).filter((d: any) => d.cars.length > 0);

      return list;
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(false);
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

  // On mount: if user had already searched, trigger fresh search to ensure data is updated
  useEffect(() => {
    if (location && startDate && endDate && hasSearched) {
      setLoading(true);
      searchDealers(location, startDate, endDate, { ...filters, vehicleType }).then(results => {
        setDealers(results);
      }).catch(console.error).finally(() => setLoading(false));
    }
  }, []);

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
    activeFilters: any = filters,
    userCoords?: { lat: number; lng: number },
    vType: 'cars' | 'bikes' = vehicleType
  ) => {
    setLocation(loc);
    if (loc) {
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

    setLoading(true);
    try {
      const results = await searchDealers(loc, start, end, { ...activeFilters, vehicleType: vType }, userCoords);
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
        <div className="sticky top-0 z-40 bg-[#1E1E1E]/95 backdrop-blur-md px-5 py-3.5 border-b border-gray-800">
          <div className="max-w-md mx-auto w-full space-y-2 sm:space-y-0">
            {!location || !startDate || !endDate ? (
              /* Single Search Bar on Find your ride page */
              <div className="flex justify-center">
                <button 
                  onClick={() => setIsSearchOpen(true)}
                  className="bg-[#2A2A2A] border border-gray-700 rounded-full px-8 py-3 flex items-center justify-center gap-3 shadow-lg hover:bg-[#333333] active:scale-95 h-14 min-w-[200px] cursor-pointer group"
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
                  onClick={() => setIsSearchOpen(true)}
                  className="bg-[#2A2A2A] border border-gray-700 rounded-full px-4 py-2 flex items-center justify-center gap-2 shadow-lg transition-transform hover:bg-[#333333] active:scale-95 h-12 min-w-0 group cursor-pointer"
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
                  onClick={() => setIsFilterOpen(true)}
                  className="w-11 h-11 flex items-center justify-center text-gray-300 hover:text-white transition-colors shrink-0 cursor-pointer"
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
      <div className="max-w-md mx-auto w-full px-5 py-4 pb-8">
        {!hasSearched ? (
          <div className="space-y-8 pt-4 pb-12">
            {/* Hero Search Section */}
            <div className="flex flex-col items-center justify-center text-center px-4 pt-4">
              <span className="text-xs uppercase tracking-widest text-[#4E80EE] font-bold mb-2">
                Self-Drive Car &amp; Bike Rentals
              </span>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-white leading-tight mb-2">
                Find your ride<span className="text-[#2B5CE0]">.</span>
              </h1>
              <p className="text-xs text-gray-400 max-w-xs mb-6">
                Verified self-drive cars and two-wheelers across Chennai with transparent daily pricing and doorstep delivery.
              </p>
              <button 
                onClick={() => setIsSearchOpen(true)}
                className="bg-[#2A2A2A] border border-gray-700 rounded-full px-8 py-3 flex items-center justify-center gap-3 shadow-xl hover:bg-[#333333] active:scale-95 h-14 min-w-[220px] cursor-pointer group transition-all"
              >
                <Search size={22} className="text-white shrink-0" />
                <span className="text-gray-200 font-semibold text-base tracking-wide">
                  Search by Location &amp; Date
                </span>
              </button>
            </div>

            {/* Featured Fleet & Pricing Catalog (Cashfree Compliant) */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-white tracking-tight">Featured Fleet &amp; Pricing</h2>
                  <p className="text-[11px] text-gray-400">Transparent daily rates • Zero hidden charges</p>
                </div>
                {/* Category toggle */}
                <div className="flex bg-[#111111] p-1 rounded-xl border border-gray-800">
                  <button
                    onClick={() => setCatalogCategory('cars')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                      catalogCategory === 'cars' ? 'bg-[#2B5CE0] text-white' : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    Cars
                  </button>
                  <button
                    onClick={() => setCatalogCategory('bikes')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                      catalogCategory === 'bikes' ? 'bg-[#2B5CE0] text-white' : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    Bikes
                  </button>
                </div>
              </div>

              {/* Vehicle Cards Grid */}
              <div className="grid grid-cols-1 gap-3.5">
                {FEATURED_CATALOG.filter(v => v.type === catalogCategory).map((item) => (
                  <div 
                    key={item.id}
                    className="bg-[#141414] border border-gray-800 rounded-2xl p-4 flex flex-col gap-3 hover:border-gray-700 transition-colors"
                  >
                    <div className="flex gap-3.5 items-center">
                      <div className="w-24 h-20 bg-[#1A1A1A] rounded-xl overflow-hidden shrink-0 flex items-center justify-center p-1 border border-gray-800">
                        <img 
                          src={item.image} 
                          alt={item.name} 
                          className="w-full h-full object-contain"
                          loading="lazy"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-[10px] font-bold text-[#4E80EE] uppercase tracking-wider block mb-0.5">
                          {item.type === 'cars' ? 'Self-Drive Car' : 'Self-Drive Two-Wheeler'}
                        </span>
                        <h3 className="text-sm font-bold text-white truncate">{item.name}</h3>
                        <p className="text-[11px] text-gray-400 mt-0.5">{item.specs}</p>
                        <p className="text-[10px] text-gray-500 mt-1">
                          Security Deposit: <span className="text-gray-300 font-medium">₹{item.deposit.toLocaleString()} (100% Refundable)</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-gray-800/80">
                      <div>
                        <span className="text-base font-extrabold text-white">₹{item.pricePerDay.toLocaleString()}</span>
                        <span className="text-xs text-gray-400 font-normal"> / day</span>
                      </div>
                      <button
                        onClick={() => {
                          setVehicleType(item.type);
                          setIsSearchOpen(true);
                        }}
                        className="bg-[#2B5CE0] hover:bg-[#254fc7] text-white text-xs font-semibold px-4 py-2 rounded-xl active:scale-95 transition-all"
                      >
                        Book Now
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Why After Brakes Trust Strip */}
            <div className="grid grid-cols-3 gap-2 pt-2">
              <div className="bg-[#111111] border border-gray-800/80 rounded-xl p-3 text-center">
                <ShieldCheck size={18} className="text-[#4E80EE] mx-auto mb-1.5" />
                <span className="text-[10px] font-bold text-white block leading-tight">100% Refundable</span>
                <span className="text-[9px] text-gray-400">Security Deposit</span>
              </div>
              <div className="bg-[#111111] border border-gray-800/80 rounded-xl p-3 text-center">
                <Clock size={18} className="text-[#4E80EE] mx-auto mb-1.5" />
                <span className="text-[10px] font-bold text-white block leading-tight">Doorstep Delivery</span>
                <span className="text-[9px] text-gray-400">On-time Handover</span>
              </div>
              <div className="bg-[#111111] border border-gray-800/80 rounded-xl p-3 text-center">
                <MapPin size={18} className="text-[#4E80EE] mx-auto mb-1.5" />
                <span className="text-[10px] font-bold text-white block leading-tight">Verified Hosts</span>
                <span className="text-[9px] text-gray-400">Across Chennai</span>
              </div>
            </div>

            {/* Merchant Compliance & Legal Footer */}
            <div className="bg-[#111111] border border-gray-800 rounded-2xl p-5 space-y-4 text-left">
              <div>
                <span className="text-xs font-bold text-white block tracking-tight">After Brakes</span>
                <span className="text-[11px] text-gray-400 block mt-0.5">
                  Operated by <strong className="text-gray-200">THENNARASU VISHAAL</strong> (Trade Name: After Brakes)
                </span>
                <span className="text-[10px] text-gray-500 block mt-0.5">
                  Specific Line of Business: Self-Drive Car &amp; Two-Wheeler Rental Marketplace
                </span>
              </div>

              <div className="grid grid-cols-1 gap-1.5 text-[11px] text-gray-400 pt-2 border-t border-gray-800">
                <div className="flex items-center gap-2">
                  <Phone size={13} className="text-[#4E80EE] shrink-0" />
                  <span>Helpline: <strong className="text-gray-200">+91 7305260551</strong> (Mon–Sun 9AM–9PM)</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail size={13} className="text-[#4E80EE] shrink-0" />
                  <span>Official Support: <strong className="text-gray-200">afterbrakes@gmail.com</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin size={13} className="text-[#4E80EE] shrink-0" />
                  <span>Registered Office: Chennai, Tamil Nadu - 600099, India</span>
                </div>
              </div>

              {/* Policy Links */}
              <div className="pt-2 border-t border-gray-800 grid grid-cols-2 gap-2 text-xs">
                <button
                  onClick={() => navigate('/legal?tab=terms')}
                  className="text-left text-gray-400 hover:text-white py-1 flex items-center justify-between"
                >
                  <span>Terms &amp; Conditions</span>
                  <ChevronRight size={13} className="text-gray-600" />
                </button>
                <button
                  onClick={() => navigate('/legal?tab=privacy')}
                  className="text-left text-gray-400 hover:text-white py-1 flex items-center justify-between"
                >
                  <span>Privacy Policy</span>
                  <ChevronRight size={13} className="text-gray-600" />
                </button>
                <button
                  onClick={() => navigate('/legal?tab=refund')}
                  className="text-left text-gray-400 hover:text-white py-1 flex items-center justify-between"
                >
                  <span>Refund &amp; Cancellation</span>
                  <ChevronRight size={13} className="text-gray-600" />
                </button>
                <button
                  onClick={() => navigate('/legal?tab=contact')}
                  className="text-left text-gray-400 hover:text-white py-1 flex items-center justify-between"
                >
                  <span>Contact Us</span>
                  <ChevronRight size={13} className="text-gray-600" />
                </button>
              </div>
            </div>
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
                {showSkeleton ? (
                  <ExploreResultsSkeleton />
                ) : (
                  <>
                    <div className="mb-6">
                      <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest block mb-1">Available near</span>
                      <h2 className="text-2xl font-bold text-white leading-tight">{location}</h2>
                    </div>
                    
                    {dealers.length === 0 ? (
                      <div className="text-center bg-[#2A2A2A] rounded-2xl py-8 px-6 border border-gray-700 max-w-md mx-auto">
                        <h3 className="text-xl font-bold mb-2 text-white">
                          {vehicleType === 'bikes' ? 'No bike rentals found' : 'No car dealers found'}
                        </h3>
                        <p className="text-sm text-gray-400 leading-relaxed">
                          {vehicleType === 'bikes' 
                            ? 'Bike rentals are coming soon in your area! Check back shortly or browse available cars.' 
                            : 'Try changing your location, dates, or filters.'}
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
