'use strict';

const { retrieveRelevantFeedback } = require('../services/retrievalService');
const { answerQuestion } = require('../services/aiService');

/**
 * POST /api/ask
 * Retrieval-grounded question answering over workspace feedback.
 * Handles AI provider errors gracefully with evidence retrieval fallback.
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

    // 1. Retrieve relevant feedback
    const relevantFeedback = await retrieveRelevantFeedback(
      question.trim(),
      req.workspaceId,
      10
    );

    // 2. Generate grounded answer via AI (with fallback if AI key lacks credits)
    let answer;
    let confidence = relevantFeedback.length >= 5 ? 'high' : relevantFeedback.length >= 2 ? 'medium' : 'low';

    try {
      const result = await answerQuestion(question.trim(), relevantFeedback);
      answer = result.answer;
      if (result.confidence) confidence = result.confidence;
    } catch (aiError) {
      console.warn('[AskLoop] AI synthesis fallback:', aiError.message);
      answer = `Retrieved ${relevantFeedback.length} relevant customer feedback records matching your query. (Note: Live AI synthesis is operating in offline mode).`;
    }

    res.status(200).json({
      success: true,
      data: {
        question: question.trim(),
        answer,
        confidence,
        evidenceCount: relevantFeedback.length,
        supportingFeedback: relevantFeedback.slice(0, 5).map((f) => ({
          _id: f._id,
          content: f.content.substring(0, 300),
          channel: f.channel,
          sentiment: f.sentiment,
          customerLabel: f.customerLabel,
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
