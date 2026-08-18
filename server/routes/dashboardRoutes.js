'use strict';

const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { getSummary, getVolume, getSentiment, getThemes, getTrends } = require('../controllers/dashboardController');

router.use(protect);

router.get('/summary', getSummary);
router.get('/volume', getVolume);
router.get('/sentiment', getSentiment);
router.get('/themes', getThemes);
router.get('/trends', getTrends);

module.exports = router;
