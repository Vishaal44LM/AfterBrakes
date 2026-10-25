import { useState, useEffect } from 'react';
import axios from 'axios';
import { Navigation } from 'lucide-react';
import { fetchLiveUserLocation } from '../../services/deliveryService';
import { calculatePricingDuration } from '../../utils/pricing';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';

const PICKUP_TIME_OPTIONS = [
  '8:00 AM',
  '8:30 AM',
  '9:00 AM',
  '9:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:00 AM',
  '11:30 AM',
  '12:00 PM',
  '12:30 PM',
  '1:00 PM',
  '1:30 PM',
  '2:00 PM',
  '2:30 PM',
  '3:00 PM',
  '3:30 PM',
  '4:00 PM',
  '4:30 PM',
  '5:00 PM',
  '5:30 PM',
  '6:00 PM',
];

const RETURN_TIME_OPTIONS = [
  '8:00 AM',
  '8:30 AM',
  '9:00 AM',
  '9:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:00 AM',
  '11:30 AM',
  '12:00 PM',
  '12:30 PM',
  '1:00 PM',
  '1:30 PM',
  '2:00 PM',
  '2:30 PM',
  '3:00 PM',
  '3:30 PM',
  '4:00 PM',
  '4:30 PM',
  '5:00 PM',
  '5:30 PM',
  '6:00 PM',
  '6:30 PM',
  '7:00 PM',
  '7:30 PM',
  '8:00 PM',
  '8:30 PM',
  '9:00 PM',
  '9:30 PM',
  '10:00 PM',
];


export default function SearchModal({ 
  isOpen, 
  onClose,
  onSearch 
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
}) {
  const [vehicleType, setVehicleType] = useState<'cars' | 'bikes'>(() => {
    return (localStorage.getItem('ab_search_vehicle_type') as 'cars' | 'bikes') || 'cars';
  });
  const [location, setLocation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [startTime, setStartTime] = useState(() => {
    return localStorage.getItem('ab_search_start_time') || '';
  });
  const [endTime, setEndTime] = useState(() => {
    return localStorage.getItem('ab_search_end_time') || '';
  });
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<{ name: string; lat: number; lng: number }[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const formatDateDisplay = (dateStr: string) => {
    return formatDateDDMMYYYY(dateStr);
  };

  // Debounced search for real-time location suggestions across India
  useEffect(() => {
    if (location.length < 3) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    const fetchLocations = async () => {
      setIsSearching(true);
      try {
        const res = await axios.get(`https://nominatim.openstreetmap.org/search`, {
          params: {
            format: 'json',
            q: location,
            countrycodes: 'in',
            limit: 6
          },
          headers: {
            'Accept-Language': 'en'
          }
        });
        
        const results = res.data.map((item: any) => {
           const parts = item.display_name.split(',');
           return {
             name: parts.slice(0, 3).join(',').trim(),
             lat: parseFloat(item.lat),
             lng: parseFloat(item.lon)
           };
        });
        
        const unique: { name: string; lat: number; lng: number }[] = [];
        const seen = new Set<string>();
        for (const r of results) {
          if (!seen.has(r.name)) {
            seen.add(r.name);
            unique.push(r);
          }
        }
        setSuggestions(unique);
      } catch (err) {
        console.error("Location search error:", err);
      } finally {
        setIsSearching(false);
      }
    };

    const timeoutId = setTimeout(() => {
      if (suggestions.some(s => s.name === location)) return;
      fetchLocations();
    }, 600);

    return () => clearTimeout(timeoutId);
  }, [location]);

  const handleNearby = async () => {
    setIsLocating(true);
    try {
      const res = await fetchLiveUserLocation();
      if (res && res.locationName) {
        setLocation(res.locationName);
        setShowSuggestions(false);
      }
    } catch (err) {
      console.error("Live location fetching error:", err);
    } finally {
      setIsLocating(false);
    }
  };

  const handleSearch = async () => {
    if (!startDate) return;
    const finalEndDate = endDate || startDate;

    let coords: { lat: number; lng: number } | undefined;
    const sLat = parseFloat(localStorage.getItem('ab_search_lat') || '');
    const sLng = parseFloat(localStorage.getItem('ab_search_lng') || '');
    if (!isNaN(sLat) && !isNaN(sLng)) {
      coords = { lat: sLat, lng: sLng };
    }

    // If user typed a custom location and we have matching suggestion, use it
    if (!coords && location && suggestions.length > 0) {
      const match = suggestions.find(s => s.name.toLowerCase() === location.toLowerCase()) || suggestions[0];
      if (match) {
        coords = { lat: match.lat, lng: match.lng };
        localStorage.setItem('ab_search_lat', match.lat.toString());
        localStorage.setItem('ab_search_lng', match.lng.toString());
      }
    }

    // If still no coords, dynamically geocode location
    if (!coords && location && location.trim().length >= 2) {
      try {
        const res = await axios.get(`https://nominatim.openstreetmap.org/search`, {
          params: { format: 'json', q: location.trim(), countrycodes: 'in', limit: 1 },
          timeout: 2500
        });
        if (res.data && res.data[0]) {
          const lat = parseFloat(res.data[0].lat);
          const lng = parseFloat(res.data[0].lon);
          if (!isNaN(lat) && !isNaN(lng)) {
            coords = { lat, lng };
            localStorage.setItem('ab_search_lat', lat.toString());
            localStorage.setItem('ab_search_lng', lng.toString());
          }
        }
      } catch {}
    }

    const durationInfo = calculatePricingDuration(startDate, finalEndDate, startTime, endTime, vehicleType);
    sessionStorage.setItem('explore_is_hourly', durationInfo.isHourly ? 'true' : 'false');
    sessionStorage.setItem('explore_hourly_hours', durationInfo.isHourly ? String(durationInfo.hours) : '');
    localStorage.setItem('ab_search_is_hourly', durationInfo.isHourly ? 'true' : 'false');
    localStorage.setItem('ab_search_hours', durationInfo.isHourly ? String(durationInfo.hours) : '');

    localStorage.setItem('ab_search_vehicle_type', vehicleType);
    onSearch(location, startDate, finalEndDate, startTime, endTime, coords, vehicleType);
    onClose();
  };

  const pricingDuration = calculatePricingDuration(
    startDate,
    endDate || startDate,
    startTime,
    endTime,
    vehicleType
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 animate-in fade-in backdrop-blur-sm">
      <div className="w-full sm:max-w-md bg-[#1E1E1E] rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 border border-gray-700 shadow-2xl">
        <div className="p-4 flex items-center justify-between border-b border-gray-700 bg-[#2A2A2A]">
          <button onClick={onClose} className="px-4 py-2 text-sm font-bold bg-gray-700 rounded-full hover:bg-gray-600 text-white transition-colors">
            Close
          </button>
          <button onClick={() => { 
            setVehicleType('cars'); 
            setLocation(''); 
            setStartDate(''); 
            setEndDate(''); 
            setStartTime('');
            setEndTime('');
            localStorage.removeItem('ab_search_start_time');
            localStorage.removeItem('ab_search_end_time');
          }} className="text-sm font-medium text-gray-300 hover:text-white transition-colors">
            Clear all
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-6 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {/* What? - Vehicle Type Selection */}
          <div className="bg-[#2A2A2A] rounded-3xl shadow-lg p-5 border border-gray-700">
            <h2 className="text-[22px] font-bold text-white mb-3">What?</h2>
            <div className="grid grid-cols-2 gap-3.5">
              {/* Cars Option */}
              <button
                type="button"
                onClick={() => {
                  setVehicleType('cars');
                  localStorage.setItem('ab_search_vehicle_type', 'cars');
                  sessionStorage.setItem('explore_vehicle_type', 'cars');
                }}
                className={`h-24 sm:h-28 py-2 px-3 rounded-2xl border transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center group ${
                  vehicleType === 'cars'
                    ? 'bg-[#2B5CE0] border-[#2B5CE0] text-white shadow-lg shadow-blue-900/30'
                    : 'bg-[#1C1C1C] border-gray-700 text-gray-300 hover:border-gray-600 hover:bg-[#222222]'
                }`}
              >
                <div className="w-full h-full flex items-center justify-center p-1">
                  <img
                    src="/assets/car-select.png"
                    alt="Cars"
                    className="max-h-16 sm:max-h-20 max-w-[90%] object-contain filter drop-shadow-md"
                  />
                </div>
              </button>

              {/* Bikes Option with Bike and Scooty together */}
              <button
                type="button"
                onClick={() => {
                  setVehicleType('bikes');
                  localStorage.setItem('ab_search_vehicle_type', 'bikes');
                  sessionStorage.setItem('explore_vehicle_type', 'bikes');
                }}
                className={`h-24 sm:h-28 py-2 px-3 rounded-2xl border transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center group ${
                  vehicleType === 'bikes'
                    ? 'bg-[#2B5CE0] border-[#2B5CE0] text-white shadow-lg shadow-blue-900/30'
                    : 'bg-[#1C1C1C] border-gray-700 text-gray-300 hover:border-gray-600 hover:bg-[#222222]'
                }`}
              >
                <div className="w-full h-full flex items-center justify-center p-1 relative">
                  <img
                    src="/assets/bike-select.png"
                    alt="Bike"
                    className="h-14 sm:h-18 w-auto object-contain -mr-2 z-10 filter drop-shadow-md"
                  />
                  <img
                    src="/assets/scooty-select.png"
                    alt="Scooty"
                    className="h-13 sm:h-16 w-auto object-contain -ml-2 z-20 filter drop-shadow-md"
                  />
                </div>
              </button>
            </div>
          </div>

          <div className="bg-[#2A2A2A] rounded-3xl shadow-lg p-5 border border-gray-700">
            <h2 className="text-[22px] font-bold text-white mb-3">Where?</h2>
            <div className="relative">
              <input 
                type="text"
                placeholder="Search"
                value={location}
                onChange={e => {
                  setLocation(e.target.value);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                className="w-full px-4 py-3 bg-[#1A1A1A] border border-gray-700 rounded-2xl text-white placeholder-gray-500 focus:outline-none focus:border-[#2b5ce0] font-medium transition-colors"
              />
              
              {/* Dynamic Dropdown Suggestions */}
              {showSuggestions && location.length >= 3 && (
                <div className="absolute z-10 w-full mt-1 bg-[#1A1A1A] border border-gray-700 rounded-xl shadow-lg max-h-56 overflow-y-auto">
                  {isSearching ? (
                    <div className="px-4 py-3 text-sm text-gray-400 flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-gray-600 border-t-[#2B5CE0] rounded-full animate-spin" />
                      Searching areas...
                    </div>
                  ) : suggestions.length > 0 ? (
                    suggestions.map((city, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          setLocation(city.name);
                          localStorage.setItem('ab_search_lat', city.lat.toString());
                          localStorage.setItem('ab_search_lng', city.lng.toString());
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
                onClick={handleNearby} 
                disabled={isLocating} 
                className="flex items-center gap-4 w-full p-2.5 hover:bg-gray-700/60 rounded-2xl transition-colors text-left group border border-transparent hover:border-gray-700 cursor-pointer"
              >
                <div className="w-12 h-12 bg-[#2b5ce0] group-hover:bg-[#234ec0] text-white rounded-2xl flex items-center justify-center shrink-0 transition-colors shadow-md shadow-blue-900/30">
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

          <div className="bg-[#2A2A2A] rounded-3xl shadow-lg p-5 border border-gray-700">
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-[22px] font-bold text-white">When?</h2>
              {startDate && (
                <button 
                  type="button"
                  onClick={() => { setStartDate(''); setEndDate(''); }}
                  className="text-xs font-semibold text-white hover:text-gray-300 transition-colors"
                >
                  Clear dates
                </button>
              )}
            </div>

            {/* Selected Schedule Display Box */}
            <div className="mb-4 p-3 bg-[#1A1A1A] rounded-2xl border border-gray-700/80 font-sans">
              {startDate ? (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-0.5">
                        Selected Schedule
                      </span>
                      <span className="text-sm sm:text-base font-bold text-white truncate block">
                        {formatDateDisplay(startDate)}{startTime ? ` (${startTime})` : ''}
                        {endDate && endDate !== startDate 
                          ? ` — ${formatDateDisplay(endDate)}${endTime ? ` (${endTime})` : ''}` 
                          : (endTime ? ` to ${endTime}` : '')}
                      </span>
                    </div>
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#2B5CE0] text-white shrink-0 shadow-sm">
                      {pricingDuration.isHourly
                        ? `${pricingDuration.hours} hr${pricingDuration.hours > 1 ? 's' : ''} (Hourly)`
                        : pricingDuration.exceededLimit
                        ? `${pricingDuration.hours}h • Daily fee`
                        : `${pricingDuration.durationDays} ${pricingDuration.durationDays === 1 ? 'day' : 'days'}`}
                    </span>
                  </div>
                  {pricingDuration.isSingleDay && startTime && endTime && (
                    <div className="mt-2 pt-2 border-t border-gray-800 text-[11px] text-gray-300 flex items-center justify-between">
                      <span className="text-white">
                        {pricingDuration.isHourly
                          ? `Single-day ${vehicleType === 'bikes' ? 'bike' : 'car'} rental (≤ ${pricingDuration.maxHourlyHours} hrs): Hourly rate applies.`
                          : `Timings span ${pricingDuration.hours} hrs (exceeds ${pricingDuration.maxHourlyHours} hrs limit): Full /day fee applies.`}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between text-xs text-gray-400">
                  <span>No dates selected</span>
                  <span className="text-gray-500">Pick starting & return dates below</span>
                </div>
              )}
            </div>

            {/* Calendar */}
            <div className="max-w-[320px] mx-auto">
              {(() => {
                const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
                const getFirstDayOfMonth = (year: number, month: number) => {
                  let day = new Date(year, month, 1).getDay();
                  return day === 0 ? 6 : day - 1; // M T W T F S S
                };

                const year = currentMonth.getFullYear();
                const month = currentMonth.getMonth();
                const daysInMonth = getDaysInMonth(year, month);
                const firstDay = getFirstDayOfMonth(year, month);
                
                const today = new Date();
                today.setHours(0,0,0,0);
                
                const handleDateClick = (d: number) => {
                  const clickedDate = new Date(year, month, d);
                  clickedDate.setHours(0, 0, 0, 0);
                  const tzoffset = clickedDate.getTimezoneOffset() * 60000;
                  const formattedDate = (new Date(clickedDate.getTime() - tzoffset)).toISOString().slice(0, 10);
                  
                  if (!startDate || (startDate && endDate)) {
                    setStartDate(formattedDate);
                    setEndDate('');
                  } else if (startDate && !endDate) {
                    if (new Date(formattedDate) < new Date(startDate)) {
                      setStartDate(formattedDate);
                    } else {
                      setEndDate(formattedDate);
                    }
                  }
                };

                const days = [];
                for (let i = 0; i < firstDay; i++) {
                  days.push(<div key={`empty-${i}`} className="w-10 h-10 sm:w-11 sm:h-11" />);
                }
                
                for (let d = 1; d <= daysInMonth; d++) {
                  const cellDate = new Date(year, month, d);
                  cellDate.setHours(0,0,0,0);
                  const tzoffset = cellDate.getTimezoneOffset() * 60000;
                  const formattedDate = (new Date(cellDate.getTime() - tzoffset)).toISOString().slice(0, 10);
                  
                  const isPast = cellDate < today;
                  const isStart = startDate === formattedDate;
                  const isEnd = endDate === formattedDate;
                  const isBetween = startDate && endDate && formattedDate > startDate && formattedDate < endDate;
                  
                  let bgClass = "bg-transparent text-gray-300 hover:border hover:border-gray-600 rounded-full";
                  if (isPast) {
                    bgClass = "text-gray-600 font-medium line-through decoration-gray-600 cursor-not-allowed";
                  } else if (isStart && isEnd) {
                    bgClass = "bg-[#2B5CE0] text-white font-bold rounded-full";
                  } else if (isStart && endDate) {
                    bgClass = "bg-[#2B5CE0] text-white font-bold rounded-l-full";
                  } else if (isEnd && startDate) {
                    bgClass = "bg-[#2B5CE0] text-white font-bold rounded-r-full";
                  } else if (isStart) {
                    bgClass = "bg-[#2B5CE0] text-white font-bold rounded-full";
                  } else if (isBetween) {
                    bgClass = "bg-[#2B5CE0]/30 text-white font-semibold rounded-none w-full border-y border-[#2B5CE0]/20";
                  } else {
                    bgClass += " font-semibold";
                  }

                  days.push(
                    <button
                      key={d}
                      disabled={isPast}
                      onClick={() => handleDateClick(d)}
                      className={`w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center text-sm transition-all ${bgClass}`}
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
                          onClick={() => setCurrentMonth(new Date(year, month - 1))}
                          className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-800 transition-colors text-gray-400"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
                        </button>
                        <button 
                          onClick={() => setCurrentMonth(new Date(year, month + 1))}
                          className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-800 transition-colors text-gray-400"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6"/></svg>
                        </button>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-7 gap-y-1 gap-x-0 mb-6 justify-items-center">
                      {['M','T','W','T','F','S','S'].map((day, i) => (
                        <div key={i} className="w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center text-[11px] text-gray-500 font-semibold mb-2">
                          {day}
                        </div>
                      ))}
                      {days}
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Time Selection Fields (From & To: 8:00 AM to 6:00 PM) */}
            <div className="mt-5 pt-4 border-t border-gray-700/80">
              <div className="mb-2.5">
                <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">
                  Select Time
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {/* From Time */}
                <div className="bg-[#1A1A1A] p-2.5 px-3 rounded-2xl border border-gray-700 hover:border-gray-600 focus-within:border-[#2b5ce0] focus-within:ring-1 focus-within:ring-[#2b5ce0] transition-all">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                    From (Pickup)
                  </span>
                  <div className="relative flex items-center">
                    <select
                      value={startTime}
                      onChange={(e) => {
                        setStartTime(e.target.value);
                        if (e.target.value) {
                          localStorage.setItem('ab_search_start_time', e.target.value);
                        } else {
                          localStorage.removeItem('ab_search_start_time');
                        }
                      }}
                      className="w-full bg-transparent text-sm font-bold text-white focus:outline-none cursor-pointer appearance-none pr-5 py-0.5"
                    >
                      <option value="" className="bg-[#1E1E1E] text-gray-400">Select time</option>
                      {PICKUP_TIME_OPTIONS.map((t) => (
                        <option key={t} value={t} className="bg-[#1E1E1E] text-white">
                          {t}
                        </option>
                      ))}
                    </select>
                    <div className="absolute right-0 pointer-events-none text-gray-400 text-xs">
                      ▾
                    </div>
                  </div>
                </div>

                {/* To Time */}
                <div className="bg-[#1A1A1A] p-2.5 px-3 rounded-2xl border border-gray-700 hover:border-gray-600 focus-within:border-[#2b5ce0] focus-within:ring-1 focus-within:ring-[#2b5ce0] transition-all">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                    To (Return)
                  </span>
                  <div className="relative flex items-center">
                    <select
                      value={endTime}
                      onChange={(e) => {
                        setEndTime(e.target.value);
                        if (e.target.value) {
                          localStorage.setItem('ab_search_end_time', e.target.value);
                        } else {
                          localStorage.removeItem('ab_search_end_time');
                        }
                      }}
                      className="w-full bg-transparent text-sm font-bold text-white focus:outline-none cursor-pointer appearance-none pr-5 py-0.5"
                    >
                      <option value="" className="bg-[#1E1E1E] text-gray-400">Select time</option>
                      {RETURN_TIME_OPTIONS.map((t) => (
                        <option key={t} value={t} className="bg-[#1E1E1E] text-white">
                          {t}
                        </option>
                      ))}
                    </select>
                    <div className="absolute right-0 pointer-events-none text-gray-400 text-xs">
                      ▾
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        
        {location.trim() && startDate && (endDate || startDate) && startTime && endTime ? (
          <div className="p-4 bg-[#2A2A2A] border-t border-gray-700 flex justify-end">
            <button 
              onClick={handleSearch}
              className="bg-[#2B5CE0] hover:bg-blue-600 text-white font-medium py-3 px-8 rounded-xl flex items-center gap-2 transition-all cursor-pointer font-sans"
            >
              Search {vehicleType === 'bikes' ? 'Bikes' : 'Cars'}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
