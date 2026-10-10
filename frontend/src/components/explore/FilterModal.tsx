import { useState } from 'react';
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

export default function FilterModal({ 
  isOpen, 
  onClose,
  onApply 
}: { 
  isOpen: boolean; 
  onClose: () => void;
  onApply: (filters: any) => void;
}) {
  const [manufacturer, setManufacturer] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [transmission, setTransmission] = useState('');
  const [maxPrice, setMaxPrice] = useState(10000);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 animate-in fade-in backdrop-blur-sm">
      <div className="w-full sm:max-w-md bg-[#1E1E1E] rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 border border-gray-700 shadow-2xl">
        <div className="p-4 flex items-center justify-between border-b border-gray-700 bg-[#2A2A2A]">
          <button onClick={onClose} className="p-2 -ml-2 rounded-full hover:bg-gray-700 text-white transition-colors">
            <X size={24} />
          </button>
          <h2 className="text-lg font-bold text-white">Filters</h2>
          <button 
            onClick={() => { setManufacturer(''); setSelectedModel(''); setTransmission(''); setMaxPrice(10000); }} 
            className="text-sm font-medium text-gray-300 hover:text-white underline"
          >
            Clear
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-8 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          
          <div>
            <h3 className="text-lg font-bold text-white mb-4">Transmission</h3>
            <div className="flex gap-3">
              {['Any', 'Manual', 'Automatic'].map(type => (
                <button
                  key={type}
                  onClick={() => setTransmission(type === 'Any' ? '' : type)}
                  className={`flex-1 py-2 px-4 rounded-full border ${
                    (transmission === type || (type === 'Any' && !transmission))
                      ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white' 
                      : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200'
                  } transition-colors font-medium text-sm`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-lg font-bold text-white mb-4">Manufacturer</h3>
            <div className="flex flex-wrap gap-2">
              {Object.keys(INDIAN_CAR_MODELS).map(brand => (
                <button
                  key={brand}
                  onClick={() => { setManufacturer(brand); setSelectedModel(''); }}
                  className={`py-2 px-4 rounded-full border ${
                    manufacturer === brand
                      ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white' 
                      : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200'
                  } transition-colors font-medium text-sm`}
                >
                  {brand}
                </button>
              ))}
            </div>
          </div>

          {manufacturer && INDIAN_CAR_MODELS[manufacturer] && (
            <div className="animate-in fade-in slide-in-from-top-2">
              <h3 className="text-lg font-bold text-white mb-4">Model</h3>
              <div className="flex flex-wrap gap-2">
                {INDIAN_CAR_MODELS[manufacturer].map(modelName => (
                  <button
                    key={modelName}
                    onClick={() => setSelectedModel(modelName)}
                    className={`py-2 px-4 rounded-full border ${
                      selectedModel === modelName
                        ? 'border-[#2B5CE0] bg-[#2B5CE0] text-white' 
                        : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200'
                    } transition-colors font-medium text-sm`}
                  >
                    {modelName}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-white">Price per day</h3>
              <span className="text-sm font-semibold text-gray-400">Up to ₹{maxPrice}</span>
            </div>
            <input 
              type="range" 
              min="1000" 
              max="20000" 
              step="500"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-[#2B5CE0] h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-xs text-gray-500 mt-2 font-medium">
              <span>₹1,000</span>
              <span>₹20,000+</span>
            </div>
          </div>

        </div>
        
        <div className="p-4 border-t border-gray-700 flex justify-between items-center bg-[#2A2A2A]">
          <button 
            onClick={() => onApply({ manufacturer, model: selectedModel, transmission, maxPrice })}
            className="w-full bg-[#2B5CE0] hover:bg-blue-700 text-white font-semibold py-3.5 px-8 rounded-xl transition-colors shadow-md text-lg"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>
  );
}
