'use strict';

const { retrieveRelevantFeedback } = require('../services/retrievalService');
const { answerQuestion } = require('../services/aiService');

/**
 * POST /api/ask
 * Grounded RAG Question Answering
 */
const ask = async (req, res, next) => {
  try {
    const { question } = req.body;

    if (!question || typeof question !== 'string' || question.trim().length < 3) {
      return res.status(422).json({
        success: false,
        message: 'A question is required (min 3 characters).',
      });
    }

    if (question.trim().length > 500) {
      return res.status(422).json({
        success: false,
        message: 'Question is too long (max 500 characters).',
      });
    }

    // 1. Hybrid RAG Retrieval (Workspace-Scoped)
    const { items: evidenceItems, confidence } = await retrieveRelevantFeedback(
      question.trim(),
      req.workspaceId,
      5
    );

    // 2. Refusal Guardrail: Insufficient evidence
    if (evidenceItems.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          question: question.trim(),
          answer: "I couldn't find enough customer feedback to answer that question.",
          confidence: 'LOW',
          evidenceCount: 0,
          supportingFeedback: [],
        },
      });
    }

    // 3. Grounded Generation via Claude API
    let answerResult;
    try {
      answerResult = await answerQuestion(question.trim(), evidenceItems);
    } catch (aiError) {
      console.error('[AskLoop] Claude API call failed:', aiError.message);
      return res.status(503).json({
        success: false,
        message: 'AI intelligence service is temporarily unavailable. Please try again in a moment.',
      });
    }

    res.status(200).json({
      success: true,
      data: {
        question: question.trim(),
        answer: answerResult.answer,
        confidence,
        evidenceCount: evidenceItems.length,
        supportingFeedback: evidenceItems.map((f) => ({
          _id: f._id,
          content: f.content.substring(0, 300),
          channel: f.channel,
          sentiment: f.sentiment || 'NEU',
          customerLabel: f.customerLabel || 'Anonymous',
          featureArea: f.featureArea || 'General',
          createdAt: f.createdAt,
          themes: f.themes,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { ask };
