'use strict';

const mongoose = require('mongoose');

const CHANNELS = ['Support Ticket', 'App Store Review', 'NPS Survey', 'Sales Call', 'Community Post'];
const SENTIMENTS = ['POS', 'NEU', 'NEG'];
const STATUSES = ['NEW', 'REVIEWED', 'ACTIONED'];
const AI_STATUSES = ['PENDING', 'ANALYZED', 'NEEDS_REVIEW'];

const feedbackSchema = new mongoose.Schema(
  {
    content: {
      type: String,
      required: [true, 'Feedback content is required'],
      trim: true,
      minlength: [10, 'Feedback must be at least 10 characters'],
      maxlength: [5000, 'Feedback must be at most 5000 characters'],
    },
    channel: {
      type: String,
      required: [true, 'Channel is required'],
      enum: {
        values: CHANNELS,
        message: 'Invalid channel: {VALUE}',
      },
      index: true,
    },
    sourceRef: {
      type: String,
      trim: true,
      default: null,
    },
    customerLabel: {
      type: String,
      trim: true,
      maxlength: [100, 'Customer label must be at most 100 characters'],
      default: 'Anonymous',
    },
    sentiment: {
      type: String,
      enum: {
        values: [...SENTIMENTS, null],
        message: 'Invalid sentiment: {VALUE}',
      },
      default: null,
      index: true,
    },
    sentimentScore: {
      type: Number,
      min: -1,
      max: 1,
      default: null,
    },
    featureArea: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: {
        values: STATUSES,
        message: 'Invalid status: {VALUE}',
      },
      default: 'NEW',
      index: true,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    themes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Theme',
      },
    ],
    // AI Classification Lifecycle
    aiStatus: {
      type: String,
      enum: {
        values: AI_STATUSES,
        message: 'Invalid aiStatus: {VALUE}',
      },
      default: 'PENDING',
      index: true,
    },
    aiRationale: {
      type: String,
      default: null,
    },
    aiProcessedAt: {
      type: Date,
      default: null,
    },
    classificationFailed: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// Text index for full-text search on content and customerLabel
feedbackSchema.index({ content: 'text', customerLabel: 'text' });

// Compound indexes for common query patterns
feedbackSchema.index({ workspaceId: 1, createdAt: -1 });
feedbackSchema.index({ workspaceId: 1, sentiment: 1, createdAt: -1 });
feedbackSchema.index({ workspaceId: 1, status: 1, createdAt: -1 });
feedbackSchema.index({ workspaceId: 1, channel: 1, createdAt: -1 });
feedbackSchema.index({ workspaceId: 1, aiStatus: 1 });

module.exports = mongoose.model('Feedback', feedbackSchema);

module.exports.CHANNELS = CHANNELS;
module.exports.SENTIMENTS = SENTIMENTS;
module.exports.STATUSES = STATUSES;
module.exports.AI_STATUSES = AI_STATUSES;
