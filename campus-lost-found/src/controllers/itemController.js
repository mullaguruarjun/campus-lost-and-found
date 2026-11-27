const Item = require('../models/Item');
const Claim = require('../models/Claim');
const Notification = require('../models/Notification');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { findMatches } = require('../utils/findMatches');
const { CATEGORIES, LOCATIONS, STATUSES } = require('../models/Item');

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  'date-desc': { eventDate: -1 },
  'date-asc': { eventDate: 1 },
  title: { title: 1 },
};

/** Statuses the public may browse. Moderation states stay private. */
const PUBLIC_STATUSES = ['active', 'claimed', 'recovered'];

/** Allowed status moves. Owners are held to this map; admins may override. */
const TRANSITIONS = {
  pending: ['active', 'rejected'],
  active: ['claimed', 'recovered', 'expired', 'rejected'],
  claimed: ['recovered', 'active', 'expired'],
  recovered: ['active'],
  rejected: ['active'],
  expired: ['active'],
};

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Every word must appear in the title or description (AND of ORs). */
function buildSearch(q) {
  const terms = String(q).trim().split(/\s+/).filter(Boolean).slice(0, 6).map(escapeRegex);
  if (!terms.length) return null;
  return {
    $and: terms.map((term) => {
      const rx = new RegExp(term, 'i');
      return { $or: [{ title: rx }, { description: rx }] };
    }),
  };
}

function parseDate(value, endOfDay = false) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if (endOfDay) date.setHours(23, 59, 59, 999);
  return date;
}

async function notify(userId, payload) {
  if (!userId) return;
  await Notification.create({ user: userId, ...payload });
}

/** Reusable matcher: opposite-type public listings, narrowed by category first. */
async function findMatchesFor(item, limit = 5) {
  const candidates = await Item.find({
    _id: { $ne: item._id },
    type: item.type === 'lost' ? 'found' : 'lost',
    status: { $in: PUBLIC_STATUSES },
    $or: [
      { category: item.category },
      { title: new RegExp(escapeRegex(String(item.title).split(/\s+/)[0] || ''), 'i') },
    ],
  })
    .sort({ createdAt: -1 })
    .limit(40)
    .populate('reporter', 'name');

  return findMatches(item, candidates, { limit }).map((entry) => ({
    score: entry.score,
    sharedKeywords: entry.sharedKeywords,
    item: entry.item.toPublic(),
  }));
}

/** GET /api/items — public search, filter, sort, paginate. */
const listItems = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));
  const sort = SORTS[req.query.sort] ? req.query.sort : 'newest';

  const filter = {};

  const status = String(req.query.status || 'active');
  if (status === 'all') filter.status = { $in: PUBLIC_STATUSES };
  else if (PUBLIC_STATUSES.includes(status)) filter.status = status;
  else filter.status = 'active';

  if (['lost', 'found'].includes(req.query.type)) filter.type = req.query.type;
  if (req.query.category) filter.category = String(req.query.category);
  if (req.query.location) filter.location = String(req.query.location);

  const from = parseDate(req.query.from);
  const to = parseDate(req.query.to, true);
  if (from || to) {
    filter.eventDate = {};
    if (from) filter.eventDate.$gte = from;
    if (to) filter.eventDate.$lte = to;
  }

  if (req.query.reporter) filter.reporter = req.query.reporter;

  const search = req.query.q ? buildSearch(req.query.q) : null;
  if (search) Object.assign(filter, search);

  const [items, total] = await Promise.all([
    Item.find(filter)
      .sort(SORTS[sort])
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('reporter', 'name'),
    Item.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      items: items.map((item) => item.toPublic()),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit) || 0,
      },
      appliedFilters: { ...req.query },
    },
  });
});

/** GET /api/items/meta — controlled vocabularies for the forms. */
const getMeta = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: {
      categories: CATEGORIES,
      locations: LOCATIONS,
      statuses: STATUSES,
    },
  });
});

/** GET /api/items/user/mine — the signed-in student's reports + counts. */
const myItems = asyncHandler(async (req, res) => {
  const items = await Item.find({ reporter: req.user._id })
    .sort({ createdAt: -1 })
    .populate('reporter', 'name');

  const counts = {
    total: items.length,
    active: items.filter((i) => i.status === 'active').length,
    claimed: items.filter((i) => i.status === 'claimed').length,
    recovered: items.filter((i) => i.status === 'recovered').length,
    pending: items.filter((i) => i.status === 'pending').length,
    rejected: items.filter((i) => i.status === 'rejected').length,
  };

  const incoming = await Claim.countDocuments({
    item: { $in: items.map((i) => i._id) },
    status: 'pending',
  });

  res.json({
    success: true,
    data: { items: items.map((item) => item.toPublic()), counts, incomingClaims: incoming },
  });
});

/** GET /api/items/:id — detail + suggested matches. */
const getItem = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.params.id).populate('reporter', 'name');
  if (!item) throw ApiError.notFound('That report no longer exists.');

  const isOwner = Boolean(req.user && String(item.reporter._id) === String(req.user._id));
  const isAdmin = Boolean(req.user && req.user.role === 'admin');

  if (!PUBLIC_STATUSES.includes(item.status) && !isOwner && !isAdmin) {
    throw ApiError.notFound('That report is not available.');
  }

  // View counter: fire-and-forget, never blocks the response.
  Item.updateOne({ _id: item._id }, { $inc: { views: 1 } }).catch(() => {});

  const matches = PUBLIC_STATUSES.includes(item.status) ? await findMatchesFor(item, 4) : [];

  let myClaim = null;
  let claimCount = 0;
  if (isOwner || isAdmin) {
    claimCount = await Claim.countDocuments({ item: item._id, status: { $ne: 'withdrawn' } });
  }
  if (req.user) {
    const existing = await Claim.findOne({ item: item._id, claimant: req.user._id });
    if (existing) {
      myClaim = {
        _id: existing._id,
        status: existing.status,
        createdAt: existing.createdAt,
        message: existing.message,
      };
    }
  }

  res.json({
    success: true,
    data: {
      item: item.toPublic(),
      matches,
      isOwner,
      canClaim:
        Boolean(req.user) &&
        !isOwner &&
        PUBLIC_STATUSES.includes(item.status) &&
        !myClaim,
      claimCount,
      myClaim,
    },
  });
});

/** POST /api/items — create a report, then alert both sides of any match. */
const createItem = asyncHandler(async (req, res) => {
  const payload = {
    reporter: req.user._id,
    type: req.body.type,
    title: req.body.title,
    description: req.body.description,
    category: req.body.category,
    location: req.body.location,
    eventDate: new Date(req.body.eventDate),
    contactPreference: req.body.contactPreference || 'in-app',
    image: req.file ? `/uploads/${req.file.filename}` : '',
    status: 'active',
  };

  if (req.body.privateDetails) payload.privateDetails = req.body.privateDetails;

  const item = await Item.create(payload);
  await item.populate('reporter', 'name');

  const matches = await findMatchesFor(item, 5);

  // Tell the new reporter what already exists…
  if (matches.length) {
    await notify(req.user._id, {
      type: 'match',
      title: `${matches.length} possible ${matches.length === 1 ? 'match' : 'matches'} found`,
      message: `We found listings that may be your "${item.title}". Open your report to review them.`,
      item: item._id,
    });
  }

  // …and tell the other reporters a new report appeared.
  await Promise.all(
    matches.slice(0, 3).map((match) =>
      notify(match.item.reporter._id || match.item.reporter, {
        type: 'match',
        title: 'A new report may match yours',
        message: `"${item.title}" was just reported and looks like your listing.`,
        item: item._id,
      })
    )
  );

  res.status(201).json({
    success: true,
    data: { item: item.toPublic(), matches },
    message: `Report published. Reference ${String(item._id).slice(-6).toUpperCase()}.`,
  });
});

/** PATCH /api/items/:id — owner (or admin) edits permitted fields. */
const updateItem = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.params.id);
  if (!item) throw ApiError.notFound('That report no longer exists.');

  const isOwner = String(item.reporter) === String(req.user._id);
  if (!isOwner && req.user.role !== 'admin') {
    throw ApiError.forbidden('You can only edit your own reports.');
  }
  if (['recovered', 'rejected'].includes(item.status)) {
    throw ApiError.conflict('LOCKED', 'A closed report cannot be edited. Reopen it first.');
  }

  const editable = ['title', 'description', 'category', 'location', 'eventDate', 'contactPreference', 'privateDetails'];
  editable.forEach((field) => {
    if (req.body[field] !== undefined) {
      item[field] = field === 'eventDate' ? new Date(req.body.eventDate) : req.body[field];
    }
  });
  if (req.body.accuracyConfirmed !== undefined && !isOwner) {
    throw ApiError.forbidden('Only the reporter can confirm accuracy.');
  }

  await item.save();
  await item.populate('reporter', 'name');

  res.json({ success: true, data: { item: item.toPublic() }, message: 'Report updated.' });
});

/** PATCH /api/items/:id/status — lifecycle moves, validated server-side. */
const updateStatus = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.params.id);
  if (!item) throw ApiError.notFound('That report no longer exists.');

  const isOwner = String(item.reporter) === String(req.user._id);
  const isAdmin = req.user.role === 'admin';
  if (!isOwner && !isAdmin) throw ApiError.forbidden('You can only change your own reports.');

  const next = req.body.status;
  if (next === item.status) {
    throw ApiError.conflict('NO_CHANGE', `This report is already marked "${next}".`);
  }

  const allowed = TRANSITIONS[item.status] || [];
  if (!isAdmin && !allowed.includes(next)) {
    throw ApiError.conflict(
      'INVALID_TRANSITION',
      `A report that is "${item.status}" cannot become "${next}".`
    );
  }

  item.status = next;
  item.resolvedAt = next === 'recovered' ? new Date() : undefined;
  await item.save();

  if (next === 'recovered') {
    const claims = await Claim.find({ item: item._id, status: 'pending' });
    await Claim.updateMany(
      { item: item._id, status: 'pending' },
      { status: 'rejected', decisionNote: 'Item was marked recovered.', decidedAt: new Date() }
    );
    await Promise.all(
      claims.map((claim) =>
        notify(claim.claimant, {
          type: 'status',
          title: 'Report closed',
          message: `"${item.title}" has been marked as recovered.`,
          item: item._id,
        })
      )
    );
  }

  await item.populate('reporter', 'name');
  res.json({ success: true, data: { item: item.toPublic() }, message: `Status set to ${next}.` });
});

/** DELETE /api/items/:id — removes the report and everything attached to it. */
const deleteItem = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.params.id);
  if (!item) throw ApiError.notFound('That report no longer exists.');

  const isOwner = String(item.reporter) === String(req.user._id);
  if (!isOwner && req.user.role !== 'admin') {
    throw ApiError.forbidden('You can only delete your own reports.');
  }

  await Promise.all([
    Claim.deleteMany({ item: item._id }),
    Notification.deleteMany({ item: item._id }),
    item.deleteOne(),
  ]);

  res.json({ success: true, data: {}, message: 'Report deleted.' });
});

module.exports = {
  listItems,
  getItem,
  createItem,
  updateItem,
  updateStatus,
  deleteItem,
  myItems,
  getMeta,
  TRANSITIONS,
};
