import React, { useState, useEffect } from 'react';
import { feedbackService, themeService } from '../services';
import { useAuth } from '../context/AuthContext';
import { SentimentBadge, StatusBadge, ThemeBadge } from '../components/ui/Badges';
import { Modal, Pagination, EmptyState, LoadingSkeleton, ErrorState } from '../components/ui/CardsAndStates';
import {
  Plus,
  Upload,
  Bot,
  Search,
  Trash2,
  Eye,
  RefreshCw,
  Sparkles,
  MessageSquare,
  Clock,
  Layers,
} from 'lucide-react';

export const Feedback = () => {
  const { isAnalyst, isAdmin } = useAuth();

  // List State
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters State
  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState('');
  const [sentiment, setSentiment] = useState('');
  const [status, setStatus] = useState('');
  const [aiStatus, setAiStatus] = useState('');
  const [themeFilter, setThemeFilter] = useState('');
  const [page, setPage] = useState(1);

  // Reference Data
  const [themes, setThemes] = useState([]);

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);

  // Form State
  const [newContent, setNewContent] = useState('');
  const [newChannel, setNewChannel] = useState('Support Ticket');
  const [newCustomer, setNewCustomer] = useState('');
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [liveSuccessMessage, setLiveSuccessMessage] = useState('');

  // CSV Import State
  const [csvFile, setCsvFile] = useState(null);
  const [importResult, setImportResult] = useState(null);

  // Simulation & Classification State
  const [simulating, setSimulating] = useState(false);
  const [reclassifyingId, setReclassifyingId] = useState(null);

  const loadFeedback = async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await feedbackService.getFeedback({
        page,
        limit: 15,
        search: search || undefined,
        channel: channel || undefined,
        sentiment: sentiment || undefined,
        status: status || undefined,
        aiStatus: aiStatus || undefined,
        theme: themeFilter || undefined,
      });

      if (res.data.success) {
        setItems(res.data.data.items);
        setPagination(res.data.data.pagination);
      }
    } catch (err) {
      console.error('Failed to fetch feedback:', err);
      if (!silent) setError('Unable to load feedback items.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const loadThemes = async () => {
    try {
      const res = await themeService.getThemes();
      if (res.data.success) setThemes(res.data.data);
    } catch (_) {}
  };

  useEffect(() => {
    loadThemes();
  }, []);

  useEffect(() => {
    loadFeedback();
  }, [page, channel, sentiment, status, aiStatus, themeFilter]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      loadFeedback();
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  // Polling interval if any pending items exist
  useEffect(() => {
    const hasPending = items.some((item) => item.aiStatus === 'PENDING');
    if (!hasPending) return;

    const interval = setInterval(() => {
      loadFeedback(true);
    }, 3000);

    return () => clearInterval(interval);
  }, [items]);

  // Live Feedback Submission
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormLoading(true);

    try {
      const res = await feedbackService.createFeedback({
        content: newContent,
        channel: newChannel,
        customerLabel: newCustomer || 'Live Demo User',
      });

      if (res.data.success) {
        setAddModalOpen(false);
        setNewContent('');
        setNewCustomer('');
        setLiveSuccessMessage('Feedback saved. Analyzing customer feedback with AI...');
        loadFeedback();

        // Check back after 2.5s for live AI classification result update
        setTimeout(() => {
          loadFeedback(true);
          setLiveSuccessMessage('AI Classification Complete!');
          setTimeout(() => setLiveSuccessMessage(''), 4000);
        }, 2500);
      }
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to submit feedback.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleStatusChange = async (item, newStatus) => {
    try {
      await feedbackService.updateFeedback(item._id, { status: newStatus });
      setItems((prev) =>
        prev.map((f) => (f._id === item._id ? { ...f, status: newStatus } : f))
      );
    } catch (err) {
      alert('Failed to update status.');
    }
  };

  const handleReclassify = async (id) => {
    setReclassifyingId(id);
    try {
      await feedbackService.reclassify(id);
      loadFeedback(true);
    } catch (err) {
      alert('Re-classification failed.');
    } finally {
      setReclassifyingId(null);
    }
  };

  const handleBatchClassify = async () => {
    setLoading(true);
    try {
      const res = await feedbackService.batchClassify();
      alert(res.data.message || 'Batch classification complete.');
      loadFeedback();
    } catch (err) {
      alert('Batch classification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this feedback?')) return;
    try {
      await feedbackService.deleteFeedback(id);
      loadFeedback();
    } catch (err) {
      alert('Failed to delete item.');
    }
  };

  const handleImportSubmit = async (e) => {
    e.preventDefault();
    if (!csvFile) return;

    setFormLoading(true);
    setImportResult(null);

    const formData = new FormData();
    formData.append('file', csvFile);

    try {
      const res = await feedbackService.importCsv(formData);
      if (res.data.success) {
        setImportResult(res.data.data);
        setLiveSuccessMessage(
          `Successfully imported ${res.data.data.imported} feedback items. AI analysis and embedding generation are running in the background.`
        );
        loadFeedback();
        setTimeout(() => setLiveSuccessMessage(''), 5000);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'CSV Import failed.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleSimulate = async (selectedChannel) => {
    setSimulating(true);
    try {
      const res = await feedbackService.simulate(selectedChannel);
      if (res.data.success) {
        loadFeedback();
      }
    } catch (err) {
      alert('Simulation failed.');
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Main Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 tracking-tight">Feedback Inbox</h1>
          <p className="text-xs text-slate-400 mt-1">Review, categorize, and act on raw customer feedback</p>
        </div>

        {isAnalyst && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-semibold shadow-sm transition"
            >
              <Plus className="w-4 h-4" /> Live Submit
            </button>

            <button
              onClick={handleBatchClassify}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700 transition"
            >
              <Sparkles className="w-4 h-4 text-brand-400" /> Classify Pending
            </button>

            <button
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700 transition"
            >
              <Upload className="w-4 h-4" /> Import CSV
            </button>

            <div className="relative group">
              <button
                disabled={simulating}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border border-purple-500/30 rounded-lg text-xs font-semibold transition disabled:opacity-50"
              >
                <Bot className="w-4 h-4" /> {simulating ? 'Simulating...' : 'Simulate Channel'}
              </button>

              <div className="absolute right-0 top-full mt-1 w-48 bg-slate-900 border border-slate-800 rounded-xl shadow-xl p-1 text-xs hidden group-hover:block z-20">
                {['Support Ticket', 'App Store Review', 'NPS Survey', 'Sales Call', 'Community Post'].map((ch) => (
                  <button
                    key={ch}
                    onClick={() => handleSimulate(ch)}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-800 text-slate-300 rounded-lg transition"
                  >
                    Simulate {ch}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live AI Status Toast Notification */}
      {liveSuccessMessage && (
        <div className="p-3 bg-brand-500/15 border border-brand-500/30 rounded-xl text-xs text-brand-300 flex items-center justify-between font-semibold animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-400 animate-spin" />
            <span>{liveSuccessMessage}</span>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {/* Search Input */}
          <div className="relative lg:col-span-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
            <label htmlFor="feedback-search" className="sr-only">Search content or customer</label>
            <input
              id="feedback-search"
              name="search"
              type="text"
              placeholder="Search content or customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-brand-500"
            />
          </div>

          {/* Channel Filter */}
          <label htmlFor="filter-channel" className="sr-only">Filter by channel</label>
          <select
            id="filter-channel"
            name="channel"
            value={channel}
            onChange={(e) => { setChannel(e.target.value); setPage(1); }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-brand-500"
          >
            <option value="">All Channels</option>
            <option value="Support Ticket">Support Ticket</option>
            <option value="App Store Review">App Store Review</option>
            <option value="NPS Survey">NPS Survey</option>
            <option value="Sales Call">Sales Call</option>
            <option value="Community Post">Community Post</option>
          </select>

          {/* Sentiment Filter */}
          <label htmlFor="filter-sentiment" className="sr-only">Filter by sentiment</label>
          <select
            id="filter-sentiment"
            name="sentiment"
            value={sentiment}
            onChange={(e) => { setSentiment(e.target.value); setPage(1); }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-brand-500"
          >
            <option value="">All Sentiments</option>
            <option value="POS">Positive</option>
            <option value="NEU">Neutral</option>
            <option value="NEG">Negative</option>
          </select>

          {/* AI Status Filter */}
          <label htmlFor="filter-ai-status" className="sr-only">Filter by AI status</label>
          <select
            id="filter-ai-status"
            name="aiStatus"
            value={aiStatus}
            onChange={(e) => { setAiStatus(e.target.value); setPage(1); }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-brand-500"
          >
            <option value="">All AI Statuses</option>
            <option value="ANALYZED">ANALYZED</option>
            <option value="PENDING">PENDING</option>
            <option value="NEEDS_REVIEW">NEEDS_REVIEW</option>
          </select>

          {/* Workflow Status Filter */}
          <label htmlFor="filter-status" className="sr-only">Filter by workflow status</label>
          <select
            id="filter-status"
            name="status"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-brand-500"
          >
            <option value="">All Workflow Statuses</option>
            <option value="NEW">NEW</option>
            <option value="REVIEWED">REVIEWED</option>
            <option value="ACTIONED">ACTIONED</option>
          </select>

          {/* Theme Filter */}
          <label htmlFor="filter-theme" className="sr-only">Filter by theme</label>
          <select
            id="filter-theme"
            name="themeFilter"
            value={themeFilter}
            onChange={(e) => { setThemeFilter(e.target.value); setPage(1); }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-brand-500"
          >
            <option value="">All Themes</option>
            {themes.map((t) => (
              <option key={t._id} value={t._id}>{t.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Feedback Table */}
      {loading ? (
        <LoadingSkeleton rows={8} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadFeedback} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="Your feedback inbox is empty"
          description="Import customer feedback or submit a live demo quote to start discovering insights."
          action={
            isAnalyst && (
              <button
                onClick={() => setAddModalOpen(true)}
                className="px-4 py-2 bg-brand-500 text-white rounded-lg text-xs font-semibold shadow"
              >
                Submit Live Feedback
              </button>
            )
          }
        />
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="p-3.5">Customer & Channel</th>
                  <th className="p-3.5">Feedback Content & Feature Area</th>
                  <th className="p-3.5">Sentiment</th>
                  <th className="p-3.5">Theme Category</th>
                  <th className="p-3.5">AI Status</th>
                  <th className="p-3.5">Workflow</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {items.map((item) => (
                  <tr key={item._id} className="hover:bg-slate-800/40 transition">
                    <td className="p-3.5 whitespace-nowrap">
                      <div className="font-semibold text-slate-200">{item.customerLabel || 'Anonymous'}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{item.channel}</div>
                    </td>
                    <td className="p-3.5 max-w-md">
                      <p className="line-clamp-2 text-slate-300 leading-relaxed">{item.content}</p>
                      {item.featureArea && (
                        <div className="mt-1 flex items-center gap-1">
                          <Layers className="w-3 h-3 text-brand-400" />
                          <span className="text-[10px] font-semibold text-slate-300 bg-slate-800/80 px-2 py-0.5 rounded border border-slate-700">
                            {item.featureArea}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <SentimentBadge sentiment={item.sentiment} score={item.sentimentScore} />
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <div className="flex flex-wrap gap-1">
                        {item.themes?.length > 0 ? (
                          item.themes.map((t) => <ThemeBadge key={t._id} theme={t} />)
                        ) : (
                          <span className="text-[11px] text-slate-500">Uncategorized</span>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      {item.aiStatus === 'PENDING' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 animate-pulse">
                          <Clock className="w-3 h-3" /> Analyzing...
                        </span>
                      ) : item.aiStatus === 'ANALYZED' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          ✓ ANALYZED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                          NEEDS REVIEW
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      {isAnalyst ? (
                        <select
                          aria-label={`Change workflow status for feedback from ${item.customerLabel || 'customer'}`}
                          value={item.status}
                          onChange={(e) => handleStatusChange(item, e.target.value)}
                          className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-brand-500"
                        >
                          <option value="NEW">NEW</option>
                          <option value="REVIEWED">REVIEWED</option>
                          <option value="ACTIONED">ACTIONED</option>
                        </select>
                      ) : (
                        <StatusBadge status={item.status} />
                      )}
                    </td>
                    <td className="p-3.5 whitespace-nowrap text-right space-x-1">
                      <button
                        onClick={() => { setSelectedItem(item); setDetailModalOpen(true); }}
                        title="View Details"
                        className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-md transition"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {isAnalyst && (
                        <button
                          disabled={reclassifyingId === item._id}
                          onClick={() => handleReclassify(item._id)}
                          title="Re-classify with AI"
                          className="p-1.5 text-slate-400 hover:text-brand-400 hover:bg-brand-500/10 rounded-md transition disabled:opacity-50"
                        >
                          <RefreshCw className={`w-4 h-4 ${reclassifyingId === item._id ? 'animate-spin' : ''}`} />
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          onClick={() => handleDelete(item._id)}
                          title="Delete Item"
                          className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-md transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-4 border-t border-slate-800 bg-slate-900/50">
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              onPageChange={(p) => setPage(p)}
            />
          </div>
        </div>
      )}

      {/* Single Add Feedback Modal */}
      <Modal isOpen={addModalOpen} onClose={() => setAddModalOpen(false)} title="Live Customer Feedback Submission">
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-500/10 text-rose-400 text-xs rounded-lg">{formError}</div>
          )}
          <div>
            <label htmlFor="new-content" className="block text-xs font-semibold text-slate-300 uppercase mb-1">Feedback Content</label>
            <textarea
              id="new-content"
              name="content"
              required
              rows={4}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="e.g. The onboarding process is confusing and I couldn't invite my teammates."
              className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-brand-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-channel" className="block text-xs font-semibold text-slate-300 uppercase mb-1">Channel</label>
              <select
                id="new-channel"
                name="channel"
                value={newChannel}
                onChange={(e) => setNewChannel(e.target.value)}
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-brand-500"
              >
                <option value="Support Ticket">Support Ticket</option>
                <option value="App Store Review">App Store Review</option>
                <option value="NPS Survey">NPS Survey</option>
                <option value="Sales Call">Sales Call</option>
                <option value="Community Post">Community Post</option>
              </select>
            </div>
            <div>
              <label htmlFor="new-customer" className="block text-xs font-semibold text-slate-300 uppercase mb-1">Customer Name / Label</label>
              <input
                id="new-customer"
                name="customerLabel"
                type="text"
                value={newCustomer}
                onChange={(e) => setNewCustomer(e.target.value)}
                placeholder="e.g. Live Demo User"
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div className="p-3 bg-brand-500/10 border border-brand-500/20 rounded-lg text-xs text-brand-300">
            <strong>Live AI Classification:</strong> Upon submission, Claude will analyze sentiment, extract feature area, and assign theme category automatically.
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formLoading}
              className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-semibold shadow"
            >
              {formLoading ? 'Submitting...' : 'Submit & Run AI Classification'}
            </button>
          </div>
        </form>
      </Modal>

      {/* CSV Import Modal */}
      <Modal isOpen={importModalOpen} onClose={() => { setImportModalOpen(false); setImportResult(null); }} title="Import Feedback CSV">
        {importResult ? (
          <div className="space-y-3">
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-emerald-400 text-xs font-semibold">
              Successfully imported {importResult.imported} feedback items. AI analysis and embedding generation are running in the background.
              {importResult.failed > 0 && ` (${importResult.failed} failed)`}
            </div>
            {importResult.errors?.length > 0 && (
              <div className="max-h-40 overflow-y-auto p-2 bg-slate-950 rounded border border-slate-800 text-[11px] text-rose-400 space-y-1">
                {importResult.errors.map((err, i) => <p key={i}>{err}</p>)}
              </div>
            )}
            <button
              onClick={() => { setImportModalOpen(false); setImportResult(null); }}
              className="w-full py-2 bg-slate-800 text-slate-200 rounded-lg text-xs font-semibold"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleImportSubmit} className="space-y-4">
            <p className="text-xs text-slate-400">
              CSV must contain headers: <code className="text-brand-400">content</code>, <code className="text-brand-400">channel</code>, <code className="text-brand-400">customer_label</code>, <code className="text-brand-400">created_at</code>.
            </p>
            <label htmlFor="csv-file-input" className="sr-only">Choose a CSV file to import</label>
            <input
              id="csv-file-input"
              name="file"
              type="file"
              accept=".csv"
              required
              onChange={(e) => setCsvFile(e.target.files[0])}
              className="block w-full text-xs text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-slate-200 hover:file:bg-slate-700"
            />
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={formLoading}
                className="px-4 py-2 bg-brand-500 text-white rounded-lg text-xs font-semibold"
              >
                {formLoading ? 'Importing...' : 'Upload & Process'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Item Detail Modal */}
      {selectedItem && (
        <Modal isOpen={detailModalOpen} onClose={() => setDetailModalOpen(false)} title="Customer Feedback Detail">
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div>
                <span className="font-bold text-slate-200 text-sm">{selectedItem.customerLabel}</span>
                <span className="text-slate-400 ml-2">via {selectedItem.channel}</span>
              </div>
              <StatusBadge status={selectedItem.status} />
            </div>

            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-slate-200 leading-relaxed font-sans text-xs">
              {selectedItem.content}
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2">
              <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
                <span className="text-[10px] font-bold text-slate-400 block uppercase mb-1">Sentiment</span>
                <SentimentBadge sentiment={selectedItem.sentiment} score={selectedItem.sentimentScore} />
              </div>

              <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
                <span className="text-[10px] font-bold text-slate-400 block uppercase mb-1">Theme Category</span>
                <div className="flex flex-wrap gap-1">
                  {selectedItem.themes?.map((t) => <ThemeBadge key={t._id} theme={t} />)}
                </div>
              </div>

              <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
                <span className="text-[10px] font-bold text-slate-400 block uppercase mb-1">Feature Area</span>
                <span className="font-semibold text-slate-200">{selectedItem.featureArea || 'General'}</span>
              </div>
            </div>

            {selectedItem.aiRationale && (
              <div className="p-3 bg-brand-500/10 border border-brand-500/20 rounded-lg text-brand-300">
                <span className="font-bold block mb-1">AI Classification Rationale:</span>
                {selectedItem.aiRationale}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};
