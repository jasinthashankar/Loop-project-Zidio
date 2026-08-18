'use strict';

const { z } = require('zod');
const mongoose = require('mongoose');
const { parse } = require('csv-parse/sync');
const Feedback = require('../models/Feedback');
const Theme = require('../models/Theme');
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
 * Paginated, filtered, searchable list — always workspace-scoped
 */
const getFeedback = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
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
    };

    if (data.createdAt) {
      feedbackData.createdAt = new Date(data.createdAt);
    }

    const feedback = await Feedback.create(feedbackData);

    // Fire-and-forget AI classification (don't block the response)
    // classificationService is imported lazily to avoid circular deps
    try {
      const { classifyFeedback } = require('../services/classificationService');
      classifyFeedback(feedback._id).catch((err) =>
        console.error('[Classification] Background error:', err.message)
      );
    } catch (_) {
      // classificationService may not be ready during early phases — safe to skip
    }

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

    // Validate theme IDs belong to this workspace if provided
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

    res.status(200).json({ success: true, message: 'Feedback deleted.' });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/feedback/import
 * Accepts CSV file upload via multipart/form-data field 'file'
 * Expected columns: content, channel, customer_label, created_at
 */
const importFeedback = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No CSV file uploaded.' });
    }

    const rawCsv = req.file.buffer.toString('utf-8');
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

    const imported = [];
    const errors = [];

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const rowNum = i + 2; // 1-indexed + header row

      // Validate required fields
      if (!row.content || row.content.trim().length < 10) {
        errors.push(`Row ${rowNum}: 'content' is missing or too short (min 10 chars).`);
        continue;
      }

      const channel = row.channel?.trim();
      if (!channel || !CHANNELS.includes(channel)) {
        errors.push(`Row ${rowNum}: 'channel' is missing or invalid. Valid: ${CHANNELS.join(', ')}.`);
        continue;
      }

      const doc = {
        content: row.content.trim().substring(0, 5000),
        channel,
        customerLabel: row.customer_label?.trim() || 'Anonymous',
        workspaceId: req.workspaceId,
      };

      if (row.created_at) {
        const d = new Date(row.created_at);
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

      // Fire classification for imported items
      try {
        const { classifyFeedback } = require('../services/classificationService');
        result.forEach((f) =>
          classifyFeedback(f._id).catch(() => {})
        );
      } catch (_) {}
    }

    res.status(200).json({
      success: true,
      data: {
        imported: insertedCount,
        failed: errors.length,
        errors: errors.slice(0, 20), // Cap error list
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/feedback/simulate
 * Generates demo feedback for the selected channel
 */
const simulateFeedback = async (req, res, next) => {
  try {
    const { channel } = req.body;

    const channelTemplates = {
      'Support Ticket': [
        { content: 'The search functionality is returning irrelevant results when I filter by date range. Expected to see items from last week but got results from 3 months ago.', customer: 'Support User A' },
        { content: 'Having trouble with the bulk export feature. It completes but the downloaded file is empty. Tried three times.', customer: 'Support User B' },
        { content: 'The notification bell shows 5 unread alerts but when I click it the dropdown is empty. Chrome latest version.', customer: 'Support User C' },
        { content: 'Cannot delete an old team member account. The delete button is grayed out even as an admin.', customer: 'Support User D' },
        { content: 'The auto-save feature stopped working after the latest update. Lost 30 minutes of work.', customer: 'Support User E' },
      ],
      'App Store Review': [
        { content: 'One of the better productivity apps out there. 5 stars for the clean interface and fast load times. The offline mode is a lifesaver.', customer: 'AppStore Reviewer A', sentiment: 'POS' },
        { content: 'App crashes immediately on launch after the latest update. Cannot use it at all. Please fix ASAP.', customer: 'AppStore Reviewer B', sentiment: 'NEG' },
        { content: 'Solid app. Does what it promises. Would love widget support for the home screen.', customer: 'AppStore Reviewer C', sentiment: 'POS' },
        { content: 'Battery drain has gotten noticeably worse in the last two versions. Running in background kills my battery by noon.', customer: 'AppStore Reviewer D', sentiment: 'NEG' },
        { content: 'Great app overall but the dark mode colors could use some refinement. The contrast on secondary text is too low.', customer: 'AppStore Reviewer E', sentiment: 'NEU' },
      ],
      'NPS Survey': [
        { content: 'Very likely to recommend. The AI-powered insights have completely changed how we approach customer feedback analysis. Saves our team 5+ hours per week.', customer: 'NPS Respondent A', sentiment: 'POS' },
        { content: 'Neutral. The product meets our needs but pricing is at the high end of what we\'d consider. A few more integrations would push us to definitely recommend.', customer: 'NPS Respondent B', sentiment: 'NEU' },
        { content: 'Would not recommend at current price point. Too many basic features are paywalled in the higher tier.', customer: 'NPS Respondent C', sentiment: 'NEG' },
        { content: 'Definitely recommend. The onboarding was smooth and the support team is genuinely helpful and responsive.', customer: 'NPS Respondent D', sentiment: 'POS' },
        { content: 'Probably recommend. Good product but the reporting could be more customizable for our specific use case.', customer: 'NPS Respondent E', sentiment: 'NEU' },
      ],
      'Sales Call': [
        { content: 'We evaluated three competitors and chose this product for the AI capabilities and the clean API. Integration with our CRM was the deciding factor.', customer: 'Sales Prospect A', sentiment: 'POS' },
        { content: 'The security features — SSO, audit logs, role-based access — are exactly what our compliance team needed. Really impressive for a product at this price point.', customer: 'Sales Prospect B', sentiment: 'POS' },
        { content: 'Main concern before signing was data residency. The option for EU data hosting resolved our GDPR concerns.', customer: 'Sales Prospect C', sentiment: 'NEU' },
        { content: 'The demo was excellent but the pricing for the enterprise tier is outside our current budget. Will revisit next quarter.', customer: 'Sales Prospect D', sentiment: 'NEU' },
      ],
      'Community Post': [
        { content: 'Pro tip: Use the API with a scheduled job to auto-import feedback from your helpdesk every hour. Completely automated our feedback pipeline.', customer: 'Community Member A', sentiment: 'POS' },
        { content: 'Has anyone else noticed the webhook signature verification changed last release? Our integration broke silently.', customer: 'Community Member B', sentiment: 'NEG' },
        { content: 'Feature request: Would love a way to create custom sentiment categories beyond POS/NEU/NEG. Our team uses more nuanced labels.', customer: 'Community Member C', sentiment: 'NEU' },
        { content: 'The new theme clustering algorithm is much more accurate than the old one. Our theme categories are actually meaningful now.', customer: 'Community Member D', sentiment: 'POS' },
      ],
    };

    const selectedChannel = channel && CHANNELS.includes(channel) ? channel : 'Support Ticket';
    const templates = channelTemplates[selectedChannel] || channelTemplates['Support Ticket'];

    const docs = templates.map((t) => ({
      content: t.content,
      channel: selectedChannel,
      customerLabel: t.customer,
      sentiment: t.sentiment || null,
      sentimentScore: null,
      workspaceId: req.workspaceId,
      status: 'NEW',
    }));

    const inserted = await Feedback.insertMany(docs);

    // Trigger classification
    try {
      const { classifyFeedback } = require('../services/classificationService');
      inserted.forEach((f) => classifyFeedback(f._id).catch(() => {}));
    } catch (_) {}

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
  importFeedback,
  simulateFeedback,
};
