const express = require('express');
const {
  listNotifications,
  markRead,
  markAllRead,
} = require('../controllers/notificationController');
const { protect } = require('../middleware/auth');
const { validateObjectId } = require('../middleware/validate');
const requireDb = require('../middleware/requireDb');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.use(protect, requireDb);

router.get('/', asyncHandler(listNotifications));
router.patch('/read-all', asyncHandler(markAllRead));
router.patch('/:id/read', validateObjectId('id'), asyncHandler(markRead));

module.exports = router;
