import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { INFRASTRUCTURE_TYPES } from '../../constants/infrastructure';
import { Button } from '../../components/common/Button';
import {
  MapPin,
  Camera,
  Upload,
  Video,
  Navigation,
  CheckCircle2,
  ChevronLeft,
  Sparkles,
  ShieldCheck,
  RotateCcw
} from 'lucide-react';
import { inspectionApi } from '../../api/inspection.api';
import { useAuth } from '../../context/AuthContext';

export const NewInspection = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isCitizen = user?.role === 'CITIZEN' || !user?.role || user?.role === 'PUBLIC';

  const [selectedType, setSelectedType] = useState('road');
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [location, setLocation] = useState({ lat: 12.9716, lng: 77.5946, accuracy: 3, name: 'MG Road, Bangalore' });
  const [customLocationName, setCustomLocationName] = useState('');
  const [isCapturingGPS, setIsCapturingGPS] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchGPS();
  }, []);

  const fetchGPS = () => {
    if (!navigator.geolocation) return;
    setIsCapturingGPS(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.max(1, Math.round(pos.coords.accuracy)),
          name: `GPS Fix (${pos.coords.latitude.toFixed(4)}°, ${pos.coords.longitude.toFixed(4)}°)`,
        });
        setIsCapturingGPS(false);
      },
      (err) => {
        console.warn('GPS position error:', err);
        setIsCapturingGPS(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (selected) {
      setFile(selected);
      setPreviewUrl(URL.createObjectURL(selected));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      alert('Please capture or select an image/video first.');
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Create inspection record header
      const createRes = await inspectionApi.createInspection({
        asset_type: selectedType,
        latitude: location.lat,
        longitude: location.lng,
        notes: customLocationName || location.name,
      });

      const inspectionId = createRes.id || createRes.data?.id;

      // 2. Upload media and trigger async AI job pipeline
      const uploadRes = await inspectionApi.uploadMedia(inspectionId, file);
      const jobId = uploadRes.job_id || uploadRes.data?.job_id;

      // 3. Navigate to processing screen
      navigate(`/field/processing?inspection_id=${inspectionId}&job_id=${jobId || ''}`);
    } catch (err) {
      console.error('Failed to submit inspection:', err);
      alert(err.message || 'Failed to submit inspection. Please try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 font-sans max-w-lg mx-auto">
      {/* Header with Back Navigation */}
      <div className="flex items-center justify-between bg-white border border-slate-200 p-3.5 rounded-2xl shadow-subtle">
        <Link to="/field" className="text-xs font-extrabold text-slate-600 hover:text-slate-900 flex items-center gap-1">
          <ChevronLeft className="w-4 h-4" /> Home
        </Link>
        <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
          {isCitizen ? 'Citizen Quick Report' : 'Official Inspection'}
        </span>
      </div>

      <div>
        <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
          {isCitizen ? 'Report Road Damage / Hazard' : 'New Infrastructure Inspection'}
        </h2>
        <p className="text-xs text-slate-500 font-medium">
          Step-by-step AI Defect Analysis & Blockchain Verification
        </p>
      </div>

      {/* 1. Infrastructure Type Selector */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-subtle space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider">
            1. Select Infrastructure Type
          </label>
          <span className="text-[10px] text-blue-600 font-bold uppercase">{selectedType}</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {INFRASTRUCTURE_TYPES.map((type) => {
            const isSelected = selectedType === type.id;
            return (
              <button
                key={type.id}
                type="button"
                onClick={() => setSelectedType(type.id)}
                className={`p-3 rounded-xl border flex items-center gap-2.5 text-left transition-all ${
                  isSelected
                    ? isCitizen
                      ? 'border-emerald-500 bg-emerald-50/80 text-emerald-900 ring-2 ring-emerald-500/20 shadow-sm'
                      : 'border-blue-600 bg-blue-50/80 text-blue-900 ring-2 ring-blue-500/20 shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <div className={`w-8 h-8 rounded-lg ${type.color} text-white flex items-center justify-center font-extrabold text-xs shrink-0 shadow-xs`}>
                  {type.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold truncate">{type.name}</p>
                  <p className="text-[10px] text-slate-400 capitalize truncate">{type.id}</p>
                </div>
                {isSelected && (
                  <CheckCircle2 className={`w-4 h-4 shrink-0 ${isCitizen ? 'text-emerald-600' : 'text-blue-600'}`} />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Media Capture / Upload Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-subtle space-y-3">
        <label className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider block">
          2. Capture or Upload Defect Photo
        </label>

        {previewUrl ? (
          <div className="relative rounded-2xl overflow-hidden border-2 border-slate-200 bg-slate-900 aspect-video flex items-center justify-center shadow-inner">
            {file?.type?.startsWith('video') ? (
              <video src={previewUrl} controls className="max-h-full max-w-full object-contain" />
            ) : (
              <img src={previewUrl} alt="Capture preview" className="max-h-full max-w-full object-contain" />
            )}
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setPreviewUrl(null);
              }}
              className="absolute top-2.5 right-2.5 px-3 py-1.5 bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-bold rounded-xl backdrop-blur-md flex items-center gap-1 border border-white/20 shadow-md transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Retake Photo
            </button>
          </div>
        ) : (
          <div className="border-2 border-dashed border-slate-200 rounded-2xl p-6 bg-slate-50/50 text-center space-y-3 hover:border-blue-400 transition-colors">
            <div className="flex flex-col sm:flex-row justify-center gap-2.5">
              <label className="cursor-pointer bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-civic-green transition-all active:scale-95">
                <Camera className="w-4 h-4" />
                <span>Snap Camera Photo</span>
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFileChange} />
              </label>

              <label className="cursor-pointer bg-white hover:bg-slate-50 text-slate-700 px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 border border-slate-300 shadow-2xs transition-all active:scale-95">
                <Upload className="w-4 h-4" />
                <span>Choose From Gallery</span>
                <input type="file" accept="image/*,video/*" className="hidden" onChange={handleFileChange} />
              </label>
            </div>
            <p className="text-[11px] text-slate-400 font-medium">Supports JPG, PNG, and MP4 video recordings (up to 50 MB)</p>
          </div>
        )}
      </div>

      {/* 3. High Precision GPS Tagging Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-subtle space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-600" />
            <span className="text-xs font-extrabold text-slate-900">3. Automatic Geo-Tagging</span>
          </div>
          <button
            type="button"
            onClick={fetchGPS}
            disabled={isCapturingGPS}
            className="text-[11px] font-extrabold text-blue-600 hover:text-blue-700 flex items-center gap-1 transition-colors"
          >
            <Navigation className={`w-3 h-3 ${isCapturingGPS ? 'animate-spin' : ''}`} />
            <span>{isCapturingGPS ? 'Locating...' : 'Refresh GPS'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">
          <div>
            <span className="text-slate-400 block text-[10px] font-bold uppercase">Latitude</span>
            <span className="font-extrabold text-slate-900">{location.lat.toFixed(6)}° N</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[10px] font-bold uppercase">Longitude</span>
            <span className="font-extrabold text-slate-900">{location.lng.toFixed(6)}° E</span>
          </div>
        </div>

        <input
          type="text"
          placeholder="Landmark description or notes (e.g. Near Indiranagar 100ft Road Metro Pillar 42)"
          value={customLocationName}
          onChange={(e) => setCustomLocationName(e.target.value)}
          className="w-full text-xs font-medium px-3.5 py-2.5 border border-slate-200 rounded-xl bg-slate-50 focus-ring-civic placeholder:text-slate-400"
        />
      </div>

      {/* Submit Button */}
      <Button
        type="button"
        onClick={handleSubmit}
        loading={isSubmitting}
        disabled={!file}
        variant={isCitizen ? 'emerald' : 'primary'}
        fullWidth
        size="lg"
        className="py-3.5 text-xs sm:text-sm font-extrabold shadow-md"
      >
        Submit Report to AI Analysis Pipeline
      </Button>
    </div>
  );
};
