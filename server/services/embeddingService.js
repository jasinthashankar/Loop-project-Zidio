'use strict';

/**
 * Embedding Service — Modular Vector Embedding Generator & Manager
 */

const Embedding = require('../models/Embedding');
const Feedback = require('../models/Feedback');

const VECTOR_DIM = 64;

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'for', 'if', 'in', 'into', 'is', 'it',
  'no', 'not', 'of', 'on', 'or', 'such', 'that', 'the', 'their', 'then', 'there', 'these',
  'they', 'this', 'to', 'was', 'will', 'with', 'what', 'about', 'saying', 'tell', 'show',
  'customers', 'customer', 'feedback', 'user', 'users', 'how', 'why', 'can', 'does', 'do'
]);

const hashTerm = (term, dim = VECTOR_DIM) => {
  let hash = 5381;
  for (let i = 0; i < term.length; i++) {
    hash = (hash * 33) ^ term.charCodeAt(i);
  }
  return Math.abs(hash) % dim;
};

const tokenize = (text) =>
  (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));

const generateEmbedding = (text) => {
  if (!text || typeof text !== 'string') return new Array(VECTOR_DIM).fill(0);

  const tokens = tokenize(text);
  if (tokens.length === 0) return new Array(VECTOR_DIM).fill(0);

  const vec = new Array(VECTOR_DIM).fill(0);

  tokens.forEach((word) => {
    const bucket = hashTerm(word);
    vec[bucket] += 1.0;

    for (let i = 0; i <= word.length - 3; i++) {
      const ngram = word.substring(i, i + 3);
      const ngramBucket = hashTerm(ngram);
      vec[ngramBucket] += 0.3;
    }
  });

  const magnitude = Math.sqrt(vec.reduce((sum, val) => sum + val * val, 0));
  if (magnitude === 0) return vec;

  return vec.map((val) => parseFloat((val / magnitude).toFixed(6)));
};

const saveEmbedding = async (feedbackId, workspaceId, text) => {
  try {
    const vector = generateEmbedding(text);
    await Embedding.findOneAndUpdate(
      { feedbackId, workspaceId },
      { vector, model: 'dense-ngram-v1' },
      { upsert: true, new: true }
    );
    return vector;
  } catch (err) {
    console.error(`[EmbeddingService] Error saving embedding for ${feedbackId}:`, err.message);
    return null;
  }
};

const backfillEmbeddings = async (workspaceId) => {
  try {
    const allFeedback = await Feedback.find({ workspaceId }).select('_id content workspaceId').lean();
    const existingEmbeddings = await Embedding.find({ workspaceId }).select('feedbackId').lean();
    const existingMap = new Set(existingEmbeddings.map((e) => e.feedbackId.toString()));

    const missing = allFeedback.filter((f) => !existingMap.has(f._id.toString()));
    if (missing.length === 0) return { backfilled: 0 };

    const docs = missing.map((f) => ({
      feedbackId: f._id,
      workspaceId: f.workspaceId,
      vector: generateEmbedding(f.content),
      model: 'dense-ngram-v1',
    }));

    await Embedding.insertMany(docs, { ordered: false });
    return { backfilled: docs.length };
  } catch (err) {
    console.error('[EmbeddingService] Backfill failed:', err.message);
    return { backfilled: 0, error: err.message };
  }
};

module.exports = { generateEmbedding, saveEmbedding, backfillEmbeddings, tokenize };
