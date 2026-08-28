import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { User, ShieldCheck, MapPin, LogOut, CheckCircle2, ChevronLeft, Heart, Smartphone, Settings } from 'lucide-react';

export const FieldProfile = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isCitizen = user?.role === 'CITIZEN' || !user?.role || user?.role === 'PUBLIC';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="space-y-4 font-sans max-w-lg mx-auto">
      {/* Top Header */}
      <div className="flex items-center justify-between bg-white border border-slate-200 p-3.5 rounded-2xl shadow-subtle">
        <Link to="/field" className="text-xs font-extrabold text-slate-600 hover:text-slate-900 flex items-center gap-1">
          <ChevronLeft className="w-4 h-4" /> Home
        </Link>
        <Link to="/field/settings" className="text-xs font-extrabold text-blue-600 hover:text-blue-700 flex items-center gap-1">
          <Settings className="w-4 h-4" /> Settings
        </Link>
      </div>

      <div>
        <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
          {isCitizen ? 'Citizen Reporter Profile' : 'Field Inspector Profile'}
        </h2>
        <p className="text-xs text-slate-500 font-medium">Account identity and municipal permissions</p>
      </div>

      {/* Profile Card */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4 text-center shadow-subtle">
        <div className={`w-18 h-18 rounded-3xl flex items-center justify-center text-2xl font-extrabold mx-auto shadow-md border-2 border-white ring-4 ${
          isCitizen
            ? 'bg-gradient-to-tr from-emerald-600 to-teal-500 text-white ring-emerald-100'
            : 'bg-gradient-to-tr from-blue-600 to-indigo-600 text-white ring-blue-100'
        }`}>
          {user?.full_name?.charAt(0) || (isCitizen ? 'C' : 'I')}
        </div>

        <div>
          <h3 className="text-base font-extrabold text-slate-900">{user?.full_name || (isCitizen ? 'Citizen Reporter' : 'Municipal Inspector')}</h3>
          <p className="text-xs text-slate-500 font-medium">{user?.email || 'user@civix.gov'}</p>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-blue-50 text-blue-700 border border-blue-200">
          <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
          <span>Role: {user?.role || (isCitizen ? 'CITIZEN' : 'INSPECTOR')}</span>
        </div>
      </div>

      {/* Account Info Details */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3 text-xs shadow-subtle">
        <h4 className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px]">System Status & Jurisdiction</h4>
        
        <div className="flex items-center justify-between p-3 bg-slate-50 rounded-2xl border border-slate-100">
          <span className="text-slate-500 font-medium">Jurisdiction Ward</span>
          <span className="font-extrabold text-slate-900">Zone 4 - Bengaluru Urban</span>
        </div>

        <div className="flex items-center justify-between p-3 bg-slate-50 rounded-2xl border border-slate-100">
          <span className="text-slate-500 font-medium">Platform Access</span>
          <span className="font-extrabold text-slate-900">
            {isCitizen ? 'Public Citizen Incident Portal' : 'Field Inspector Mobile AI Station'}
          </span>
        </div>

        <div className="flex items-center justify-between p-3 bg-slate-50 rounded-2xl border border-slate-100">
          <span className="text-slate-500 font-medium">Sync Status</span>
          <span className="font-extrabold text-emerald-600 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> All Synced Online
          </span>
        </div>
      </div>

      <Button fullWidth variant="danger" icon={LogOut} onClick={handleLogout} className="py-3 text-xs font-extrabold">
        Sign Out Session
      </Button>
    </div>
  );
};

