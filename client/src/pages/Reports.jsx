import React, { useState, useEffect } from 'react';
import { reportService } from '../services';
import { useAuth } from '../context/AuthContext';
import { Modal, LoadingSkeleton, ErrorState, EmptyState } from '../components/ui/CardsAndStates';
import { FileText, Plus, Calendar, Printer, User, ArrowLeft, CheckCircle } from 'lucide-react';

/**
 * Clean Markdown Section Component
 * Formats Markdown headers, lists, quotes, and bold text into React components
 */
const FormattedMarkdown = ({ content }) => {
  if (!content) return null;

  const lines = content.split('\n');

  return (
    <div className="space-y-3 font-sans text-xs sm:text-sm text-slate-200 leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-2" />;

        // Header 1
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={idx} className="text-lg font-bold text-white pt-4 pb-1 border-b border-slate-800 tracking-tight">
              {trimmed.replace(/^#\s+/, '')}
            </h2>
          );
        }

        // Header 2
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={idx} className="text-base font-semibold text-brand-300 pt-3 pb-1 tracking-tight">
              {trimmed.replace(/^##\s+/, '')}
            </h3>
          );
        }

        // Header 3
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="text-sm font-semibold text-slate-200 pt-2">
              {trimmed.replace(/^###\s+/, '')}
            </h4>
          );
        }

        // Blockquotes
        if (trimmed.startsWith('>')) {
          return (
            <blockquote key={idx} className="p-3 bg-slate-950 border-l-4 border-brand-500 rounded-r-lg text-slate-300 italic">
              {trimmed.replace(/^>\s*/, '')}
            </blockquote>
          );
        }

        // Bullet lists
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          const itemText = trimmed.replace(/^[-*]\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="text-brand-400 font-bold">•</span>
              <span>{itemText}</span>
            </div>
          );
        }

        // Standard Paragraph
        return <p key={idx} className="text-slate-300">{trimmed}</p>;
      })}
    </div>
  );
};

export const Reports = () => {
  const { isAnalyst } = useAuth();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedReport, setSelectedReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);

  // Generate Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [startDate, setStartDate] = useState(
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [title, setTitle] = useState('');
  const [generating, setGenerating] = useState(false);

  const loadReports = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await reportService.getReports();
      if (res.data.success) {
        setReports(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load reports:', err);
      setError('Unable to load reports.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleSelectReport = async (reportId) => {
    setReportLoading(true);
    try {
      const res = await reportService.getReportById(reportId);
      if (res.data.success) {
        setSelectedReport(res.data.data);
      }
    } catch (err) {
      alert('Failed to load report detail.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await reportService.generateReport({
        startDate,
        endDate,
        title: title || undefined,
      });

      if (res.data.success) {
        setModalOpen(false);
        setTitle('');
        loadReports();
        setSelectedReport(res.data.data);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to generate report.');
    } finally {
      setGenerating(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Print CSS Styling */}
      <style>{`
        @media print {
          body { background: white !important; color: black !important; }
          aside, nav, header, button, .no-print { display: none !important; }
          .print-area { border: none !important; background: white !important; box-shadow: none !important; padding: 0 !important; }
        }
      `}</style>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-100 tracking-tight">Voice of Customer Reports</h1>
          <p className="text-xs text-slate-400 mt-1">Executive summaries & evidence-backed action plans generated by AI</p>
        </div>

        {isAnalyst && (
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-semibold shadow transition"
          >
            <Plus className="w-4 h-4" /> Generate VoC Report
          </button>
        )}
      </div>

      {/* Main Content Area */}
      {selectedReport ? (
        // Full Report View Mode
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 md:p-8 space-y-6 shadow-xl print-area">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4 no-print">
            <button
              onClick={() => setSelectedReport(null)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition font-semibold"
            >
              <ArrowLeft className="w-4 h-4" /> Back to All Reports
            </button>

            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700 transition"
            >
              <Printer className="w-4 h-4" /> Print / Save as PDF
            </button>
          </div>

          {/* Report Title & Metadata */}
          <div>
            <h2 className="text-2xl font-extrabold text-white tracking-tight">{selectedReport.title}</h2>
            <div className="flex items-center gap-4 mt-2 text-xs text-slate-400">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {new Date(selectedReport.periodStart).toLocaleDateString()} – {new Date(selectedReport.periodEnd).toLocaleDateString()}
              </span>
              <span className="flex items-center gap-1">
                <User className="w-3.5 h-3.5" />
                Generated by {selectedReport.generatedBy?.name || 'Analyst'}
              </span>
            </div>
          </div>

          {/* Stats Bar */}
          {selectedReport.stats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-950 rounded-xl border border-slate-800/80">
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase">Total Items</span>
                <p className="text-lg font-extrabold text-slate-100">{selectedReport.stats.total}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-emerald-400 uppercase">Positive</span>
                <p className="text-lg font-extrabold text-emerald-400">{selectedReport.stats.posPct}%</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase">Neutral</span>
                <p className="text-lg font-extrabold text-slate-300">{selectedReport.stats.neuPct}%</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-rose-400 uppercase">Negative</span>
                <p className="text-lg font-extrabold text-rose-400">{selectedReport.stats.negPct}%</p>
              </div>
            </div>
          )}

          {/* Formatted Structured Markdown View */}
          <div className="p-6 bg-slate-950 rounded-xl border border-slate-800/80">
            <FormattedMarkdown content={selectedReport.content} />
          </div>
        </div>
      ) : loading ? (
        <LoadingSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadReports} />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No Voice-of-Customer reports generated yet"
          description="Generate your first evidence-backed executive VoC report for leadership."
          action={
            isAnalyst && (
              <button
                onClick={() => setModalOpen(true)}
                className="px-4 py-2 bg-brand-500 text-white rounded-lg text-xs font-semibold shadow"
              >
                Generate First Report
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {reports.map((r) => (
            <div
              key={r._id}
              onClick={() => handleSelectReport(r._id)}
              className="bg-slate-900 border border-slate-800 hover:border-slate-700/80 rounded-xl p-5 shadow-sm cursor-pointer transition-all hover:translate-y-[-2px] flex flex-col justify-between"
            >
              <div>
                <div className="p-2.5 bg-brand-500/10 text-brand-400 rounded-lg w-fit mb-3">
                  <FileText className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-semibold text-slate-100 line-clamp-2">{r.title}</h3>
                <p className="text-xs text-slate-400 mt-2 flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {new Date(r.periodStart).toLocaleDateString()} – {new Date(r.periodEnd).toLocaleDateString()}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                <span>By {r.generatedBy?.name || 'Admin'}</span>
                <span className="font-semibold text-brand-400 hover:underline">Open Report →</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Generate Report Modal */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Generate Voice of Customer Report">
        <form onSubmit={handleGenerate} className="space-y-4">
          <div>
            <label htmlFor="report-title" className="block text-xs font-semibold text-slate-300 uppercase mb-1">Report Title (Optional)</label>
            <input
              id="report-title"
              name="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Q3 Customer Sentiment & Product Priorities"
              className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="report-start-date" className="block text-xs font-semibold text-slate-300 uppercase mb-1">Start Date</label>
              <input
                id="report-start-date"
                name="startDate"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label htmlFor="report-end-date" className="block text-xs font-semibold text-slate-300 uppercase mb-1">End Date</label>
              <input
                id="report-end-date"
                name="endDate"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div className="p-3 bg-brand-500/10 border border-brand-500/20 rounded-lg text-xs text-brand-300">
            <strong>How it works:</strong> MongoDB pre-computes exact sentiment metrics and theme counts first. Claude then synthesizes these facts into an executive narrative.
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={generating}
              className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-semibold shadow"
            >
              {generating ? 'Aggregating & Synthesizing...' : 'Generate Report'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
