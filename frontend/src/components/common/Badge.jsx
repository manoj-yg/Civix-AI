import React from 'react';
import { getSeverityConfig } from '../../constants/severity';

export const Badge = ({ children, variant = 'neutral', size = 'md', className = '' }) => {
  const variants = {
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
    primary: 'bg-blue-50 text-blue-700 border-blue-200',
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    danger: 'bg-red-50 text-red-700 border-red-200',
  };

  const sizes = {
    sm: 'text-[10px] px-2 py-0.5 font-bold',
    md: 'text-xs px-2.5 py-0.5 font-bold',
  };

  return (
    <span className={`inline-flex items-center rounded-lg border ${variants[variant] || variants.neutral} ${sizes[size]} ${className}`}>
      {children}
    </span>
  );
};

export const SeverityBadge = ({ level, size = 'md' }) => {
  const config = getSeverityConfig(level);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 font-bold text-xs ${config.color} shadow-2xs`}>
      <span className={`w-2 h-2 rounded-full ${config.badge} shrink-0`}></span>
      {config.label}
    </span>
  );
};

export const StatusBadge = ({ status }) => {
  const s = (status || 'NEW').toUpperCase().replace(' ', '_');
  const styles = {
    NEW: 'bg-sky-50 text-sky-700 border-sky-200',
    UNDER_REVIEW: 'bg-blue-50 text-blue-700 border-blue-200',
    ASSIGNED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    IN_PROGRESS: 'bg-amber-50 text-amber-700 border-amber-200',
    RESOLVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    VERIFIED: 'bg-teal-50 text-teal-700 border-teal-200',
    COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    FAILED: 'bg-red-50 text-red-700 border-red-200',
  };

  const currentStyle = styles[s] || 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <span className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider uppercase ${currentStyle}`}>
      {status || 'New'}
    </span>
  );
};

