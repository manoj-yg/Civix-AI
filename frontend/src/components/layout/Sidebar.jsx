import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  MapPin,
  ClipboardList,
  Building2,
  AlertOctagon,
  Wrench,
  BarChart3,
  TrendingUp,
  Lightbulb,
  FileSpreadsheet,
  ShieldCheck,
  Cpu,
  Boxes,
  Settings,
  X,
  ShieldAlert,
  Sparkles,
  Network
} from 'lucide-react';

const NAV_GROUPS = [
  {
    title: 'Command & GIS',
    items: [
      { path: '/admin', label: 'Executive Dashboard', icon: LayoutDashboard, end: true },
      { path: '/admin/map', label: 'GIS Live Map', icon: MapPin },
      { path: '/admin/bbmp-operations', label: 'BBMP Operations', icon: ShieldAlert },
    ]
  },
  {
    title: 'Incidents & Assets',
    items: [
      { path: '/admin/inspections', label: 'Inspections & Media', icon: ClipboardList },
      { path: '/admin/defects', label: 'Defect Analysis', icon: AlertOctagon },
      { path: '/admin/assets', label: 'Asset Inventory', icon: Building2 },
      { path: '/admin/maintenance', label: 'Work Orders', icon: Wrench },
    ]
  },
  {
    title: 'AI & Intelligence',
    items: [
      { path: '/admin/federated', label: 'Federated Learning', icon: Network, highlight: true },
      { path: '/admin/predictive', label: 'AI Degradation (LSTM)', icon: TrendingUp },
      { path: '/admin/recommendations', label: 'AI Repair Orders', icon: Lightbulb },
      { path: '/admin/models', label: 'Model Monitoring', icon: Boxes },
      { path: '/admin/analytics', label: 'Analytics & Trends', icon: BarChart3 },
    ]
  },
  {
    title: 'Governance & Trust',
    items: [
      { path: '/admin/blockchain', label: 'Blockchain Audit Ledger', icon: ShieldCheck },
      { path: '/admin/reports', label: 'PDF Reports', icon: FileSpreadsheet },
      { path: '/admin/settings', label: 'System Settings', icon: Settings },
    ]
  }
];

export const Sidebar = ({ isOpen, onClose }) => {
  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar Drawer */}
      <aside
        className={`fixed top-0 left-0 z-50 h-full w-64 bg-white text-slate-700 border-r border-slate-200/90 transform transition-transform duration-200 ease-in-out lg:translate-x-0 lg:static lg:z-auto flex flex-col shadow-subtle ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-slate-100 bg-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-emerald-500 flex items-center justify-center text-white font-extrabold text-base shadow-sm">
              C
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-extrabold text-slate-900 tracking-tight leading-tight">
                  CIVIX <span className="text-blue-600">AI</span>
                </h1>
                <span className="bg-emerald-50 text-emerald-700 text-[9px] font-extrabold px-1.5 py-0.2 rounded-full border border-emerald-200">
                  ADMIN
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-semibold truncate">Municipal Intelligence</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 lg:hidden transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items Grouped */}
        <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-4 no-scrollbar">
          {NAV_GROUPS.map((group, gIdx) => (
            <div key={gIdx} className="space-y-1">
              <span className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1">
                {group.title}
              </span>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.end}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                        isActive
                          ? 'bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs font-extrabold'
                          : item.highlight
                          ? 'text-purple-700 bg-purple-50/50 hover:bg-purple-50 hover:text-purple-900 border border-purple-100/60'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon className={`w-4 h-4 shrink-0 ${
                          isActive
                            ? 'text-blue-600'
                            : item.highlight
                            ? 'text-purple-600'
                            : 'text-slate-400'
                        }`} />
                        <span className="truncate">{item.label}</span>
                        {isActive && (
                          <span className="ml-auto w-1.5 h-1.5 rounded-full bg-blue-600"></span>
                        )}
                        {item.highlight && !isActive && (
                          <span className="ml-auto text-[9px] font-extrabold px-1.5 py-0.2 rounded-full bg-purple-100 text-purple-700">
                            FL
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Footer info */}
        <div className="p-3 border-t border-slate-100 bg-slate-50 text-[11px] text-slate-500 rounded-2xl m-2 border shrink-0 shadow-2xs">
          <div className="flex items-center justify-between font-bold text-slate-700">
            <span className="text-xs font-extrabold text-slate-900">CIVIX Engine v2.0</span>
            <span className="text-emerald-700 text-[10px] flex items-center gap-1 font-extrabold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> Online
            </span>
          </div>
          <p className="text-[10px] text-slate-400 font-medium mt-0.5 truncate">PostGIS Spatial • Polygon Amoy</p>
        </div>
      </aside>
    </>
  );
};

