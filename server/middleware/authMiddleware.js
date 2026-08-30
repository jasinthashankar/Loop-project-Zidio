'use strict';

const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const { mockUsers } = require('../utils/mockStore');

/**
 * Protect routes — verifies JWT and attaches user to req.user.
 * Also attaches workspaceId to req.workspaceId for downstream use.
 */
const protect = async (req, res, next) => {
  try {
    let token;

    // Support both Authorization header and cookie
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer ')
    ) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authenticated. Please log in.',
      });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    let user;
    if (mongoose.connection.readyState === 1) {
      user = await User.findById(decoded.id).select('-passwordHash').lean();
    } else {
      user = mockUsers.find((u) => u._id === decoded.id || u.email === decoded.id);
      if (user) {
        const copy = { ...user };
        delete copy.password;
        user = copy;
      }
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User no longer exists.',
      });
    }

    req.user = user;
    req.workspaceId = user.workspaceId; // Always derived from DB — never trusted from client
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { protect };
