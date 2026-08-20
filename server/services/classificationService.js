'use strict';

/**
 * Classification Service
 *
 * Classifies customer feedback using Claude API and updates the database record.
 * Handles AI status lifecycle: PENDING -> ANALYZED (or NEEDS_REVIEW if failed).
 * Automatically triggers vector embedding generation upon classification.
 */

const Feedback = require('../models/Feedback');
const Theme = require('../models/Theme');
const { saveEmbedding } = require('./embeddingService');

/**
 * Classify a feedback item by ID.
 * Updates MongoDB record with sentiment, sentimentScore, themes, featureArea, aiRationale, and aiStatus.
 */
const classifyFeedback = async (feedbackId) => {
  let feedback;
  try {
    feedback = await Feedback.findById(feedbackId);
    if (!feedback) return null;

    // Save vector embedding immediately
    await saveEmbedding(feedback._id, feedback.workspaceId, feedback.content);

    const { classifyFeedbackContent } = require('./aiService');
    const result = await classifyFeedbackContent(feedback.content);

    if (!result) {
      feedback.aiStatus = 'NEEDS_REVIEW';
      feedback.classificationFailed = true;
      await feedback.save();
      return feedback;
    }

    // Resolve theme IDs for classified theme names
    let themeIds = [];
    if (result.themes && result.themes.length > 0) {
      const themes = await Theme.find({
        workspaceId: feedback.workspaceId,
        name: { $in: result.themes },
      }).lean();
      themeIds = themes.map((t) => t._id);
    }

    feedback.sentiment = result.sentiment;
    feedback.sentimentScore = result.sentimentScore;
    feedback.featureArea = result.featureArea || 'General';
    feedback.aiRationale = result.rationale || 'Classified by AI';
    feedback.themes = themeIds;
    feedback.aiStatus = 'ANALYZED';
    feedback.aiProcessedAt = new Date();
    feedback.classificationFailed = false;

    await feedback.save();
    console.log(`[Classification] Successfully classified feedback ${feedbackId}: ${result.sentiment} (${result.featureArea})`);
    return feedback;
  } catch (error) {
    console.error(`[Classification] Error classifying feedback ${feedbackId}:`, error.message);
    try {
      if (feedback) {
        feedback.aiStatus = 'NEEDS_REVIEW';
        feedback.classificationFailed = true;
        await feedback.save();
      }
    } catch (_) {}
    return null;
  }
};

module.exports = { classifyFeedback };
