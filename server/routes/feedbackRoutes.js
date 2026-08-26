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
  reclassifyFeedback,
  batchClassifyFeedback,
  importFeedback,
  simulateFeedback,
} = require('../controllers/feedbackController');

const ALLOWED_MIMES = [
  'text/csv',
  'application/vnd.ms-excel',
  'text/plain',
  'application/csv',
  'text/x-csv',
  'application/x-csv',
  'text/comma-separated-values',
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const isCsvExt = file.originalname && file.originalname.toLowerCase().endsWith('.csv');
    const isCsvMime = ALLOWED_MIMES.includes(file.mimetype);

    if (isCsvExt || isCsvMime) {
      cb(null, true);
    } else {
      const err = new Error('Only CSV files are accepted.');
      err.statusCode = 400;
      cb(err);
    }
  },
});

const handleMulterUpload = (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            success: false,
            message: 'File size exceeds limit of 5MB.',
          });
        }
        return res.status(400).json({
          success: false,
          message: `CSV upload error: ${err.message}`,
        });
      }
      return res.status(err.statusCode || 400).json({
        success: false,
        message: err.message || 'Invalid CSV file upload.',
      });
    }
    next();
  });
};

router.use(protect);

router.post(
  '/import',
  requireRole(ROLES.ADMIN, ROLES.ANALYST),
  handleMulterUpload,
  importFeedback
);
router.post('/simulate', requireRole(ROLES.ADMIN, ROLES.ANALYST), simulateFeedback);
router.post('/batch-classify', requireRole(ROLES.ADMIN, ROLES.ANALYST), batchClassifyFeedback);

router.get('/', getFeedback);
router.get('/:id', getFeedbackById);
router.post('/', requireRole(ROLES.ADMIN, ROLES.ANALYST), createFeedback);
router.put('/:id', requireRole(ROLES.ADMIN, ROLES.ANALYST), updateFeedback);
router.delete('/:id', requireRole(ROLES.ADMIN), deleteFeedback);
router.post('/:id/reclassify', requireRole(ROLES.ADMIN, ROLES.ANALYST), reclassifyFeedback);

module.exports = router;
