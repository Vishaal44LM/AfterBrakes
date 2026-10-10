import { useState } from 'react';
import { X, Check, Calendar, ChevronRight, ChevronLeft } from 'lucide-react';
import type { Car } from './CarCard';

export default function CarDetailModal({ 
  car, 
  onClose,
  onBook
}: { 
  car: Car; 
  onClose: () => void;
  onBook: () => void;
}) {
  const [showCalendar, setShowCalendar] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const prevMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  };
  const nextMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  };

  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const daysOfWeek = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/80 animate-in fade-in">
      <div className="w-full sm:max-w-md h-[90vh] sm:h-auto sm:max-h-[90vh] bg-[#1E1E1E] sm:rounded-3xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-full sm:zoom-in-95 rounded-t-3xl border border-gray-800">
        
        {/* Image Header */}
        <div className="relative h-64 sm:h-72 w-full shrink-0 bg-gray-800">
          <img src={car.photos[0]} alt={car.model} className="w-full h-full object-cover" />
          <button 
            onClick={onClose}
            className="absolute top-4 right-4 p-2 bg-black/50 hover:bg-black/80 backdrop-blur-md rounded-full text-white transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Details Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          <div className="flex justify-between items-start mb-4">
            <div>
              <h2 className="text-2xl font-bold text-white mb-1">{car.manufacturer} {car.model}</h2>
              <p className="text-gray-400">{car.dealerName}</p>
            </div>
          </div>
          
          <div className="flex gap-2 flex-wrap mb-6">
            <span className="px-3 py-1 bg-[#2A2A2A] rounded-full text-xs font-semibold text-gray-300 border border-gray-700">{car.transmission}</span>
            <span className="px-3 py-1 bg-[#2A2A2A] rounded-full text-xs font-semibold text-gray-300 border border-gray-700">{car.fuelType}</span>
            <span className="px-3 py-1 bg-[#2A2A2A] rounded-full text-xs font-semibold text-gray-300 border border-gray-700">{car.seats} Seats</span>
            <span className="px-3 py-1 bg-[#2A2A2A] rounded-full text-xs font-semibold text-gray-300 border border-gray-700">{car.year}</span>
          </div>

          <div className="space-y-4">
            <h3 className="font-bold text-lg text-white">Car details</h3>
            
            <ul className="space-y-3 mt-4 mb-6">
              <li className="flex items-center gap-3 text-sm text-gray-300">
                <Check size={18} className="text-[#2B5CE0]" /> Regularly serviced & sanitized
              </li>
              <li className="flex items-center gap-3 text-sm text-gray-300">
                <Check size={18} className="text-[#2B5CE0]" /> Unlimited kilometers
              </li>
            </ul>

            {!showCalendar ? (
              <button 
                onClick={() => setShowCalendar(true)}
                className="w-full flex items-center justify-between p-4 bg-[#2A2A2A] hover:bg-[#333] transition-colors rounded-2xl border border-gray-700"
              >
                <div className="flex items-center gap-3">
                  <Calendar size={20} className="text-[#2B5CE0]" />
                  <span className="font-semibold text-white">Check Availability</span>
                </div>
                <ChevronRight size={20} className="text-gray-400" />
              </button>
            ) : (
              <div className="bg-[#2A2A2A] rounded-2xl p-4 border border-gray-700 mt-4 animate-in fade-in zoom-in-95">
                <div className="flex justify-between items-center mb-4">
                  <button onClick={prevMonth} className="p-1 text-gray-400 hover:text-white transition-colors bg-[#333] rounded-lg">
                    <ChevronLeft size={16} />
                  </button>
                  <span className="font-bold text-white text-sm">
                    {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
                  </span>
                  <button onClick={nextMonth} className="p-1 text-gray-400 hover:text-white transition-colors bg-[#333] rounded-lg">
                    <ChevronRight size={16} />
                  </button>
                </div>
                
                <div className="grid grid-cols-7 gap-1 text-center mb-2">
                  {daysOfWeek.map(d => (
                    <div key={d} className="text-[10px] font-bold text-gray-500">{d}</div>
                  ))}
                </div>
                
                <div className="grid grid-cols-7 gap-1">
                  {(() => {
                    const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
                    const getFirstDayOfMonth = (year: number, month: number) => {
                      let day = new Date(year, month, 1).getDay();
                      return day === 0 ? 6 : day - 1; 
                    };

                    const year = currentMonth.getFullYear();
                    const month = currentMonth.getMonth();
                    const daysInMonth = getDaysInMonth(year, month);
                    const firstDay = getFirstDayOfMonth(year, month);
                    const today = new Date();
                    today.setHours(0,0,0,0);

                    const days = [];
                    for (let i = 0; i < firstDay; i++) {
                      days.push(<div key={`empty-${i}`} className="h-8 sm:h-9" />);
                    }
                    
                    for (let d = 1; d <= daysInMonth; d++) {
                      const cellDate = new Date(year, month, d);
                      cellDate.setHours(0,0,0,0);
                      const isPast = cellDate < today;
                      
                      let textClass = isPast 
                        ? "text-gray-600 line-through opacity-50" 
                        : "text-gray-200 font-medium bg-[#333] hover:bg-[#2B5CE0] hover:text-white rounded-lg cursor-pointer transition-colors";
                      
                      days.push(
                        <div
                          key={d}
                          className={`h-8 sm:h-9 flex items-center justify-center text-xs ${textClass}`}
                        >
                          {d}
                        </div>
                      );
                    }
                    return days;
                  })()}
                </div>
                
                <button 
                  onClick={() => setShowCalendar(false)}
                  className="w-full mt-4 py-2 text-xs font-bold text-gray-400 hover:text-white transition-colors uppercase tracking-wider bg-[#333] rounded-lg"
                >
                  Close Calendar
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="p-4 sm:p-5 bg-[#1E1E1E]/95 backdrop-blur-md border-t border-gray-800 flex items-center justify-between shrink-0">
          <div>
            <p className="text-2xl font-bold text-white">₹{car.pricePerDay}</p>
            <p className="text-xs text-gray-400">per day</p>
          </div>
          <button 
            onClick={onBook}
            className="bg-[#2B5CE0] hover:bg-blue-700 text-white font-bold py-3.5 px-10 rounded-2xl transition-colors shadow-lg shadow-blue-900/20"
          >
            Book Now
          </button>
        </div>
      </div>
    </div>
  );
}
