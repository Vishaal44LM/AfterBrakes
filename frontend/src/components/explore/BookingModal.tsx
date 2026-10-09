import { useState } from 'react';
import { Car } from './CarCard';
import { useNavigate } from 'react-router-dom';

export default function BookingModal({
  car,
  startDate,
  endDate,
  onClose
}: {
  car: Car;
  startDate: string;
  endDate: string;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [dlFile, setDlFile] = useState<File | null>(null);
  const [aadhaarFile, setAadhaarFile] = useState<File | null>(null);

  // Simple duration calculation
  const start = new Date(startDate);
  const end = new Date(endDate);
  const durationDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600 * 24)));
  const estimatedTotal = durationDays * car.pricePerDay;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !phone || !dlFile || !aadhaarFile) {
      alert("Please fill in all details and upload the required original documents.");
      return;
    }
    
    // Move to payment placeholder
    navigate('/payment', {
      state: {
        car,
        startDate,
        endDate,
        durationDays,
        estimatedTotal,
        renterName: name
      }
    });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 animate-in fade-in">
      <div className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[95vh] overflow-hidden animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95">
        <div className="p-4 flex items-center justify-between border-b border-gray-200">
          <button onClick={onClose} className="px-4 py-2 text-sm font-bold bg-gray-100 rounded-full hover:bg-gray-200 text-black transition-colors">
            Close
          </button>
          <h2 className="text-lg font-bold text-black">Booking Details</h2>
          <div className="w-8"></div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-8">
          {/* Booking Summary */}
          <div className="bg-blue-50/50 p-4 rounded-2xl border border-blue-100">
            <h3 className="font-bold text-lg text-black mb-2">{car.manufacturer} {car.model}</h3>
            <p className="text-sm text-gray-600 mb-4">from {car.dealerName}</p>
            
            <div className="flex justify-between items-center text-sm font-medium text-gray-700 mb-2">
              <span>Dates:</span>
              <span>{startDate} to {endDate}</span>
            </div>
            <div className="flex justify-between items-center text-sm font-medium text-gray-700 mb-4">
              <span>Duration:</span>
              <span>{durationDays} days</span>
            </div>
            <div className="flex justify-between items-center border-t border-blue-200 pt-3">
              <span className="font-bold text-black">Estimated Total</span>
              <span className="font-bold text-[#2B5CE0] text-xl">₹{estimatedTotal.toLocaleString()}</span>
            </div>
          </div>

          <form id="booking-form" onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-bold text-gray-900 mb-1.5">Full Name</label>
              <input 
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-black focus:outline-none focus:border-black font-medium"
                placeholder="As per your ID"
              />
            </div>
            
            <div>
              <label className="block text-sm font-bold text-gray-900 mb-1.5">Phone Number</label>
              <input 
                type="tel"
                required
                value={phone}
                onChange={e => setPhone(e.target.value)}
                className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-black focus:outline-none focus:border-black font-medium"
                placeholder="10-digit mobile number"
              />
            </div>

            <div className="bg-yellow-50 p-4 rounded-xl border border-yellow-200 text-sm text-yellow-800 font-medium">
              We require original document photos for identity verification. Do not upload screenshots or edited copies. Your data is securely processed.
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-900 mb-1.5">Driving Licence (Original)</label>
              <div className="border-2 border-dashed border-gray-300 rounded-xl p-6 flex flex-col items-center justify-center text-center relative overflow-hidden bg-gray-50">
                <input 
                  type="file" 
                  accept="image/*"
                  onChange={e => setDlFile(e.target.files?.[0] || null)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  required
                />
                {dlFile ? (
                  <div className="font-medium text-[#2B5CE0]">Selected: {dlFile.name}</div>
                ) : (
                  <>
                    <span className="text-sm font-bold text-gray-800 bg-white border border-gray-300 px-4 py-2 rounded-lg mb-2 shadow-sm">Browse Files</span>
                    <span className="text-sm font-medium text-gray-600 mt-2">Tap to upload your Driving Licence</span>
                  </>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-900 mb-1.5">Aadhaar Card (Original)</label>
              <div className="border-2 border-dashed border-gray-300 rounded-xl p-6 flex flex-col items-center justify-center text-center relative overflow-hidden bg-gray-50">
                <input 
                  type="file" 
                  accept="image/*"
                  onChange={e => setAadhaarFile(e.target.files?.[0] || null)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  required
                />
                {aadhaarFile ? (
                  <div className="font-medium text-[#2B5CE0]">Selected: {aadhaarFile.name}</div>
                ) : (
                  <>
                    <span className="text-sm font-bold text-gray-800 bg-white border border-gray-300 px-4 py-2 rounded-lg mb-2 shadow-sm">Browse Files</span>
                    <span className="text-sm font-medium text-gray-600 mt-2">Tap to upload your Aadhaar Card</span>
                  </>
                )}
              </div>
            </div>
          </form>
        </div>
        
        <div className="p-4 border-t border-gray-200 flex justify-between items-center bg-white">
          <button 
            type="submit"
            form="booking-form"
            className="w-full bg-[#1E1E1E] hover:bg-black text-white font-semibold py-4 px-8 rounded-xl transition-colors shadow-md text-lg"
          >
            Continue to Payment
          </button>
        </div>
      </div>
    </div>
  );
}
