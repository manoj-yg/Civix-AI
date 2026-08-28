import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Smartphone, Wifi, Camera, Database, Save, ChevronLeft, CheckCircle2 } from 'lucide-react';
import { Button } from '../../components/common/Button';

export const FieldSettings = () => {
  const [offlineSync, setOfflineSync] = useState(true);
  const [highResCamera, setHighResCamera] = useState(true);
  const [autoUpload, setAutoUpload] = useState(true);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-4 font-sans max-w-lg mx-auto">
      {/* Top Header */}
      <div className="flex items-center justify-between bg-white border border-slate-200 p-3.5 rounded-2xl shadow-subtle">
        <Link to="/field" className="text-xs font-extrabold text-slate-600 hover:text-slate-900 flex items-center gap-1">
          <ChevronLeft className="w-4 h-4" /> Home
        </Link>
        <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
          Preferences
        </span>
      </div>

      <div>
        <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">App & Camera Settings</h2>
        <p className="text-xs text-slate-500 font-medium">Offline synchronization and high-res capture options</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-5 space-y-4 text-xs shadow-subtle">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
              <Wifi className="w-4 h-4" />
            </div>
            <div>
              <span className="font-extrabold text-slate-900 block text-xs">Offline Mode Ready</span>
              <span className="text-[10px] text-slate-400 font-medium">Queue incident captures when network is low</span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={offlineSync}
            onChange={(e) => setOfflineSync(e.target.checked)}
            className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500 cursor-pointer accent-blue-600"
          />
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-3.5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-50 text-purple-600 border border-purple-100">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <span className="font-extrabold text-slate-900 block text-xs">High Resolution Mode</span>
              <span className="text-[10px] text-slate-400 font-medium">Capture 1080p+ pavement detail for YOLO detection</span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={highResCamera}
            onChange={(e) => setHighResCamera(e.target.checked)}
            className="w-4 h-4 text-purple-600 rounded focus:ring-purple-500 cursor-pointer accent-blue-600"
          />
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-3.5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <span className="font-extrabold text-slate-900 block text-xs">Auto Upload on Wi-Fi</span>
              <span className="text-[10px] text-slate-400 font-medium">Automatically sync pending inspections</span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={autoUpload}
            onChange={(e) => setAutoUpload(e.target.checked)}
            className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer accent-emerald-600"
          />
        </div>
      </div>

      <Button
        fullWidth
        variant={saved ? 'emerald' : 'primary'}
        onClick={handleSave}
        icon={saved ? CheckCircle2 : Save}
        className="py-3 text-xs font-extrabold shadow-sm"
      >
        {saved ? 'Preferences Saved Successfully!' : 'Save Preferences'}
      </Button>
    </div>
  );
};

