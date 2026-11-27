const Item = require('../models/Item');
const Claim = require('../models/Claim');
const User = require('../models/User');
const Notification = require('../models/Notification');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { CATEGORIES, LOCATIONS } = require('../models/Item');

/** GET /api/admin/stats — live aggregation, no cached numbers. */
const stats = asyncHandler(async (req, res) => {
  const [byStatus, byType, byCategory, byLocation, totals, claimTotals, recentItems] =
    await Promise.all([
      Item.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
      Item.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
      Item.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
      Item.aggregate([
        { $group: { _id: '$location', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 6 },
      ]),
      Item.countDocuments(),
      Claim.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Item.find().sort({ createdAt: -1 }).limit(6).populate('reporter', 'name'),
    ]);

  const userCount = await User.countDocuments();
  const statusMap = Object.fromEntries(byStatus.map((row) => [row._id, row.count]));
  const claimMap = Object.fromEntries(claimTotals.map((row) => [row._id, row.count]));
  const label = (list, value) => (list.find((entry) => entry.value === value) || {}).label || value;

  const recovered = statusMap.recovered || 0;

  res.json({
    success: true,
    data: {
      totals: {
        items: totals,
        users: userCount,
        claims: Object.values(claimMap).reduce((sum, n) => sum + n, 0),
        recovered,
        recoveryRate: totals ? Math.round((recovered / totals) * 100) : 0,
      },
      byStatus: Object.entries(statusMap).map(([status, count]) => ({ status, count })),
      byType: byType.map((row) => ({ type: row._id, count: row.count })),
      byCategory: byCategory.map((row) => ({
        category: row._id,
        label: label(CATEGORIES, row._id),
        count: row.count,
      })),
      byLocation: byLocation.map((row) => ({
        location: row._id,
        label: label(LOCATIONS, row._id),
        count: row.count,
      })),
      claims: Object.entries(claimMap).map(([status, count]) => ({ status, count })),
      recentItems: recentItems.map((item) => item.toPublic()),
    },
  });
});

/** GET /api/admin/items — every report, including moderation states. */
const listAllItems = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const filter = {};

  if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
  if (req.query.type) filter.type = req.query.type;
  if (req.query.q) {
    const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: rx }, { description: rx }];
  }

  const [items, total] = await Promise.all([
    Item.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('reporter', 'name email'),
    Item.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      items: items.map((item) => ({
        ...item.toPublic(),
        reporter: { _id: item.reporter._id, name: item.reporter.name, email: item.reporter.email },
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 0 },
    },
  });
});

/** PATCH /api/admin/items/:id — moderation decision with a mandatory reason. */
const moderateItem = asyncHandler(async (req, res) => {
  const { status, reason = '' } = req.body;
  if (!['active', 'rejected', 'expired', 'pending'].includes(status)) {
    throw ApiError.badRequest('Please correct the highlighted fields.', [
      { field: 'status', message: 'Choose a moderation status.' },
    ]);
  }

  const item = await Item.findById(req.params.id);
  if (!item) throw ApiError.notFound('That report no longer exists.');

  item.status = status;
  await item.save();

  await Notification.create({
    user: item.reporter,
    type: 'status',
    title: `Your report was ${status === 'rejected' ? 'rejected' : status}`,
    message: reason
      ? `"${item.title}": ${reason}`
      : `"${item.title}" was updated by a moderator.`,
    item: item._id,
  });

  await item.populate('reporter', 'name email');
  res.json({ success: true, data: { item: item.toPublic() }, message: `Report marked ${status}.` });
});

/** GET /api/admin/claims — the claim review queue. */
const listAllClaims = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;

  const claims = await Claim.find(filter)
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('item', 'title type status')
    .populate('claimant', 'name email');

  res.json({ success: true, data: { claims: claims.map((claim) => claim.toPublic()) } });
});

/** GET /api/admin/users */
const listUsers = asyncHandler(async (req, res) => {
  const users = await User.find().sort({ createdAt: -1 }).limit(100);
  const counts = await Item.aggregate([{ $group: { _id: '$reporter', count: { $sum: 1 } } }]);
  const countMap = Object.fromEntries(counts.map((row) => [String(row._id), row.count]));

  res.json({
    success: true,
    data: {
      users: users.map((user) => ({ ...user.toPublic(), reports: countMap[String(user._id)] || 0 })),
    },
  });
});

/** PATCH /api/admin/users/:id/role */
const setUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!['student', 'admin'].includes(role)) {
    throw ApiError.badRequest('Please correct the highlighted fields.', [
      { field: 'role', message: 'Choose student or admin.' },
    ]);
  }
  if (String(req.params.id) === String(req.user._id)) {
    throw ApiError.conflict('SELF_ROLE', 'You cannot change your own role.');
  }

  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('That account was not found.');

  user.role = role;
  await user.save({ validateBeforeSave: false });

  res.json({ success: true, data: { user: user.toPublic() }, message: `${user.name} is now ${role}.` });
});

/** DELETE /api/admin/items/:id — hard delete with its claims. */
const adminDeleteItem = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.params.id);
  if (!item) throw ApiError.notFound('That report no longer exists.');

  await Promise.all([
    Claim.deleteMany({ item: item._id }),
    Notification.deleteMany({ item: item._id }),
    item.deleteOne(),
  ]);

  res.json({ success: true, data: {}, message: 'Report deleted by moderator.' });
});

module.exports = {
  stats,
  listAllItems,
  moderateItem,
  listAllClaims,
  listUsers,
  setUserRole,
  adminDeleteItem,
};
