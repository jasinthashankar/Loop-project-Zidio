'use strict';

const mongoose = require('mongoose');

/**
 * Stores vector embeddings for feedback items.
 * Used by the Ask LOOP retrieval pipeline.
 *
 * The vector field stores a dense float array.
 * We use in-memory cosine similarity for retrieval (no external vector DB required).
 * Scoped strictly by workspaceId — cross-workspace retrieval is prevented at the query level.
 */
const embeddingSchema = new mongoose.Schema(
  {
    feedbackId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Feedback',
      required: true,
      index: true,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    // The embedding vector as an array of floats
    vector: {
      type: [Number],
      required: true,
    },
    // Which model/provider generated this embedding
    model: {
      type: String,
      default: 'tfidf-local', // Default to local TF-IDF; can be swapped to openai/cohere
    },
  },
  { timestamps: true }
);

embeddingSchema.index({ workspaceId: 1, feedbackId: 1 }, { unique: true });

module.exports = mongoose.model('Embedding', embeddingSchema);
