'use strict';

const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const ROLES = require('../utils/roles');
const { getThemes, getThemeById, getThemeFeedback, createTheme, updateTheme } = require('../controllers/themeController');

router.use(protect);

router.get('/', getThemes);
router.get('/:id', getThemeById);
router.get('/:id/feedback', getThemeFeedback);
router.post('/', requireRole(ROLES.ADMIN, ROLES.ANALYST), createTheme);
router.put('/:id', requireRole(ROLES.ADMIN, ROLES.ANALYST), updateTheme);

module.exports = router;
