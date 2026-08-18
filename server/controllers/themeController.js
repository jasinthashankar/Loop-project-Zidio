'use strict';

const Theme = require('../models/Theme');
const Feedback = require('../models/Feedback');

const getThemes = async (req, res, next) => {
  try {
    const themes = await Theme.find({ workspaceId: req.workspaceId }).sort({ name: 1 }).lean();

    // Annotate each theme with feedback count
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
    const theme = await Theme.findOne({ _id: req.params.id, workspaceId: req.workspaceId }).lean();
    if (!theme) return res.status(404).json({ success: false, message: 'Theme not found.' });
    res.status(200).json({ success: true, data: theme });
  } catch (error) {
    next(error);
  }
};

const getThemeFeedback = async (req, res, next) => {
  try {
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
    const theme = await Theme.create({ name, description, color, workspaceId: req.workspaceId });
    res.status(201).json({ success: true, data: theme });
  } catch (error) {
    next(error);
  }
};

const updateTheme = async (req, res, next) => {
  try {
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
