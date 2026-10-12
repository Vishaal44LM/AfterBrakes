import { useState, useEffect } from 'react';
import { X } from 'lucide-react';

const INDIAN_CAR_MODELS: Record<string, string[]> = {
  'Hyundai': ['i20', 'Creta', 'Venue', 'Verna', 'Aura', 'Grand i10', 'Tucson'],
  'Maruti Suzuki': ['Swift', 'Baleno', 'Brezza', 'Dzire', 'Ertiga', 'Fronx', 'Grand Vitara'],
  'Toyota': ['Innova Crysta', 'Innova Hycross', 'Fortuner', 'Glanza', 'Urban Cruiser'],
  'Honda': ['City', 'Amaze', 'Elevate', 'WR-V', 'Jazz'],
  'Mahindra': ['Thar', 'XUV700', 'Scorpio-N', 'Scorpio Classic', 'XUV300', 'Bolero'],
  'Tata': ['Nexon', 'Punch', 'Harrier', 'Safari', 'Tiago', 'Altroz'],
  'Ford': ['EcoSport', 'Endeavour', 'Figo', 'Aspire', 'Freestyle'],
  'Fiat': ['Punto', 'Linea', 'Abarth Punto', 'Avventura']
};

export interface FilterValues {
  transmission?: string;
  seats?: string;
  deliveryType?: string;
  maxDistance?: number;
  manufacturer?: string;
  model?: string;
  maxPrice?: number;
}

export default function FilterModal({ 
  isOpen, 
  onClose,
  onApply,
  currentFilters
}: { 
  isOpen: boolean; 
  onClose: () => void;
  onApply: (filters: FilterValues) => void;
  currentFilters?: FilterValues;
}) {
  const [transmission, setTransmission] = useState(currentFilters?.transmission || '');
  const [seats, setSeats] = useState(currentFilters?.seats || '');
  const [deliveryType, setDeliveryType] = useState(currentFilters?.deliveryType || '');
  const [maxDistance, setMaxDistance] = useState<number>(currentFilters?.maxDistance ?? 0);
  const [manufacturer, setManufacturer] = useState(currentFilters?.manufacturer || '');
  const [selectedModel, setSelectedModel] = useState(currentFilters?.model || '');
  const [maxPrice, setMaxPrice] = useState(currentFilters?.maxPrice ?? 10000);

  useEffect(() => {
    if (currentFilters) {
      setTransmission(currentFilters.transmission || '');
      setSeats(currentFilters.seats || '');
      setDeliveryType(currentFilters.deliveryType || '');
      setMaxDistance(currentFilters.maxDistance ?? 0);
      setManufacturer(currentFilters.manufacturer || '');
      setSelectedModel(currentFilters.model || '');
      setMaxPrice(currentFilters.maxPrice ?? 10000);
    }
  }, [currentFilters, isOpen]);

  if (!isOpen) return null;

  const handleClear = () => {
    setTransmission('');
    setSeats('');
    setDeliveryType('');
    setMaxDistance(0);
    setManufacturer('');
    setSelectedModel('');
    setMaxPrice(10000);
  };

  const handleApply = () => {
    onApply({
      transmission,
      seats,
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
        <div className="p-4 flex items-center justify-between border-b border-gray-700 bg-[#2A2A2A]">
          <button onClick={onClose} className="p-2 -ml-2 rounded-full hover:bg-gray-700 text-white transition-colors">
            <X size={24} />
          </button>
          <h2 className="text-lg font-bold text-white">Filters</h2>
          <button 
            onClick={handleClear} 
            className="text-sm font-medium text-gray-300 hover:text-white transition-colors"
          >
            Clear
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-7 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          
          {/* Transmission */}
          <div>
            <h3 className="text-base font-bold text-white mb-3">Transmission</h3>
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
          </div>

          {/* Seats (4/5 or 6/7) */}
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

          {/* Delivery Type (Self-Pickup or Delivery & Return Pickup) */}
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

          {/* Distance (near to far) adjusting bar like price from any to 5km */}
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

          {/* Manufacturer */}
          <div>
            <h3 className="text-base font-bold text-white mb-3">Manufacturer</h3>
            <div className="flex flex-wrap gap-2">
              {Object.keys(INDIAN_CAR_MODELS).map(brand => (
                <button
                  key={brand}
                  type="button"
                  onClick={() => { 
                    setManufacturer(manufacturer === brand ? '' : brand); 
                    setSelectedModel(''); 
                  }}
                  className={`py-2 px-3.5 rounded-full border text-xs sm:text-sm font-semibold transition-colors ${
                    manufacturer === brand
                      ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white' 
                      : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200'
                  }`}
                >
                  {brand}
                </button>
              ))}
            </div>
          </div>

          {/* Model */}
          {manufacturer && INDIAN_CAR_MODELS[manufacturer] && (
            <div className="animate-in fade-in slide-in-from-top-2">
              <h3 className="text-base font-bold text-white mb-3">Model</h3>
              <div className="flex flex-wrap gap-2">
                {INDIAN_CAR_MODELS[manufacturer].map(modelName => (
                  <button
                    key={modelName}
                    type="button"
                    onClick={() => setSelectedModel(selectedModel === modelName ? '' : modelName)}
                    className={`py-2 px-3.5 rounded-full border text-xs sm:text-sm font-semibold transition-colors ${
                      selectedModel === modelName
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white' 
                        : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200'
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
              min="1000" 
              max="20000" 
              step="500"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-[#2B5CE0] h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-xs text-gray-400 mt-2 font-medium px-0.5">
              <span>₹1,000</span>
              <span>₹20,000+</span>
            </div>
          </div>

        </div>
        
        <div className="p-4 border-t border-gray-700 flex justify-between items-center bg-[#2A2A2A]">
          <button 
            type="button"
            onClick={handleApply}
            className="w-full bg-[#2B5CE0] hover:bg-blue-600 text-white font-bold py-3.5 px-8 rounded-xl transition-colors shadow-md text-base"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>
  );
}
