import { useState, useEffect } from 'react';
import { LogOut, User } from 'lucide-react';

export default function Profile() {
  const [userName, setUserName] = useState<string>('');

  useEffect(() => {
    const savedProfile = localStorage.getItem('ab_user_profile');
    if (savedProfile) {
      try {
        const profile = JSON.parse(savedProfile);
        if (profile.name) {
          setUserName(profile.name);
        }
      } catch (e) {
        console.error(e);
      }
    }
  }, []);
  const handleLogout = () => {
    // Clear authentication token
    localStorage.removeItem('token');
    // Clear user location preferences if needed
    // localStorage.removeItem('userLat');
    // localStorage.removeItem('userLng');
    
    // Redirect to Auth page
    window.location.href = '/auth';
  };

  return (
    <div className="p-4 sm:p-6 pt-16 min-h-screen bg-[#1E1E1E] text-white flex flex-col items-center max-w-md mx-auto w-full relative">
      
      <div className="w-full mb-8">
        <h1 className="text-3xl font-bold text-white tracking-tight">Profile</h1>
      </div>

      <div className="w-full bg-[#111111] rounded-[2rem] py-10 px-6 flex flex-col items-center justify-center border border-gray-800 shadow-lg relative">
        <div className="w-28 h-28 bg-[#2B5CE0]/10 rounded-full flex items-center justify-center mb-5">
          {userName ? (
            <span className="text-[44px] font-bold text-[#2B5CE0] tracking-tight">{userName.charAt(0).toUpperCase()}</span>
          ) : (
            <User size={48} className="text-[#2B5CE0]" />
          )}
        </div>
        
        <h2 className="text-[28px] font-bold text-white tracking-tight">{userName || 'Your Profile'}</h2>
      </div>

      <button 
        onClick={handleLogout}
        className="w-full flex items-center justify-center gap-2 py-4 mt-6 bg-[#2A2A2A] hover:bg-[#333333] text-gray-300 hover:text-white rounded-2xl transition-colors font-semibold border border-gray-800 shadow-sm"
      >
        <LogOut size={18} />
        <span>Log out</span>
      </button>
      
    </div>
  );
}
