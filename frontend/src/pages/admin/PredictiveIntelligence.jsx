import React from 'react';
import { Card } from '../../components/common/Card';
import { SeverityBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { TrendingUp, AlertTriangle, Cpu, ShieldAlert, ChevronRight, Activity, Calendar, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';

export const PredictiveIntelligence = () => {
  const predictions = [
    {
      assetId: 'BRIDGE-1042',
      name: 'Hebbal Flyover Pier 4 Expansion Joint',
      infraType: 'Bridge',
      currentRisk: 72,
      predictedRisk: 88,
      horizon: '30 Days',
      failureProbability: '74%',
      confidence: '89%',
      recommendation: 'Schedule structural tension inspection within 7 days.',
    },
    {
      assetId: 'ROAD-8801',
      name: 'MG Road Corridor Sub-base',
      infraType: 'Road',
      currentRisk: 55,
      predictedRisk: 79,
      horizon: '45 Days',
      failureProbability: '62%',
      confidence: '92%',
      recommendation: 'Apply asphalt resurfacing before monsoon saturation.',
    },
    {
      assetId: 'FLYOVER-302',
      name: 'Silk Board Junction South Ramp',
      infraType: 'Flyover',
      currentRisk: 68,
      predictedRisk: 85,
      horizon: '60 Days',
      failureProbability: '69%',
      confidence: '91%',
      recommendation: 'Perform epoxy crack injection on cantilever slab.',
    }
  ];

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Predictive Infrastructure Intelligence
            </h1>
            <span className="bg-blue-50 text-blue-700 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-blue-200">
              LSTM 30/60/90-Day
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Time-series forecasting, climate stress modeling, and structural risk deterioration curves
          </p>
        </div>

        <Link to="/admin/analytics">
          <Button variant="outline" size="sm" icon={Activity} className="py-2.5 rounded-2xl text-xs font-extrabold">
            Analytics Overview
          </Button>
        </Link>
      </div>

      {/* Disclaimers Banner */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-3xl p-5 shadow-subtle flex items-start gap-3">
        <Cpu className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-900 leading-relaxed font-medium">
          <span className="font-extrabold">AI Prediction Methodology: </span>
          Deterioration scores are probabilistic estimates calculated from structural geometry, traffic velocity, and monsoon climate satellite indicators. Use as decision support alongside engineering field validation.
        </div>
      </div>

      {/* Prediction Cards List */}
      <div className="space-y-4">
        {predictions.map((p) => (
          <div key={p.assetId} className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-extrabold text-blue-600">{p.assetId}</span>
                  <span className="text-xs font-extrabold text-slate-400 capitalize">({p.infraType})</span>
                </div>
                <h3 className="text-base font-extrabold text-slate-900 mt-0.5">{p.name}</h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">AI Confidence:</span>
                <span className="text-xs font-extrabold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">{p.confidence}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Current Risk</span>
                <span className="text-lg font-extrabold text-amber-600">{p.currentRisk}/100</span>
              </div>

              <div className="bg-red-50/60 p-3.5 rounded-2xl border border-red-200">
                <span className="text-red-700 block text-[10px] uppercase font-bold">Predicted Risk ({p.horizon})</span>
                <span className="text-lg font-extrabold text-red-600">{p.predictedRisk}/100</span>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Prediction Horizon</span>
                <span className="text-sm font-extrabold text-slate-900">{p.horizon}</span>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Failure Probability</span>
                <span className="text-sm font-extrabold text-red-600">{p.failureProbability}</span>
              </div>
            </div>

            <div className="bg-blue-50/60 p-4 rounded-2xl border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <span className="text-[10px] font-extrabold uppercase text-blue-700">Engineering Remediation Recommendation</span>
                <p className="font-bold text-blue-950 mt-0.5">{p.recommendation}</p>
              </div>
              <Link to="/admin/maintenance" className="shrink-0">
                <Button size="sm" variant="primary" icon={Wrench} className="font-extrabold text-xs py-2 px-3 rounded-xl shadow-sm">
                  Schedule Work Order
                </Button>
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

