import { useLocation, useNavigate } from 'react-router-dom';

export default function PaymentPlaceholder() {
  const location = useLocation();
  const navigate = useNavigate();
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

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-white font-sans flex flex-col">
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

        <div className="bg-blue-900/20 border border-blue-800 p-5 rounded-2xl">
          <h3 className="font-bold text-blue-400 mb-2">Payment Integration Upcoming</h3>
          <p className="text-sm text-blue-200/70 leading-relaxed">
            Online payment (Razorpay) will be enabled in a future phase. For now, this is a placeholder page to review your booking details. Your booking is NOT yet confirmed.
          </p>
        </div>

        <button 
          onClick={() => {
            alert("This will open Google Maps to the dealer's location in the future.");
          }}
          className="w-full bg-[#1E1E1E] border border-gray-600 hover:bg-gray-800 text-white font-semibold py-4 px-8 rounded-xl transition-colors flex items-center justify-center gap-3 text-lg"
        >
          Show Directions to Dealer
        </button>

      </div>
    </div>
  );
}
