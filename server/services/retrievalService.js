'use strict';

/**
 * Retrieval Service — Embedding-independent vector search
 *
 * Architecture:
 *   - Embedding provider: Local TF-IDF (default) OR any provider that implements embedText()
 *   - Storage: MongoDB Embedding collection
 *   - Retrieval: Cosine similarity in-process
 *   - Scoped: Always filtered by workspaceId
 */

const Feedback = require('../models/Feedback');

const tokenize = (text) =>
  (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);

const computeTfIdf = (doc, allDocs) => {
  const tokens = tokenize(doc);
  if (tokens.length === 0) return {};

  const tf = {};
  tokens.forEach((t) => { tf[t] = (tf[t] || 0) + 1; });
  Object.keys(tf).forEach((t) => { tf[t] /= tokens.length; });

  const idf = {};
  const N = allDocs.length;
  Object.keys(tf).forEach((term) => {
    const df = allDocs.filter((d) => d.toLowerCase().includes(term)).length;
    idf[term] = Math.log((N + 1) / (df + 1)) + 1;
  });

  const vector = {};
  Object.keys(tf).forEach((t) => { vector[t] = tf[t] * (idf[t] || 1); });
  return vector;
};

const cosineSimilarity = (vecA, vecB) => {
  const keysA = Object.keys(vecA);
  if (keysA.length === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  keysA.forEach((k) => {
    dot += (vecA[k] || 0) * (vecB[k] || 0);
    normA += vecA[k] ** 2;
  });
  Object.keys(vecB).forEach((k) => { normB += vecB[k] ** 2; });

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
};

const embedText = (text, corpus = []) => {
  return computeTfIdf(text, [...corpus, text]);
};

/**
 * Retrieve the most relevant feedback items for a query.
 * Always workspace-scoped.
 */
const retrieveRelevantFeedback = async (question, workspaceId, topK = 8) => {
  const allFeedback = await Feedback.find({ workspaceId })
    .select('content channel sentiment createdAt themes customerLabel')
    .populate('themes', 'name')
    .lean();

  if (allFeedback.length === 0) return [];

  const corpus = allFeedback.map((f) => f.content);
  const questionVec = embedText(question, corpus);

  const scored = allFeedback.map((f) => {
    const docVec = embedText(f.content, corpus);
    const score = cosineSimilarity(questionVec, docVec);
    return { feedback: f, score };
  });

  scored.sort((a, b) => b.score - a.score);

  // Return top K non-zero matching items, or fallback to top items if scores are small
  const matched = scored.filter((s) => s.score > 0);
  const topResults = (matched.length > 0 ? matched : scored)
    .slice(0, topK)
    .map((s) => s.feedback);

  return topResults;
};

module.exports = { retrieveRelevantFeedback };
