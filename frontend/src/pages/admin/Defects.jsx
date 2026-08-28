import React, { useState, useEffect } from 'react';
import { Card } from '../../components/common/Card';
import { SeverityBadge, StatusBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { AlertOctagon, RefreshCw, Layers, CheckCircle2, ChevronRight } from 'lucide-react';
import { defectApi } from '../../api/defect.api';
import { formatDate } from '../../utils/formatters';

export const Defects = () => {
  const [defects, setDefects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    fetchDefects();
  }, [statusFilter]);

  const fetchDefects = async () => {
    setLoading(true);
    try {
      const params = statusFilter !== 'ALL' ? { status: statusFilter } : {};
      const res = await defectApi.getDefects(params);
      const list = res.data || res.items || (Array.isArray(res) ? res : []);
      setDefects(list);
    } catch (err) {
      console.error('Failed to load defects:', err);
      setDefects([]);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (id, newStatus) => {
    try {
      await defectApi.updateDefectStatus(id, newStatus);
      fetchDefects();
    } catch (err) {
      console.error('Failed to update defect status:', err);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Defect Taxonomy & Lifecycle
            </h1>
            <span className="bg-red-50 text-red-700 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-red-200">
              YOLOv8 Classified
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Potholes, rutting, alligator cracking, longitudinal fissures, and depth profiles
          </p>
        </div>

        <Button variant="outline" size="sm" icon={RefreshCw} onClick={fetchDefects} loading={loading} className="py-2.5 rounded-2xl text-xs font-extrabold">
          Refresh
        </Button>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 text-xs no-scrollbar">
        {['ALL', 'NEW', 'UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'VERIFIED'].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`px-3.5 py-1.5 rounded-xl font-extrabold shrink-0 transition-all ${
              statusFilter === st
                ? 'bg-blue-600 text-white shadow-civic'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Defects Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">Defect Classification</th>
                <th className="py-3.5 px-4">AI Confidence</th>
                <th className="py-3.5 px-4">Surface Area ($m^2$)</th>
                <th className="py-3.5 px-4">Inspection UUID</th>
                <th className="py-3.5 px-4">Date Logged</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-400 font-bold">Loading defect records...</td></tr>
              ) : defects.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-400 font-bold">No defect records found matching criteria.</td></tr>
              ) : (
                defects.map((def) => (
                  <tr key={def.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 font-extrabold text-slate-900 capitalize flex items-center gap-2">
                      <AlertOctagon className="w-4 h-4 text-red-500 shrink-0" />
                      <span>{def.class_name || 'Road Pothole'}</span>
                    </td>
                    <td className="py-3.5 px-4 font-extrabold text-emerald-600">{Math.round((def.confidence || 0.9) * 100)}%</td>
                    <td className="py-3.5 px-4 font-bold text-slate-700">{def.area_sq_m || 0.35} m²</td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-500 truncate max-w-[140px]">{def.inspection_id?.slice(0, 10)}...</td>
                    <td className="py-3.5 px-4 text-slate-400 font-medium">{formatDate(def.created_at)}</td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => handleStatusChange(def.id, 'RESOLVED')}
                        className="text-xs text-blue-600 hover:text-blue-800 font-extrabold bg-blue-50 px-2.5 py-1 rounded-xl border border-blue-200 hover:bg-blue-100 transition-colors shadow-2xs"
                      >
                        Mark Resolved
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

