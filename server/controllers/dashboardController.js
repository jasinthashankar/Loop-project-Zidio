'use strict';

const mongoose = require('mongoose');
const Feedback = require('../models/Feedback');
const Theme = require('../models/Theme');

const MOCK_SUMMARY = {
  total: 155,
  negativePct: 24,
  newThisWeek: 18,
  topTheme: 'Onboarding',
  sentimentBreakdown: { POS: 78, NEU: 40, NEG: 37 },
};

const MOCK_SENTIMENT = {
  POS: { count: 78, avgScore: 0.65 },
  NEU: { count: 40, avgScore: 0.05 },
  NEG: { count: 37, avgScore: -0.58 },
};

const MOCK_THEMES = [
  { themeId: 't1', name: 'Onboarding', color: '#6366F1', count: 45, pos: 20, neu: 10, neg: 15 },
  { themeId: 't2', name: 'Billing', color: '#F59E0B', count: 32, pos: 10, neu: 7, neg: 15 },
  { themeId: 't3', name: 'Performance', color: '#EF4444', count: 28, pos: 8, neu: 5, neg: 15 },
  { themeId: 't4', name: 'Mobile Experience', color: '#8B5CF6', count: 25, pos: 12, neu: 8, neg: 5 },
  { themeId: 't5', name: 'Authentication', color: '#3B82F6', count: 25, pos: 15, neu: 5, neg: 5 },
];

const MOCK_TRENDS = [
  { themeId: 't1', name: 'Onboarding', color: '#6366F1', current: 25, previous: 15, change: 66, direction: 'up', spike: true },
  { themeId: 't2', name: 'Billing', color: '#F59E0B', current: 18, previous: 12, change: 50, direction: 'up', spike: true },
  { themeId: 't3', name: 'Performance', color: '#EF4444', current: 14, previous: 18, change: -22, direction: 'down', spike: false },
];

function generateMockVolume(days) {
  const result = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const dateStr = d.toISOString().split('T')[0];
    const count = Math.floor(Math.random() * 8) + 2;
    result.push({ date: dateStr, count });
  }
  return result;
}

/**
 * GET /api/dashboard/summary
 */
const getSummary = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(200).json({ success: true, data: MOCK_SUMMARY });
    }

    const workspaceId = req.workspaceId;
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [total, negativeCount, newThisWeek, sentimentBreakdown, themeCounts] = await Promise.all([
      Feedback.countDocuments({ workspaceId }),
      Feedback.countDocuments({ workspaceId, sentiment: 'NEG' }),
      Feedback.countDocuments({ workspaceId, createdAt: { $gte: weekAgo } }),
      Feedback.aggregate([
        { $match: { workspaceId, sentiment: { $in: ['POS', 'NEU', 'NEG'] } } },
        { $group: { _id: '$sentiment', count: { $sum: 1 } } },
      ]),
      Feedback.aggregate([
        { $match: { workspaceId, themes: { $exists: true, $ne: [] } } },
        { $unwind: '$themes' },
        { $group: { _id: '$themes', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 1 },
        {
          $lookup: {
            from: 'themes',
            localField: '_id',
            foreignField: '_id',
            as: 'theme',
          },
        },
        { $unwind: { path: '$theme', preserveNullAndEmptyArrays: true } },
      ]),
    ]);

    const negativePct = total > 0 ? Math.round((negativeCount / total) * 100) : 0;
    const topTheme = themeCounts[0]?.theme?.name || null;

    res.status(200).json({
      success: true,
      data: {
        total,
        negativePct,
        newThisWeek,
        topTheme,
        sentimentBreakdown: sentimentBreakdown.reduce((acc, s) => {
          acc[s._id] = s.count;
          return acc;
        }, { POS: 0, NEU: 0, NEG: 0 }),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/dashboard/volume
 */
const getVolume = async (req, res, next) => {
  try {
    const days = Math.min(365, Math.max(7, parseInt(req.query.days) || 30));

    if (mongoose.connection.readyState !== 1) {
      return res.status(200).json({ success: true, data: generateMockVolume(days) });
    }

    const workspaceId = req.workspaceId;
    const from = new Date();
    from.setDate(from.getDate() - days);

    const data = await Feedback.aggregate([
      { $match: { workspaceId, createdAt: { $gte: from } } },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } },
      {
        $project: {
          _id: 0,
          date: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: {
                $dateFromParts: {
                  year: '$_id.year',
                  month: '$_id.month',
                  day: '$_id.day',
                },
              },
            },
          },
          count: 1,
        },
      },
    ]);

    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/dashboard/sentiment
 */
const getSentiment = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(200).json({ success: true, data: MOCK_SENTIMENT });
    }

    const workspaceId = req.workspaceId;
    const { startDate, endDate } = req.query;

    const match = { workspaceId };
    if (startDate || endDate) {
      match.createdAt = {};
      if (startDate) match.createdAt.$gte = new Date(startDate);
      if (endDate) match.createdAt.$lte = new Date(endDate);
    }

    const data = await Feedback.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$sentiment',
          count: { $sum: 1 },
          avgScore: { $avg: '$sentimentScore' },
        },
      },
    ]);

    const result = { POS: { count: 0, avgScore: 0 }, NEU: { count: 0, avgScore: 0 }, NEG: { count: 0, avgScore: 0 }, null: { count: 0, avgScore: 0 } };
    data.forEach((d) => {
      if (d._id in result) {
        result[d._id] = { count: d.count, avgScore: d.avgScore ? parseFloat(d.avgScore.toFixed(3)) : 0 };
      }
    });

    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/dashboard/themes
 */
const getThemes = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(200).json({ success: true, data: MOCK_THEMES });
    }

    const workspaceId = req.workspaceId;

    const data = await Feedback.aggregate([
      { $match: { workspaceId, themes: { $exists: true, $ne: [] } } },
      { $unwind: '$themes' },
      {
        $group: {
          _id: '$themes',
          count: { $sum: 1 },
          pos: { $sum: { $cond: [{ $eq: ['$sentiment', 'POS'] }, 1, 0] } },
          neu: { $sum: { $cond: [{ $eq: ['$sentiment', 'NEU'] }, 1, 0] } },
          neg: { $sum: { $cond: [{ $eq: ['$sentiment', 'NEG'] }, 1, 0] } },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'themes',
          localField: '_id',
          foreignField: '_id',
          as: 'theme',
        },
      },
      { $unwind: '$theme' },
      {
        $project: {
          _id: 0,
          themeId: '$_id',
          name: '$theme.name',
          color: '$theme.color',
          count: 1,
          pos: 1,
          neu: 1,
          neg: 1,
        },
      },
    ]);

    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/dashboard/trends
 */
const getTrends = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(200).json({ success: true, data: MOCK_TRENDS });
    }

    const workspaceId = req.workspaceId;
    const days = Math.min(90, Math.max(7, parseInt(req.query.days) || 30));
    const now = new Date();
    const periodStart = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const prevStart = new Date(now.getTime() - days * 2 * 24 * 60 * 60 * 1000);

    const [current, previous] = await Promise.all([
      Feedback.aggregate([
        { $match: { workspaceId, createdAt: { $gte: periodStart } } },
        { $unwind: '$themes' },
        { $group: { _id: '$themes', count: { $sum: 1 } } },
      ]),
      Feedback.aggregate([
        { $match: { workspaceId, createdAt: { $gte: prevStart, $lt: periodStart } } },
        { $unwind: '$themes' },
        { $group: { _id: '$themes', count: { $sum: 1 } } },
      ]),
    ]);

    const currentMap = {};
    current.forEach((c) => { currentMap[c._id.toString()] = c.count; });
    const prevMap = {};
    previous.forEach((p) => { prevMap[p._id.toString()] = p.count; });

    const allThemeIds = [
      ...new Set([...current.map((c) => c._id.toString()), ...previous.map((p) => p._id.toString())]),
    ];

    const themes = await Theme.find({
      _id: { $in: allThemeIds },
      workspaceId,
    }).lean();

    const trends = themes.map((theme) => {
      const id = theme._id.toString();
      const curr = currentMap[id] || 0;
      const prev = prevMap[id] || 0;
      const change = prev === 0 ? (curr > 0 ? 100 : 0) : Math.round(((curr - prev) / prev) * 100);
      return {
        themeId: theme._id,
        name: theme.name,
        color: theme.color,
        current: curr,
        previous: prev,
        change,
        direction: change > 10 ? 'up' : change < -10 ? 'down' : 'stable',
        spike: change >= 50 && curr >= 3,
      };
    });

    trends.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));

    res.status(200).json({ success: true, data: trends });
  } catch (error) {
    next(error);
  }
};

module.exports = { getSummary, getVolume, getSentiment, getThemes, getTrends };
