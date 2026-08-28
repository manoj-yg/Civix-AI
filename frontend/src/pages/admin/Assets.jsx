import React, { useState, useEffect } from 'react';
import { Card } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Search, Building2, RefreshCw, Layers } from 'lucide-react';
import { assetApi } from '../../api/asset.api';
import { formatDate } from '../../utils/formatters';

export const Assets = () => {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedType, setSelectedType] = useState('ALL');

  useEffect(() => {
    fetchAssets();
  }, [selectedType]);

  const fetchAssets = async () => {
    setLoading(true);
    try {
      const params = selectedType !== 'ALL' ? { asset_type: selectedType.toLowerCase() } : {};
      const res = await assetApi.getAssets(params);
      const list = res.data || res.items || (Array.isArray(res) ? res : []);
      setAssets(list);
    } catch (err) {
      console.error('Failed to load assets:', err);
      setAssets([]);
    } finally {
      setLoading(false);
    }
  };

  const filtered = assets.filter((a) => {
    const term = search.toLowerCase();
    return (a.name || '').toLowerCase().includes(term) || (a.id || '').toLowerCase().includes(term);
  });

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Municipal Asset Inventory
            </h1>
            <span className="bg-blue-50 text-blue-700 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-blue-200">
              GIS Linked
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Physical infrastructure registry for Roads, Bridges, Flyovers, Streetlights & Footpaths
          </p>
        </div>

        <Button variant="outline" size="sm" icon={RefreshCw} onClick={fetchAssets} loading={loading} className="py-2.5 rounded-2xl text-xs font-extrabold">
          Refresh
        </Button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-3xl p-3 shadow-subtle flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by Asset ID, Road Name, or Ward..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus-ring-civic font-medium"
          />
        </div>

        <select
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
          className="text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 focus-ring-civic"
        >
          <option value="ALL">All Infrastructure Types</option>
          <option value="ROAD">Roads</option>
          <option value="BRIDGE">Bridges</option>
          <option value="FLYOVER">Flyovers</option>
          <option value="STREETLIGHT">Streetlights</option>
          <option value="FOOTPATH">Footpaths</option>
        </select>
      </div>

      {/* Asset Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-subtle overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">Asset ID</th>
                <th className="py-3.5 px-4">Name / Location</th>
                <th className="py-3.5 px-4">Infrastructure Type</th>
                <th className="py-3.5 px-4">Ward / Zone</th>
                <th className="py-3.5 px-4">Created Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr><td colSpan={5} className="py-10 text-center text-slate-400 font-bold">Loading database assets...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={5} className="py-10 text-center text-slate-400 font-bold">No infrastructure assets in database.</td></tr>
              ) : (
                filtered.map((asset) => (
                  <tr key={asset.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-extrabold text-slate-900">{asset.id}</td>
                    <td className="py-3.5 px-4 font-extrabold text-slate-900">{asset.name || 'Municipal Infrastructure Asset'}</td>
                    <td className="py-3.5 px-4 capitalize font-extrabold text-blue-700">{asset.asset_type}</td>
                    <td className="py-3.5 px-4 text-slate-600 font-medium">{asset.ward || asset.zone || 'Zone 4 - Central'}</td>
                    <td className="py-3.5 px-4 text-slate-400 font-medium">{formatDate(asset.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

