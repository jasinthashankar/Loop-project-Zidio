'use strict';

const mongoose = require('mongoose');
const Workspace = require('../models/Workspace');
const User = require('../models/User');
const ROLES = require('../utils/roles');
const { mockWorkspace, mockUsers } = require('../utils/mockStore');

const getCurrentWorkspace = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const workspace = await Workspace.findById(req.workspaceId).lean();
      if (!workspace) return res.status(404).json({ success: false, message: 'Workspace not found.' });
      return res.status(200).json({ success: true, data: workspace });
    } else {
      return res.status(200).json({ success: true, data: mockWorkspace });
    }
  } catch (error) {
    next(error);
  }
};

const updateWorkspace = async (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(422).json({ success: false, message: 'Name is required.' });
    if (mongoose.connection.readyState === 1) {
      const workspace = await Workspace.findByIdAndUpdate(
        req.workspaceId,
        { $set: { name } },
        { new: true, runValidators: true }
      );
      return res.status(200).json({ success: true, data: workspace });
    } else {
      mockWorkspace.name = name;
      return res.status(200).json({ success: true, data: mockWorkspace });
    }
  } catch (error) {
    next(error);
  }
};

const getMembers = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const members = await User.find({ workspaceId: req.workspaceId })
        .select('-passwordHash')
        .sort({ name: 1 })
        .lean();
      return res.status(200).json({ success: true, data: members });
    } else {
      const cleanMembers = mockUsers.map((u) => {
        const copy = { ...u };
        delete copy.password;
        return copy;
      });
      return res.status(200).json({ success: true, data: cleanMembers });
    }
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
    if (mongoose.connection.readyState === 1) {
      const member = await User.findOneAndUpdate(
        { _id: req.params.id, workspaceId: req.workspaceId },
        { $set: { role } },
        { new: true }
      ).select('-passwordHash');
      if (!member) return res.status(404).json({ success: false, message: 'Member not found.' });
      return res.status(200).json({ success: true, data: member });
    } else {
      const member = mockUsers.find((u) => u._id === req.params.id);
      if (!member) return res.status(404).json({ success: false, message: 'Member not found.' });
      member.role = role;
      const copy = { ...member };
      delete copy.password;
      return res.status(200).json({ success: true, data: copy });
    }
  } catch (error) {
    next(error);
  }
};

const removeMember = async (req, res, next) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'Cannot remove yourself.' });
    }
    if (mongoose.connection.readyState === 1) {
      const member = await User.findOneAndDelete({
        _id: req.params.id,
        workspaceId: req.workspaceId,
      });
      if (!member) return res.status(404).json({ success: false, message: 'Member not found.' });
      return res.status(200).json({ success: true, message: 'Member removed.' });
    } else {
      const idx = mockUsers.findIndex((u) => u._id === req.params.id);
      if (idx === -1) return res.status(404).json({ success: false, message: 'Member not found.' });
      mockUsers.splice(idx, 1);
      return res.status(200).json({ success: true, message: 'Member removed.' });
    }
  } catch (error) {
    next(error);
  }
};

module.exports = { getCurrentWorkspace, updateWorkspace, getMembers, updateMemberRole, removeMember };
