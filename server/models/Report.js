'use strict';

const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    periodStart: {
      type: Date,
      required: true,
    },
    periodEnd: {
      type: Date,
      required: true,
    },
    // The full AI-generated narrative content (markdown)
    content: {
      type: String,
      required: true,
    },
    // Pre-computed stats that were fed into Claude — stored for auditability
    stats: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    // Reports are write-once — no updatedAt needed in practice
  }
);

reportSchema.index({ workspaceId: 1, createdAt: -1 });

module.exports = mongoose.model('Report', reportSchema);
