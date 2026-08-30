'use strict';

const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { z } = require('zod');
const User = require('../models/User');
const Workspace = require('../models/Workspace');
const ROLES = require('../utils/roles');
const { mockWorkspace, mockUsers } = require('../utils/mockStore');

// ─── Token helper ────────────────────────────────────────────────────────────

const signToken = (userId) =>
  jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: '7d' });

const sendTokenResponse = (user, statusCode, res) => {
  const token = signToken(user._id);
  res.status(statusCode).json({
    success: true,
    data: {
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        workspaceId: user.workspaceId,
      },
    },
  });
};

// ─── Validators ──────────────────────────────────────────────────────────────

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Must contain at least one number'),
  workspaceName: z.string().min(2).max(100),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const updateProfileSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100, 'Name must be at most 100 characters'),
  email: z.string().email('Please enter a valid email address'),
});

// ─── Controllers ─────────────────────────────────────────────────────────────

/**
 * POST /api/auth/register
 * Creates a new workspace and assigns the registering user as ADMIN.
 */
const register = async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({
        success: false,
        message: 'Validation failed.',
        errors: parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`),
      });
    }

    const { name, email, password, workspaceName } = parsed.data;

    if (mongoose.connection.readyState === 1) {
      // Check for duplicate email
      const existing = await User.findOne({ email });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: 'An account with that email already exists.',
        });
      }

      // Create workspace first
      const workspace = await Workspace.create({ name: workspaceName });

      // Create admin user
      const user = await User.create({
        name,
        email,
        passwordHash: password, // pre-save hook hashes this
        role: ROLES.ADMIN,
        workspaceId: workspace._id,
      });

      // Update workspace createdBy after user is created
      await Workspace.findByIdAndUpdate(workspace._id, { createdBy: user._id });

      return sendTokenResponse(user, 201, res);
    } else {
      const newUser = {
        _id: 'user_' + Date.now(),
        name,
        email: email.toLowerCase().trim(),
        password,
        role: ROLES.ADMIN,
        workspaceId: mockWorkspace._id,
      };
      mockUsers.push(newUser);
      const copy = { ...newUser };
      delete copy.password;
      return sendTokenResponse(copy, 201, res);
    }
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/login
 */
const login = async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({
        success: false,
        message: 'Validation failed.',
        errors: parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`),
      });
    }

    const emailClean = parsed.data.email.toLowerCase().trim();
    const { password } = parsed.data;

    if (mongoose.connection.readyState === 1) {
      const user = await User.findOne({ email: emailClean }).select('+passwordHash');
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password.',
        });
      }

      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password.',
        });
      }

      const userObj = user.toObject();
      delete userObj.passwordHash;

      return sendTokenResponse(userObj, 200, res);
    } else {
      // Mock store fallback when DB connection is offline
      const mock = mockUsers.find((u) => u.email.toLowerCase() === emailClean);
      if (!mock || mock.password !== password) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password.',
        });
      }
      const userObj = { ...mock };
      delete userObj.password;
      return sendTokenResponse(userObj, 200, res);
    }
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/auth/me
 * Returns the authenticated user's profile.
 */
const getMe = async (req, res, next) => {
  try {
    res.status(200).json({
      success: true,
      data: { user: req.user },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/auth/profile
 * Updates authenticated user's profile (name & email). Role changes strictly prohibited.
 */
const updateProfile = async (req, res, next) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({
        success: false,
        message: 'Validation failed.',
        errors: parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`),
      });
    }

    const { name } = parsed.data;
    const emailClean = parsed.data.email.toLowerCase().trim();

    if (mongoose.connection.readyState === 1) {
      const existing = await User.findOne({
        email: { $regex: new RegExp(`^${emailClean}$`, 'i') },
        _id: { $ne: req.user._id },
      });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: 'An account with that email already exists.',
        });
      }

      const updatedUser = await User.findByIdAndUpdate(
        req.user._id,
        { $set: { name, email: emailClean } },
        { new: true, runValidators: true }
      )
        .select('-passwordHash')
        .lean();

      if (!updatedUser) {
        return res.status(404).json({
          success: false,
          message: 'User not found.',
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Profile updated successfully.',
        data: { user: updatedUser },
      });
    } else {
      // Mock store update
      const existing = mockUsers.find((u) => u.email.toLowerCase() === emailClean && u._id !== req.user._id);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: 'An account with that email already exists.',
        });
      }
      const mock = mockUsers.find((u) => u._id === req.user._id);
      if (mock) {
        mock.name = name;
        mock.email = emailClean;
        const copy = { ...mock };
        delete copy.password;
        return res.status(200).json({
          success: true,
          message: 'Profile updated successfully.',
          data: { user: copy },
        });
      }
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/logout
 * Simple stateless logout — client discards the token.
 * No token blacklisting required for this scope.
 */
const logout = async (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
};

module.exports = { register, login, getMe, updateProfile, logout };
