import React, { useState, useEffect } from 'react';
import { Card } from '../../components/common/Card';
import { StatusBadge, SeverityBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Wrench, RefreshCw, Plus, Clock, Users, IndianRupee } from 'lucide-react';
import { maintenanceApi } from '../../api/maintenance.api';
import { formatDate } from '../../utils/formatters';

export const Maintenance = () => {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMaintenance();
  }, []);

  const fetchMaintenance = async () => {
    setLoading(true);
    try {
      const res = await maintenanceApi.getMaintenanceRecords();
      const list = res.data || res.items || (Array.isArray(res) ? res : []);
      setRecords(list);
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Maintenance Work Order Dispatch
            </h1>
            <span className="bg-blue-50 text-blue-700 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-blue-200">
              Contractor Queue
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Track assigned repair work orders, SLA deadlines, budget allocations, and execution status
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={fetchMaintenance} loading={loading} className="py-2.5 rounded-2xl text-xs font-extrabold">
            Refresh
          </Button>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">Work Order ID</th>
                <th className="py-3.5 px-4">Asset ID</th>
                <th className="py-3.5 px-4">Defect Issue</th>
                <th className="py-3.5 px-4">Assigned Team</th>
                <th className="py-3.5 px-4">Due Date</th>
                <th className="py-3.5 px-4">Est. Cost</th>
                <th className="py-3.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr><td colSpan={7} className="py-10 text-center text-slate-400 font-bold">Loading work orders...</td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={7} className="py-10 text-center text-slate-400 font-bold">No active maintenance work orders in database.</td></tr>
              ) : (
                records.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-extrabold text-slate-900">{m.id}</td>
                    <td className="py-3.5 px-4 font-extrabold text-blue-600">{m.asset_id || m.asset}</td>
                    <td className="py-3.5 px-4 font-bold text-slate-800">{m.defect || 'Road Resurfacing'}</td>
                    <td className="py-3.5 px-4 font-extrabold text-slate-700">{m.assigned_team || 'Zone 4 Asphalt Crew'}</td>
                    <td className="py-3.5 px-4 text-slate-400 font-medium">{formatDate(m.due_date)}</td>
                    <td className="py-3.5 px-4 font-extrabold text-emerald-600">{m.cost || '₹12,000'}</td>
                    <td className="py-3.5 px-4"><StatusBadge status={m.status} /></td>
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

