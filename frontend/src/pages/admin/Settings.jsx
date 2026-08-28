import React, { useState } from 'react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Settings as SettingsIcon, Save, Database, Shield, Cpu, RefreshCw, CheckCircle2, Sliders } from 'lucide-react';

export const Settings = () => {
  const [modelVersion, setModelVersion] = useState('yolov8');
  const [blockchainEnabled, setBlockchainEnabled] = useState(true);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Platform Configuration & AI Controls
            </h1>
            <span className="bg-blue-50 text-blue-700 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-blue-200">
              System Admin
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Configure pipeline rollback flags, model inference engine versions, and Polygon ledger synchronizer
          </p>
        </div>
      </div>

      {saved && (
        <div className="bg-emerald-50 text-emerald-800 border border-emerald-200 p-4 rounded-3xl text-xs font-extrabold flex items-center gap-2 animate-fadeIn shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>System configuration parameters saved and applied successfully.</span>
        </div>
      )}

      <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-5 sm:p-6 space-y-6">
        <div className="space-y-5 text-xs">
          <div>
            <label className="block font-extrabold text-slate-700 uppercase tracking-wider text-[10px] mb-2">
              Active Computer Vision Pipeline Version (`MODEL_VERSION`)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setModelVersion('yolov8')}
                className={`p-4 rounded-2xl border text-left font-semibold transition-all ${
                  modelVersion === 'yolov8'
                    ? 'border-blue-600 bg-blue-50/70 text-blue-900 ring-2 ring-blue-500/20 shadow-2xs'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="font-extrabold text-sm text-slate-900">YOLOv8 Standard Pipeline</div>
                <p className="text-[11px] text-slate-500 mt-1 font-medium">Fast single-stage object detection bounding box localization</p>
              </button>

              <button
                type="button"
                onClick={() => setModelVersion('v2')}
                className={`p-4 rounded-2xl border text-left font-semibold transition-all ${
                  modelVersion === 'v2'
                    ? 'border-blue-600 bg-blue-50/70 text-blue-900 ring-2 ring-blue-500/20 shadow-2xs'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="font-extrabold text-sm text-slate-900">V2 Full Multi-Model Ensemble</div>
                <p className="text-[11px] text-slate-500 mt-1 font-medium">YOLOv8 + U-Net Segmentation + XGBoost Risk Scoring + LSTM Deterioration</p>
              </button>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-5 flex items-center justify-between">
            <div>
              <span className="font-extrabold text-slate-900 text-sm block">Polygon Blockchain Audit Logging</span>
              <span className="text-[11px] text-slate-500 font-medium">Log SHA-256 canonical hash of every inspection report onto Polygon Amoy smart contract</span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={blockchainEnabled}
                onChange={(e) => setBlockchainEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
            </label>
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end">
            <Button onClick={handleSave} icon={Save} className="py-2.5 px-5 rounded-2xl text-xs font-extrabold shadow-sm">
              Save Platform Configuration
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
