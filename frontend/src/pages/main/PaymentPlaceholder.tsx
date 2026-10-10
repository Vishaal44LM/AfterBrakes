import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';

export default function PaymentPlaceholder() {
  const location = useLocation();
  const navigate = useNavigate();
  const [showSuccess, setShowSuccess] = useState(false);
  const { state } = location;

  if (!state) {
    return (
      <div className="min-h-screen bg-[#1E1E1E] text-white flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-bold mb-4">No Booking Details Found</h1>
        <button onClick={() => navigate('/explore')} className="bg-[#2B5CE0] py-2 px-6 rounded-lg font-medium">Go back to Explore</button>
      </div>
    );
  }

  const { car, startDate, endDate, durationDays, estimatedTotal } = state;

  const handlePay = () => {
    const existing = JSON.parse(localStorage.getItem('ab_bookings') || '[]');
    const newBooking = {
      id: Date.now().toString(),
      ...state,
      status: 'confirmed',
      bookingDate: new Date().toISOString()
    };
    localStorage.setItem('ab_bookings', JSON.stringify([newBooking, ...existing]));
    
    setShowSuccess(true);
    setTimeout(() => {
      navigate('/bookings');
    }, 2000);
  };

  if (showSuccess) {
    return (
      <div className="min-h-screen bg-[#1E1E1E] text-white flex flex-col items-center justify-center p-6 text-center animate-in fade-in">
        <div className="w-20 h-20 bg-green-500/20 text-green-400 rounded-full flex items-center justify-center mb-6">
          <CheckCircle2 size={48} />
        </div>
        <h1 className="text-3xl font-bold mb-2">Booking Confirmed!</h1>
        <p className="text-gray-400 mb-8 max-w-sm">Your payment of ₹{estimatedTotal.toLocaleString()} was successful. The dealer has received your request.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-white font-sans flex flex-col max-w-md mx-auto w-full relative shadow-2xl">
      <div className="p-4 flex items-center border-b border-gray-800">
        <button onClick={() => navigate(-1)} className="px-4 py-2 text-sm font-bold bg-gray-800 rounded-full hover:bg-gray-700 transition-colors">
          Back
        </button>
        <h1 className="text-lg font-bold ml-4">Review & Pay</h1>
      </div>

      <div className="p-6 flex-1 space-y-6 max-w-md mx-auto w-full">
        
        <div className="bg-[#2A2A2A] p-5 rounded-2xl border border-gray-700">
          <h2 className="font-bold text-xl mb-1">{car.manufacturer} {car.model}</h2>
          <p className="text-gray-400 text-sm mb-6">{car.dealerName}</p>

          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Rental period</span>
              <span className="font-medium">{startDate} to {endDate}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Duration</span>
              <span className="font-medium">{durationDays} days</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Price per day</span>
              <span className="font-medium">₹{car.pricePerDay.toLocaleString()}</span>
            </div>
            <div className="border-t border-gray-700 pt-3 mt-3 flex justify-between items-center">
              <span className="font-bold text-gray-200">Estimated Total</span>
              <span className="font-bold text-white text-xl">₹{estimatedTotal.toLocaleString()}</span>
            </div>
            <p className="text-[11px] text-gray-500 text-right mt-1">* Final amount subject to confirmation by dealer</p>
          </div>
        </div>

        <button 
          onClick={handlePay}
          className="w-full bg-[#2B5CE0] hover:bg-blue-700 text-white font-semibold py-4 px-8 rounded-xl transition-colors shadow-md shadow-blue-900/20 text-xl"
        >
          Pay ₹{estimatedTotal.toLocaleString()}
        </button>

      </div>
    </div>
  );
}
