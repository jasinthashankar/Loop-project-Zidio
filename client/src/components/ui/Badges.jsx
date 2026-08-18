import React from 'react';

export const SentimentBadge = ({ sentiment, score }) => {
  if (!sentiment) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-400 border border-slate-700">
        Unclassified
      </span>
    );
  }

  const styles = {
    POS: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    NEU: 'bg-slate-500/10 text-slate-300 border-slate-500/20',
    NEG: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  };

  const labels = {
    POS: 'Positive',
    NEU: 'Neutral',
    NEG: 'Negative',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        styles[sentiment] || styles.NEU
      }`}
    >
      <span>{labels[sentiment] || sentiment}</span>
      {typeof score === 'number' && (
        <span className="opacity-75 text-[10px]">({score > 0 ? `+${score}` : score})</span>
      )}
    </span>
  );
};

export const StatusBadge = ({ status }) => {
  const styles = {
    NEW: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    REVIEWED: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    ACTIONED: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        styles[status] || styles.NEW
      }`}
    >
      {status || 'NEW'}
    </span>
  );
};

export const ThemeBadge = ({ theme }) => {
  if (!theme) return null;
  const color = theme.color || '#5B6EF5';

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border"
      style={{
        backgroundColor: `${color}15`,
        borderColor: `${color}30`,
        color: color,
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full"
        style={{ backgroundColor: color }}
      />
      {theme.name}
    </span>
  );
};
