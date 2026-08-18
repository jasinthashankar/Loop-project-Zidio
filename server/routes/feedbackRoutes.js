'use strict';

const express = require('express');
const router = express.Router();
const multer = require('multer');
const { protect } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const ROLES = require('../utils/roles');

const {
  getFeedback,
  getFeedbackById,
  createFeedback,
  updateFeedback,
  deleteFeedback,
  importFeedback,
  simulateFeedback,
} = require('../controllers/feedbackController');

// Multer: accept CSV files in memory (max 5MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are accepted.'));
    }
  },
});

// All feedback routes require authentication
router.use(protect);

// Special routes before /:id to avoid param conflict
router.post(
  '/import',
  requireRole(ROLES.ADMIN, ROLES.ANALYST),
  upload.single('file'),
  importFeedback
);
router.post('/simulate', requireRole(ROLES.ADMIN, ROLES.ANALYST), simulateFeedback);

// Standard CRUD
router.get('/', getFeedback);
router.get('/:id', getFeedbackById);
router.post('/', requireRole(ROLES.ADMIN, ROLES.ANALYST), createFeedback);
router.put('/:id', requireRole(ROLES.ADMIN, ROLES.ANALYST), updateFeedback);
router.delete('/:id', requireRole(ROLES.ADMIN), deleteFeedback);

module.exports = router;
