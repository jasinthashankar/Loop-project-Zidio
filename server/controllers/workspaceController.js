'use strict';

const Workspace = require('../models/Workspace');
const User = require('../models/User');
const ROLES = require('../utils/roles');

const getCurrentWorkspace = async (req, res, next) => {
  try {
    const workspace = await Workspace.findById(req.workspaceId).lean();
    if (!workspace) return res.status(404).json({ success: false, message: 'Workspace not found.' });
    res.status(200).json({ success: true, data: workspace });
  } catch (error) {
    next(error);
  }
};

const updateWorkspace = async (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(422).json({ success: false, message: 'Name is required.' });
    const workspace = await Workspace.findByIdAndUpdate(
      req.workspaceId,
      { $set: { name } },
      { new: true, runValidators: true }
    );
    res.status(200).json({ success: true, data: workspace });
  } catch (error) {
    next(error);
  }
};

const getMembers = async (req, res, next) => {
  try {
    const members = await User.find({ workspaceId: req.workspaceId })
      .select('-passwordHash')
      .sort({ name: 1 })
      .lean();
    res.status(200).json({ success: true, data: members });
  } catch (error) {
    next(error);
  }
};

const updateMemberRole = async (req, res, next) => {
  try {
    const { role } = req.body;
    if (!Object.values(ROLES).includes(role)) {
      return res.status(422).json({ success: false, message: 'Invalid role.' });
    }
    // Cannot change own role
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'Cannot change your own role.' });
    }
    const member = await User.findOneAndUpdate(
      { _id: req.params.id, workspaceId: req.workspaceId },
      { $set: { role } },
      { new: true }
    ).select('-passwordHash');
    if (!member) return res.status(404).json({ success: false, message: 'Member not found.' });
    res.status(200).json({ success: true, data: member });
  } catch (error) {
    next(error);
  }
};

const removeMember = async (req, res, next) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'Cannot remove yourself.' });
    }
    const member = await User.findOneAndDelete({
      _id: req.params.id,
      workspaceId: req.workspaceId,
    });
    if (!member) return res.status(404).json({ success: false, message: 'Member not found.' });
    res.status(200).json({ success: true, message: 'Member removed.' });
  } catch (error) {
    next(error);
  }
};

module.exports = { getCurrentWorkspace, updateWorkspace, getMembers, updateMemberRole, removeMember };
