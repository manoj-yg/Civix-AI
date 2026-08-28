import React from 'react';
import { Card } from '../../components/common/Card';
import { Boxes, CheckCircle2, Cpu, Activity, Sparkles, BrainCircuit } from 'lucide-react';

export const ModelMonitoring = () => {
  const models = [
    {
      name: 'YOLOv8 / YOLOv9 Object Detector',
      type: 'Defect Bounding Box Localization',
      version: 'v2.1.0-prod',
      accuracy: '94.2%',
      precision: '92.8%',
      recall: '95.1%',
      map: '93.6%',
      status: 'ONLINE',
    },
    {
      name: 'U-Net Semantic Segmentor',
      type: 'Pixel-Level Surface Area & Depth Masking',
      version: 'v1.4.0-prod',
      accuracy: '91.5%',
      precision: '90.2%',
      recall: '92.4%',
      map: '90.8%',
      status: 'ONLINE',
    },
    {
      name: 'XGBoost Risk Evaluator',
      type: 'Multi-Factor Structural Risk Index (0-100)',
      version: 'v3.0.0-prod',
      accuracy: '96.1%',
      precision: '95.4%',
      recall: '96.8%',
      map: '96.0%',
      status: 'ONLINE',
    },
    {
      name: 'LSTM Time-Series Predictor',
      type: '30/60/90-Day Structural Deterioration Forecasting',
      version: 'v1.8.0-prod',
      accuracy: '89.4%',
      precision: '88.1%',
      recall: '90.5%',
      map: '88.9%',
      status: 'ONLINE',
    },
  ];

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              AI Model Monitoring & Inference Health
            </h1>
            <span className="bg-emerald-50 text-emerald-700 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-emerald-200">
              4 Models Active
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Validation metrics (mAP, Precision, Recall, F1) across computer vision, segmentation, and forecasting pipelines
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {models.map((m) => (
          <div key={m.name} className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-mono font-extrabold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 uppercase">
                  {m.version}
                </span>
                <h3 className="text-sm font-extrabold text-slate-900 mt-2">{m.name}</h3>
                <p className="text-xs text-slate-500 font-medium">{m.type}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                <span>{m.status}</span>
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-100 text-center text-xs">
              <div className="bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
                <span className="text-slate-400 block text-[9px] uppercase font-extrabold">Accuracy</span>
                <span className="font-extrabold text-slate-900">{m.accuracy}</span>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
                <span className="text-slate-400 block text-[9px] uppercase font-extrabold">Precision</span>
                <span className="font-extrabold text-slate-900">{m.precision}</span>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
                <span className="text-slate-400 block text-[9px] uppercase font-extrabold">Recall</span>
                <span className="font-extrabold text-slate-900">{m.recall}</span>
              </div>
              <div className="bg-emerald-50/70 p-2.5 rounded-2xl border border-emerald-200">
                <span className="text-emerald-700 block text-[9px] uppercase font-extrabold">mAP@50</span>
                <span className="font-extrabold text-emerald-700">{m.map}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

