import React, { useState } from 'react';
import { askService } from '../services';
import { SentimentBadge } from '../components/ui/Badges';
import { Sparkles, Send, HelpCircle, FileText, CheckCircle2, AlertCircle, Layers } from 'lucide-react';

export const AskLoop = () => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState(null);
  const [error, setError] = useState('');

  const suggestedQuestions = [
    'What are customers saying about onboarding?',
    'What are the biggest complaints this month?',
    'Why are customers unhappy with performance?',
    'What features are customers requesting most?',
    'What improved in the mobile app recently?',
    'What are customers saying about quantum computing?', // Unsupported question test prompt
  ];

  const handleAsk = async (qText) => {
    const targetQ = qText || question;
    if (!targetQ.trim()) return;

    setQuestion(targetQ);
    setLoading(true);
    setError('');
    setResponse(null);

    try {
      const res = await askService.ask(targetQ);
      if (res.data.success) {
        setResponse(res.data.data);
      }
    } catch (err) {
      console.error('Ask LOOP failed:', err);
      setError(err.response?.data?.message || 'Failed to query LOOP intelligence.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="text-center space-y-2 py-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand-500/10 border border-brand-500/20 rounded-full text-brand-400 text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5" /> Grounded Hybrid RAG Intelligence
        </div>
        <h1 className="text-2xl font-extrabold text-white tracking-tight">Ask LOOP</h1>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Ask questions about what your customers are saying. Every answer is strictly grounded in retrieved feedback evidence.
        </p>
      </div>

      {/* Query Input Box */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl relative">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="flex items-center gap-3"
        >
          <label htmlFor="ask-loop-query" className="sr-only">Ask a question about customer feedback</label>
          <input
            id="ask-loop-query"
            name="question"
            type="text"
            required
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask anything about customer feedback..."
            className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-brand-500"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="px-5 py-3 bg-brand-500 hover:bg-brand-600 text-white rounded-xl font-semibold text-sm shadow-md shadow-brand-500/20 flex items-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
          >
            {loading ? 'Analyzing...' : 'Ask'}
            {!loading && <Send className="w-4 h-4" />}
          </button>
        </form>

        {/* Suggested Prompts */}
        <div className="mt-4 pt-3 border-t border-slate-800/80">
          <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1 mb-2">
            <HelpCircle className="w-3 h-3" /> Suggested Prompts:
          </span>
          <div className="flex flex-wrap gap-2">
            {suggestedQuestions.map((q, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleAsk(q)}
                className="px-2.5 py-1 bg-slate-950 hover:bg-slate-800 text-slate-300 rounded-lg text-xs font-medium border border-slate-800 transition text-left"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="p-8 bg-slate-900/60 border border-slate-800 rounded-2xl text-center space-y-3 animate-pulse">
          <Sparkles className="w-6 h-6 text-brand-400 animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-300">Searching hybrid vector index & synthesizing evidence with Claude...</p>
        </div>
      )}

      {/* Network / Hard Error State */}
      {error && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-400 flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Grounded Answer Output */}
      {response && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-lg space-y-5 animate-in fade-in duration-200">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
              <CheckCircle2 className="w-4 h-4 text-brand-400" />
              <span>{response.refusal ? 'Refusal — Insufficient Evidence' : response.aiSynthesisFailed ? 'Evidence Retrieved — AI Synthesis Unavailable' : 'Grounded Intelligence Response'}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-slate-400 font-medium">Evidence Count: <strong>{response.evidenceCount}</strong></span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-400">Confidence:</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                    response.confidence === 'HIGH'
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      : response.confidence === 'MEDIUM'
                      ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}
                >
                  {response.confidence}
                </span>
              </div>
            </div>
          </div>

          {/* AI Synthesis Failure Warning Banner */}
          {response.aiSynthesisFailed && (
            <div className="flex items-start gap-2 p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-300 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <span className="font-bold block mb-0.5">AI Synthesis Unavailable</span>
                <span className="text-amber-300/80">
                  {response.aiSynthesisError === 'INSUFFICIENT_CREDITS'
                    ? 'The Anthropic API account has insufficient credits. The RAG retrieval engine still found relevant feedback — evidence is displayed below.'
                    : response.aiSynthesisError === 'INVALID_API_KEY'
                    ? 'The Anthropic API key is invalid. RAG retrieval succeeded and evidence is displayed below.'
                    : 'Claude is temporarily unavailable. RAG retrieval succeeded and evidence is displayed below.'}
                </span>
              </div>
            </div>
          )}

          <div className="text-slate-100 text-sm leading-relaxed whitespace-pre-wrap font-sans bg-slate-950 p-4 rounded-xl border border-slate-800/80">
            {response.answer}
          </div>

          {/* Supporting Evidence List */}
          {response.supportingFeedback?.length > 0 && (
            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-brand-400" />
                Retrieved Feedback Evidence ({response.supportingFeedback.length} items):
              </h4>
              <div className="space-y-2">
                {response.supportingFeedback.map((f, idx) => (
                  <div key={f._id} className="p-3 bg-slate-950 border border-slate-800/80 rounded-xl space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-semibold text-slate-300">
                        [{idx + 1}] {f.customerLabel} ({f.channel})
                      </span>
                      <div className="flex items-center gap-2">
                        {f.featureArea && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded">
                            <Layers className="w-3 h-3 text-brand-400" /> {f.featureArea}
                          </span>
                        )}
                        <SentimentBadge sentiment={f.sentiment} />
                      </div>
                    </div>
                    <p className="text-slate-300 italic">"{f.content}"</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
