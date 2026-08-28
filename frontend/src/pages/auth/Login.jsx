import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import {
  ShieldCheck,
  Lock,
  Mail,
  UserCheck,
  Smartphone,
  CheckCircle2,
  ArrowRight,
  Heart,
  AlertCircle,
  Eye,
  EyeOff,
  Sparkles,
  Layers,
  Check,
  Compass
} from 'lucide-react';

export const Login = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [email, setEmail] = useState('citizen@civix.gov');
  const [password, setPassword] = useState('citizen123');
  const [role, setRole] = useState('CITIZEN');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRoleSelect = (selectedRole) => {
    setRole(selectedRole);
    setError('');
    if (selectedRole === 'CITIZEN') {
      setEmail('citizen@civix.gov');
      setPassword('citizen123');
    } else if (selectedRole === 'INSPECTOR') {
      setEmail('inspector@civix.gov');
      setPassword('inspector123');
    } else {
      setEmail('admin@civix.gov');
      setPassword('admin123');
    }
  };

  const handleCitizenQuickLogin = async () => {
    setLoading(true);
    setError('');
    try {
      const user = await login({ email: 'citizen.guest@civix.gov', password: 'guest', role: 'CITIZEN' });
      navigate('/field');
    } catch (err) {
      try {
        await login({ email: 'citizen@civix.gov', password: 'citizen123', role: 'CITIZEN' });
        navigate('/field');
      } catch (fallbackErr) {
        setError(fallbackErr.message || err.message || 'Instant citizen login failed. Please enter credentials below.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const user = await login({ email, password, role });
      const userRole = (user?.role || role || '').toUpperCase();
      if (userRole === 'ADMIN' || userRole === 'ENGINEER') {
        navigate('/admin');
      } else {
        navigate('/field');
      }
    } catch (err) {
      console.error('Login submission error:', err);
      setError(err.message || 'Invalid email or password. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 font-sans selection:bg-blue-600 selection:text-white">
      {/* Decorative Civic Background Blurs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-blue-100 rounded-full blur-3xl opacity-60"></div>
        <div className="absolute top-1/2 -right-32 w-96 h-96 bg-emerald-100 rounded-full blur-3xl opacity-60"></div>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        {/* Civic Shield Badge Icon */}
        <div className="relative inline-block mb-3">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-emerald-500 flex items-center justify-center text-white font-extrabold text-2xl shadow-civic-green mx-auto border-2 border-white ring-4 ring-blue-50">
            C
          </div>
          <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center text-[9px] text-white font-bold">
            ✓
          </span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          CIVIX <span className="text-blue-600">AI</span> Platform
        </h1>
        <p className="mt-1 text-xs text-slate-500 max-w-xs mx-auto font-medium">
          Predictive Public Infrastructure & Road Intelligence Portal
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-7 px-6 sm:px-8 shadow-elevated rounded-3xl border border-slate-200/90 space-y-5">
          
          {/* Quick Citizen 1-Click Direct Reporting Banner */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200 p-4 space-y-2.5 shadow-subtle">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-emerald-800 font-extrabold text-xs">
                <span className="p-1 rounded-md bg-emerald-600 text-white">
                  <Heart className="w-3.5 h-3.5 fill-current" />
                </span>
                <span>Public Citizen Portal</span>
              </div>
              <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
                Zero Setup
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed font-medium">
              Report potholes, road hazards, or streetlight outages in your neighborhood in 1 tap.
            </p>

            <Button
              type="button"
              onClick={handleCitizenQuickLogin}
              loading={loading}
              fullWidth
              variant="emerald"
              size="md"
              icon={ArrowRight}
              className="text-xs py-2.5"
            >
              Continue as Citizen Reporter (Instant Access)
            </Button>
          </div>

          {/* Divider */}
          <div className="relative flex items-center justify-center my-3">
            <div className="border-t border-slate-200 w-full" />
            <span className="bg-white px-3 text-[10px] uppercase font-extrabold tracking-wider text-slate-400 absolute">
              Or Sign In With Account
            </span>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-semibold animate-fadeIn">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-500 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Interactive Role Switcher Tabs */}
          <div>
            <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-2">
              Select Workspace Role
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => handleRoleSelect('CITIZEN')}
                className={`py-2 px-2 text-xs font-bold rounded-lg transition-all flex flex-col items-center gap-0.5 ${
                  role === 'CITIZEN'
                    ? 'bg-emerald-600 text-white shadow-sm scale-[1.02]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Citizen</span>
                <span className="text-[9px] opacity-85 font-normal">Public Access</span>
              </button>

              <button
                type="button"
                onClick={() => handleRoleSelect('INSPECTOR')}
                className={`py-2 px-2 text-xs font-bold rounded-lg transition-all flex flex-col items-center gap-0.5 ${
                  role === 'INSPECTOR'
                    ? 'bg-blue-600 text-white shadow-sm scale-[1.02]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Inspector</span>
                <span className="text-[9px] opacity-85 font-normal">Field App</span>
              </button>

              <button
                type="button"
                onClick={() => handleRoleSelect('ADMIN')}
                className={`py-2 px-2 text-xs font-bold rounded-lg transition-all flex flex-col items-center gap-0.5 ${
                  role === 'ADMIN'
                    ? 'bg-slate-900 text-white shadow-sm scale-[1.02]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Admin</span>
                <span className="text-[9px] opacity-85 font-normal">GIS Portal</span>
              </button>
            </div>
          </div>

          {/* Sign In Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Official Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full text-xs font-medium pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus-ring-civic text-slate-900 placeholder:text-slate-400"
                  placeholder="user@civix.gov"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full text-xs font-medium pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus-ring-civic text-slate-900 placeholder:text-slate-400"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              fullWidth
              size="lg"
              loading={loading}
              variant={role === 'CITIZEN' ? 'emerald' : role === 'INSPECTOR' ? 'primary' : 'primary'}
              className={`py-3 text-xs shadow-sm ${
                role === 'ADMIN' ? 'bg-slate-900 hover:bg-slate-800 border-slate-900' : ''
              }`}
            >
              Sign In to {role === 'ADMIN' ? 'Admin GIS Dashboard' : role === 'INSPECTOR' ? 'Field Inspector App' : 'Citizen Reporting Portal'}
            </Button>
          </form>

          {/* Quick Demo Credentials Autofill Pill Bar */}
          <div className="pt-2 border-t border-slate-100">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5 text-center">
              Quick Test Autofill
            </span>
            <div className="flex justify-center gap-1.5">
              <button
                type="button"
                onClick={() => handleRoleSelect('CITIZEN')}
                className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
              >
                Citizen Demo
              </button>
              <button
                type="button"
                onClick={() => handleRoleSelect('INSPECTOR')}
                className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors"
              >
                Inspector Demo
              </button>
              <button
                type="button"
                onClick={() => handleRoleSelect('ADMIN')}
                className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 transition-colors"
              >
                Admin Demo
              </button>
            </div>
          </div>

          <div className="text-center pt-1">
            <p className="text-xs text-slate-500">
              Need a municipal account?{' '}
              <Link to="/register" className="font-bold text-blue-600 hover:text-blue-700 hover:underline">
                Register Credentials
              </Link>
            </p>
          </div>
        </div>

        {/* Footer Trust Seal */}
        <div className="mt-6 flex items-center justify-center gap-2 text-slate-400 text-[11px]">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Secured with Polygon Amoy Cryptographic Ledger</span>
        </div>
      </div>
    </div>
  );
};


