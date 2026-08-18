'use strict';

const Report = require('../models/Report');
const Feedback = require('../models/Feedback');
const Theme = require('../models/Theme');
const { generateVoCReport } = require('../services/aiService');

/**
 * POST /api/reports/generate
 * Computes real stats from MongoDB, sends to Claude for narrative, saves the result.
 */
const generateReport = async (req, res, next) => {
  try {
    const { startDate, endDate, title } = req.body;

    if (!startDate || !endDate) {
      return res.status(422).json({
        success: false,
        message: 'startDate and endDate are required.',
      });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(422).json({
        success: false,
        message: 'Invalid date format.',
      });
    }

    if (end <= start) {
      return res.status(422).json({
        success: false,
        message: 'endDate must be after startDate.',
      });
    }

    const workspaceId = req.workspaceId;
    const match = { workspaceId, createdAt: { $gte: start, $lte: end } };

    // 1. Compute facts in code (never ask Claude to count)
    const [total, sentimentBreakdown, topThemesRaw, samples] = await Promise.all([
      Feedback.countDocuments(match),
      Feedback.aggregate([
        { $match: match },
        { $group: { _id: '$sentiment', count: { $sum: 1 } } },
      ]),
      Feedback.aggregate([
        { $match: { ...match, themes: { $exists: true, $ne: [] } } },
        { $unwind: '$themes' },
        { $group: { _id: '$themes', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
        { $lookup: { from: 'themes', localField: '_id', foreignField: '_id', as: 'theme' } },
        { $unwind: '$theme' },
        { $project: { name: '$theme.name', count: 1, _id: 0 } },
      ]),
      Feedback.find({ ...match, sentiment: { $in: ['POS', 'NEG'] } })
        .sort({ createdAt: -1 })
        .limit(10)
        .select('content sentiment channel customerLabel createdAt')
        .lean(),
    ]);

    if (total === 0) {
      return res.status(400).json({
        success: false,
        message: 'No feedback found for the selected period.',
      });
    }

    const sentMap = { POS: 0, NEU: 0, NEG: 0 };
    sentimentBreakdown.forEach((s) => {
      if (s._id && sentMap[s._id] !== undefined) sentMap[s._id] = s.count;
    });

    const classified = sentMap.POS + sentMap.NEU + sentMap.NEG;
    const stats = {
      total,
      pos: sentMap.POS,
      neu: sentMap.NEU,
      neg: sentMap.NEG,
      posPct: classified > 0 ? Math.round((sentMap.POS / classified) * 100) : 0,
      neuPct: classified > 0 ? Math.round((sentMap.NEU / classified) * 100) : 0,
      negPct: classified > 0 ? Math.round((sentMap.NEG / classified) * 100) : 0,
      topThemes: topThemesRaw,
      samples: samples.map((s) => ({
        content: s.content.substring(0, 200),
        sentiment: s.sentiment,
        channel: s.channel,
      })),
    };

    // 2. Generate narrative via Claude (with pre-computed statistical fallback)
    const periodLabel = `${start.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`;
    let content;
    try {
      content = await generateVoCReport(stats, periodLabel);
    } catch (aiError) {
      console.warn('[Report] AI narrative fallback:', aiError.message);
      content = `# Voice of Customer Report\n\n**Period:** ${periodLabel}\n**Total Feedback Items Analyzed:** ${stats.total}\n\n## Executive Summary\nDuring this reporting period, customer sentiment broke down into **${stats.posPct}% Positive**, **${stats.neuPct}% Neutral**, and **${stats.negPct}% Negative** across all channels.\n\n## Top Customer Themes\n${stats.topThemes.map((t) => `- **${t.name}**: ${t.count} items`).join('\n') || '- None'}\n\n## Key Customer Feedback Samples\n${stats.samples.map((s) => `> "${s.content}" (${s.sentiment}, ${s.channel})`).join('\n\n')}\n\n## Recommended Actions\n- Address negative feedback patterns in top themes.\n- Monitor sentiment trend shifts in upcoming period.`;
    }

    // 3. Save report
    const report = await Report.create({
      title: title || `Voice of Customer — ${periodLabel}`,
      periodStart: start,
      periodEnd: end,
      content,
      stats,
      workspaceId,
      generatedBy: req.user._id,
    });

    res.status(201).json({ success: true, data: report });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/reports
 */
const getReports = async (req, res, next) => {
  try {
    const reports = await Report.find({ workspaceId: req.workspaceId })
      .sort({ createdAt: -1 })
      .select('-content') // Exclude large content from list view
      .populate('generatedBy', 'name email')
      .lean();
    res.status(200).json({ success: true, data: reports });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/reports/:id
 */
const getReportById = async (req, res, next) => {
  try {
    const report = await Report.findOne({
      _id: req.params.id,
      workspaceId: req.workspaceId,
    }).populate('generatedBy', 'name email');

    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }

    res.status(200).json({ success: true, data: report });
  } catch (error) {
    next(error);
  }
};

module.exports = { generateReport, getReports, getReportById };
