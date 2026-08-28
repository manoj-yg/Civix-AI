import React from 'react';
import { Card } from '../../components/common/Card';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, AreaChart, Area
} from 'recharts';
import { BarChart3, TrendingUp, ShieldCheck, Activity } from 'lucide-react';

const infraData = [
  { name: 'Roads', defects: 84 },
  { name: 'Bridges', defects: 22 },
  { name: 'Flyovers', defects: 35 },
  { name: 'Streetlights', defects: 19 },
  { name: 'Footpaths', defects: 42 },
];

const severityData = [
  { name: 'Low Risk', value: 210, color: '#10b981' },
  { name: 'Medium Risk', value: 92, color: '#f59e0b' },
  { name: 'High Risk', value: 38, color: '#f97316' },
  { name: 'Critical', value: 12, color: '#dc2626' },
];

const timeData = [
  { date: 'Mon', defects: 18, resolved: 14 },
  { date: 'Tue', defects: 24, resolved: 19 },
  { date: 'Wed', defects: 29, resolved: 22 },
  { date: 'Thu', defects: 22, resolved: 25 },
  { date: 'Fri', defects: 34, resolved: 28 },
  { date: 'Sat', defects: 31, resolved: 30 },
  { date: 'Sun', defects: 28, resolved: 24 },
];

export const Analytics = () => {
  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Infrastructure Analytics & Health Metrics
            </h1>
            <span className="bg-emerald-50 text-emerald-700 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-emerald-200">
              City-Wide Telemetry
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Statistical breakdown of public asset distresses, resolution velocity, and multi-ward trends
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Defects by Infrastructure */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900">Defects by Infrastructure Category</h3>
            <span className="text-[10px] font-bold text-slate-400">Total Count</span>
          </div>
          <div className="h-64 text-xs font-sans">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={infraData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }} />
                <Bar dataKey="defects" fill="#2563eb" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Defects by Severity */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900">Risk Severity Distribution</h3>
            <span className="text-[10px] font-bold text-slate-400">Proportional Share</span>
          </div>
          <div className="h-64 text-xs flex items-center justify-center font-sans">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={severityData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} innerRadius={45} label>
                  {severityData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 3: Defects Over Time */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 shadow-subtle p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900">Defect Capture vs. Resolution Velocity (7-Day Trend)</h3>
            <span className="text-[10px] font-bold text-slate-400">Daily Incidents</span>
          </div>
          <div className="h-64 text-xs font-sans">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0' }} />
                <Area type="monotone" dataKey="defects" stroke="#dc2626" fill="#fee2e2" fillOpacity={0.6} name="Defects Ingested" strokeWidth={2} />
                <Area type="monotone" dataKey="resolved" stroke="#10b981" fill="#d1fae5" fillOpacity={0.6} name="Defects Resolved" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

