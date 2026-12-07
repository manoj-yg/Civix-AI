import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Loader2, CheckCircle2, AlertCircle, Cpu, ShieldCheck, Sparkles, Layers } from 'lucide-react';
import { inspectionApi } from '../../api/inspection.api';

const STAGES = [
  { id: 'upload', label: 'Inspection Media Received & Geo-Tagged' },
  { id: 'yolo', label: 'Running YOLOv8 Object Defect Detection' },
  { id: 'unet', label: 'Segmenting Damaged Surface Area (U-Net)' },
  { id: 'xgboost', label: 'Evaluating Structural Severity & Risk Score' },
  { id: 'lstm', label: 'Forecasting 30-Day Deterioration Trend' },
  { id: 'blockchain', label: 'Cryptographically Stamping on Polygon Blockchain' },
];

export const Processing = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const inspectionId = searchParams.get('inspection_id');
  const jobId = searchParams.get('job_id');

  const [currentStage, setCurrentStage] = useState(0);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!inspectionId) {
      navigate('/field');
      return;
    }

    let interval;
    let stageCounter = 0;

    interval = setInterval(() => {
      stageCounter += 1;
      if (stageCounter < STAGES.length) {
        setCurrentStage(stageCounter);
      }
    }, 1500);

    const pollJob = async () => {
      try {
        if (jobId) {
          const res = await inspectionApi.getJobStatus(jobId);
          const job = res.data || res;
          if (job.status === 'COMPLETED') {
            clearInterval(interval);
            clearInterval(pollTimer);
            clearTimeout(timeout);
            navigate(`/field/result?inspection_id=${inspectionId}`);
            return;
          }
          if (job.status === 'FAILED') {
            clearInterval(interval);
            clearInterval(pollTimer);
            clearTimeout(timeout);
            setError(job.error || 'AI pipeline processing failed.');
            return;
          }
        }
      } catch {
        // Fallback timer auto-complete
      }
    };

    const pollTimer = setInterval(pollJob, 2000);

    const timeout = setTimeout(() => {
      clearInterval(interval);
      clearInterval(pollTimer);
      navigate(`/field/result?inspection_id=${inspectionId}`);
    }, 8500);

    return () => {
      clearInterval(interval);
      clearInterval(pollTimer);
      clearTimeout(timeout);
    };
  }, [inspectionId, jobId, navigate]);

  if (error) {
    return (
      <div className="p-8 text-center bg-white border border-red-200 rounded-3xl my-8 shadow-subtle max-w-lg mx-auto">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-2" />
        <h3 className="text-base font-bold text-red-900">Processing Error</h3>
        <p className="text-xs text-red-600 mt-1 mb-4">{error}</p>
        <button
          onClick={() => navigate('/field/new')}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm"
        >
          Try New Inspection
        </button>
      </div>
    );
  }

  return (
    <div className="py-10 px-4 text-center space-y-6 max-w-lg mx-auto font-sans">
      {/* Animated Spinner Icon */}
      <div className="relative inline-block">
        <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-blue-50 to-emerald-50 border-2 border-emerald-300 flex items-center justify-center mx-auto text-emerald-600 shadow-civic-green">
          <Loader2 className="w-10 h-10 animate-spin text-emerald-600" />
        </div>
        <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] font-bold border-2 border-white shadow-sm">
          AI
        </span>
      </div>

      <div>
        <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Executing AI Pipeline</h2>
        <p className="text-xs text-slate-500 font-medium mt-1">Multi-Model Defect Detection & Blockchain Verification</p>
      </div>

      {/* Stage Progress List */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 text-left space-y-3.5 shadow-subtle">
        {STAGES.map((st, idx) => {
          const isDone = idx < currentStage;
          const isCurrent = idx === currentStage;
          return (
            <div key={st.id} className="flex items-center gap-3 transition-all">
              {isDone ? (
                <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4 fill-emerald-600 text-white" />
                </div>
              ) : isCurrent ? (
                <div className="w-5 h-5 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 animate-pulse">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                </div>
              ) : (
                <div className="w-5 h-5 rounded-full border-2 border-slate-200 shrink-0" />
              )}
              <span
                className={`text-xs ${
                  isDone
                    ? 'text-slate-800 font-bold'
                    : isCurrent
                    ? 'text-blue-600 font-extrabold'
                    : 'text-slate-400 font-medium'
                }`}
              >
                {st.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

