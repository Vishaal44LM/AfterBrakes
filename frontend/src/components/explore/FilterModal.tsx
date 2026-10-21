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
      <div className="w-full sm:max-w-md bg-[#1E1E1E] rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 border border-gray-700 shadow-2xl">
        {/* Header - No Lucide icons */}
        <div className="p-4 flex items-center justify-between border-b border-gray-700 bg-[#2A2A2A]">
          <button 
            type="button"
            onClick={onClose} 
            className="w-8 h-8 rounded-full hover:bg-gray-700 text-white flex items-center justify-center transition-colors text-lg font-bold"
            aria-label="Close filters"
          >
            ✕
          </button>
          <div className="text-center">
            <h2 className="text-lg font-bold text-white leading-tight">Filters</h2>
            {isBike && (
              <span className="text-[10px] text-blue-400 font-semibold uppercase tracking-wider block">
                Bikes & Scooters
              </span>
            )}
          </div>
          <button 
            type="button"
            onClick={handleClear} 
            className="text-sm font-medium text-gray-300 hover:text-white transition-colors"
          >
            Clear
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-7 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          
          {/* Transmission / Configuration */}
          <div>
            <h3 className="text-base font-bold text-white mb-3">
              {isBike ? 'Transmission & Type' : 'Transmission'}
            </h3>
            {isBike ? (
              /* Bikes & Scooty configurations: Manual (Geared) vs Automatic (Scooty / EV) */
              <div className="flex flex-col sm:flex-row gap-2">
                {[
                  { label: 'Any', value: '' },
                  { label: 'Manual (Geared)', value: 'Manual' },
                  { label: 'Automatic (Scooty / EV)', value: 'Automatic' }
                ].map(item => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setTransmission(transmission === item.value ? '' : item.value)}
                    className={`flex-1 py-2.5 px-3 rounded-full border text-xs sm:text-xs font-semibold transition-colors text-center ${
                      transmission === item.value
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white shadow-sm'
                        : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200 bg-[#222222]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : (
              /* Car Transmissions */
              <div className="flex gap-2.5">
                {['Any', 'Manual', 'Automatic'].map(type => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setTransmission(type === 'Any' ? '' : type)}
                    className={`flex-1 py-2 px-3 rounded-full border text-xs sm:text-sm font-semibold transition-colors ${
                      (transmission === type || (type === 'Any' && !transmission))
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white' 
                        : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Seats (Cars only - NOT added for bikes) */}
          {!isBike && (
            <div>
              <h3 className="text-base font-bold text-white mb-3">Seats</h3>
              <div className="flex gap-2.5">
                {[
                  { label: 'Any', value: '' },
                  { label: '4/5 Seats', value: '4/5' },
                  { label: '6/7 Seats', value: '6/7' },
                ].map(item => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setSeats(item.value)}
                    className={`flex-1 py-2 px-3 rounded-full border text-xs sm:text-sm font-semibold transition-colors ${
                      seats === item.value
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white' 
                        : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Delivery Type (Only for Cars, removed for Bikes) */}
          {!isBike && (
            <div>
              <h3 className="text-base font-bold text-white mb-3">Delivery Type</h3>
              <div className="flex flex-col sm:flex-row gap-2.5">
                {[
                  { label: 'Any', value: '' },
                  { label: 'Self-Pickup', value: 'self' },
                  { label: 'Delivery & Return Pickup', value: 'delivery' },
                ].map(item => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setDeliveryType(item.value)}
                    className={`flex-1 py-2 px-3 rounded-full border text-xs sm:text-sm font-semibold transition-colors text-center ${
                      deliveryType === item.value
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white' 
                        : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Distance (near to far) */}
          <div>
            <div className="flex justify-between items-center mb-3">
              <div>
                <h3 className="text-base font-bold text-white leading-tight">Distance (near to far)</h3>
                <span className="text-[11px] text-gray-400 font-medium">Sorted closest first</span>
              </div>
              <span className="text-sm font-semibold text-gray-300 bg-[#252525] px-2.5 py-1 rounded-full border border-gray-700">
                {maxDistance === 0 ? 'Any distance' : `Up to ${maxDistance} km`}
              </span>
            </div>
            <input 
              type="range" 
              min="0" 
              max="5" 
              step="1"
              value={maxDistance}
              onChange={(e) => setMaxDistance(Number(e.target.value))}
              className="w-full accent-[#2B5CE0] h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-xs text-gray-400 mt-2 font-medium px-0.5">
              <span>Any</span>
              <span>1 km</span>
              <span>2 km</span>
              <span>3 km</span>
              <span>4 km</span>
              <span>5 km</span>
            </div>
          </div>

          {/* Manufacturer - Strictly fetched from listed dealer inventory */}
          <div>
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-base font-bold text-white">
                {isBike ? 'Manufacturer' : 'Manufacturer'}
              </h3>
              {options.manufacturers.length > 0 && (
                <span className="text-[11px] text-gray-400">
                  {options.manufacturers.length} listed by dealers
                </span>
              )}
            </div>

            {isLoadingOptions ? (
              <div className="flex items-center gap-2 text-xs text-gray-400 py-3 bg-[#181818] px-4 rounded-xl border border-gray-800">
                <div className="w-3.5 h-3.5 border-2 border-gray-500 border-t-[#2B5CE0] rounded-full animate-spin" />
                <span>Checking listed dealer inventory...</span>
              </div>
            ) : options.manufacturers.length === 0 ? (
              <div className="p-3.5 bg-[#181818] rounded-xl border border-gray-800 text-xs text-gray-400 leading-relaxed">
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
                    className={`py-2 px-3.5 rounded-full border text-xs sm:text-sm font-semibold transition-colors ${
                      manufacturer === brand
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white shadow-sm' 
                        : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200 bg-[#222222]'
                    }`}
                  >
                    {brand}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Model - Strictly fetched from listed dealer models for the chosen manufacturer */}
          {manufacturer && options.models[manufacturer] && options.models[manufacturer].length > 0 && (
            <div className="animate-in fade-in slide-in-from-top-2">
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-base font-bold text-white">Model</h3>
                <span className="text-[11px] text-gray-400">
                  {options.models[manufacturer].length} available for {manufacturer}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {options.models[manufacturer].map(modelName => (
                  <button
                    key={modelName}
                    type="button"
                    onClick={() => setSelectedModel(selectedModel === modelName ? '' : modelName)}
                    className={`py-2 px-3.5 rounded-full border text-xs sm:text-sm font-semibold transition-colors ${
                      selectedModel === modelName
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white shadow-sm' 
                        : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200 bg-[#222222]'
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
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-base font-bold text-white">Price per day</h3>
              <span className="text-sm font-semibold text-gray-300 bg-[#252525] px-2.5 py-1 rounded-full border border-gray-700">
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
              className="w-full accent-[#2B5CE0] h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-xs text-gray-400 mt-2 font-medium px-0.5">
              <span>{isBike ? '₹300' : '₹1,000'}</span>
              <span>{isBike ? '₹5,000+' : '₹20,000+'}</span>
            </div>
          </div>

        </div>
        
        <div className="p-4 border-t border-gray-700 flex justify-between items-center bg-[#2A2A2A]">
          <button 
            type="button"
            onClick={handleApply}
            className="w-full bg-[#2B5CE0] hover:bg-blue-600 text-white font-bold py-3.5 px-8 rounded-xl transition-colors text-base cursor-pointer"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>
  );
}
