'use strict';

/**
 * Hybrid RAG Retrieval Service
 */

const Feedback = require('../models/Feedback');
const Embedding = require('../models/Embedding');
const { generateEmbedding, backfillEmbeddings, tokenize } = require('./embeddingService');

const cosineSimilarity = (vecA, vecB) => {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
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
 * Retrieve top relevant feedback items using hybrid RAG retrieval.
 */
const retrieveRelevantFeedback = async (question, workspaceId, topK = 5) => {
  await backfillEmbeddings(workspaceId);

  const [feedbackItems, embeddingDocs] = await Promise.all([
    Feedback.find({ workspaceId })
      .select('content channel sentiment sentimentScore customerLabel createdAt featureArea themes aiStatus')
      .populate('themes', 'name color')
      .lean(),
    Embedding.find({ workspaceId }).select('feedbackId vector').lean(),
  ]);

  if (feedbackItems.length === 0) return { items: [], maxScore: 0, confidence: 'LOW' };

  const vectorMap = new Map();
  embeddingDocs.forEach((doc) => {
    vectorMap.set(doc.feedbackId.toString(), doc.vector);
  });

  const queryVector = generateEmbedding(question);
  const queryTokens = tokenize(question);

  if (queryTokens.length === 0) {
    return { items: [], maxScore: 0, confidence: 'LOW' };
  }

  const scored = feedbackItems.map((feedback) => {
    const feedbackIdStr = feedback._id.toString();
    const docVector = vectorMap.get(feedbackIdStr) || generateEmbedding(feedback.content);

    const semanticScore = cosineSimilarity(queryVector, docVector);
    const lexicalScore = computeLexicalScore(queryTokens, feedback.content);

    const hybridScore = parseFloat((0.6 * semanticScore + 0.4 * lexicalScore).toFixed(4));

    return {
      feedback,
      semanticScore,
      lexicalScore,
      hybridScore,
    };
  });

  scored.sort((a, b) => b.hybridScore - a.hybridScore);

  const maxScore = scored[0]?.hybridScore || 0;

  // Insufficient evidence cutoff threshold
  if (maxScore < 0.12) {
    return { items: [], maxScore, confidence: 'LOW' };
  }

  const topCandidates = scored
    .filter((s) => s.hybridScore >= 0.12)
    .slice(0, topK)
    .map((s) => s.feedback);

  let confidence = 'LOW';
  if (maxScore >= 0.35 && topCandidates.length >= 2) {
    confidence = 'HIGH';
  } else if (maxScore >= 0.20 && topCandidates.length >= 1) {
    confidence = 'MEDIUM';
  }

  return {
    items: topCandidates,
    maxScore,
    confidence,
  };
};

module.exports = { retrieveRelevantFeedback };
