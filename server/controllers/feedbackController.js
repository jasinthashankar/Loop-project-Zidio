'use strict';

const { z } = require('zod');
const mongoose = require('mongoose');
const { parse } = require('csv-parse/sync');
const Feedback = require('../models/Feedback');
const Theme = require('../models/Theme');
const Embedding = require('../models/Embedding');
const { classifyFeedback } = require('../services/classificationService');
const { saveEmbedding } = require('../services/embeddingService');
const { CHANNELS, STATUSES } = require('../models/Feedback');

// ─── Validators ──────────────────────────────────────────────────────────────

const createSchema = z.object({
  content: z.string().min(10).max(5000),
  channel: z.enum(CHANNELS),
  customerLabel: z.string().max(100).optional().default('Anonymous'),
  sourceRef: z.string().max(200).optional().nullable(),
  createdAt: z.string().datetime().optional(),
});

const updateSchema = z.object({
  content: z.string().min(10).max(5000).optional(),
  channel: z.enum(CHANNELS).optional(),
  customerLabel: z.string().max(100).optional(),
  status: z.enum(STATUSES).optional(),
  themes: z.array(z.string()).optional(),
  featureArea: z.string().max(100).optional().nullable(),
  sentiment: z.enum(['POS', 'NEU', 'NEG']).optional().nullable(),
  sentimentScore: z.number().min(-1).max(1).optional().nullable(),
});

// ─── Helper ──────────────────────────────────────────────────────────────────

const buildFilter = (workspaceId, query) => {
  const filter = { workspaceId };

  if (query.search) {
    filter.$text = { $search: query.search };
  }
  if (query.channel) {
    filter.channel = query.channel;
  }
  if (query.sentiment) {
    filter.sentiment = query.sentiment;
  }
  if (query.status) {
    filter.status = query.status;
  }
  if (query.aiStatus) {
    filter.aiStatus = query.aiStatus;
  }
  if (query.theme) {
    filter.themes = new mongoose.Types.ObjectId(query.theme);
  }
  if (query.startDate || query.endDate) {
    filter.createdAt = {};
    if (query.startDate) filter.createdAt.$gte = new Date(query.startDate);
    if (query.endDate) filter.createdAt.$lte = new Date(query.endDate);
  }

  return filter;
};

// ─── Controllers ─────────────────────────────────────────────────────────────

/**
 * GET /api/feedback
 * Paginated, filtered, searchable list — workspace scoped
 */
const getFeedback = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(200).json({
        success: true,
        data: {
          items: [],
          pagination: {
            page: 1,
            limit: 15,
            total: 0,
            totalPages: 0,
            hasNext: false,
            hasPrev: false,
          },
        },
      });
    }

    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 15));
    const skip = (page - 1) * limit;

    const filter = buildFilter(req.workspaceId, req.query);

    const sortField = req.query.sort === 'sentiment' ? 'sentimentScore' : 'createdAt';
    const sortOrder = req.query.order === 'asc' ? 1 : -1;

    const [items, total] = await Promise.all([
      Feedback.find(filter)
        .sort({ [sortField]: sortOrder })
        .skip(skip)
        .limit(limit)
        .populate('themes', 'name color')
        .lean(),
      Feedback.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        items,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNext: page * limit < total,
          hasPrev: page > 1,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/feedback/:id
 */
const getFeedbackById = async (req, res, next) => {
  try {
    const item = await Feedback.findOne({
      _id: req.params.id,
      workspaceId: req.workspaceId,
    }).populate('themes', 'name color description');

    if (!item) {
      return res.status(404).json({ success: false, message: 'Feedback not found.' });
    }

    res.status(200).json({ success: true, data: item });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/feedback
 * Creates a new feedback record in MongoDB with aiStatus: 'PENDING'
 * and triggers background AI classification.
 */
const createFeedback = async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({
        success: false,
        message: 'Validation failed.',
        errors: parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`),
      });
    }

    const data = parsed.data;
    const feedbackData = {
      content: data.content,
      channel: data.channel,
      customerLabel: data.customerLabel || 'Anonymous',
      sourceRef: data.sourceRef || null,
      workspaceId: req.workspaceId,
      aiStatus: 'PENDING',
    };

    if (data.createdAt) {
      feedbackData.createdAt = new Date(data.createdAt);
    }

    const feedback = await Feedback.create(feedbackData);

    // Save vector embedding immediately
    saveEmbedding(feedback._id, req.workspaceId, feedback.content).catch(() => {});

    // Asynchronously trigger AI classification (does NOT block API response)
    classifyFeedback(feedback._id).catch((err) =>
      console.error('[FeedbackController] Classification background error:', err.message)
    );

    res.status(201).json({ success: true, data: feedback });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/feedback/:id
 */
const updateFeedback = async (req, res, next) => {
  try {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({
        success: false,
        message: 'Validation failed.',
        errors: parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`),
      });
    }

    const updates = parsed.data;

    if (updates.themes && updates.themes.length > 0) {
      const themeCount = await Theme.countDocuments({
        _id: { $in: updates.themes },
        workspaceId: req.workspaceId,
      });
      if (themeCount !== updates.themes.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more theme IDs are invalid.',
        });
      }
    }

    const feedback = await Feedback.findOneAndUpdate(
      { _id: req.params.id, workspaceId: req.workspaceId },
      { $set: updates },
      { new: true, runValidators: true }
    ).populate('themes', 'name color');

    if (!feedback) {
      return res.status(404).json({ success: false, message: 'Feedback not found.' });
    }

    res.status(200).json({ success: true, data: feedback });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/feedback/:id
 */
const deleteFeedback = async (req, res, next) => {
  try {
    const feedback = await Feedback.findOneAndDelete({
      _id: req.params.id,
      workspaceId: req.workspaceId,
    });

    if (!feedback) {
      return res.status(404).json({ success: false, message: 'Feedback not found.' });
    }

    // Clean up associated vector embedding
    await Embedding.deleteMany({ feedbackId: feedback._id, workspaceId: req.workspaceId }).catch(() => {});

    res.status(200).json({ success: true, message: 'Feedback deleted.' });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/feedback/:id/reclassify
 * Manually trigger AI re-classification for an existing feedback item.
 */
const reclassifyFeedback = async (req, res, next) => {
  try {
    const feedback = await Feedback.findOne({
      _id: req.params.id,
      workspaceId: req.workspaceId,
    });

    if (!feedback) {
      return res.status(404).json({ success: false, message: 'Feedback not found.' });
    }

    feedback.aiStatus = 'PENDING';
    await feedback.save();

    const updated = await classifyFeedback(feedback._id);

    res.status(200).json({
      success: true,
      message: 'Feedback re-classified successfully.',
      data: updated || feedback,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/feedback/batch-classify
 * Process all unclassified (PENDING) records in workspace.
 */
const batchClassifyFeedback = async (req, res, next) => {
  try {
    const pendingItems = await Feedback.find({
      workspaceId: req.workspaceId,
      aiStatus: { $in: ['PENDING', 'NEEDS_REVIEW'] },
    }).limit(20);

    if (pendingItems.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'No pending unclassified feedback items found.',
        count: 0,
      });
    }

    let processed = 0;
    for (const item of pendingItems) {
      await classifyFeedback(item._id);
      processed++;
    }

    res.status(200).json({
      success: true,
      message: `Batch classified ${processed} feedback items.`,
      count: processed,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/feedback/import
 */
const importFeedback = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No CSV file uploaded.' });
    }

    const rawCsv = req.file.buffer.toString('utf-8');
    if (!rawCsv || rawCsv.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'CSV file is empty or contains no records.',
      });
    }

    let records;
    try {
      records = parse(rawCsv, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      });
    } catch (parseErr) {
      return res.status(400).json({
        success: false,
        message: 'Failed to parse CSV file. Ensure it is valid CSV with headers.',
      });
    }

    if (!records || records.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'CSV file is empty or contains no data rows.',
      });
    }

    // Inspect headers of first record
    const sampleRecord = records[0] || {};
    const headerKeys = Object.keys(sampleRecord).map((h) => h.trim().toLowerCase());

    if (!headerKeys.includes('content')) {
      return res.status(400).json({
        success: false,
        message: "CSV upload failed: missing required header 'content'.",
      });
    }

    const imported = [];
    const errors = [];

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const rowNum = i + 2;

      // Case-insensitive key lookup helper
      const getVal = (keyName) => {
        const foundKey = Object.keys(row).find((k) => k.trim().toLowerCase() === keyName.toLowerCase());
        return foundKey ? row[foundKey] : undefined;
      };

      const rawContent = getVal('content');
      const rawChannel = getVal('channel');
      const rawCustomer = getVal('customer_label') || getVal('customerlabel') || getVal('customer');
      const rawCreatedAt = getVal('created_at') || getVal('createdat') || getVal('date');

      if (!rawContent || typeof rawContent !== 'string' || rawContent.trim().length < 10) {
        errors.push(`Row ${rowNum}: 'content' is missing or too short (min 10 chars).`);
        continue;
      }

      const channelStr = (rawChannel || '').trim();
      const matchedChannel = CHANNELS.find((c) => c.toLowerCase() === channelStr.toLowerCase());

      if (!matchedChannel) {
        errors.push(`Row ${rowNum}: 'channel' "${channelStr}" is invalid. Valid channels: ${CHANNELS.join(', ')}.`);
        continue;
      }

      const doc = {
        content: rawContent.trim().substring(0, 5000),
        channel: matchedChannel,
        customerLabel: (rawCustomer || '').trim() || 'Anonymous',
        workspaceId: req.workspaceId,
        status: 'NEW',
        aiStatus: 'PENDING',
      };

      if (rawCreatedAt) {
        const d = new Date(rawCreatedAt);
        if (!isNaN(d.getTime())) {
          doc.createdAt = d;
        }
      }

      imported.push(doc);
    }

    let insertedCount = 0;
    if (imported.length > 0) {
      const result = await Feedback.insertMany(imported, { ordered: false });
      insertedCount = result.length;

      // Save vector embeddings & Trigger background classification for imported items
      result.forEach((f) => {
        saveEmbedding(f._id, req.workspaceId, f.content).catch((err) =>
          console.error(`[EmbeddingService] Error saving embedding for ${f._id}:`, err.message)
        );
        classifyFeedback(f._id).catch((err) =>
          console.error(`[Classification] Error classifying ${f._id}:`, err.message)
        );
      });
    }

    res.status(200).json({
      success: true,
      data: {
        imported: insertedCount,
        failed: errors.length,
        errors: errors.slice(0, 20),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/feedback/simulate
 */
const simulateFeedback = async (req, res, next) => {
  try {
    const { channel } = req.body;

    const channelTemplates = {
      'Support Ticket': [
        { content: 'The onboarding process is confusing and I couldn\'t invite my teammates.', customer: 'Live Demo User A' },
        { content: 'The bulk export feature completes but the downloaded CSV is completely empty.', customer: 'Support User B' },
        { content: 'The auto-save feature stopped working after the latest release.', customer: 'Support User C' },
      ],
      'App Store Review': [
        { content: 'Outstanding product! The AI feedback categorization saved our team 10 hours a week.', customer: 'AppStore User A', sentiment: 'POS' },
        { content: 'The app crashes when I attempt to open customer reports on iPad.', customer: 'AppStore User B', sentiment: 'NEG' },
      ],
      'NPS Survey': [
        { content: '10/10. The grounded Ask LOOP intelligence features help us make decisions faster.', customer: 'NPS User A', sentiment: 'POS' },
        { content: 'Neutral. Pricing is slightly high for small teams needing SSO.', customer: 'NPS User B', sentiment: 'NEU' },
      ],
      'Sales Call': [
        { content: 'We evaluated competitors and chose LOOP for the AI theme clustering.', customer: 'Sales Prospect A', sentiment: 'POS' },
      ],
      'Community Post': [
        { content: 'Pro tip: Use the REST API to automatically stream customer tickets into LOOP.', customer: 'Community User A', sentiment: 'POS' },
      ],
    };

    const selectedChannel = channel && CHANNELS.includes(channel) ? channel : 'Support Ticket';
    const templates = channelTemplates[selectedChannel] || channelTemplates['Support Ticket'];

    const docs = templates.map((t) => ({
      content: t.content,
      channel: selectedChannel,
      customerLabel: t.customer,
      sentiment: t.sentiment || null,
      sentimentScore: t.sentiment === 'POS' ? 0.85 : t.sentiment === 'NEG' ? -0.85 : null,
      workspaceId: req.workspaceId,
      status: 'NEW',
      aiStatus: 'PENDING',
    }));

    const inserted = await Feedback.insertMany(docs);

    // Asynchronously trigger classification
    inserted.forEach((f) => classifyFeedback(f._id).catch(() => {}));

    res.status(201).json({
      success: true,
      data: {
        message: `Simulated ${inserted.length} ${selectedChannel} feedback items.`,
        count: inserted.length,
        channel: selectedChannel,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getFeedback,
  getFeedbackById,
  createFeedback,
  updateFeedback,
  deleteFeedback,
  reclassifyFeedback,
  batchClassifyFeedback,
  importFeedback,
  simulateFeedback,
};
