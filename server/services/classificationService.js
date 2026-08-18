'use strict';

/**
 * Classification Service
 * Classifies feedback using AI and updates the database record.
 * Falls back gracefully when AI is unavailable.
 */

const Feedback = require('../models/Feedback');
const Theme = require('../models/Theme');

/**
 * Attempts to classify a feedback item by ID.
 * Called asynchronously after feedback creation — does NOT block the API response.
 */
const classifyFeedback = async (feedbackId) => {
  let feedback;
  try {
    feedback = await Feedback.findById(feedbackId).lean();
    if (!feedback) return;

    // Skip if already classified
    if (feedback.sentiment !== null) return;

    // Lazily import aiService to avoid circular deps during early phases
    let classify;
    try {
      const aiService = require('./aiService');
      classify = aiService.classifyFeedbackContent;
    } catch (e) {
      console.warn('[Classification] aiService not available yet, skipping.');
      return;
    }

    const result = await classify(feedback.content);

    if (!result) {
      await Feedback.findByIdAndUpdate(feedbackId, { classificationFailed: true });
      return;
    }

    // Resolve theme IDs for named themes
    let themeIds = [];
    if (result.themes && result.themes.length > 0) {
      const themes = await Theme.find({
        workspaceId: feedback.workspaceId,
        name: { $in: result.themes },
      }).lean();
      themeIds = themes.map((t) => t._id);
    }

    await Feedback.findByIdAndUpdate(feedbackId, {
      sentiment: result.sentiment,
      sentimentScore: result.sentimentScore,
      featureArea: result.featureArea || null,
      aiRationale: result.rationale || null,
      themes: themeIds,
      classificationFailed: false,
    });

    console.log(`[Classification] Classified feedback ${feedbackId}: ${result.sentiment}`);
  } catch (error) {
    console.error(`[Classification] Error classifying ${feedbackId}:`, error.message);
    try {
      if (feedback) {
        await Feedback.findByIdAndUpdate(feedbackId, { classificationFailed: true });
      }
    } catch (_) {}
  }
};

module.exports = { classifyFeedback };
