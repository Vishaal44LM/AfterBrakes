import { Outlet, NavLink } from 'react-router-dom';
import { Search, CalendarCheck, Heart, User } from 'lucide-react';

export default function MainLayout() {
  const navItems = [
    { to: '/explore', label: 'Explore', icon: Search },
    { to: '/bookings', label: 'Bookings', icon: CalendarCheck },
    { to: '/wishlists', label: 'Wishlists', icon: Heart },
    { to: '/profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-white font-sans flex flex-col">
      <main className="flex-1 pb-[100px] overflow-y-auto">
        <Outlet />
      </main>

      {/* Floating Bottom Navigation */}
      <nav className="fixed bottom-6 left-0 right-0 z-50 px-4 pointer-events-none">
        <div className="max-w-[340px] mx-auto bg-[#1C1C1C] rounded-[2rem] p-1.5 border border-gray-800 shadow-2xl pointer-events-auto">
          <ul className="flex justify-between items-center">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to} className="flex-1">
                  <NavLink to={item.to}>
                    {({ isActive }) => (
                      <div
                        className={`flex flex-col items-center justify-center py-2 px-1 rounded-[1.5rem] transition-all duration-300 ${
                          isActive ? 'bg-[#2A2A2A]' : 'hover:bg-[#252525]'
                        }`}
                      >
                        <Icon 
                          size={22} 
                          className={`mb-1 transition-colors ${isActive ? 'text-[#2B5CE0]' : 'text-gray-400'}`} 
                        />
                        <span 
                          className={`text-[10px] font-medium transition-colors ${
                            isActive ? 'text-white' : 'text-gray-400'
                          }`}
                        >
                          {item.label}
                        </span>
                      </div>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>
    </div>
  );
}
