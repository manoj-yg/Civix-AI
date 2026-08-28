import React from 'react';
import { Outlet, Link } from 'react-router-dom';
import { BottomNav } from './BottomNav';
import { ShieldCheck, Wifi, LayoutDashboard, User, Heart } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const FieldLayout = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'ENGINEER';
  const isCitizen = user?.role === 'CITIZEN' || !user?.role || user?.role === 'PUBLIC';

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 pb-24 max-w-lg mx-auto relative border-x border-slate-200/80 shadow-elevated">
      {/* Field / Citizen Glass Top Bar */}
      <header className="sticky top-0 z-30 glass-header-light px-4 h-14 flex items-center justify-between shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 to-emerald-500 flex items-center justify-center text-white font-extrabold text-sm shadow-sm">
            C
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-xs font-extrabold text-slate-900 tracking-tight leading-none">
                CIVIX <span className={isCitizen ? 'text-emerald-600' : 'text-blue-600'}>
                  {isCitizen ? 'CITIZEN' : 'FIELD'}
                </span>
              </h1>
              <span className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-full border ${
                isCitizen
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}>
                {isCitizen ? 'Public' : 'Inspector'}
              </span>
            </div>
            <div className="flex items-center gap-1 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className="text-[10px] font-semibold text-slate-500">GPS Locked (±3m)</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 font-bold">
            <Wifi className="w-3 h-3" />
            <span>Online</span>
          </div>

          {isAdmin && (
            <Link
              to="/admin"
              title="Admin GIS Portal"
              className="p-1.5 text-slate-600 hover:text-blue-600 bg-white border border-slate-200 rounded-lg shadow-2xs hover:bg-blue-50 transition-colors"
            >
              <LayoutDashboard className="w-4 h-4" />
            </Link>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="p-4 animate-fadeIn">
        <Outlet />
      </main>

      {/* Modern Floating Bottom Navigation */}
      <BottomNav />
    </div>
  );
};

