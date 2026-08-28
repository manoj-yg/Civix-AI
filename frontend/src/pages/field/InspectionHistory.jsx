import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Search, ChevronRight, Clock, ChevronLeft, Filter, RefreshCw, X } from 'lucide-react';
import { SeverityBadge, StatusBadge } from '../../components/common/Badge';
import { inspectionApi } from '../../api/inspection.api';
import { formatDate } from '../../utils/formatters';
import { useAuth } from '../../context/AuthContext';

export const InspectionHistory = () => {
  const { user } = useAuth();
  const isCitizen = user?.role === 'CITIZEN' || !user?.role || user?.role === 'PUBLIC';

  const [inspections, setInspections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedType, setSelectedType] = useState('ALL');

  useEffect(() => {
    fetchInspections();
  }, [selectedType]);

  const fetchInspections = async () => {
    setLoading(true);
    try {
      const params = {};
      if (selectedType !== 'ALL') params.asset_type = selectedType.toLowerCase();

      const res = await inspectionApi.getInspections(params);
      const list = res.data || res.items || (Array.isArray(res) ? res : []);
      
      const uniqueItems = Array.from(new Map(list.map(item => [item.id, item])).values());
      setInspections(uniqueItems);
    } catch (err) {
      console.error('Failed to fetch history:', err);
      setInspections([]);
    } finally {
      setLoading(false);
    }
  };

  const filtered = inspections.filter((item) => {
    const term = search.toLowerCase();
    const typeMatch = (item.asset_type || '').toLowerCase().includes(term);
    const idMatch = (item.id || '').toLowerCase().includes(term);
    const noteMatch = (item.work_notes || '').toLowerCase().includes(term);
    return typeMatch || idMatch || noteMatch;
  });

  return (
    <div className="space-y-4 font-sans max-w-lg mx-auto">
      {/* Top Header */}
      <div className="flex items-center justify-between bg-white border border-slate-200 p-3.5 rounded-2xl shadow-subtle">
        <Link to="/field" className="text-xs font-extrabold text-slate-600 hover:text-slate-900 flex items-center gap-1">
          <ChevronLeft className="w-4 h-4" /> Home
        </Link>
        <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
          {isCitizen ? 'My Community Reports' : 'Database Records'}
        </span>
      </div>

      <div>
        <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
          {isCitizen ? 'Reported Neighborhood Incidents' : 'Inspection & Incident History'}
        </h2>
        <p className="text-xs text-slate-500 font-medium">Real-time status tracking & blockchain verification</p>
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
        <input
          type="text"
          placeholder="Search by defect ID, road name, or type..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full text-xs font-medium pl-10 pr-9 py-2.5 bg-white border border-slate-200 rounded-2xl focus-ring-civic placeholder:text-slate-400 shadow-2xs"
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Filter Category Chips */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
        {['ALL', 'ROAD', 'BRIDGE', 'FLYOVER', 'STREETLIGHT', 'FOOTPATH'].map((t) => (
          <button
            key={t}
            onClick={() => setSelectedType(t)}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition-all ${
              selectedType === t
                ? isCitizen
                  ? 'bg-emerald-600 text-white shadow-civic-green scale-[1.02]'
                  : 'bg-blue-600 text-white shadow-civic scale-[1.02]'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* History List */}
      {loading ? (
        <div className="p-8 text-center text-xs text-slate-400 font-bold bg-white rounded-3xl border border-slate-200">
          Loading records...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-200 rounded-3xl p-8 text-center space-y-1.5 shadow-subtle">
          <Clock className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-xs font-bold text-slate-700">No inspection records found</p>
          <p className="text-[11px] text-slate-400">Try changing your search terms or filter selection.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((item) => (
            <Link
              key={item.id}
              to={`/field/inspections/${item.id}`}
              className="bg-white border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between hover:border-blue-300 hover:shadow-subtle transition-all block group"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center font-extrabold text-xs text-blue-700 uppercase group-hover:bg-blue-600 group-hover:text-white transition-colors shrink-0">
                  {item.asset_type?.slice(0, 2) || 'RD'}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-900 capitalize">{item.asset_type || 'Road'}</span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="text-[10px] text-slate-400 font-medium mt-0.5">{formatDate(item.captured_at)}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <SeverityBadge level={item.severity_assessment?.severity_level || 'LOW'} />
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

