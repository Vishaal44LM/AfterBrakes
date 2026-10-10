import { useState, useEffect } from 'react';
import axios from 'axios';

export default function SearchModal({ 
  isOpen, 
  onClose,
  onSearch 
}: { 
  isOpen: boolean; 
  onClose: () => void;
  onSearch: (location: string, startDate: string, endDate: string) => void;
}) {
  const [location, setLocation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());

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
           return parts.slice(0, 3).join(',').trim();
        });
        
        setSuggestions(Array.from(new Set<string>(results)));
      } catch (err) {
        console.error("Location search error:", err);
      } finally {
        setIsSearching(false);
      }
    };

    const timeoutId = setTimeout(() => {
      if (suggestions.includes(location)) return;
      fetchLocations();
    }, 600);

    return () => clearTimeout(timeoutId);
  }, [location]);

  if (!isOpen) return null;

  const handleNearby = () => {
    if (navigator.geolocation) {
      setIsLocating(true);
      navigator.geolocation.getCurrentPosition(async (pos) => {
        try {
          const res = await axios.get(`https://nominatim.openstreetmap.org/reverse`, {
            params: {
              format: 'json',
              lat: pos.coords.latitude,
              lon: pos.coords.longitude
            },
            headers: {
              'Accept-Language': 'en'
            }
          });
          
          if (res.data && res.data.display_name) {
            const parts = res.data.display_name.split(',');
            // Taking the first few parts gets the specific area/neighborhood
            setLocation(parts.slice(0, 2).join(',').trim());
          } else {
            setLocation('Current Location');
          }
        } catch (err) {
          console.error("Reverse geocoding error:", err);
          setLocation('Current Location');
        } finally {
          setIsLocating(false);
          setShowSuggestions(false);
        }
      }, () => {
        setIsLocating(false);
      });
    }
  };

  const handleSearch = () => {
    const finalEndDate = endDate || startDate;
    onSearch(location, startDate, finalEndDate);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 animate-in fade-in backdrop-blur-sm">
      <div className="w-full sm:max-w-md bg-[#1E1E1E] rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 border border-gray-700 shadow-2xl">
        <div className="p-4 flex items-center justify-between border-b border-gray-700 bg-[#2A2A2A]">
          <button onClick={onClose} className="px-4 py-2 text-sm font-bold bg-gray-700 rounded-full hover:bg-gray-600 text-white transition-colors">
            Close
          </button>
          <button onClick={() => { setLocation(''); setStartDate(''); setEndDate(''); }} className="text-sm font-medium text-gray-300 hover:text-white underline">
            Clear all
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-6 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <div className="bg-[#2A2A2A] rounded-3xl shadow-lg p-5 border border-gray-700">
            <h2 className="text-[22px] font-bold text-white mb-4">Where?</h2>
            <div className="relative">
              <label className="block text-sm font-semibold text-gray-300 mb-1">Search area</label>
              <input 
                type="text"
                placeholder="Enter city or area"
                value={location}
                onChange={e => {
                  setLocation(e.target.value);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                className="w-full px-4 py-3 bg-[#1A1A1A] border border-gray-700 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-gray-500 font-medium transition-colors"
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
                          setLocation(city);
                          setShowSuggestions(false);
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-gray-700 border-b border-gray-700 last:border-0 text-sm font-medium text-gray-200"
                      >
                        {city}
                      </button>
                    ))
                  ) : (
                    <div className="px-4 py-3 text-sm text-gray-400">No matching areas found</div>
                  )}
                </div>
              )}
            </div>
            
            <div className="mt-6">
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-3">Suggested destinations</p>
              <button onClick={handleNearby} disabled={isLocating} className="flex items-center gap-4 w-full p-2 hover:bg-gray-700 rounded-xl transition-colors text-left group">
                <div className="w-12 h-12 bg-[#1E1E1E] group-hover:bg-gray-800 text-white rounded-xl flex items-center justify-center shrink-0 transition-colors font-bold text-xs uppercase border border-gray-600 group-hover:border-gray-500">
                  {isLocating ? (
                    <div className="w-4 h-4 border-2 border-gray-600 border-t-[#2B5CE0] rounded-full animate-spin" />
                  ) : (
                    "GPS"
                  )}
                </div>
                <div>
                  <h3 className="font-semibold text-white">Nearby location</h3>
                  <p className="text-sm text-gray-400">{isLocating ? 'Locating you...' : "Find what's around you"}</p>
                </div>
              </button>
            </div>
          </div>

          <div className="bg-[#2A2A2A] rounded-3xl shadow-lg p-5 border border-gray-700">
            <h2 className="text-[22px] font-bold text-white mb-4">When?</h2>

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
                  
                  let bgClass = "bg-transparent text-gray-300 hover:border hover:border-gray-600";
                  if (isPast) bgClass = "text-gray-600 font-medium line-through decoration-gray-600 cursor-not-allowed";
                  else if (isStart || isEnd) bgClass = "bg-[#2B5CE0] text-white font-bold rounded-full";
                  else if (isBetween) bgClass = "bg-[#2A2A2A] rounded-none w-full";
                  else bgClass += " font-semibold rounded-full";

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
          </div>
        </div>
        
        <div className="p-4 bg-[#2A2A2A] border-t border-gray-700 flex justify-end">
          <button 
            onClick={handleSearch}
            className="bg-[#2B5CE0] hover:bg-blue-700 text-white font-medium py-3 px-8 rounded-xl flex items-center gap-2 transition-colors shadow-md"
          >
            Search
          </button>
        </div>
      </div>
    </div>
  );
}
