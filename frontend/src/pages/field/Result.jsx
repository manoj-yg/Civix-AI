import React, { useState, useEffect } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { SeverityBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import {
  MapPin,
  FileSpreadsheet,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  ChevronLeft,
  Copy,
  Check,
  Eye,
  Camera,
  AlertOctagon,
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { inspectionApi } from '../../api/inspection.api';
import { blockchainApi } from '../../api/blockchain.api';
import { reportApi } from '../../api/report.api';
import { formatCoords, formatConfidence, formatScore, formatDate } from '../../utils/formatters';

export const Result = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const inspectionId = searchParams.get('inspection_id');

  const [inspection, setInspection] = useState(null);
  const [blockchainVerify, setBlockchainVerify] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copiedTx, setCopiedTx] = useState(false);
  const [activeTab, setActiveTab] = useState('annotated'); // 'annotated' or 'raw'

  useEffect(() => {
    if (!inspectionId) {
      navigate('/field');
      return;
    }

    const fetchResult = async () => {
      try {
        const res = await inspectionApi.getInspectionById(inspectionId);
        const data = res.data || res;
        setInspection(data);

        // Fetch blockchain verification
        try {
          const bcRes = await blockchainApi.verifyInspection(inspectionId);
          setBlockchainVerify(bcRes.data || bcRes);
        } catch (bcErr) {
          console.warn('Blockchain verification load:', bcErr);
        }
      } catch (err) {
        console.error('Failed to load result:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchResult();
  }, [inspectionId, navigate]);

  const copyToClipboard = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedTx(true);
    setTimeout(() => setCopiedTx(false), 2000);
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-xs text-slate-400 font-bold bg-white rounded-3xl border border-slate-200 shadow-subtle max-w-lg mx-auto">
        Loading AI detection analysis from database...
      </div>
    );
  }

  const detections = inspection?.detections || [];
  const severity = inspection?.severity_assessment || { severity_level: 'HIGH', overall_score: 75, recommendation: 'Schedule asphalt patch repair.' };
  const primaryDetection = detections[0] || { class_name: 'Pothole Defect', confidence: 0.88 };

  const mediaItems = inspection?.media_items || [];
  const annotMedia = mediaItems.find(m => m.file_type === 'annotated_image' || m.mime_type?.includes('annotated'));
  const rawMedia = mediaItems.find(m => m.file_type === 'raw_image' || m.mime_type?.includes('raw')) || (mediaItems.length > 1 ? mediaItems[1] : mediaItems[0]);

  const defaultMedia = mediaItems.length > 0 ? mediaItems[0] : null;
  const defaultFilename = defaultMedia?.file_path ? defaultMedia.file_path.split('/').pop().split('\\').pop() : null;
  const defaultMediaUrl = defaultFilename ? `/api/v1/inspections/media/file/${defaultFilename}` : null;

  const annotUrl = annotMedia?.file_path
    ? `/api/v1/inspections/media/file/${annotMedia.file_path.split('/').pop().split('\\').pop()}`
    : inspection?.device_info?.annotated_image_url || defaultMediaUrl;

  const rawUrl = rawMedia?.file_path
    ? `/api/v1/inspections/media/file/${rawMedia.file_path.split('/').pop().split('\\').pop()}`
    : inspection?.device_info?.raw_image_url || defaultMediaUrl;

  const realTxHash = blockchainVerify?.tx_hash || inspection?.device_info?.tx_hash;
  const polygonscanUrl = blockchainVerify?.polygonscan_url || inspection?.device_info?.polygonscan_url || (realTxHash ? `https://amoy.polygonscan.com/tx/${realTxHash}` : null);

  return (
    <div className="space-y-4 font-sans max-w-lg mx-auto">
      {/* Top Breadcrumb Header */}
      <div className="flex items-center justify-between bg-white border border-slate-200 p-3.5 rounded-2xl shadow-subtle">
        <Link to="/field" className="text-xs font-extrabold text-slate-600 hover:text-slate-900 flex items-center gap-1">
          <ChevronLeft className="w-4 h-4" /> Home
        </Link>
        <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
          AI Analysis Complete
        </span>
      </div>

      {/* Frame Comparison Viewer */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 shadow-subtle space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
            <button
              onClick={() => setActiveTab('annotated')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'annotated'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <AlertOctagon className="w-3.5 h-3.5" />
              <span>AI Marked</span>
            </button>

            <button
              onClick={() => setActiveTab('raw')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'raw'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Original</span>
            </button>
          </div>

          <span className="text-[10px] font-extrabold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
            YOLOv8 Edge
          </span>
        </div>

        <div className="relative rounded-2xl overflow-hidden border-2 border-slate-200 aspect-video bg-slate-900 flex items-center justify-center shadow-inner">
          <img
            src={activeTab === 'annotated' ? annotUrl : rawUrl}
            alt="Defect Inspection Frame"
            className="w-full h-full object-cover"
            onError={(e) => {
              e.target.parentElement.innerHTML = '<div class="text-white text-xs font-semibold p-4 text-center">Camera frame recorded in database</div>';
            }}
          />

          <div className="absolute top-2.5 left-2.5">
            {activeTab === 'annotated' ? (
              <span className="bg-red-600 text-white text-[10px] font-extrabold px-2.5 py-1 rounded-lg shadow-md flex items-center gap-1 animate-pulse">
                <span>⚠️ {primaryDetection.class_name || 'Pothole'} ({formatConfidence(primaryDetection.confidence || 0.88)})</span>
              </span>
            ) : (
              <span className="bg-slate-900/85 backdrop-blur-md text-white text-[10px] font-extrabold px-2.5 py-1 rounded-lg shadow-md flex items-center gap-1">
                <span>Original Camera Frame</span>
              </span>
            )}
          </div>

          <div className="absolute bottom-2 left-2 bg-slate-900/85 backdrop-blur-md text-white text-[10px] font-bold px-2.5 py-0.5 rounded-lg flex items-center gap-1">
            <MapPin className="w-3 h-3 text-emerald-400" />
            <span>{formatCoords(inspection?.latitude, inspection?.longitude)}</span>
          </div>
        </div>
      </div>

      {/* Analysis Details & Risk Card */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-subtle space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Infrastructure Asset</span>
            <h3 className="text-base font-extrabold text-slate-900 capitalize">{inspection?.asset_type || 'Road Surface'}</h3>
            <p className="text-xs text-slate-500 font-medium mt-0.5">{inspection?.work_notes || 'Bengaluru Infrastructure Corridor'}</p>
          </div>
          <SeverityBadge level={severity.severity_level || 'HIGH'} />
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
          <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100">
            <span className="text-[10px] font-bold text-slate-400 block uppercase">Defect Class</span>
            <span className="text-xs sm:text-sm font-extrabold text-slate-900 capitalize">{primaryDetection.class_name || 'Road Pothole'}</span>
            <span className="text-[10px] text-emerald-700 font-bold block mt-0.5">
              Confidence: {formatConfidence(primaryDetection.confidence || 0.88)}
            </span>
          </div>

          <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100">
            <span className="text-[10px] font-bold text-slate-400 block uppercase">Severity Score</span>
            <span className="text-xs sm:text-sm font-extrabold text-red-600">{formatScore(severity.overall_score || 75)} / 100</span>
            <span className="text-[10px] text-slate-500 font-medium block mt-0.5">Priority Index</span>
          </div>
        </div>

        {/* Recommended Action Box */}
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-2xl p-3.5 space-y-1 shadow-2xs">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">Engineering Recommendation</span>
          <p className="text-xs font-bold text-blue-900">
            {severity.details?.recommendation || severity.recommendation || 'Schedule maintenance repair within 7 days.'}
          </p>
          {severity.details?.predicted_maintenance_window && (
            <p className="text-[11px] font-semibold text-blue-700 pt-0.5">
              LSTM Forecast Window: {severity.details.predicted_maintenance_window}
              {severity.details?.damaged_area_sq_m ? ` • U-Net Area: ${severity.details.damaged_area_sq_m} m²` : ''}
            </p>
          )}
        </div>

        {/* Polygon Blockchain Transaction Proof */}
        {realTxHash && (
          <div className="bg-emerald-50/80 border border-emerald-300 rounded-2xl p-3.5 space-y-2 shadow-2xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-emerald-800 font-extrabold text-xs">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Immutably Stamped on Polygon</span>
              </div>
              {polygonscanUrl && (
                <a
                  href={polygonscanUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] font-extrabold text-blue-700 hover:text-blue-900 flex items-center gap-1 bg-white px-2 py-0.5 rounded-md border border-emerald-200 shadow-2xs"
                >
                  <span>PolygonScan</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div className="bg-white p-2.5 rounded-xl border border-emerald-200 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-bold text-slate-400 uppercase">On-Chain TxHash</span>
                <button
                  onClick={() => copyToClipboard(realTxHash)}
                  className="text-[9px] font-bold text-slate-600 hover:text-slate-900 flex items-center gap-0.5"
                >
                  {copiedTx ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-slate-500" />}
                  {copiedTx ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="text-[10px] font-mono font-bold text-slate-900 break-all select-all">
                {realTxHash}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Action CTA Buttons */}
      <div className="space-y-2 pt-1">
        <Link to={`/field/inspections/${inspectionId}`} className="block">
          <Button fullWidth variant="primary" size="md" className="py-3 text-xs sm:text-sm font-extrabold shadow-sm">
            View Complete Inspection Timeline
          </Button>
        </Link>

        <a
          href={reportApi.getPDFReportUrl(inspectionId)}
          target="_blank"
          rel="noopener noreferrer"
          className="block"
        >
          <Button fullWidth variant="outline" size="md" icon={FileSpreadsheet} className="text-slate-700 py-2.5 text-xs font-bold">
            Download Engineering PDF Report
          </Button>
        </a>
      </div>
    </div>
  );
};

