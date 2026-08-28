import React, { useState } from 'react';
import { Card } from '../../components/common/Card';
import { SeverityBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Lightbulb, CheckCircle2, XCircle, UserPlus, Eye, Sparkles, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';

export const Recommendations = () => {
  const [items, setItems] = useState([
    {
      id: 'REC-101',
      asset: 'BRIDGE-1042',
      issue: 'High structural crack growth rate detected on Expansion Joint #3.',
      risk: 88,
      priority: 'HIGH',
      recommendation: 'Schedule immediate NDT structural tension inspection and joint re-sealing.',
      reason: 'Crack propagation velocity increased by 42% over 30 days due to heavy commercial axle traffic.',
      date: '2026-08-16',
    },
    {
      id: 'REC-102',
      asset: 'ROAD-8801',
      issue: 'Interconnected alligator cracking across 120m roadway sub-base.',
      risk: 76,
      priority: 'HIGH',
      recommendation: 'Perform cold-milling and asphalt overlay resurfacing.',
      reason: 'Water infiltration risk threatens complete sub-grade structural collapse before monsoon season.',
      date: '2026-08-15',
    },
  ]);
  const [toast, setToast] = useState(null);

  const handleAction = (id, action) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    setToast(`Recommendation ${id} ${action}d successfully.`);
    setTimeout(() => setToast(null), 3000);
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              AI Decision Support & Work Orders
            </h1>
            <span className="bg-blue-50 text-blue-700 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-blue-200 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-blue-600" />
              LLM Synthesis
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Automated engineering repair remediation generation conforming to IRC standards
          </p>
        </div>
      </div>

      {toast && (
        <div className="bg-emerald-50 text-emerald-800 border border-emerald-200 p-3.5 rounded-2xl text-xs font-extrabold flex items-center gap-2 animate-fadeIn shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{toast}</span>
        </div>
      )}

      <div className="space-y-4">
        {items.map((item) => (
          <div key={item.id} className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono font-extrabold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-xl border border-blue-200">
                  {item.asset}
                </span>
                <span className="text-xs text-slate-400 font-medium">{item.date}</span>
              </div>
              <SeverityBadge level={item.priority} />
            </div>

            <div>
              <h3 className="text-sm font-extrabold text-slate-900">{item.issue}</h3>
              <div className="mt-2.5 p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl">
                <span className="text-[10px] font-extrabold text-blue-700 uppercase tracking-wider block">Recommended Engineering Action</span>
                <p className="text-xs font-bold text-blue-950 mt-0.5">{item.recommendation}</p>
              </div>
            </div>

            <div className="text-xs text-slate-600 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
              <span className="font-extrabold text-slate-900 block mb-0.5 text-[11px]">AI Reasoning Telemetry:</span>
              <p className="font-medium">{item.reason}</p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <Button size="sm" variant="secondary" icon={XCircle} onClick={() => handleAction(item.id, 'Reject')} className="font-extrabold text-xs py-2 px-3 rounded-xl">
                Dismiss
              </Button>
              <Button size="sm" variant="primary" icon={CheckCircle2} onClick={() => handleAction(item.id, 'Approve')} className="font-extrabold text-xs py-2 px-3 rounded-xl shadow-sm">
                Approve & Dispatch Work Order
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

