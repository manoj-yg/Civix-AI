import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, MapPin, Camera, History, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const BottomNav = () => {
  const { user } = useAuth();
  const isCitizen = user?.role === 'CITIZEN' || !user?.role || user?.role === 'PUBLIC';

  const navs = [
    { path: '/field', label: 'Home', icon: Home, end: true },
    { path: '/field/map', label: 'Map', icon: MapPin },
    { path: '/field/scan', label: isCitizen ? 'Quick AI' : 'Scanner', icon: Camera, highlight: true },
    { path: '/field/history', label: isCitizen ? 'Reports' : 'History', icon: History },
    { path: '/field/profile', label: 'Profile', icon: User },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 glass-nav-light px-3 py-2 flex items-center justify-around max-w-lg mx-auto border-x border-slate-200">
      {navs.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 transition-all ${
                item.highlight
                  ? isCitizen
                    ? 'text-white bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-1.5 rounded-2xl font-extrabold shadow-civic-green scale-105 active:scale-95'
                    : 'text-white bg-gradient-to-r from-blue-600 to-indigo-600 px-3.5 py-1.5 rounded-2xl font-extrabold shadow-civic scale-105 active:scale-95'
                  : isActive
                  ? isCitizen
                    ? 'text-emerald-700 font-extrabold'
                    : 'text-blue-700 font-extrabold'
                  : 'text-slate-500 hover:text-slate-900 font-semibold'
              }`
            }
          >
            <Icon className={item.highlight ? 'w-5 h-5' : 'w-4 h-4'} />
            <span className="text-[10px] leading-tight">{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
};

