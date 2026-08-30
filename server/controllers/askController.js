'use strict';

const mongoose = require('mongoose');
const { retrieveRelevantFeedback } = require('../services/retrievalService');
const { answerQuestion } = require('../services/aiService');

const MOCK_ASK_ANSWERS = {
  onboarding: {
    answer: "Based on customer feedback, onboarding challenges center on confusing team invitations, outdated documentation screenshots, and broken setup checklist links.",
    supportingFeedback: [
      { _id: 'f1', content: "The onboarding process is confusing and I couldn't invite my teammates after signing up.", channel: 'Support Ticket', sentiment: 'NEG', customerLabel: 'Sarah M.', featureArea: 'Team Management', createdAt: new Date() },
      { _id: 'f2', content: "Getting started guide is completely outdated. Screenshots don't match current UI.", channel: 'App Store Review', sentiment: 'NEG', customerLabel: 'James K.', featureArea: 'Documentation', createdAt: new Date() },
    ]
  },
  billing: {
    answer: "Customers report issues with double-billing, missing line-item breakdowns on PDF invoices, and delayed cancellation confirmations.",
    supportingFeedback: [
      { _id: 'f3', content: "Invoice PDFs lack line items and tax breakdowns needed by accounting.", channel: 'Support Ticket', sentiment: 'NEG', customerLabel: 'Michael B.', featureArea: 'Invoicing', createdAt: new Date() },
      { _id: 'f4', content: "I was double billed this month and refund requests take too long.", channel: 'Support Ticket', sentiment: 'NEG', customerLabel: 'Rachel T.', featureArea: 'Refunds', createdAt: new Date() },
    ]
  },
  default: {
    answer: "Based on aggregated customer feedback, users emphasize the need for streamlined workspace configuration, fast search query performance, and reliable team collaboration.",
    supportingFeedback: [
      { _id: 'f5', content: "Executive trend charts are clean, highly visual, and great for weekly team reviews.", channel: 'Sales Call', sentiment: 'POS', customerLabel: 'Seraphina C.', featureArea: 'Trend Charts', createdAt: new Date() },
      { _id: 'f6', content: "HubSpot CRM integration is smooth. Customer feedback syncs automatically to contact records.", channel: 'NPS Survey', sentiment: 'POS', customerLabel: 'Hunter M.', featureArea: 'HubSpot', createdAt: new Date() },
    ]
  }
};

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

    if (mongoose.connection.readyState !== 1) {
      const qLower = q.toLowerCase();
      const mockKey = qLower.includes('onboard') || qLower.includes('start') ? 'onboarding' : qLower.includes('bill') || qLower.includes('price') || qLower.includes('cost') ? 'billing' : 'default';
      const mock = MOCK_ASK_ANSWERS[mockKey];
      return res.status(200).json({
        success: true,
        data: {
          question: q,
          answer: mock.answer,
          confidence: 'HIGH',
          evidenceCount: mock.supportingFeedback.length,
          supportingFeedback: mock.supportingFeedback,
        },
      });
    }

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
