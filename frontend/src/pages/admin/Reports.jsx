import React, { useState } from 'react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { FileSpreadsheet, Download, Filter, Calendar, FileText, Check } from 'lucide-react';
import { reportApi } from '../../api/report.api';

export const Reports = () => {
  const [infraFilter, setInfraFilter] = useState('ALL');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [reportType, setReportType] = useState('health');

  const reportTypes = [
    { id: 'health', name: 'Infrastructure Health Summary Report' },
    { id: 'risk', name: 'Critical Risk Assessment & Deterioration Report' },
    { id: 'maintenance', name: 'Maintenance Dispatch & Cost Report' },
    { id: 'blockchain', name: 'Polygon Blockchain Audit Verification Log' },
  ];

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Municipal Engineering Reports
            </h1>
            <span className="bg-blue-50 text-blue-700 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-blue-200">
              PDF Exporter
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Generate printable PDF engineering digests filtered by infrastructure category, ward, and risk index
          </p>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle p-5 sm:p-6 space-y-5">
        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-extrabold text-slate-700 uppercase tracking-wider text-[10px] mb-2">Select Report Template</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {reportTypes.map((rt) => (
                <button
                  key={rt.id}
                  onClick={() => setReportType(rt.id)}
                  className={`p-4 rounded-2xl border text-left font-extrabold transition-all flex items-center justify-between ${
                    reportType === rt.id
                      ? 'border-blue-600 bg-blue-50/70 text-blue-900 shadow-2xs'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className={`w-4 h-4 ${reportType === rt.id ? 'text-blue-600' : 'text-slate-400'}`} />
                    <span>{rt.name}</span>
                  </div>
                  {reportType === rt.id && <Check className="w-4 h-4 text-blue-600" />}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block font-extrabold text-slate-700 uppercase tracking-wider text-[10px] mb-1.5">Infrastructure Category Filter</label>
              <select
                value={infraFilter}
                onChange={(e) => setInfraFilter(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-slate-700 focus-ring-civic"
              >
                <option value="ALL">All Infrastructure Types</option>
                <option value="road">Roads</option>
                <option value="bridge">Bridges</option>
                <option value="flyover">Flyovers</option>
                <option value="streetlight">Streetlights</option>
                <option value="footpath">Footpaths</option>
              </select>
            </div>

            <div>
              <label className="block font-extrabold text-slate-700 uppercase tracking-wider text-[10px] mb-1.5">Severity Threshold</label>
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-slate-700 focus-ring-civic"
              >
                <option value="ALL">All Severity Levels</option>
                <option value="CRITICAL">Critical Only</option>
                <option value="HIGH">High Only</option>
                <option value="MEDIUM">Medium Only</option>
                <option value="LOW">Low Only</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <a
              href={reportApi.getSummaryPDFReportUrl({ severity: severityFilter, asset_type: infraFilter })}
              target="_blank"
              rel="noopener noreferrer"
              className="block"
            >
              <Button size="lg" icon={Download} fullWidth className="py-3 rounded-2xl text-xs font-extrabold shadow-sm">
                Generate & Download Municipal PDF Digest
              </Button>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

