'use strict';

const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { ask } = require('../controllers/askController');

router.use(protect);
router.post('/', ask);

module.exports = router;
