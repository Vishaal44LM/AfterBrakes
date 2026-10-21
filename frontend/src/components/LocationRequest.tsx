import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { HIGH_ACCURACY_GEO_OPTIONS } from '../utils/maps';
import { detectUserCountry } from '../utils/countryPhoneUtils';

export default function LocationRequest({ onComplete }: { onComplete: () => void }) {
  const [status, setStatus] = useState<'IDLE' | 'LOADING' | 'ERROR'>('IDLE');
  const [errorMsg, setErrorMsg] = useState('');

  const requestLocation = () => {
    setStatus('LOADING');
    if (!navigator.geolocation) {
      setErrorMsg('Geolocation is not supported by your browser');
      setStatus('ERROR');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        // Save the location so other parts of the app can use it
        localStorage.setItem('userLat', position.coords.latitude.toString());
        localStorage.setItem('userLng', position.coords.longitude.toString());
        detectUserCountry().catch(() => {});
        onComplete();
      },
      (error) => {
        console.error(error);
        setErrorMsg('We need your location to find nearby mechanics. Please click "Allow" when the browser asks.');
        setStatus('ERROR');
      },
      HIGH_ACCURACY_GEO_OPTIONS
    );
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-[#1E1E1E] px-4 py-8 font-sans">
      <div className="w-full max-w-md bg-transparent flex flex-col items-center animate-in fade-in zoom-in-95 duration-300">
        <div className="w-24 h-24 bg-[#2B5CE0]/10 rounded-full flex items-center justify-center mb-8">
          <MapPin size={48} className="text-[#2B5CE0]" />
        </div>
        <h2 className="text-3xl font-bold text-center text-white mb-4">
          Enable Location
        </h2>
        <p className="text-gray-400 text-center mb-10 px-2 text-[17px] leading-relaxed">
          We need your location to connect you with the nearest available mechanics when you have a breakdown.
        </p>
        
        {status === 'ERROR' && (
          <div className="mb-8 text-red-400 text-sm font-medium text-center bg-red-400/10 p-4 rounded-xl w-full">
            {errorMsg}
          </div>
        )}

        <button
          onClick={requestLocation}
          disabled={status === 'LOADING'}
          className="w-full bg-[#2B5CE0] hover:bg-blue-600 text-white font-medium py-4 px-4 rounded-xl transition-colors disabled:opacity-50 flex justify-center items-center text-lg"
        >
          {status === 'LOADING' ? (
             <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            'Allow Location Access'
          )}
        </button>
      </div>
    </div>
  );
}
