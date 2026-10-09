import { useState } from 'react';
import { X } from 'lucide-react';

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
  const [transmission, setTransmission] = useState('');
  const [maxPrice, setMaxPrice] = useState(10000);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 animate-in fade-in">
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95">
        <div className="p-4 flex items-center justify-between border-b border-gray-200">
          <button onClick={onClose} className="p-2 -ml-2 rounded-full hover:bg-gray-100 text-black transition-colors">
            <X size={24} />
          </button>
          <h2 className="text-lg font-bold text-black">Filters</h2>
          <button 
            onClick={() => { setManufacturer(''); setTransmission(''); setMaxPrice(10000); }} 
            className="text-sm font-medium text-black underline"
          >
            Clear
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-8">
          
          <div>
            <h3 className="text-lg font-bold text-black mb-4">Transmission</h3>
            <div className="flex gap-3">
              {['Any', 'Manual', 'Automatic'].map(type => (
                <button
                  key={type}
                  onClick={() => setTransmission(type === 'Any' ? '' : type)}
                  className={`flex-1 py-2 px-4 rounded-full border ${
                    (transmission === type || (type === 'Any' && !transmission))
                      ? 'border-black bg-black text-white' 
                      : 'border-gray-300 text-gray-700 hover:border-black'
                  } transition-colors font-medium text-sm`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-lg font-bold text-black mb-4">Manufacturer</h3>
            <div className="flex flex-wrap gap-2">
              {['Hyundai', 'Maruti Suzuki', 'Toyota', 'Honda', 'Mahindra', 'Tata'].map(brand => (
                <button
                  key={brand}
                  onClick={() => setManufacturer(brand)}
                  className={`py-2 px-4 rounded-full border ${
                    manufacturer === brand
                      ? 'border-black bg-black text-white' 
                      : 'border-gray-300 text-gray-700 hover:border-black'
                  } transition-colors font-medium text-sm`}
                >
                  {brand}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-black">Price per day</h3>
              <span className="text-sm font-semibold text-gray-600">Up to ₹{maxPrice}</span>
            </div>
            <input 
              type="range" 
              min="1000" 
              max="20000" 
              step="500"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-black h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-xs text-gray-500 mt-2 font-medium">
              <span>₹1,000</span>
              <span>₹20,000+</span>
            </div>
          </div>

        </div>
        
        <div className="p-4 border-t border-gray-200 flex justify-between items-center bg-white">
          <button 
            onClick={() => onApply({ manufacturer, transmission, maxPrice })}
            className="w-full bg-[#1E1E1E] hover:bg-black text-white font-semibold py-3.5 px-8 rounded-xl transition-colors shadow-md text-lg"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>
  );
}
