import React, { useEffect, useState } from 'react';
import { SeverityBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Cpu, Activity, Wrench, RefreshCw, Calendar } from 'lucide-react';
import { Link } from 'react-router-dom';
import { analyticsApi } from '../../api/analytics.api';

export const PredictiveIntelligence = () => {
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadForecasts = async () => {
    setLoading(true);
    try {
      const res = await analyticsApi.getPredictiveForecasts(20);
      setPredictions(res.data || res || []);
    } catch (err) {
      console.error('Failed to load live LSTM forecasts:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadForecasts();
  }, []);

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-subtle">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Predictive Infrastructure Intelligence
            </h1>
            <span className="bg-blue-50 text-blue-700 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-blue-200">
              Live PyTorch LSTM (90-Day RUL)
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Real-time 2-Layer LSTM + Temporal Attention degradation forecasts over live database inspections
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            onClick={loadForecasts}
            loading={loading}
            className="py-2.5 rounded-2xl text-xs font-extrabold"
          >
            Refresh LSTM
          </Button>
          <Link to="/admin/analytics">
            <Button variant="outline" size="sm" icon={Activity} className="py-2.5 rounded-2xl text-xs font-extrabold">
              Analytics
            </Button>
          </Link>
        </div>
      </div>

      {/* Methodology Banner */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-3xl p-5 shadow-subtle flex items-start gap-3">
        <Cpu className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-900 leading-relaxed font-medium">
          <span className="font-extrabold">Live LSTM Prediction Engine Active: </span>
          Deterioration probabilities, 90-day projected structural risk scores, and remaining days-to-critical thresholds are inferred directly by `models/lstm_maintenance.pt` using each asset's type criticality, XGBoost structural risk, traffic load, and monsoon stress factors.
        </div>
      </div>

      {loading ? (
        <div className="p-10 text-center text-xs font-bold text-slate-400 bg-white rounded-3xl border border-slate-200 shadow-subtle">
          Executing LSTM forecasts across monitored inspections...
        </div>
      ) : predictions.length === 0 ? (
        <div className="p-10 text-center text-xs font-bold text-slate-400 bg-white rounded-3xl border border-slate-200 shadow-subtle">
          No inspections available yet for LSTM forecasting.
        </div>
      ) : (
        <div className="space-y-4">
          {predictions.map((p) => (
            <div key={p.inspection_id} className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-extrabold text-blue-600">
                      {p.inspection_id.slice(0, 8).toUpperCase()}
                    </span>
                    <span className="text-xs font-extrabold text-slate-400 uppercase">({p.asset_type})</span>
                    <SeverityBadge level={p.predicted_future_severity || p.current_severity} />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 mt-0.5">{p.address}</h3>
                  {p.defects?.length > 0 && (
                    <p className="text-xs text-slate-500 font-medium mt-0.5">Detected: {p.defects.join(', ')}</p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-800 bg-amber-50 px-3 py-1 rounded-full border border-amber-200 shrink-0">
                  <Calendar className="w-3.5 h-3.5 text-amber-600" />
                  <span>Est. {p.estimated_days_to_critical} days to critical</span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Current Risk</span>
                  <span className="text-lg font-extrabold text-amber-600">{Math.round(p.current_risk_score)}/100</span>
                </div>

                <div className="bg-red-50/60 p-3.5 rounded-2xl border border-red-200">
                  <span className="text-red-700 block text-[10px] uppercase font-bold">90-Day Forecast</span>
                  <span className="text-lg font-extrabold text-red-600">{Math.round(p.projected_risk_score)}/100</span>
                </div>

                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Maintenance Window</span>
                  <span className="text-sm font-extrabold text-slate-900">{p.estimated_maintenance_window}</span>
                </div>

                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Escalation Probability</span>
                  <span className="text-sm font-extrabold text-red-600">{Math.round((p.deterioration_probability || 0) * 100)}%</span>
                </div>
              </div>

              <div className="bg-blue-50/60 p-4 rounded-2xl border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-extrabold uppercase text-blue-700">Preventive Maintenance Dispatch</span>
                  <p className="font-bold text-blue-950 mt-0.5">
                    Target intervention within {p.estimated_maintenance_window} to prevent escalation to {p.predicted_future_severity} severity.
                  </p>
                </div>
                <Link to={`/admin/inspections/${p.inspection_id}`} className="shrink-0">
                  <Button size="sm" variant="primary" icon={Wrench} className="font-extrabold text-xs py-2 px-3 rounded-xl shadow-sm">
                    Inspect & Schedule
                  </Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
