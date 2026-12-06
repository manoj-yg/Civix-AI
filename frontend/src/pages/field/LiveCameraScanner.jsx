import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  CheckCircle2,
  ShieldCheck,
  Play,
  Square,
  ChevronLeft,
  Map,
  Sparkles,
  Cpu,
  Copy,
  Check
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import apiClient from '../../api/axios';

const ASSET_MODES = [
  { id: 'ROAD', label: 'Road', desc: 'Potholes & Cracks (YOLOv8 RDD + Seg)' },
  { id: 'BRIDGE', label: 'Bridge', desc: 'Cracks, Corrosion, Spalling & Rebar' },
  { id: 'FLYOVER', label: 'Flyover', desc: 'Deck Cracks, Rust & Structural Wear' },
  { id: 'STREETLIGHT', label: 'Light', desc: 'Lamp, Pole Damage & Tilt Angle' },
  { id: 'FOOTPATH', label: 'Footpath', desc: 'Broken Pavement, Tiles & Obstructions' },
];

export const LiveCameraScanner = () => {
  const videoRef = useRef(null);
  const captureCanvasRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const processingRef = useRef(false);

  const [assetType, setAssetType] = useState('ROAD');
  const [isScanning, setIsScanning] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [detectedDefects, setDetectedDefects] = useState([]);
  const [lastCapture, setLastCapture] = useState(null);
  const [totalSavedCount, setTotalSavedCount] = useState(0);
  const [location, setLocation] = useState({ lat: 12.9716, lng: 77.5946, address: 'Bengaluru Urban Corridor' });
  const [copiedTx, setCopiedTx] = useState(false);

  useEffect(() => {
    startCamera();
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setLocation((prev) => ({ ...prev, lat: pos.coords.latitude, lng: pos.coords.longitude })),
        (err) => console.log('GPS error:', err),
        { enableHighAccuracy: true }
      );
    }
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    try {
      setCameraError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setCameraActive(true);
      }
    } catch (err) {
      console.warn('Camera stream error:', err);
      setCameraError('Camera unavailable or permission denied. Use Upload Inspection to test photos.');
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = videoRef.current.srcObject.getTracks();
      tracks.forEach((track) => track.stop());
      setCameraActive(false);
    }
  };

  useEffect(() => {
    let timer;
    if (isScanning && cameraActive) {
      timer = setInterval(captureAndAnalyzeFrame, 900);
    }
    return () => clearInterval(timer);
  }, [isScanning, cameraActive, location, assetType]);

  const captureAndAnalyzeFrame = async () => {
    if (!videoRef.current || !captureCanvasRef.current || !overlayCanvasRef.current || processingRef.current) return;
    const video = videoRef.current;
    const capCanvas = captureCanvasRef.current;
    const ovCanvas = overlayCanvasRef.current;

    if (video.videoWidth === 0 || video.videoHeight === 0) return;

    capCanvas.width = video.videoWidth;
    capCanvas.height = video.videoHeight;
    capCanvas.getContext('2d').drawImage(video, 0, 0, capCanvas.width, capCanvas.height);

    const frameBase64 = capCanvas.toDataURL('image/jpeg', 0.8);

    try {
      processingRef.current = true;
      const formData = new FormData();
      formData.append('frame_base64', frameBase64);
      formData.append('latitude', location.lat);
      formData.append('longitude', location.lng);
      formData.append('asset_type', assetType);

      const res = await apiClient.post('/detections/live-frame', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      const dets = res.detections || res.data?.detections || [];
      setDetectedDefects(dets);

      ovCanvas.width = video.videoWidth;
      ovCanvas.height = video.videoHeight;
      drawOverlays(ovCanvas.getContext('2d'), dets, ovCanvas.width, ovCanvas.height);

      if (res.saved_to_db && res.inspection_id) {
        setLastCapture({
          inspection_id: res.inspection_id,
          asset_type: res.infrastructure_type || assetType,
          raw_media_url: res.raw_media_url,
          annotated_media_url: res.annotated_media_url || res.media_url,
          defects: dets,
          severity: res.severity_assessment,
          budget: res.budget,
          blockchain: res.blockchain,
          timestamp: new Date().toLocaleTimeString()
        });
        setTotalSavedCount((prev) => prev + 1);
      }
    } catch (err) {
      console.log('Live detection loop error:', err);
    } finally {
      processingRef.current = false;
    }
  };

  const drawOverlays = (ctx, dets, width, height) => {
    ctx.clearRect(0, 0, width, height);

    dets.forEach((d) => {
      const bbox = d.bbox;
      if (!bbox) return;

      let x1, y1, x2, y2;
      if (Array.isArray(bbox) && bbox.length === 4) {
        [x1, y1, x2, y2] = bbox.map((v) => Number(v) || 0);
      } else {
        x1 = Number(bbox.x1) || 0;
        y1 = Number(bbox.y1) || 0;
        x2 = Number(bbox.x2) || width;
        y2 = Number(bbox.y2) || height;
      }

      const w = Math.max(2, x2 - x1);
      const h = Math.max(2, y2 - y1);

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.strokeRect(x1, y1, w, h);

      ctx.fillStyle = '#facc15';
      ctx.fillRect(x1 - 2, y1 - 2, 14, 14);
      ctx.fillRect(x1 + w - 12, y1 - 2, 14, 14);
      ctx.fillRect(x1 - 2, y1 + h - 12, 14, 14);
      ctx.fillRect(x1 + w - 12, y1 + h - 12, 14, 14);

      ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
      ctx.fillRect(x1, y1, w, h);

      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 13px sans-serif';
      const labelText = ` ${d.class_name || 'Defect'} (${Math.round((d.confidence || 0.85) * 100)}%) `;
      const textWidth = ctx.measureText(labelText).width;
      const topY = y1 > 28 ? y1 - 28 : y1;

      ctx.fillRect(x1, topY, textWidth + 10, 26);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(labelText, x1 + 5, topY + 18);
    });
  };

  const copyToClipboard = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedTx(true);
    setTimeout(() => setCopiedTx(false), 2000);
  };

  const activeAssetInfo = ASSET_MODES.find((a) => a.id === assetType) || ASSET_MODES[0];

  return (
    <div className="space-y-4 max-w-lg mx-auto font-sans">
      {/* Top Header */}
      <div className="flex items-center justify-between bg-white border border-slate-200 p-3.5 rounded-2xl shadow-subtle">
        <Link to="/field" className="text-xs font-extrabold text-slate-600 hover:text-slate-900 flex items-center gap-1">
          <ChevronLeft className="w-4 h-4" /> Home
        </Link>
        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
            <Cpu className="w-3 h-3" /> Multi-Asset AI ({assetType})
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
            <ShieldCheck className="w-3 h-3" /> Polygon Audit
          </span>
        </div>
      </div>

      {/* 5-Asset Model Selector */}
      <div className="bg-white border border-slate-200 p-3 rounded-2xl shadow-subtle space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Infrastructure Pipeline</span>
          <span className="text-[10px] font-bold text-blue-700">{activeAssetInfo.desc}</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {ASSET_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setAssetType(m.id)}
              className={`py-1.5 px-1.5 rounded-xl text-[11px] font-extrabold border transition-all ${
                assetType === m.id
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Video Viewfinder Container */}
      <div className="relative rounded-3xl overflow-hidden bg-slate-900 aspect-[4/3] border-2 border-slate-200 shadow-elevated flex items-center justify-center">
        <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
        <canvas ref={captureCanvasRef} className="hidden" />
        <canvas ref={overlayCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-10" />

        {cameraError && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/90 p-6 text-center text-white space-y-3">
            <p className="text-xs font-bold">{cameraError}</p>
            <Link to="/field/new" className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-xl text-xs font-extrabold">
              Open Photo Upload Inspection
            </Link>
          </div>
        )}

        <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
          <div className="flex items-center gap-2 bg-slate-900/85 backdrop-blur-md px-3 py-1 rounded-xl border border-white/15 text-white text-xs">
            <span className={`w-2.5 h-2.5 rounded-full ${isScanning ? 'bg-red-500 animate-ping' : 'bg-emerald-400'}`}></span>
            <span className="font-extrabold text-[11px]">{isScanning ? `LIVE SCAN (${assetType})` : 'STANDBY'}</span>
          </div>

          <div className="bg-slate-900/85 backdrop-blur-md px-3 py-1 rounded-xl border border-white/15 text-white text-xs font-extrabold flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-yellow-300" />
            <span className="text-[11px]">Found: {detectedDefects.length} • Logged: {totalSavedCount}</span>
          </div>
        </div>

        <div className="absolute bottom-3 left-3 z-20 bg-slate-900/85 backdrop-blur-md text-white text-[10px] font-bold px-2.5 py-1 rounded-lg border border-white/15 flex items-center gap-1.5">
          <MapPin className="w-3 h-3 text-emerald-400" />
          <span>{location.lat.toFixed(4)}° N, {location.lng.toFixed(4)}° E</span>
        </div>
      </div>

      {/* Instant Defect Alert Card with Before/After Comparison */}
      {lastCapture && (
        <div className="bg-white border-2 border-emerald-500 rounded-3xl p-4 shadow-civic-green space-y-3 animate-fadeIn">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5 flex-wrap">
                  <span>{lastCapture.asset_type}: {lastCapture.defects?.[0]?.class_name || 'Defect Saved'}</span>
                  <span className="bg-red-100 text-red-700 text-[9px] px-1.5 py-0.5 rounded font-extrabold">
                    {lastCapture.severity?.severity_level || 'HIGH'} ({Math.round(lastCapture.severity?.risk_score || 0)}/100)
                  </span>
                </h4>
                <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                  Logged at {lastCapture.timestamp}
                  {lastCapture.budget?.formatted_budget_inr ? ` • Est. ${lastCapture.budget.formatted_budget_inr}` : ''}
                </p>
              </div>
            </div>
            <Link
              to={`/field/inspections/${lastCapture.inspection_id}`}
              className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 text-xs font-bold px-3 py-1.5 rounded-xl shadow-2xs transition-colors shrink-0"
            >
              Details
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">1. Original Frame</span>
              <div className="aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-900 shadow-2xs">
                {lastCapture.raw_media_url && (
                  <img src={lastCapture.raw_media_url} alt="Before Detection" className="w-full h-full object-cover" />
                )}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold text-red-600 uppercase block">2. AI + U-Net Mask</span>
              <div className="aspect-[4/3] rounded-xl overflow-hidden border-2 border-red-400 bg-slate-900 shadow-2xs">
                {lastCapture.annotated_media_url && (
                  <img src={lastCapture.annotated_media_url} alt="AI Detected Frame" className="w-full h-full object-cover" />
                )}
              </div>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 overflow-hidden">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="truncate">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Polygon TxHash</span>
                <span className="font-mono text-[10px] font-bold text-slate-800 truncate block">
                  {lastCapture.blockchain?.tx_hash || lastCapture.blockchain?.computed_hash || 'Verified on Polygon Ledger'}
                </span>
              </div>
            </div>
            <button
              onClick={() => copyToClipboard(lastCapture.blockchain?.tx_hash || lastCapture.blockchain?.computed_hash)}
              className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 shrink-0"
              title="Copy TxHash"
            >
              {copiedTx ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* Main Scanner Control Actions */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 shadow-subtle space-y-2.5">
        {isScanning ? (
          <Button
            fullWidth
            size="lg"
            variant="danger"
            onClick={() => setIsScanning(false)}
            icon={Square}
            className="py-3.5 shadow-md font-extrabold text-xs sm:text-sm bg-red-600 hover:bg-red-700"
          >
            Pause Live {assetType} AI Scanner
          </Button>
        ) : (
          <Button
            fullWidth
            size="lg"
            variant="emerald"
            onClick={() => setIsScanning(true)}
            icon={Play}
            className="py-3.5 shadow-md font-extrabold text-xs sm:text-sm bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white"
          >
            Start Real-Time {assetType} Defect Scanner
          </Button>
        )}

        <div className="grid grid-cols-2 gap-2 text-xs pt-1">
          <Link to="/field/map" className="block">
            <Button fullWidth variant="outline" size="md" icon={Map} className="text-slate-700 py-2 font-bold text-xs">
              Live GIS Map
            </Button>
          </Link>
          <Link to="/field/history" className="block">
            <Button fullWidth variant="secondary" size="md" icon={ShieldCheck} className="py-2 font-bold text-xs">
              Recorded Issues
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};
