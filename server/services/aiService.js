'use strict';

/**
 * AI Service — Claude Abstraction Layer
 *
 * ALL Anthropic API calls go through this module.
 * No other file imports @anthropic-ai/sdk directly.
 * Handles live classification, grounded Q&A, and VoC report narrative generation.
 */

let _client = null;

const getClient = () => {
  if (_client) return _client;
  const Anthropic = require('@anthropic-ai/sdk');
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('ANTHROPIC_API_KEY is not configured in environment.');
  }
  _client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return _client;
};

const MODEL = () => process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6';

/**
 * Classify a single piece of customer feedback content into:
 *   - Sentiment (POS / NEU / NEG)
 *   - Sentiment Score (-1.0 to +1.0)
 *   - Theme Categories
 *   - Feature Area (Specific component/area)
 *   - Rationale
 */
const classifyFeedbackContent = async (content, retries = 1) => {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const client = getClient();
      const message = await client.messages.create({
        model: MODEL(),
        max_tokens: 512,
        messages: [
          {
            role: 'user',
            content: `Classify this customer feedback. Respond ONLY with valid JSON, no markdown, no explanation.

Feedback: "${content.substring(0, 2000)}"

Return exactly this JSON structure:
{
  "sentiment": "POS" | "NEU" | "NEG",
  "sentimentScore": <float between -1.0 and 1.0>,
  "themes": [<theme names from: Onboarding, Billing, Performance, Mobile Experience, Authentication, Exports, Notifications, Integrations, Pricing, Support, Dashboard>],
  "featureArea": "<specific feature or area mentioned, e.g. Team Management, Invoice Downloads, Dark Mode, SSO, Zapier>",
  "rationale": "<one concise sentence explaining the classification>"
}`,
          },
        ],
      });

      const text = message.content[0]?.text?.trim();
      if (!text) throw new Error('Empty response from Claude');

      // Strip markdown code fences
      const clean = text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
      const parsed = JSON.parse(clean);

      if (!['POS', 'NEU', 'NEG'].includes(parsed.sentiment)) throw new Error('Invalid sentiment value');
      if (typeof parsed.sentimentScore !== 'number' || parsed.sentimentScore < -1 || parsed.sentimentScore > 1) {
        throw new Error('Invalid sentimentScore');
      }
      if (!Array.isArray(parsed.themes)) throw new Error('themes must be an array');

      return {
        sentiment: parsed.sentiment,
        sentimentScore: parseFloat(parsed.sentimentScore.toFixed(3)),
        themes: parsed.themes.slice(0, 3),
        featureArea: typeof parsed.featureArea === 'string' && parsed.featureArea.trim() ? parsed.featureArea.trim() : 'General',
        rationale: typeof parsed.rationale === 'string' ? parsed.rationale.trim() : 'Classified by AI',
      };
    } catch (error) {
      console.error(`[aiService.classifyFeedbackContent] Attempt ${attempt + 1} failed:`, error.message);
      if (attempt === retries) throw error;
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  return null;
};

/**
 * Answer a question grounded strictly in retrieved feedback evidence.
 */
const answerQuestion = async (question, feedbackContext) => {
  const client = getClient();

  if (!feedbackContext || feedbackContext.length === 0) {
    return {
      answer: "I couldn't find enough customer feedback to answer that question.",
      confidence: 'LOW',
    };
  }

  const contextText = feedbackContext
    .map(
      (f, i) =>
        `[${i + 1}] ID: ${f._id} | Sentiment: ${f.sentiment || 'NEU'} | Channel: ${f.channel} | Customer: ${f.customerLabel || 'Anonymous'}\nContent: "${f.content}"`
    )
    .join('\n\n');

  const message = await client.messages.create({
    model: MODEL(),
    max_tokens: 1024,
    messages: [
      {
        role: 'user',
        content: `You are an AI customer intelligence analyst for LOOP. Answer the user's question based ONLY on the provided customer feedback evidence below.

STRICT GROUNDING RULES:
1. Base your answer ONLY on the provided customer feedback evidence items.
2. Do NOT invent customer feedback, statistics, customer names, themes, or unsupported facts.
3. If the evidence is insufficient to answer the question, state: "I couldn't find enough customer feedback to answer that question."
4. Reference specific feedback quotes or customer channels where appropriate.

Question: ${question}

Retrieved Feedback Evidence (${feedbackContext.length} items):
${contextText}

Provide a concise, executive-ready response grounded strictly in the evidence above.`,
      },
    ],
  });

  return {
    answer: message.content[0]?.text || "I couldn't find enough customer feedback to answer that question.",
  };
};

/**
 * Generate a Voice-of-Customer report narrative based on pre-computed facts.
 */
const generateVoCReport = async (stats, periodLabel) => {
  const client = getClient();

  const message = await client.messages.create({
    model: MODEL(),
    max_tokens: 2048,
    messages: [
      {
        role: 'user',
        content: `Generate a professional Voice-of-Customer report in Markdown format based on these pre-computed statistics. Do NOT invent numbers — use only the data provided.

Period: ${periodLabel}
Total Feedback: ${stats.total}
Positive: ${stats.pos} (${stats.posPct}%)
Neutral: ${stats.neu} (${stats.neuPct}%)
Negative: ${stats.neg} (${stats.negPct}%)
Top Themes: ${JSON.stringify(stats.topThemes)}
Representative Feedback Samples: ${JSON.stringify(stats.samples)}

Structure the report with these exact section headers:
# Executive Summary
# Top Customer Themes
# Sentiment Overview
# What Customers Like
# What Customers Dislike
# Notable Feedback
# Recommended Actions

Be specific, actionable, and professional. Base every statement on the data provided.`,
      },
    ],
  });

  return message.content[0]?.text || 'Unable to generate report.';
};

module.exports = { classifyFeedbackContent, answerQuestion, generateVoCReport };
