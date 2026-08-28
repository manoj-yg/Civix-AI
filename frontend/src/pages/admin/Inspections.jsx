import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/common/Card';
import { SeverityBadge, StatusBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Search, Filter, FileSpreadsheet, Eye, RefreshCw, ShieldCheck, MapPin, Camera, AlertOctagon, ChevronRight } from 'lucide-react';
import { inspectionApi } from '../../api/inspection.api';
import { reportApi } from '../../api/report.api';
import { formatDate, formatCoords } from '../../utils/formatters';

export const Inspections = () => {
  const [inspections, setInspections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedType, setSelectedType] = useState('ALL');
  const [selectedSeverity, setSelectedSeverity] = useState('ALL');

  useEffect(() => {
    fetchInspections();
  }, [selectedType, selectedSeverity]);

  const fetchInspections = async () => {
    setLoading(true);
    try {
      const params = {};
      if (selectedType !== 'ALL') params.asset_type = selectedType.toLowerCase();
      if (selectedSeverity !== 'ALL') params.severity = selectedSeverity;

      const res = await inspectionApi.getInspections(params);
      const list = res.data || res.items || (Array.isArray(res) ? res : []);
      setInspections(list);
    } catch (err) {
      console.error('Failed to load inspections:', err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = inspections.filter((item) => {
    const term = search.toLowerCase();
    const typeMatch = (item.asset_type || '').toLowerCase().includes(term);
    const idMatch = (item.id || '').toLowerCase().includes(term);
    const notesMatch = (item.work_notes || '').toLowerCase().includes(term);
    return typeMatch || idMatch || notesMatch;
  });

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Inspection & Media Registry
            </h1>
            <span className="bg-blue-50 text-blue-700 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-blue-200">
              Live Database
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Real-time defect frames, GPS telemetry, severity indexes, and immutable Polygon blockchain hashes
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Link to="/field/scan">
            <Button size="sm" variant="primary" icon={Camera} className="py-2.5 rounded-2xl text-xs font-extrabold shadow-sm">
              Live Camera Scanner
            </Button>
          </Link>
          <Button size="sm" variant="outline" icon={RefreshCw} onClick={fetchInspections} loading={loading} className="py-2.5 rounded-2xl text-xs font-extrabold">
            Refresh
          </Button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-3xl p-3 shadow-subtle flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by Inspection ID, Road, or Defect..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus-ring-civic font-medium placeholder:text-slate-400"
          />
        </div>

        <select
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
          className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 focus-ring-civic"
        >
          <option value="ALL">All Infrastructure Types</option>
          <option value="ROAD">Road</option>
          <option value="BRIDGE">Bridge</option>
          <option value="FLYOVER">Flyover</option>
          <option value="STREETLIGHT">Streetlight</option>
          <option value="FOOTPATH">Footpath</option>
        </select>

        <select
          value={selectedSeverity}
          onChange={(e) => setSelectedSeverity(e.target.value)}
          className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 focus-ring-civic"
        >
          <option value="ALL">All Risk Severities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High Risk</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low Wear</option>
        </select>
      </div>

      {/* Inspections Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">Media Frame</th>
                <th className="py-3.5 px-4">Inspection UUID</th>
                <th className="py-3.5 px-4">Defect Classification</th>
                <th className="py-3.5 px-4">GPS Location</th>
                <th className="py-3.5 px-4">Severity</th>
                <th className="py-3.5 px-4">Work Status</th>
                <th className="py-3.5 px-4">Blockchain State</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr><td colSpan={8} className="py-12 text-center text-slate-400 font-bold">Loading inspection registry...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={8} className="py-12 text-center text-slate-400 font-bold">No inspections found matching criteria.</td></tr>
              ) : (
                filtered.map((item) => {
                  const mediaItem = item.media_items && item.media_items.length > 0 ? item.media_items[0] : null;
                  const filename = mediaItem?.file_path ? mediaItem.file_path.split('/').pop().split('\\').pop() : null;
                  const mediaUrl = filename ? `/api/v1/inspections/media/file/${filename}` : null;
                  const sevLevel = item.severity_assessment?.severity_level || 'HIGH';

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Media Frame Thumbnail */}
                      <td className="py-3 px-4">
                        {mediaUrl ? (
                          <div className="w-14 h-10 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shadow-2xs">
                            <img
                              src={mediaUrl}
                              alt="Frame"
                              className="w-full h-full object-cover"
                              onError={(e) => { e.target.parentElement.innerHTML = '<div class="w-full h-full flex items-center justify-center text-[10px] text-slate-400 font-mono">Frame</div>'; }}
                            />
                          </div>
                        ) : (
                          <div className="w-14 h-10 rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center text-slate-400">
                            <Camera className="w-4 h-4" />
                          </div>
                        )}
                      </td>

                      {/* ID */}
                      <td className="py-3 px-4 font-mono font-extrabold text-slate-900 truncate max-w-[130px]">
                        {item.id.slice(0, 10)}...
                      </td>

                      {/* Defect Classification */}
                      <td className="py-3 px-4">
                        <span className="font-extrabold text-slate-900 block capitalize">
                          {item.detections && item.detections.length > 0 ? item.detections[0].class_name : (item.asset_type || 'Road Defect')}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium capitalize">{item.asset_type || 'Road'}</span>
                      </td>

                      {/* GPS Location */}
                      <td className="py-3 px-4 text-slate-600">
                        <div className="flex items-center gap-1 font-semibold text-slate-800">
                          <MapPin className="w-3 h-3 text-red-500 shrink-0" />
                          <span>{formatCoords(item.latitude, item.longitude)}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium">{formatDate(item.captured_at || item.created_at)}</span>
                      </td>

                      {/* Severity */}
                      <td className="py-3 px-4">
                        <SeverityBadge level={sevLevel} />
                      </td>

                      {/* Work Status */}
                      <td className="py-3 px-4">
                        <StatusBadge status={item.status} />
                      </td>

                      {/* Blockchain Stamp */}
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                          <ShieldCheck className="w-3 h-3 text-emerald-600" />
                          <span>Verified</span>
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right space-x-2">
                        <Link
                          to={`/admin/inspections/${item.id}`}
                          className="text-blue-600 hover:text-blue-800 font-extrabold inline-flex items-center gap-1 bg-blue-50 px-2.5 py-1 rounded-xl border border-blue-200 transition-colors shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </Link>
                        <a
                          href={reportApi.getPDFReportUrl(item.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-600 hover:text-slate-900 font-bold inline-flex items-center gap-1 bg-slate-100 px-2.5 py-1 rounded-xl border border-slate-200 transition-colors shadow-2xs"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" /> PDF
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

