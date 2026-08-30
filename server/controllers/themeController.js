'use strict';

const mongoose = require('mongoose');
const Theme = require('../models/Theme');
const Feedback = require('../models/Feedback');

const MOCK_THEMES_FULL = [
  { _id: 't1', name: 'Onboarding', color: '#6366F1', description: 'First-time setup, team invitations, and tutorial experience', feedbackCount: 45 },
  { _id: 't2', name: 'Billing', color: '#F59E0B', description: 'Invoices, payment processing, refunds, and plan changes', feedbackCount: 32 },
  { _id: 't3', name: 'Performance', color: '#EF4444', description: 'System latency, search speed, page loads, and API response times', feedbackCount: 28 },
  { _id: 't4', name: 'Mobile Experience', color: '#8B5CF6', description: 'iOS, Android app usability, dark mode, and mobile web', feedbackCount: 25 },
  { _id: 't5', name: 'Authentication', color: '#3B82F6', description: 'Login, SSO, SAML, 2FA, password resets, and session management', feedbackCount: 25 },
];

const getThemes = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(200).json({ success: true, data: MOCK_THEMES_FULL });
    }

    const themes = await Theme.find({ workspaceId: req.workspaceId }).sort({ name: 1 }).lean();

    const counts = await Feedback.aggregate([
      { $match: { workspaceId: req.workspaceId, themes: { $exists: true, $ne: [] } } },
      { $unwind: '$themes' },
      { $group: { _id: '$themes', count: { $sum: 1 } } },
    ]);
    const countMap = {};
    counts.forEach((c) => { countMap[c._id.toString()] = c.count; });

    const annotated = themes.map((t) => ({ ...t, feedbackCount: countMap[t._id.toString()] || 0 }));
    res.status(200).json({ success: true, data: annotated });
  } catch (error) {
    next(error);
  }
};

const getThemeById = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      const theme = MOCK_THEMES_FULL.find((t) => t._id === req.params.id) || MOCK_THEMES_FULL[0];
      return res.status(200).json({ success: true, data: theme });
    }

    const theme = await Theme.findOne({ _id: req.params.id, workspaceId: req.workspaceId }).lean();
    if (!theme) return res.status(404).json({ success: false, message: 'Theme not found.' });
    res.status(200).json({ success: true, data: theme });
  } catch (error) {
    next(error);
  }
};

const getThemeFeedback = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      const theme = MOCK_THEMES_FULL.find((t) => t._id === req.params.id) || MOCK_THEMES_FULL[0];
      return res.status(200).json({
        success: true,
        data: {
          theme,
          items: [
            { _id: 'tf1', content: 'The onboarding process is confusing and I couldn\'t invite my teammates.', channel: 'Support Ticket', sentiment: 'NEG', customerLabel: 'Sarah M.', createdAt: new Date() }
          ],
          pagination: { page: 1, limit: 10, total: 1, totalPages: 1 }
        }
      });
    }

    const theme = await Theme.findOne({ _id: req.params.id, workspaceId: req.workspaceId });
    if (!theme) return res.status(404).json({ success: false, message: 'Theme not found.' });

    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 10);
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      Feedback.find({ workspaceId: req.workspaceId, themes: theme._id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('themes', 'name color')
        .lean(),
      Feedback.countDocuments({ workspaceId: req.workspaceId, themes: theme._id }),
    ]);

    res.status(200).json({
      success: true,
      data: { theme, items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  } catch (error) {
    next(error);
  }
};

const createTheme = async (req, res, next) => {
  try {
    const { name, description, color } = req.body;
    if (!name) return res.status(422).json({ success: false, message: 'Theme name is required.' });
    if (mongoose.connection.readyState !== 1) {
      const newTheme = { _id: 't_' + Date.now(), name, description: description || '', color: color || '#5B6EF5', feedbackCount: 0 };
      MOCK_THEMES_FULL.push(newTheme);
      return res.status(201).json({ success: true, data: newTheme });
    }

    const theme = await Theme.create({ name, description, color, workspaceId: req.workspaceId });
    res.status(201).json({ success: true, data: theme });
  } catch (error) {
    next(error);
  }
};

const updateTheme = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      const theme = MOCK_THEMES_FULL.find((t) => t._id === req.params.id);
      if (!theme) return res.status(404).json({ success: false, message: 'Theme not found.' });
      Object.assign(theme, req.body);
      return res.status(200).json({ success: true, data: theme });
    }

    const theme = await Theme.findOneAndUpdate(
      { _id: req.params.id, workspaceId: req.workspaceId },
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!theme) return res.status(404).json({ success: false, message: 'Theme not found.' });
    res.status(200).json({ success: true, data: theme });
  } catch (error) {
    next(error);
  }
};

module.exports = { getThemes, getThemeById, getThemeFeedback, createTheme, updateTheme };
