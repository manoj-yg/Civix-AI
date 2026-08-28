import React from 'react';

export const Card = ({ children, className = '', title, subtitle, action, onClick }) => {
  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-2xl border border-slate-200 shadow-subtle p-4 sm:p-5 ${
        onClick ? 'cursor-pointer hover:border-blue-400 hover:shadow-civic transition-all' : ''
      } ${className}`}
    >
      {(title || subtitle || action) && (
        <div className="flex items-start justify-between gap-4 mb-4 pb-3 border-b border-slate-100">
          <div>
            {title && <h3 className="text-base font-bold text-slate-900">{title}</h3>}
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
};

export const MetricCard = ({ title, value, change, trend = 'up', icon: Icon, color = 'blue' }) => {
  const colorMap = {
    blue: 'bg-blue-50 text-blue-600 border border-blue-100',
    green: 'bg-emerald-50 text-emerald-600 border border-emerald-100',
    emerald: 'bg-emerald-50 text-emerald-600 border border-emerald-100',
    red: 'bg-red-50 text-red-600 border border-red-100',
    orange: 'bg-orange-50 text-orange-600 border border-orange-100',
    purple: 'bg-purple-50 text-purple-600 border border-purple-100',
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-subtle hover:shadow-civic transition-all">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{title}</span>
        {Icon && (
          <div className={`p-2 rounded-xl ${colorMap[color] || colorMap.blue}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>
      <div className="mt-3 flex items-baseline justify-between">
        <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">{value}</span>
        {change && (
          <span className={`text-xs font-bold ${trend === 'up' ? 'text-emerald-600' : 'text-red-600'}`}>
            {change}
          </span>
        )}
      </div>
    </div>
  );
};

