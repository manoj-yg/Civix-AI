import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Cpu, Activity, RefreshCw } from 'lucide-react';
import { analyticsApi } from '../../api/analytics.api';

export const ModelMonitoring = () => {
  const [aiMetrics, setAiMetrics] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMetrics = async () => {
    setLoading(true);
    try {
      const res = await analyticsApi.getAIMetrics();
      setAiMetrics(res.data || res);
    } catch (err) {
      console.error('Failed to fetch AI metrics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMetrics();
  }, []);

  const models = aiMetrics?.models || [];
  const telemetry = aiMetrics?.runtime_telemetry || {};

  const formatMetricValue = (v) => {
    if (typeof v === 'number') {
      return v <= 1 && v >= 0 ? `${(v * 100).toFixed(1)}%` : v.toFixed(2);
    }
    return String(v);
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-subtle">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              AI Model Monitoring & Inference Health
            </h1>
            <span className="bg-emerald-50 text-emerald-700 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-emerald-200">
              {aiMetrics ? `${aiMetrics.production_weights_ready}/${aiMetrics.total_registered_models} Production Ready` : 'Loading...'}
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Live model registry, verified held-out validation metrics, supported asset pipelines, and inference telemetry
          </p>
        </div>

        <button
          onClick={loadMetrics}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh Live Metrics
        </button>
      </div>

      {aiMetrics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-4">
            <span className="text-[10px] font-extrabold uppercase text-slate-400">Hardware Accelerator</span>
            <p className="text-xs sm:text-sm font-extrabold text-slate-900 mt-1 flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-blue-600 shrink-0" />
              <span>{aiMetrics.gpu_acceleration}</span>
            </p>
          </div>
          <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-4">
            <span className="text-[10px] font-extrabold uppercase text-slate-400">Production Weights</span>
            <p className="text-lg font-extrabold text-emerald-600 mt-0.5">
              {aiMetrics.production_weights_ready} / {aiMetrics.total_registered_models}
            </p>
          </div>
          <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-4">
            <span className="text-[10px] font-extrabold uppercase text-slate-400">Asset Pipelines</span>
            <p className="text-xs font-extrabold text-slate-800 mt-1.5">
              {(aiMetrics.supported_assets || []).join(' • ')}
            </p>
          </div>
          <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-4">
            <span className="text-[10px] font-extrabold uppercase text-slate-400">Avg Pipeline Latency</span>
            <p className="text-lg font-extrabold text-blue-600 mt-0.5 flex items-center gap-1">
              <Activity className="w-4 h-4" />
              {aiMetrics.avg_inference_latency_ms ? `${aiMetrics.avg_inference_latency_ms} ms` : 'Ready'}
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="p-10 text-center text-xs font-bold text-slate-400 bg-white rounded-3xl border border-slate-200 shadow-subtle">
          Loading registered multi-asset AI models...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {models.map((m) => {
            const metricEntries = Object.entries(m.metrics || {}).slice(0, 4);
            const stageKey = m.stage?.includes('detection') ? 'detection' : m.stage;
            const stageTel = telemetry[stageKey];

            return (
              <div key={m.model_name} className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-mono font-extrabold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 uppercase">
                        v{m.model_version}
                      </span>
                      <span className="text-[10px] font-extrabold text-purple-700 bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-200 uppercase">
                        {m.stage}
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 mt-2">{m.model_name}</h3>
                    <p className="text-xs text-slate-500 font-medium">{m.framework}</p>
                  </div>
                  {m.weights_present && !m.is_mock ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 shrink-0">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>PRODUCTION</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200 shrink-0">
                      <AlertTriangle className="w-3 h-3 text-amber-600" />
                      <span>FALLBACK</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {(m.supported_assets || []).map((asset) => (
                    <span
                      key={asset}
                      className="text-[10px] font-extrabold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-lg"
                    >
                      {asset}
                    </span>
                  ))}
                  {stageTel && (
                    <span className="ml-auto text-[10px] font-mono text-slate-400">
                      {stageTel.calls} runs • {stageTel.avg_ms} ms avg
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-100 text-center text-xs">
                  {metricEntries.map(([k, v]) => (
                    <div key={k} className="bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
                      <span className="text-slate-400 block text-[9px] uppercase font-extrabold truncate" title={k}>
                        {k.replace(/_/g, ' ')}
                      </span>
                      <span className="font-extrabold text-slate-900 truncate block">{formatMetricValue(v)}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
