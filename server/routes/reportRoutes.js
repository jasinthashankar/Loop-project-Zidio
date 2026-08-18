'use strict';

const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const ROLES = require('../utils/roles');
const { generateReport, getReports, getReportById } = require('../controllers/reportController');

router.use(protect);

router.post('/generate', requireRole(ROLES.ADMIN, ROLES.ANALYST), generateReport);
router.get('/', getReports);
router.get('/:id', getReportById);

module.exports = router;
