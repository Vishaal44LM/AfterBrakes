import { useState, useEffect } from 'react';
import type { Car } from './CarCard';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import Tesseract from 'tesseract.js';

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
  const [dlError, setDlError] = useState('');
  const [aadhaarError, setAadhaarError] = useState('');
  const [isDlVerifying, setIsDlVerifying] = useState(false);
  const [isAadhaarVerifying, setIsAadhaarVerifying] = useState(false);

  useEffect(() => {
    const savedProfile = localStorage.getItem('ab_user_profile');
    if (savedProfile) {
      try {
        const profile = JSON.parse(savedProfile);
        if (profile.name) setName(profile.name);
        if (profile.phone) setPhone(profile.phone);
        if (profile.docsUploaded) {
          // Create dummy files to satisfy the form state and show blue ticks
          setDlFile(new File([''], 'Saved_Driving_Licence.jpg', { type: 'image/jpeg' }));
          setAadhaarFile(new File([''], 'Saved_Aadhaar_Card.jpg', { type: 'image/jpeg' }));
        }
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  const handleDlChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setDlError('');
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Block soft copies by filename heuristics only (screenshot/download)
    const lowerName = file.name.toLowerCase();
    if (lowerName.includes('screenshot') || lowerName.includes('screen') || lowerName.includes('download')) {
      setDlError("Rejected: Document appears to be a soft-copy/screenshot. Please upload a photo of the original physical card.");
      e.target.value = '';
      return;
    }
    
    if (file.type === 'application/pdf') {
      setDlFile(file);
      return;
    }

    setIsDlVerifying(true);
    try {
      const result = await Tesseract.recognize(file, 'eng');
      const text = result.data.text.toLowerCase();
      
      if (!text.includes('driving') && !text.includes('licence') && !text.includes('license') && !text.includes('dl') && !text.includes('transport')) {
        setDlError("Rejected: Not a valid Driving Licence.");
        e.target.value = '';
      } else {
        setDlFile(file);
      }
    } catch (err) {
      console.error(err);
      setDlError("Rejected: Could not verify document.");
      e.target.value = '';
    } finally {
      setIsDlVerifying(false);
    }
  };

  const handleAadhaarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setAadhaarError('');
    const file = e.target.files?.[0];
    if (!file) return;

    // Block soft copies by filename heuristics only (screenshot/download)
    const lowerName = file.name.toLowerCase();
    if (lowerName.includes('screenshot') || lowerName.includes('screen') || lowerName.includes('download')) {
      setAadhaarError("Rejected: Document appears to be a soft-copy/screenshot. Please upload a photo of the original physical card.");
      e.target.value = '';
      return;
    }

    if (file.type === 'application/pdf') {
      setAadhaarFile(file);
      return;
    }

    setIsAadhaarVerifying(true);
    try {
      const result = await Tesseract.recognize(file, 'eng');
      const text = result.data.text.toLowerCase();
      
      if (!text.includes('aadhaar') && !text.includes('aadhar') && !text.includes('uidai') && !text.includes('government of india') && !text.includes('india')) {
        setAadhaarError("Rejected: Not a valid Aadhaar Card.");
        e.target.value = '';
      } else {
        setAadhaarFile(file);
      }
    } catch (err) {
      console.error(err);
      setAadhaarError("Rejected: Could not verify document.");
      e.target.value = '';
    } finally {
      setIsAadhaarVerifying(false);
    }
  };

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
    
    // Save to local storage for future auto-fill
    localStorage.setItem('ab_user_profile', JSON.stringify({
      name,
      phone,
      docsUploaded: true
    }));
    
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
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  Driving Licence (Original)
                  {dlFile && <CheckCircle2 size={16} className="text-[#2B5CE0]" />}
                </label>
                {dlFile && (
                  <button type="button" onClick={() => setDlFile(null)} className="text-xs font-bold text-[#2B5CE0] underline">
                    Change
                  </button>
                )}
              </div>
              
              {!dlFile && (
                <div className={`border-2 border-dashed ${dlError ? 'border-red-400 bg-red-50' : 'border-gray-300 bg-gray-50'} rounded-xl p-6 flex flex-col items-center justify-center text-center relative overflow-hidden`}>
                  <input 
                    type="file" 
                    accept="image/png, image/jpeg, application/pdf"
                    capture="environment"
                    onChange={handleDlChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    required
                  />
                  {isDlVerifying ? (
                    <>
                      <Loader2 size={32} className="text-[#2B5CE0] animate-spin mb-3" />
                      <span className="text-sm font-bold text-gray-800">Verifying Document...</span>
                      <span className="text-xs text-gray-500 mt-1">Extracting text via AI</span>
                    </>
                  ) : dlError ? (
                    <>
                      <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center mb-2 shadow-sm">
                        <XCircle size={24} className="text-red-600" />
                      </div>
                      <span className="text-sm font-bold text-red-600 mb-1">{dlError}</span>
                      <span className="text-xs font-medium text-red-500 mt-1">Tap to try again</span>
                    </>
                  ) : (
                    <>
                      <span className="text-sm font-bold text-gray-800 bg-white border border-gray-300 px-4 py-2 rounded-lg mb-2 shadow-sm">Browse Files</span>
                      <span className="text-sm font-medium text-gray-600 mt-2">Tap to upload your Driving Licence</span>
                    </>
                  )}
                </div>
              )}
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  Aadhaar Card (Original)
                  {aadhaarFile && <CheckCircle2 size={16} className="text-[#2B5CE0]" />}
                </label>
                {aadhaarFile && (
                  <button type="button" onClick={() => setAadhaarFile(null)} className="text-xs font-bold text-[#2B5CE0] underline">
                    Change
                  </button>
                )}
              </div>
              
              {!aadhaarFile && (
                <div className={`border-2 border-dashed ${aadhaarError ? 'border-red-400 bg-red-50' : 'border-gray-300 bg-gray-50'} rounded-xl p-6 flex flex-col items-center justify-center text-center relative overflow-hidden`}>
                  <input 
                    type="file" 
                    accept="image/png, image/jpeg, application/pdf"
                    capture="environment"
                    onChange={handleAadhaarChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    required
                  />
                  {isAadhaarVerifying ? (
                    <>
                      <Loader2 size={32} className="text-[#2B5CE0] animate-spin mb-3" />
                      <span className="text-sm font-bold text-gray-800">Verifying Document...</span>
                      <span className="text-xs text-gray-500 mt-1">Extracting text via AI</span>
                    </>
                  ) : aadhaarError ? (
                    <>
                      <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center mb-2 shadow-sm">
                        <XCircle size={24} className="text-red-600" />
                      </div>
                      <span className="text-sm font-bold text-red-600 mb-1">{aadhaarError}</span>
                      <span className="text-xs font-medium text-red-500 mt-1">Tap to try again</span>
                    </>
                  ) : (
                    <>
                      <span className="text-sm font-bold text-gray-800 bg-white border border-gray-300 px-4 py-2 rounded-lg mb-2 shadow-sm">Browse Files</span>
                      <span className="text-sm font-medium text-gray-600 mt-2">Tap to upload your Aadhaar Card</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </form>
        </div>
        
        <div className="p-4 border-t border-gray-200 flex justify-between items-center bg-white">
          <button 
            type="submit"
            form="booking-form"
            className="w-full bg-[#2B5CE0] hover:bg-blue-700 text-white font-semibold py-4 px-8 rounded-xl transition-colors shadow-md shadow-blue-900/20 text-lg"
          >
            Continue to Payment
          </button>
        </div>
      </div>
    </div>
  );
}
