'use strict';

/**
 * Hybrid RAG Retrieval Service
 *
 * RAG Architecture Pipeline:
 *   1. Question Embedding -> Pretrained 384-dim Sentence Transformer embedding
 *   2. Workspace & Quality Filtering -> Filter feedback by workspaceId and aiStatus
 *   3. Semantic Vector Similarity -> Cosine similarity between query and feedback sentence vectors
 *   4. Lexical Term Relevance -> TF-IDF keyword match score
 *   5. Configurable Score Fusion & Reranking -> Blended hybrid score (0.70 * Semantic + 0.30 * Lexical)
 *   6. RAG Refusal Guardrail -> Returns explicit refusal when max hybrid score < threshold
 *   7. Backend-Calculated Retrieval Confidence -> HIGH (>= 0.45), MEDIUM (>= 0.25), LOW (< 0.25)
 */

const Feedback = require('../models/Feedback');
const Embedding = require('../models/Embedding');
const { generateEmbedding, backfillEmbeddings } = require('./embeddingService');

const SEMANTIC_WEIGHT = parseFloat(process.env.SEMANTIC_WEIGHT || '0.70');
const LEXICAL_WEIGHT = parseFloat(process.env.LEXICAL_WEIGHT || '0.30');

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'for', 'if', 'in', 'into', 'is', 'it',
  'no', 'not', 'of', 'on', 'or', 'such', 'that', 'the', 'their', 'then', 'there', 'these',
  'they', 'this', 'to', 'was', 'will', 'with', 'what', 'about', 'saying', 'tell', 'show',
  'customers', 'customer', 'feedback', 'user', 'users', 'how', 'why', 'can', 'does', 'do'
]);

const tokenize = (text) =>
  (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));

const cosineSimilarity = (vecA, vecB) => {
  if (!vecA || !vecB || vecA.length === 0 || vecB.length === 0 || vecA.length !== vecB.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
};

const computeLexicalScore = (queryTokens, docText) => {
  const docTokens = tokenize(docText);
  if (docTokens.length === 0 || queryTokens.length === 0) return 0;

  let matches = 0;
  queryTokens.forEach((qToken) => {
    if (docTokens.includes(qToken)) matches += 1;
  });

  return matches / queryTokens.length;
};

/**
 * Retrieve top relevant feedback items using Hybrid RAG.
 * Workspace isolation strictly enforced via authenticated workspaceId.
 */
const retrieveRelevantFeedback = async (question, workspaceId, topK = 5) => {
  // Ensure all feedback items in workspace have embeddings
  await backfillEmbeddings(workspaceId);

  // 1. Fetch workspace feedback and stored embeddings
  const [feedbackItems, embeddingDocs] = await Promise.all([
    Feedback.find({
      workspaceId,
      aiStatus: { $in: ['ANALYZED', 'PENDING'] }, // Prioritize ANALYZED/valid feedback
    })
      .select('content channel sentiment sentimentScore customerLabel createdAt featureArea themes aiStatus')
      .populate('themes', 'name color')
      .lean(),
    Embedding.find({ workspaceId }).select('feedbackId vector').lean(),
  ]);

  if (feedbackItems.length === 0) return { items: [], maxScore: 0, confidence: 'LOW' };

  // Map embeddings by feedbackId string
  const vectorMap = new Map();
  embeddingDocs.forEach((doc) => {
    vectorMap.set(doc.feedbackId.toString(), doc.vector);
  });

  // 2. Generate Semantic Query Embedding & Tokenize Query
  const queryVector = await generateEmbedding(question);
  const queryTokens = tokenize(question);

  if (queryTokens.length === 0 && queryVector.every((v) => v === 0)) {
    return { items: [], maxScore: 0, confidence: 'LOW' };
  }

  // 3. Score Candidates (Semantic Vector + Lexical Match)
  const scored = await Promise.all(
    feedbackItems.map(async (feedback) => {
      const feedbackIdStr = feedback._id.toString();
      const docVector = vectorMap.get(feedbackIdStr) || (await generateEmbedding(feedback.content));

      const semanticScore = cosineSimilarity(queryVector, docVector);
      const lexicalScore = computeLexicalScore(queryTokens, feedback.content);

      // Configurable Blended Score (70% Semantic, 30% Lexical)
      const hybridScore = parseFloat(
        (SEMANTIC_WEIGHT * semanticScore + LEXICAL_WEIGHT * lexicalScore).toFixed(4)
      );

      return {
        feedback,
        semanticScore,
        lexicalScore,
        hybridScore,
      };
    })
  );

  // Sort descending by hybrid score
  scored.sort((a, b) => b.hybridScore - a.hybridScore);

  const maxScore = scored[0]?.hybridScore || 0;

  // 4. RAG Refusal Cutoff Guardrail (Insufficient evidence threshold)
  if (maxScore < 0.18) {
    return { items: [], maxScore, confidence: 'LOW' };
  }

  const topCandidates = scored
    .filter((s) => s.hybridScore >= 0.18)
    .slice(0, topK)
    .map((s) => ({
      ...s.feedback,
      _debugScores: {
        semanticScore: s.semanticScore,
        lexicalScore: s.lexicalScore,
        hybridScore: s.hybridScore,
      },
    }));

  // 5. Backend-Calculated Retrieval Confidence
  let confidence = 'LOW';
  if (maxScore >= 0.45 && topCandidates.length >= 2) {
    confidence = 'HIGH';
  } else if (maxScore >= 0.25 && topCandidates.length >= 1) {
    confidence = 'MEDIUM';
  }

  return {
    items: topCandidates,
    maxScore,
    confidence,
  };
};

module.exports = { retrieveRelevantFeedback };
