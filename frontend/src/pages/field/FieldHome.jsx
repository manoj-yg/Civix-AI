import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  PlusCircle,
  MapPin,
  AlertTriangle,
  Clock,
  ShieldCheck,
  ChevronRight,
  Camera,
  Heart,
  CheckCircle2,
  Navigation,
  Sparkles,
  Layers,
  Zap,
  Activity,
  ArrowRight
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { SeverityBadge, StatusBadge } from '../../components/common/Badge';
import { inspectionApi } from '../../api/inspection.api';
import { useAuth } from '../../context/AuthContext';
import { formatDate } from '../../utils/formatters';

export const FieldHome = () => {
  const { user } = useAuth();
  const [recentInspections, setRecentInspections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [location, setLocation] = useState({ lat: 12.9716, lng: 77.5946, accuracy: 3, area: 'Central Ward, Zone 4' });

  const isCitizen = user?.role === 'CITIZEN' || !user?.role || user?.role === 'PUBLIC';

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setLocation(prev => ({
          ...prev,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.max(1, Math.round(pos.coords.accuracy))
        })),
        (err) => console.log('Location error:', err),
        { enableHighAccuracy: true }
      );
    }

    const fetchRecent = async () => {
      try {
        const res = await inspectionApi.getInspections({ limit: 6 });
        const list = res.data || res.items || (Array.isArray(res) ? res : []);
        setRecentInspections(list);
      } catch (err) {
        console.error('Failed to load recent inspections:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchRecent();
  }, []);

  return (
    <div className="space-y-4 font-sans">
      {/* Primary Role-Aware Hero Banner */}
      {isCitizen ? (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-teal-700 to-blue-700 p-5 sm:p-6 text-white shadow-civic-green">
          {/* Subtle civic watermark */}
          <div className="absolute top-0 right-0 -mr-8 -mt-8 w-44 h-44 rounded-full bg-white/10 blur-2xl pointer-events-none" />

          <div className="flex items-start justify-between relative z-10">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md text-[10px] font-extrabold uppercase tracking-wider text-emerald-100 border border-white/20">
                <Heart className="w-3 h-3 text-red-300 fill-red-300" />
                <span>Civic Neighborhood Portal</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold mt-2 tracking-tight">
                Hello, {user?.full_name || 'Citizen'}
              </h2>
              <p className="text-xs text-emerald-50 mt-1 max-w-[280px] leading-relaxed font-medium">
                Spot a pothole or hazard? Report it directly to municipal engineers in 1 tap.
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/30 shrink-0 shadow-sm">
              <Camera className="w-6 h-6 text-white" />
            </div>
          </div>

          <div className="mt-5 space-y-2 relative z-10">
            <Link to="/field/new" className="block">
              <Button
                size="lg"
                fullWidth
                variant="emerald"
                className="bg-white hover:bg-emerald-50 text-emerald-800 font-extrabold py-3 shadow-md border-0 text-xs sm:text-sm"
                icon={PlusCircle}
              >
                Report Pothole / Road Defect
              </Button>
            </Link>

            <Link to="/field/scan" className="block">
              <button
                type="button"
                className="w-full text-center py-2 px-3 text-xs font-bold text-emerald-100 hover:text-white flex items-center justify-center gap-1.5 transition-colors"
              >
                <Zap className="w-3.5 h-3.5 text-yellow-300" />
                <span>Launch Real-Time AI Camera Scanner</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-700 via-indigo-800 to-slate-900 p-5 sm:p-6 text-white shadow-civic">
          <div className="absolute top-0 right-0 -mr-8 -mt-8 w-44 h-44 rounded-full bg-blue-400/10 blur-2xl pointer-events-none" />

          <div className="flex items-start justify-between relative z-10">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md text-[10px] font-extrabold uppercase tracking-wider text-blue-200 border border-white/20">
                <Activity className="w-3 h-3 text-emerald-400" />
                <span>Field Inspector Workstation</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold mt-2 tracking-tight">
                Inspector {user?.full_name?.split(' ')[0] || ''}
              </h2>
              <p className="text-xs text-blue-100 mt-1 max-w-[280px] leading-relaxed font-medium">
                Real-time edge detection & automated Polygon blockchain audit logging active.
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/30 shrink-0 shadow-sm">
              <Camera className="w-6 h-6 text-white" />
            </div>
          </div>

          <div className="mt-5 space-y-2 relative z-10">
            <Link to="/field/scan" className="block">
              <Button
                size="lg"
                fullWidth
                variant="emerald"
                className="bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold py-3 shadow-md border-0 text-xs sm:text-sm"
                icon={Camera}
              >
                Start Real-Time Video Defect Scanner
              </Button>
            </Link>

            <Link to="/field/new" className="block">
              <Button
                size="md"
                fullWidth
                variant="outline"
                className="bg-white/10 hover:bg-white/20 text-white border-white/25 font-bold py-2 text-xs"
                icon={PlusCircle}
              >
                Manual Inspection Upload
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Citizen Quick Action Category Tiles */}
      {isCitizen && (
        <div className="space-y-2">
          <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider px-1">
            Common Report Categories
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { label: 'Pothole / Road', icon: '🕳️', bg: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200' },
              { label: 'Streetlight Out', icon: '💡', bg: 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200' },
              { label: 'Footpath Block', icon: '🚶', bg: 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200' },
              { label: 'Drainage Issue', icon: '🌊', bg: 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-200' },
            ].map((cat, i) => (
              <Link
                key={i}
                to="/field/new"
                className={`p-3 rounded-2xl border ${cat.bg} transition-all shadow-subtle flex flex-col items-center justify-center gap-1.5 text-center`}
              >
                <span className="text-xl">{cat.icon}</span>
                <span className="text-xs font-bold leading-tight">{cat.label}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Live GPS & Jurisdiction Accuracy Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-subtle flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
            <MapPin className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              {isCitizen ? 'Current Neighborhood' : 'Inspection Sector'}
            </p>
            <p className="text-xs font-extrabold text-slate-900 mt-0.5">
              {location.lat.toFixed(4)}° N, {location.lng.toFixed(4)}° E
            </p>
          </div>
        </div>
        <div className="text-right">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            ±{location.accuracy}m Fix
          </span>
          <p className="text-[10px] text-slate-400 font-medium mt-0.5">High Precision</p>
        </div>
      </div>

      {/* Citizen Transparency & Blockchain Trust Card */}
      <div className="bg-gradient-to-r from-emerald-50 via-white to-blue-50 border border-emerald-200/80 rounded-2xl p-4 space-y-1.5 shadow-subtle">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-xs">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Public Blockchain Transparency Guarantee</span>
          </div>
          <span className="text-[9px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full border border-emerald-200">
            Polygon Amoy
          </span>
        </div>
        <p className="text-[11px] text-slate-600 font-medium leading-relaxed">
          Every report is stamped immutably to the blockchain ledger. Municipal authorities cannot delete or hide reported issues.
        </p>
      </div>

      {/* Recent Activity / Reports Feed */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
            {isCitizen ? 'My Neighborhood Reports' : 'Recent Field Inspections'}
          </h3>
          <Link to="/field/history" className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-0.5">
            View All <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400 font-semibold bg-white rounded-2xl border border-slate-200">
            Loading recent records...
          </div>
        ) : recentInspections.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-8 text-center space-y-1.5">
            <Clock className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-bold text-slate-700">No issues reported yet</p>
            <p className="text-[11px] text-slate-400">Tap 'Report Pothole / Defect' above to capture road hazards.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {recentInspections.map((insp) => (
              <Link
                key={insp.id}
                to={`/field/inspections/${insp.id}`}
                className="bg-white border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between hover:border-blue-300 hover:shadow-subtle transition-all block group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center font-extrabold text-xs text-blue-700 uppercase shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                    {insp.asset_type?.slice(0, 2) || 'RD'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-900 capitalize">{insp.asset_type || 'Road'}</span>
                      <StatusBadge status={insp.status} />
                    </div>
                    <p className="text-[10px] text-slate-400 font-medium mt-0.5">{formatDate(insp.captured_at)}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <SeverityBadge level={insp.severity_assessment?.severity_level || 'LOW'} />
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

