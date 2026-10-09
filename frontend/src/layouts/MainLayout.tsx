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
      <main className="flex-1 pb-[80px] overflow-y-auto">
        <Outlet />
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-[#141414] border-t border-gray-800 px-6 py-3 pb-safe z-50">
        <ul className="flex justify-between items-center max-w-md mx-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    `flex flex-col items-center gap-1 transition-colors ${
                      isActive ? 'text-[#2B5CE0]' : 'text-gray-500 hover:text-gray-400'
                    }`
                  }
                >
                  <Icon size={24} />
                  <span className="text-[10px] font-medium">{item.label}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
