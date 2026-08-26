'use strict';

const jwt = require('jsonwebtoken');
const { z } = require('zod');
const User = require('../models/User');
const Workspace = require('../models/Workspace');
const ROLES = require('../utils/roles');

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

    sendTokenResponse(user, 201, res);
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

    // Find user — case-insensitive regex match for email
    const user = await User.findOne({
      email: { $regex: new RegExp(`^${emailClean}$`, 'i') },
    }).select('+passwordHash');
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

    // Strip password hash before sending
    const userObj = user.toObject();
    delete userObj.passwordHash;

    sendTokenResponse(userObj, 200, res);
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
    // req.user is set by authMiddleware — passwordHash is excluded via select: false
    res.status(200).json({
      success: true,
      data: { user: req.user },
    });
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

module.exports = { register, login, getMe, logout };
