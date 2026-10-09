import { useState } from 'react';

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

  if (!isOpen) return null;

  const handleNearby = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        setLocation('Nearby');
      });
    }
  };

  const handleSearch = () => {
    onSearch(location, startDate, endDate);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 animate-in fade-in">
      <div className="w-full sm:max-w-md bg-[#F7F7F7] rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95">
        <div className="p-4 flex items-center justify-between border-b border-gray-200 bg-white">
          <button onClick={onClose} className="px-4 py-2 text-sm font-bold bg-gray-100 rounded-full hover:bg-gray-200 text-black transition-colors">
            Close
          </button>
          <button onClick={() => { setLocation(''); setStartDate(''); setEndDate(''); }} className="text-sm font-medium text-black underline">
            Clear all
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-6">
          <div className="bg-white rounded-3xl shadow-sm p-5 border border-gray-100">
            <h2 className="text-[22px] font-bold text-black mb-4">Where?</h2>
            <div>
              <label className="block text-sm font-semibold text-gray-900 mb-1">Search destinations</label>
              <input 
                type="text"
                placeholder="Enter city or area"
                value={location}
                onChange={e => setLocation(e.target.value)}
                className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-black focus:outline-none focus:border-black font-medium transition-colors"
              />
            </div>
            
            <div className="mt-6">
              <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-3">Suggested destinations</p>
              <button onClick={handleNearby} className="flex items-center gap-4 w-full p-2 hover:bg-gray-50 rounded-xl transition-colors text-left group">
                <div className="w-12 h-12 bg-gray-100 group-hover:bg-blue-50 text-[#2B5CE0] rounded-xl flex items-center justify-center shrink-0 transition-colors font-bold text-xs uppercase">
                  GPS
                </div>
                <div>
                  <h3 className="font-semibold text-black">Nearby location</h3>
                  <p className="text-sm text-gray-500">Find what's around you</p>
                </div>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-3xl shadow-sm p-5 border border-gray-100">
            <h2 className="text-[22px] font-bold text-black mb-4">When?</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-900 mb-1">Pickup Date</label>
                <input 
                  type="date"
                  value={startDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={e => setStartDate(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-black focus:outline-none focus:border-black font-medium transition-colors"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-900 mb-1">Return Date</label>
                <input 
                  type="date"
                  value={endDate}
                  min={startDate || new Date().toISOString().split('T')[0]}
                  onChange={e => setEndDate(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-black focus:outline-none focus:border-black font-medium transition-colors"
                />
              </div>
            </div>
          </div>
        </div>
        
        <div className="p-4 bg-white border-t border-gray-200 flex justify-end">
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
