import { useState, useEffect } from 'react';
import { fetchAvailableFilterOptions, type AvailableFilterOptions } from '../../services/exploreService';

export interface FilterValues {
  transmission?: string;
  seats?: string;
  deliveryType?: string;
  maxDistance?: number;
  manufacturer?: string;
  model?: string;
  maxPrice?: number;
}

export interface FilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (filters: FilterValues) => void;
  currentFilters?: FilterValues;
  vehicleType?: 'cars' | 'bikes';
}

export default function FilterModal({ 
  isOpen, 
  onClose,
  onApply,
  currentFilters,
  vehicleType
}: FilterModalProps) {
  const effectiveVehicleType = vehicleType || 
    (sessionStorage.getItem('explore_vehicle_type') as 'cars' | 'bikes') || 
    (localStorage.getItem('ab_search_vehicle_type') as 'cars' | 'bikes') || 
    'cars';

  const isBike = effectiveVehicleType === 'bikes';

  const defaultPrice = isBike ? 5000 : 20000;

  const [transmission, setTransmission] = useState(currentFilters?.transmission || '');
  const [seats, setSeats] = useState(isBike ? '' : (currentFilters?.seats || ''));
  const [deliveryType, setDeliveryType] = useState(currentFilters?.deliveryType || '');
  const [maxDistance, setMaxDistance] = useState<number>(currentFilters?.maxDistance ?? 0);
  const [manufacturer, setManufacturer] = useState(currentFilters?.manufacturer || '');
  const [selectedModel, setSelectedModel] = useState(currentFilters?.model || '');
  const [maxPrice, setMaxPrice] = useState(
    currentFilters?.maxPrice !== undefined ? currentFilters.maxPrice : defaultPrice
  );

  const [options, setOptions] = useState<AvailableFilterOptions>({
    manufacturers: [],
    models: {},
    transmissions: [],
    fuelTypes: [],
    minPrice: isBike ? 300 : 1000,
    maxPrice: isBike ? 5000 : 20000,
    totalVehicles: 0
  });
  const [isLoadingOptions, setIsLoadingOptions] = useState(false);

  // Fetch listed manufacturers and models from active dealers whenever modal opens or vehicle type changes
  useEffect(() => {
    if (isOpen) {
      setIsLoadingOptions(true);
      fetchAvailableFilterOptions(effectiveVehicleType)
        .then(opts => {
          setOptions(opts);
          // If current manufacturer is not among dealer-listed options, reset
          if (manufacturer && !opts.manufacturers.includes(manufacturer)) {
            setManufacturer('');
            setSelectedModel('');
          } else if (
            selectedModel &&
            (!opts.models[manufacturer] || !opts.models[manufacturer].includes(selectedModel))
          ) {
            setSelectedModel('');
          }
        })
        .finally(() => setIsLoadingOptions(false));
    }
  }, [isOpen, effectiveVehicleType]);

  // Sync state when currentFilters change
  useEffect(() => {
    if (currentFilters) {
      setTransmission(currentFilters.transmission || '');
      setSeats(isBike ? '' : (currentFilters.seats || ''));
      setDeliveryType(currentFilters.deliveryType || '');
      setMaxDistance(currentFilters.maxDistance ?? 0);
      setManufacturer(currentFilters.manufacturer || '');
      setSelectedModel(currentFilters.model || '');
      if (currentFilters.maxPrice !== undefined) {
        setMaxPrice(currentFilters.maxPrice);
      } else {
        setMaxPrice(isBike ? 5000 : 20000);
      }
    }
  }, [currentFilters, isOpen, isBike]);

  // Ensure seats and delivery type are never retained for bikes
  useEffect(() => {
    if (isBike) {
      setSeats('');
      setDeliveryType('');
    }
  }, [isBike]);

  if (!isOpen) return null;

  const handleClear = () => {
    setTransmission('');
    setSeats('');
    setDeliveryType('');
    setMaxDistance(0);
    setManufacturer('');
    setSelectedModel('');
    setMaxPrice(isBike ? 5000 : 20000);
  };

  const handleApply = () => {
    onApply({
      transmission,
      seats: isBike ? '' : seats,
      deliveryType,
      maxDistance,
      manufacturer,
      model: selectedModel,
      maxPrice
    });
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 animate-in fade-in backdrop-blur-sm">
      <div className="w-full sm:max-w-[440px] bg-[#141414] rounded-t-3xl sm:rounded-2xl flex flex-col max-h-[88vh] overflow-hidden animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 border border-gray-800 shadow-2xl">
        {/* Header */}
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-gray-800/80 bg-[#161616]">
          <button 
            type="button"
            onClick={onClose} 
            className="w-7 h-7 rounded-lg hover:bg-gray-800 text-gray-400 hover:text-white flex items-center justify-center transition-colors text-base font-bold cursor-pointer"
            aria-label="Close filters"
          >
            ✕
          </button>
          <div className="text-center">
            <h2 className="text-sm font-bold text-white tracking-wide">Filters</h2>
            {isBike && (
              <span className="text-[10px] text-blue-400 font-semibold uppercase tracking-wider block">
                Bikes &amp; Scooters
              </span>
            )}
          </div>
          <button 
            type="button"
            onClick={handleClear} 
            className="text-xs font-semibold text-gray-400 hover:text-white transition-colors cursor-pointer"
          >
            Clear all
          </button>
        </div>

        <div className="px-5 py-4 overflow-y-auto flex-1 space-y-4 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          
          {/* Transmission / Configuration */}
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-2">
              {isBike ? 'Transmission & Type' : 'Transmission'}
            </span>
            {isBike ? (
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Any', value: '' },
                  { label: 'Manual', value: 'Manual' },
                  { label: 'Automatic', value: 'Automatic' }
                ].map(item => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setTransmission(transmission === item.value ? '' : item.value)}
                    className={`py-2 px-2 rounded-xl border text-xs font-medium transition-all text-center cursor-pointer ${
                      transmission === item.value
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white shadow-sm font-semibold'
                        : 'border-gray-800/90 text-gray-300 hover:text-white hover:border-gray-700 bg-[#1A1A1A]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {['Any', 'Manual', 'Automatic'].map(type => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setTransmission(type === 'Any' ? '' : type)}
                    className={`py-2 px-2 rounded-xl border text-xs font-medium transition-all text-center cursor-pointer ${
                      (transmission === type || (type === 'Any' && !transmission))
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white shadow-sm font-semibold' 
                        : 'border-gray-800/90 text-gray-300 hover:text-white hover:border-gray-700 bg-[#1A1A1A]'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Seats (Cars only) */}
          {!isBike && (
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-2">
                Seating Capacity
              </span>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Any', value: '' },
                  { label: '4/5 Seats', value: '4/5' },
                  { label: '6/7 Seats', value: '6/7' },
                ].map(item => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setSeats(item.value)}
                    className={`py-2 px-2 rounded-xl border text-xs font-medium transition-all text-center cursor-pointer ${
                      seats === item.value
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white shadow-sm font-semibold' 
                        : 'border-gray-800/90 text-gray-300 hover:text-white hover:border-gray-700 bg-[#1A1A1A]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Delivery Type (Only for Cars) */}
          {!isBike && (
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-2">
                Delivery Option
              </span>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Any', value: '' },
                  { label: 'Self-Pickup', value: 'self' },
                  { label: 'Delivery & Pickup', value: 'delivery' },
                ].map(item => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setDeliveryType(item.value)}
                    className={`py-2 px-2 rounded-xl border text-xs font-medium transition-all text-center cursor-pointer ${
                      deliveryType === item.value
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white shadow-sm font-semibold' 
                        : 'border-gray-800/90 text-gray-300 hover:text-white hover:border-gray-700 bg-[#1A1A1A]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Distance */}
          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Distance Range
              </span>
              <span className="text-xs font-bold text-white bg-[#1E1E1E] px-2.5 py-0.5 rounded-lg border border-gray-800 font-mono">
                {maxDistance === 0 ? 'Any distance' : `Within ${maxDistance} km`}
              </span>
            </div>
            <input 
              type="range" 
              min="0" 
              max="5" 
              step="1"
              value={maxDistance}
              onChange={(e) => setMaxDistance(Number(e.target.value))}
              className="w-full accent-[#2B5CE0] h-1.5 bg-gray-800 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-gray-500 font-medium font-mono px-0.5 mt-1.5">
              <span>Any</span>
              <span>1 km</span>
              <span>2 km</span>
              <span>3 km</span>
              <span>4 km</span>
              <span>5 km</span>
            </div>
          </div>

          {/* Manufacturer */}
          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Manufacturer
              </span>
              {options.manufacturers.length > 0 && (
                <span className="text-[11px] text-gray-500 font-medium">
                  {options.manufacturers.length} available
                </span>
              )}
            </div>

            {isLoadingOptions ? (
              <div className="flex items-center gap-2 text-xs text-gray-400 py-2.5 bg-[#181818] px-3.5 rounded-xl border border-gray-800">
                <div className="w-3.5 h-3.5 border-2 border-gray-500 border-t-[#2B5CE0] rounded-full animate-spin" />
                <span>Checking available vehicles...</span>
              </div>
            ) : options.manufacturers.length === 0 ? (
              <div className="p-3 bg-[#181818] rounded-xl border border-gray-800 text-xs text-gray-400 leading-relaxed">
                No {isBike ? 'bike or scooter' : 'car'} dealers have listed vehicles in this category yet.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {options.manufacturers.map(brand => (
                  <button
                    key={brand}
                    type="button"
                    onClick={() => { 
                      setManufacturer(manufacturer === brand ? '' : brand); 
                      setSelectedModel(''); 
                    }}
                    className={`py-1.5 px-3 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                      manufacturer === brand
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white shadow-sm font-semibold' 
                        : 'border-gray-800/90 text-gray-300 hover:border-gray-700 hover:text-white bg-[#1A1A1A]'
                    }`}
                  >
                    {brand}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Model */}
          {manufacturer && options.models[manufacturer] && options.models[manufacturer].length > 0 && (
            <div className="animate-in fade-in slide-in-from-top-1">
              <div className="flex justify-between items-center mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  Model
                </span>
                <span className="text-[11px] text-gray-500 font-medium">
                  {options.models[manufacturer].length} for {manufacturer}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {options.models[manufacturer].map(modelName => (
                  <button
                    key={modelName}
                    type="button"
                    onClick={() => setSelectedModel(selectedModel === modelName ? '' : modelName)}
                    className={`py-1.5 px-3 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                      selectedModel === modelName
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white shadow-sm font-semibold' 
                        : 'border-gray-800/90 text-gray-300 hover:border-gray-700 hover:text-white bg-[#1A1A1A]'
                    }`}
                  >
                    {modelName}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Price per day */}
          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Daily Budget
              </span>
              <span className="text-xs font-bold text-white bg-[#1E1E1E] px-2.5 py-0.5 rounded-lg border border-gray-800 font-mono">
                Up to ₹{maxPrice.toLocaleString()}
              </span>
            </div>
            <input 
              type="range" 
              min={isBike ? "300" : "1000"} 
              max={isBike ? "5000" : "20000"} 
              step={isBike ? "100" : "500"}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-[#2B5CE0] h-1.5 bg-gray-800 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-gray-500 font-medium font-mono px-0.5 mt-1.5">
              <span>{isBike ? '₹300' : '₹1,000'}</span>
              <span>{isBike ? '₹5,000+' : '₹20,000+'}</span>
            </div>
          </div>

        </div>
        
        {/* Footer */}
        <div className="p-4 border-t border-gray-800/80 bg-[#161616]">
          <button 
            type="button"
            onClick={handleApply}
            className="w-full bg-[#2B5CE0] hover:bg-blue-600 active:scale-[0.99] text-white font-bold py-3 px-6 rounded-xl transition-all text-xs sm:text-sm cursor-pointer shadow-lg shadow-blue-900/25"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>
  );
}
