import React, { useState, useEffect } from 'react';
import { dashboardService, themeService } from '../services';
import { useAuth } from '../context/AuthContext';
import { ThemeBadge, SentimentBadge } from '../components/ui/Badges';
import { Modal, LoadingSkeleton, ErrorState, EmptyState } from '../components/ui/CardsAndStates';
import { TrendingUp, Plus, AlertCircle, ArrowUpRight, ArrowDownRight, Tag } from 'lucide-react';

export const Trends = () => {
  const { isAnalyst } = useAuth();
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [trends, setTrends] = useState([]);
  const [selectedTheme, setSelectedTheme] = useState(null);
  const [themeFeedback, setThemeFeedback] = useState([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);

  // New Theme Form
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newColor, setNewColor] = useState('#5B6EF5');
  const [formLoading, setFormLoading] = useState(false);

  const loadTrends = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await dashboardService.getTrends(days);
      if (res.data.success) {
        setTrends(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load trends:', err);
      setError('Unable to load theme trends.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrends();
  }, [days]);

  const handleSelectTheme = async (theme) => {
    setSelectedTheme(theme);
    setFeedbackLoading(true);
    try {
      const res = await themeService.getThemeFeedback(theme.themeId || theme._id);
      if (res.data.success) {
        setThemeFeedback(res.data.data.items);
      }
    } catch (err) {
      console.error('Failed to load theme feedback:', err);
    } finally {
      setFeedbackLoading(false);
    }
  };

  const handleCreateTheme = async (e) => {
    e.preventDefault();
    setFormLoading(true);
    try {
      await themeService.createTheme({
        name: newName,
        description: newDesc,
        color: newColor,
      });
      setCreateModalOpen(false);
      setNewName('');
      setNewDesc('');
      loadTrends();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create theme.');
    } finally {
      setFormLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 tracking-tight">Theme Trends & Spike Detection</h1>
          <p className="text-xs text-slate-400 mt-1">Track growing customer complaints and feature demand across periods</p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-brand-500"
          >
            <option value={7}>Compare Last 7 Days</option>
            <option value={30}>Compare Last 30 Days</option>
            <option value={90}>Compare Last 90 Days</option>
          </select>

          {isAnalyst && (
            <button
              onClick={() => setCreateModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-semibold shadow transition"
            >
              <Plus className="w-4 h-4" /> New Theme
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadTrends} />
      ) : trends.length === 0 ? (
        <EmptyState
          icon={Tag}
          title="No theme trends detected yet"
          description="Import customer feedback to start clustering feedback into intelligent theme trends."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {trends.map((t) => (
            <div
              key={t.themeId}
              onClick={() => handleSelectTheme(t)}
              className="bg-slate-900 border border-slate-800 hover:border-slate-700/80 rounded-xl p-5 shadow-sm cursor-pointer transition-all hover:translate-y-[-2px] flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold"
                    style={{
                      backgroundColor: `${t.color || '#5B6EF5'}15`,
                      borderColor: `${t.color || '#5B6EF5'}30`,
                      color: t.color || '#5B6EF5',
                    }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: t.color || '#5B6EF5' }} />
                    {t.name}
                  </span>

                  {t.spike && (
                    <span className="px-2 py-0.5 bg-rose-500/10 text-rose-400 border border-rose-500/20 text-[10px] font-bold rounded-full animate-pulse">
                      ⚡ SPIKE ALERT
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between mt-4">
                  <div className="text-2xl font-extrabold text-slate-100">{t.current} <span className="text-xs font-normal text-slate-400">items</span></div>

                  <div
                    className={`inline-flex items-center gap-0.5 text-xs font-bold px-2 py-0.5 rounded-md ${
                      t.change > 0
                        ? 'bg-rose-500/10 text-rose-400'
                        : t.change < 0
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {t.change > 0 ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                    <span>{t.change > 0 ? `+${t.change}%` : `${t.change}%`}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                <span>Prev period: {t.previous} items</span>
                <span className="font-semibold text-brand-400 hover:underline">View Feedback →</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Theme Underlying Feedback Modal */}
      {selectedTheme && (
        <Modal
          isOpen={!!selectedTheme}
          onClose={() => setSelectedTheme(null)}
          title={`Feedback matching: ${selectedTheme.name}`}
        >
          <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1">
            {feedbackLoading ? (
              <LoadingSkeleton rows={4} />
            ) : themeFeedback.length === 0 ? (
              <p className="text-xs text-slate-400 p-4 text-center">No feedback records linked to this theme.</p>
            ) : (
              themeFeedback.map((item) => (
                <div key={item._id} className="p-3 bg-slate-950 border border-slate-800 rounded-lg space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-300">{item.customerLabel} ({item.channel})</span>
                    <SentimentBadge sentiment={item.sentiment} score={item.sentimentScore} />
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{item.content}</p>
                </div>
              ))
            )}
          </div>
        </Modal>
      )}

      {/* Create Theme Modal */}
      <Modal isOpen={createModalOpen} onClose={() => setCreateModalOpen(false)} title="Create New Theme Category">
        <form onSubmit={handleCreateTheme} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Theme Name</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Onboarding Latency"
              className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-brand-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Description</label>
            <textarea
              rows={3}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Describe what kind of customer feedback belongs in this theme..."
              className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-brand-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Badge Color (Hex)</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="w-8 h-8 rounded border border-slate-800 cursor-pointer bg-slate-950"
              />
              <input
                type="text"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="w-32 p-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-100"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formLoading}
              className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-semibold"
            >
              {formLoading ? 'Creating...' : 'Create Theme'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
