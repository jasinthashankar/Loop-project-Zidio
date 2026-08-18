'use strict';

const jwt = require('jsonwebtoken');
const User = require('../models/User');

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

    // Fetch the user — ensure they still exist
    const user = await User.findById(decoded.id).select('-passwordHash').lean();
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
