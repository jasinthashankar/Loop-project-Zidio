'use strict';

/**
 * AI Service — Claude abstraction layer
 *
 * ALL Anthropic API calls go through this module.
 * No other file imports @anthropic-ai/sdk directly.
 * The provider can be swapped here without touching controllers.
 */

let _client = null;

const getClient = () => {
  if (_client) return _client;
  const Anthropic = require('@anthropic-ai/sdk');
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('ANTHROPIC_API_KEY is not configured.');
  }
  _client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return _client;
};

const MODEL = () => process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6';

/**
 * Classify a single piece of feedback content.
 * Returns structured classification or null on failure.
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
  "featureArea": "<specific feature or area mentioned>",
  "rationale": "<one sentence explaining the classification>"
}`,
          },
        ],
      });

      const text = message.content[0]?.text?.trim();
      if (!text) throw new Error('Empty response from Claude');

      // Strip any markdown code fences
      const clean = text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
      const parsed = JSON.parse(clean);

      // Validate
      if (!['POS', 'NEU', 'NEG'].includes(parsed.sentiment)) throw new Error('Invalid sentiment value');
      if (typeof parsed.sentimentScore !== 'number' || parsed.sentimentScore < -1 || parsed.sentimentScore > 1) {
        throw new Error('Invalid sentimentScore');
      }
      if (!Array.isArray(parsed.themes)) throw new Error('themes must be an array');

      return {
        sentiment: parsed.sentiment,
        sentimentScore: parseFloat(parsed.sentimentScore.toFixed(3)),
        themes: parsed.themes.slice(0, 3),
        featureArea: typeof parsed.featureArea === 'string' ? parsed.featureArea : null,
        rationale: typeof parsed.rationale === 'string' ? parsed.rationale : null,
      };
    } catch (error) {
      console.error(`[aiService.classifyFeedbackContent] Attempt ${attempt + 1} failed:`, error.message);
      if (attempt === retries) return null;
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  return null;
};

/**
 * Answer a question grounded in provided feedback context.
 */
const answerQuestion = async (question, feedbackContext) => {
  const client = getClient();

  if (!feedbackContext || feedbackContext.length === 0) {
    return {
      answer: "I couldn't find enough feedback to answer that question.",
      confidence: 'low',
    };
  }

  const contextText = feedbackContext
    .map((f, i) => `[${i + 1}] (${f.sentiment || 'unclassified'}, ${f.channel}) ${f.content}`)
    .join('\n\n');

  const message = await client.messages.create({
    model: MODEL(),
    max_tokens: 1024,
    messages: [
      {
        role: 'user',
        content: `You are an AI analyst for a customer feedback platform. Answer the question below based ONLY on the provided feedback. Do not invent information. If evidence is insufficient, say so clearly.

Question: ${question}

Feedback Evidence (${feedbackContext.length} items):
${contextText}

Provide a clear, concise answer grounded in the evidence. Reference specific feedback items where relevant.`,
      },
    ],
  });

  return {
    answer: message.content[0]?.text || 'Unable to generate an answer.',
    confidence: feedbackContext.length >= 5 ? 'high' : feedbackContext.length >= 2 ? 'medium' : 'low',
  };
};

/**
 * Generate a Voice-of-Customer report narrative.
 * Stats are pre-computed by the caller — Claude only generates narrative.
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

Structure the report with these sections:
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
