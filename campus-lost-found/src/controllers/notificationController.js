const Notification = require('../models/Notification');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

/** GET /api/notifications */
const listNotifications = asyncHandler(async (req, res) => {
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));

  const [notifications, unread] = await Promise.all([
    Notification.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('item', 'title type status'),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);

  res.json({ success: true, data: { notifications, unread } });
});

/** PATCH /api/notifications/:id/read */
const markRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { read: true },
    { new: true }
  );
  if (!notification) throw ApiError.notFound('That notification was not found.');

  const unread = await Notification.countDocuments({ user: req.user._id, read: false });
  res.json({ success: true, data: { notification, unread } });
});

/** PATCH /api/notifications/read-all */
const markAllRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany(
    { user: req.user._id, read: false },
    { read: true }
  );
  res.json({ success: true, data: { updated: result.modifiedCount, unread: 0 } });
});

module.exports = { listNotifications, markRead, markAllRead };
