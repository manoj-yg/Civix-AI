import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MetricCard, Card } from '../../components/common/Card';
import { SeverityBadge, StatusBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import {
  Building2,
  AlertTriangle,
  ClipboardList,
  Wrench,
  ShieldCheck,
  MapPin,
  ChevronRight,
  Camera,
  Cpu,
  RefreshCw,
  Calendar,
  CheckCircle2,
  AlertOctagon,
  TrendingUp,
  ArrowUpRight,
  Flame,
  Activity,
  Layers,
  Map
} from 'lucide-react';
import { analyticsApi } from '../../api/analytics.api';
import { formatDate, formatAddress } from '../../utils/formatters';

export const Dashboard = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const res = await analyticsApi.getDashboardOverview();
      setStats(res.data || res);
    } catch (err) {
      console.error('Failed to load dashboard overview data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const totalReported = stats?.total_reported_issues ?? 0;
  const openHazards = stats?.open_hazards ?? 0;
  const criticalPotholes = stats?.critical_potholes ?? 0;
  const inProgressRepairs = stats?.in_progress_repairs ?? 0;
  const resolvedRepairs = stats?.resolved_repairs ?? 0;
  const recentList = stats?.recent_inspections ?? [];

  const kpis = [
    {
      title: 'Total Monitored Issues',
      value: String(totalReported),
      icon: ClipboardList,
      color: 'blue',
      change: 'Active Database'
    },
    {
      title: 'Open Road Hazards',
      value: String(openHazards),
      icon: AlertOctagon,
      color: 'red',
      change: openHazards > 0 ? 'Pending Action' : 'All Clear'
    },
    {
      title: 'Critical Severity Potholes',
      value: String(criticalPotholes),
      icon: AlertTriangle,
      color: 'orange',
      change: criticalPotholes > 0 ? 'Urgent Dispatch' : 'Zero Critical'
    },
    {
      title: 'Active Work Orders',
      value: String(inProgressRepairs),
      icon: Wrench,
      color: 'purple',
      change: 'Crews Assigned'
    },
    {
      title: 'Verified Repairs',
      value: String(resolvedRepairs),
      icon: CheckCircle2,
      color: 'emerald',
      change: 'On-Chain Ledger'
    },
  ];

  const riskOverview = [
    {
      level: 'CRITICAL',
      label: 'Critical Severity',
      count: stats?.critical_potholes ?? 0,
      color: 'bg-red-600',
      badge: 'bg-red-50 text-red-700 border-red-200',
      icon: Flame
    },
    {
      level: 'HIGH',
      label: 'High Risk',
      count: stats?.high_risk_count ?? 0,
      color: 'bg-orange-500',
      badge: 'bg-orange-50 text-orange-700 border-orange-200',
      icon: AlertTriangle
    },
    {
      level: 'MEDIUM',
      label: 'Medium Risk',
      count: stats?.medium_risk_count ?? 0,
      color: 'bg-amber-500',
      badge: 'bg-amber-50 text-amber-700 border-amber-200',
      icon: AlertOctagon
    },
    {
      level: 'LOW',
      label: 'Low / Minor Wear',
      count: stats?.low_risk_count ?? 0,
      color: 'bg-emerald-500',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: CheckCircle2
    },
  ];

  const totalDefectCount = Math.max(
    1,
    riskOverview.reduce((sum, item) => sum + item.count, 0)
  );

  return (
    <div className="space-y-6 font-sans">
      {/* Top Banner Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Infrastructure Intelligence Command Center
            </h1>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Real-time PostGIS defect clustering, YOLOv8 telemetry, and Polygon blockchain verification
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={loadDashboardData}
            loading={loading}
            className="border-slate-200 text-slate-700 font-bold"
          >
            Refresh
          </Button>
          <Link to="/field/scanner">
            <Button size="sm" variant="primary" icon={Camera} className="bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs">
              Live Scanner
            </Button>
          </Link>
          <Link to="/admin/map">
            <Button size="sm" variant="outline" icon={MapPin} className="border-slate-300 text-slate-700 font-bold">
              GIS Map
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpis.map((kpi, idx) => (
          <MetricCard key={idx} {...kpi} />
        ))}
      </div>

      {/* Risk Breakdown Bar */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-subtle space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">City-Wide Defect Risk Classification</h3>
            <p className="text-xs text-slate-500 font-medium">Live tri-color severity distribution across all road networks</p>
          </div>
          <Link to="/admin/map" className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1">
            View on Map <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {riskOverview.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.level}
                to={`/admin/defects?severity=${item.level}`}
                className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:shadow-subtle transition-all flex items-center justify-between group"
              >
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${item.color}`}></span>
                  <span className="text-xs font-extrabold text-slate-800">{item.label}</span>
                </div>
                <span className="text-base font-extrabold text-slate-900">{item.count}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Grid: Recent Field Activity & AI / Blockchain Highlights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Field Activity (2 Cols) */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 shadow-subtle p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Recent Camera Detections & Ingestions</h3>
              <p className="text-xs text-slate-500 font-medium">Real-time live video and frame captures logged to database</p>
            </div>
            <Link to="/admin/inspections" className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1">
              View All <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400 font-bold">Loading real inspection data...</div>
          ) : recentList.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 font-bold space-y-2">
              <p>No issues reported in the database yet.</p>
              <Link to="/field/scan" className="text-blue-600 font-extrabold underline inline-block">
                Start scanning with Live Camera Scanner
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentList.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/70 p-2 rounded-2xl transition-colors">
                  <div className="flex items-center gap-3">
                    {item.media_url ? (
                      <div className="w-12 h-9 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shadow-2xs shrink-0">
                        <img
                          src={item.media_url}
                          alt="Capture"
                          className="w-full h-full object-cover"
                          onError={(e) => { e.target.parentElement.innerHTML = '<div class="w-full h-full flex items-center justify-center text-[9px] text-slate-400 font-bold">Frame</div>'; }}
                        />
                      </div>
                    ) : (
                      <div className="w-12 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs shrink-0 border border-blue-200">
                        <Camera className="w-4 h-4" />
                      </div>
                    )}
                    <div>
                      <span className="font-extrabold text-slate-900 capitalize block">
                        {item.defect_type || item.asset_type || 'Road Defect'}
                      </span>
                      <span className="text-slate-500 text-[11px] block font-medium">
                        {item.address || 'Bengaluru Road Corridor'}
                      </span>
                      <span className="text-slate-400 text-[10px] block font-mono">
                        {formatDate(item.created_at || item.captured_at)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-3">
                    <StatusBadge status={item.status} />
                    <SeverityBadge level={item.severity_level || item.severity_assessment?.severity_level || 'HIGH'} />
                    <Link
                      to={`/admin/inspections/${item.id}`}
                      className="text-blue-600 hover:text-blue-800 font-extrabold text-xs bg-blue-50 px-2.5 py-1 rounded-xl border border-blue-200 hover:bg-blue-100 transition-colors"
                    >
                      Details
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Blockchain & AI Highlights (1 Col) */}
        <div className="space-y-4">
          {/* Blockchain Seal Card */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-5 space-y-3">
            <div className="flex items-center gap-2.5 text-emerald-800 font-extrabold text-sm">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200 shadow-2xs">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-slate-900">Blockchain Audit Ledger</h4>
                <p className="text-[10px] text-slate-500 font-medium">Polygon SHA-256 Tamper-Proof</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 font-medium leading-relaxed">
              Every camera-captured frame, GPS location, and severity rating is cryptographically signed and permanently stored to prevent municipal record tampering.
            </p>
            <Link
              to="/admin/blockchain"
              className="block w-full text-center py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-2xl font-extrabold text-xs border border-emerald-200 transition-colors shadow-2xs"
            >
              Inspect Blockchain Ledger
            </Link>
          </div>

          {/* AI Active Models Card */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-5 space-y-3">
            <div className="flex items-center gap-2.5 text-blue-800 font-extrabold text-sm">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-200 shadow-2xs">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-slate-900">Active Vision Model</h4>
                <p className="text-[10px] text-blue-600 font-extrabold">YOLOv8 + U-Net Segmentation</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 font-medium leading-relaxed">
              Running real-time multi-defect neural inference at 30+ FPS with continuous degradation tracking and automated BBMP work order dispatch.
            </p>
            <Link
              to="/admin/models"
              className="block w-full text-center py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-2xl font-extrabold text-xs border border-blue-200 transition-colors shadow-2xs"
            >
              Model Performance Dashboard
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

