import React, { useState, useEffect } from 'react';
import { dashboardService } from '../services';
import { StatCard, ChartCard, ErrorState } from '../components/ui/CardsAndStates';
import {
  MessageSquare,
  AlertTriangle,
  Clock,
  Tag,
  TrendingUp,
  Sparkles,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';

export const Dashboard = () => {
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [summary, setSummary] = useState(null);
  const [volume, setVolume] = useState([]);
  const [sentiment, setSentiment] = useState(null);
  const [themes, setThemes] = useState([]);
  const [trends, setTrends] = useState([]);

  const loadDashboardData = async () => {
    setLoading(true);
    setError('');
    try {
      const [sumRes, volRes, sentRes, themeRes, trendRes] = await Promise.all([
        dashboardService.getSummary(),
        dashboardService.getVolume(days),
        dashboardService.getSentiment(),
        dashboardService.getThemes(),
        dashboardService.getTrends(days),
      ]);

      if (sumRes.data.success) setSummary(sumRes.data.data);
      if (volRes.data.success) setVolume(volRes.data.data);
      if (sentRes.data.success) setSentiment(sentRes.data.data);
      if (themeRes.data.success) setThemes(themeRes.data.data);
      if (trendRes.data.success) setTrends(trendRes.data.data);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
      setError('Unable to load dashboard data. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [days]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 bg-slate-800 animate-pulse rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 bg-slate-900 border border-slate-800 animate-pulse rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="h-80 bg-slate-900 border border-slate-800 animate-pulse rounded-xl" />
          <div className="h-80 bg-slate-900 border border-slate-800 animate-pulse rounded-xl" />
        </div>
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadDashboardData} />;
  }

  // Formatting sentiment data for Recharts
  const pieData = sentiment
    ? [
        { name: 'Positive', value: sentiment.POS?.count || 0, color: '#10B981' },
        { name: 'Neutral', value: sentiment.NEU?.count || 0, color: '#64748B' },
        { name: 'Negative', value: sentiment.NEG?.count || 0, color: '#F43F5E' },
      ].filter((item) => item.value > 0)
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 tracking-tight">Executive Intelligence Dashboard</h1>
          <p className="text-xs text-slate-400 mt-1">Real-time breakdown of customer feedback signals across all channels</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 font-medium">Timeframe:</span>
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-brand-500"
          >
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
          </select>
        </div>
      </div>

      {/* Top Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Feedback"
          value={summary?.total || 0}
          icon={MessageSquare}
          description="Centralized records"
        />
        <StatCard
          title="Negative Feedback %"
          value={`${summary?.negativePct || 0}%`}
          change={summary?.negativePct > 30 ? 'High' : 'Normal'}
          changeType={summary?.negativePct > 30 ? 'negative' : 'positive'}
          icon={AlertTriangle}
          description="Requires product attention"
        />
        <StatCard
          title="New This Week"
          value={summary?.newThisWeek || 0}
          icon={Clock}
          description="Added in last 7 days"
        />
        <StatCard
          title="Top Customer Theme"
          value={summary?.topTheme || 'None'}
          icon={Tag}
          description="Most frequent category"
        />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Volume over time chart (2 cols) */}
        <div className="lg:col-span-2">
          <ChartCard
            title="Feedback Volume Over Time"
            subtitle={`Daily ingestion pattern for the past ${days} days`}
          >
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={volume} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#5B6EF5" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#5B6EF5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="date" stroke="#64748B" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }}
                />
                <Area type="monotone" dataKey="count" stroke="#5B6EF5" strokeWidth={2} fillOpacity={1} fill="url(#colorCount)" />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* Sentiment Breakdown chart (1 col) */}
        <ChartCard
          title="Sentiment Distribution"
          subtitle="Overall customer sentiment ratio"
        >
          <div className="flex flex-col justify-between h-full">
            <ResponsiveContainer width="100%" height={190}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={75}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex items-center justify-center gap-4 pt-1">
              {pieData.map((p) => (
                <div key={p.name} className="flex items-center gap-1.5 text-xs text-slate-300 font-medium">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                  <span>{p.name}: {p.value}</span>
                </div>
              ))}
            </div>
          </div>
        </ChartCard>
      </div>

      {/* Top Themes & Spike Alert Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Themes Bar Chart */}
        <ChartCard
          title="Top Feedback Themes"
          subtitle="Categories with highest customer feedback density"
        >
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={themes} layout="vertical" margin={{ top: 5, right: 20, left: 40, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
              <XAxis type="number" stroke="#64748B" fontSize={11} />
              <YAxis dataKey="name" type="category" stroke="#94A3B8" fontSize={11} tickLine={false} width={100} />
              <Tooltip
                contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }}
              />
              <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                {themes.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color || '#5B6EF5'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Spike Alerts & Emerging Trends */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-200">Theme Trends & Spike Detection</h3>
                <p className="text-xs text-slate-400 mt-0.5">Comparing current period vs previous period</p>
              </div>
              <TrendingUp className="w-4 h-4 text-brand-400" />
            </div>

            <div className="space-y-3 max-h-[220px] overflow-y-auto pr-1">
              {trends.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No trend data available for this timeframe.</p>
              ) : (
                trends.slice(0, 5).map((t) => (
                  <div
                    key={t.themeId}
                    className="p-3 bg-slate-950 border border-slate-800 rounded-lg flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.color || '#5B6EF5' }} />
                      <span className="text-xs font-semibold text-slate-200">{t.name}</span>
                      {t.spike && (
                        <span className="px-1.5 py-0.5 bg-rose-500/10 text-rose-400 border border-rose-500/20 text-[10px] font-bold rounded">
                          SPIKE
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-slate-400">{t.current} items</span>
                      <span
                        className={`font-semibold ${
                          t.change > 0 ? 'text-rose-400' : t.change < 0 ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {t.change > 0 ? `+${t.change}%` : `${t.change}%`}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1.5 text-brand-400">
              <Sparkles className="w-3.5 h-3.5" /> Powered by LOOP AI
            </span>
            <span>Auto-aggregated from live feedback</span>
          </div>
        </div>
      </div>
    </div>
  );
};
