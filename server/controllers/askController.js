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

    const q = question.trim();
    console.log(`[ASK] query: "${q}" | workspaceId: ${req.workspaceId}`);

    // 1. Hybrid RAG Retrieval (Workspace-Scoped)
    const { items: evidenceItems, maxScore, confidence } = await retrieveRelevantFeedback(
      q,
      req.workspaceId,
      5
    );

    console.log(`[ASK] retrievedEvidenceCount: ${evidenceItems.length} | topHybridScore: ${maxScore?.toFixed(4) ?? 'N/A'} | confidence: ${confidence}`);

    // 2. Refusal Guardrail: Insufficient evidence
    if (evidenceItems.length === 0) {
      console.log(`[ASK] refusalTriggered: true (maxScore ${maxScore?.toFixed(4)} < 0.18 threshold)`);
      return res.status(200).json({
        success: true,
        data: {
          question: q,
          answer: "I couldn't find enough customer feedback to answer that question.",
          confidence: 'LOW',
          evidenceCount: 0,
          supportingFeedback: [],
          refusal: true,
        },
      });
    }

    // 3. Grounded Generation via Claude API
    console.log(`[ASK] claudeRequestStarted: true | evidenceCount: ${evidenceItems.length}`);

    let answerResult;
    try {
      answerResult = await answerQuestion(q, evidenceItems);
      console.log(`[ASK] claudeRequestSucceeded: true`);
    } catch (aiError) {
      // Classify the Claude error to give a meaningful message
      const statusCode = aiError.status || aiError.statusCode || 0;
      const isBillingError = statusCode === 400 ||
        (aiError.message && (
          aiError.message.includes('credit balance') ||
          aiError.message.includes('billing') ||
          aiError.message.includes('quota')
        ));
      const isAuthError = statusCode === 401;
      const isRateLimitError = statusCode === 429;

      let userMessage;
      if (isBillingError) {
        userMessage = 'AI synthesis is unavailable: the Anthropic account has insufficient credits. Retrieved feedback evidence is shown below.';
      } else if (isAuthError) {
        userMessage = 'AI synthesis is unavailable: invalid Anthropic API key. Retrieved feedback evidence is shown below.';
      } else if (isRateLimitError) {
        userMessage = 'AI synthesis is unavailable: rate limit reached. Please try again in a moment. Retrieved feedback evidence is shown below.';
      } else {
        userMessage = 'AI synthesis is temporarily unavailable. Retrieved feedback evidence is shown below.';
      }

      console.error(`[ASK] claudeRequestFailed: true | httpStatus: ${statusCode} | isBillingError: ${isBillingError} | error: ${aiError.message}`);

      // Return 200 with evidence but no synthesized answer — do NOT hide the retrieved data
      return res.status(200).json({
        success: true,
        data: {
          question: q,
          answer: userMessage,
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
          aiSynthesisFailed: true,
          aiSynthesisError: isBillingError ? 'INSUFFICIENT_CREDITS' : isAuthError ? 'INVALID_API_KEY' : 'UNAVAILABLE',
        },
      });
    }

    res.status(200).json({
      success: true,
      data: {
        question: q,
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
