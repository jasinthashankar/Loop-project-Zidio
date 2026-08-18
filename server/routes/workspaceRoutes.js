'use strict';

const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const ROLES = require('../utils/roles');
const { getCurrentWorkspace, updateWorkspace, getMembers, updateMemberRole, removeMember } = require('../controllers/workspaceController');

router.use(protect);

router.get('/current', getCurrentWorkspace);
router.put('/current', requireRole(ROLES.ADMIN), updateWorkspace);
router.get('/members', getMembers);
router.put('/members/:id/role', requireRole(ROLES.ADMIN), updateMemberRole);
router.delete('/members/:id', requireRole(ROLES.ADMIN), removeMember);

module.exports = router;
