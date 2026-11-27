const Claim = require('../models/Claim');
const Item = require('../models/Item');
const Notification = require('../models/Notification');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

async function notify(userId, payload) {
  if (!userId) return;
  await Notification.create({ user: userId, ...payload });
}

/** POST /api/items/:id/claims — a student claims a found item (or reports a match). */
const createClaim = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.params.id);
  if (!item) throw ApiError.notFound('That report no longer exists.');

  if (String(item.reporter) === String(req.user._id)) {
    throw ApiError.conflict('OWN_ITEM', 'You cannot claim your own report.');
  }
  if (!['active', 'claimed'].includes(item.status)) {
    throw ApiError.conflict('NOT_OPEN', 'This report is closed and no longer accepts claims.');
  }

  const existing = await Claim.findOne({ item: item._id, claimant: req.user._id });
  if (existing) {
    throw ApiError.conflict('ALREADY_CLAIMED', 'You have already sent a claim for this item.');
  }

  const claim = await Claim.create({
    item: item._id,
    claimant: req.user._id,
    message: req.body.message,
    proof: req.body.proof || '',
  });

  if (item.status === 'active') {
    item.status = 'claimed';
    await item.save();
  }

  await notify(item.reporter, {
    type: 'claim',
    title: 'New claim on your report',
    message: `${req.user.name} sent a claim for "${item.title}".`,
    item: item._id,
    claim: claim._id,
  });

  res.status(201).json({
    success: true,
    data: { claim: claim.toPublic() },
    message: 'Claim sent. The reporter will review it.',
  });
});

/** GET /api/claims/mine — claims I have sent. */
const myClaims = asyncHandler(async (req, res) => {
  const claims = await Claim.find({ claimant: req.user._id })
    .sort({ createdAt: -1 })
    .populate('item', 'title type status category image')
    .populate('claimant', 'name email');

  res.json({ success: true, data: { claims: claims.map((claim) => claim.toPublic()) } });
});

/** GET /api/claims/received — claims other people sent on my reports. */
const receivedClaims = asyncHandler(async (req, res) => {
  const myItems = await Item.find({ reporter: req.user._id }).select('_id');
  const claims = await Claim.find({ item: { $in: myItems.map((item) => item._id) } })
    .sort({ createdAt: -1 })
    .populate('item', 'title type status category image')
    .populate('claimant', 'name email');

  res.json({ success: true, data: { claims: claims.map((claim) => claim.toPublic()) } });
});

/** GET /api/claims/:id — full detail including private proof (owner or admin only). */
const getClaim = asyncHandler(async (req, res) => {
  const claim = await Claim.findById(req.params.id)
    .select('+proof')
    .populate('item', 'title type status category image reporter')
    .populate('claimant', 'name email');

  if (!claim) throw ApiError.notFound('That claim no longer exists.');

  const isItemOwner = String(claim.item.reporter) === String(req.user._id);
  const isClaimant = String(claim.claimant._id) === String(req.user._id);
  if (!isItemOwner && !isClaimant && req.user.role !== 'admin') {
    throw ApiError.forbidden('You cannot view this claim.');
  }

  res.json({
    success: true,
    data: {
      claim: { ...claim.toPublic(), proof: isClaimant ? undefined : claim.proof },
      canDecide: isItemOwner || req.user.role === 'admin',
    },
  });
});

/** PATCH /api/claims/:id — the item owner approves or rejects. */
const decideClaim = asyncHandler(async (req, res) => {
  const claim = await Claim.findById(req.params.id).populate('item', 'title reporter status');
  if (!claim) throw ApiError.notFound('That claim no longer exists.');

  const isItemOwner = String(claim.item.reporter) === String(req.user._id);
  if (!isItemOwner && req.user.role !== 'admin') {
    throw ApiError.forbidden('Only the reporter can decide on this claim.');
  }
  if (claim.status !== 'pending') {
    throw ApiError.conflict('ALREADY_DECIDED', `This claim is already ${claim.status}.`);
  }

  const { action, note = '' } = req.body;
  claim.status = action === 'approve' ? 'approved' : 'rejected';
  claim.decisionNote = note;
  claim.decidedAt = new Date();
  await claim.save();

  if (action === 'approve') {
    // One winner: every other pending claim on the item is declined.
    const others = await Claim.find({ item: claim.item._id, _id: { $ne: claim._id }, status: 'pending' });
    await Claim.updateMany(
      { item: claim.item._id, _id: { $ne: claim._id }, status: 'pending' },
      { status: 'rejected', decisionNote: 'Another claim was approved.', decidedAt: new Date() }
    );
    await Promise.all(
      others.map((other) =>
        notify(other.claimant, {
          type: 'decision',
          title: 'Claim declined',
          message: `Another claim was approved for "${claim.item.title}".`,
          item: claim.item._id,
          claim: other._id,
        })
      )
    );

    await Item.updateOne({ _id: claim.item._id }, { status: 'claimed' });
  }

  await notify(claim.claimant, {
    type: 'decision',
    title: action === 'approve' ? 'Claim approved' : 'Claim declined',
    message:
      action === 'approve'
        ? `Your claim for "${claim.item.title}" was approved. Arrange a safe handover in a public campus area.`
        : `Your claim for "${claim.item.title}" was declined.${note ? ` Reason: ${note}` : ''}`,
    item: claim.item._id,
    claim: claim._id,
  });

  res.json({
    success: true,
    data: { claim: claim.toPublic() },
    message: action === 'approve' ? 'Claim approved.' : 'Claim declined.',
  });
});

/** DELETE /api/claims/:id — the claimant withdraws. */
const withdrawClaim = asyncHandler(async (req, res) => {
  const claim = await Claim.findById(req.params.id).populate('item', 'title reporter status');
  if (!claim) throw ApiError.notFound('That claim no longer exists.');

  if (String(claim.claimant) !== String(req.user._id) && req.user.role !== 'admin') {
    throw ApiError.forbidden('You can only withdraw your own claim.');
  }
  if (!['pending', 'approved'].includes(claim.status)) {
    throw ApiError.conflict('NOT_WITHDRAWABLE', `A ${claim.status} claim cannot be withdrawn.`);
  }

  claim.status = 'withdrawn';
  claim.decidedAt = new Date();
  await claim.save();

  // If nothing else is pending, the listing returns to the open pool.
  const remaining = await Claim.countDocuments({
    item: claim.item._id,
    status: { $in: ['pending', 'approved'] },
  });
  if (!remaining && claim.item.status === 'claimed') {
    await Item.updateOne({ _id: claim.item._id }, { status: 'active' });
  }

  res.json({ success: true, data: { claim: claim.toPublic() }, message: 'Claim withdrawn.' });
});

module.exports = { createClaim, myClaims, receivedClaims, getClaim, decideClaim, withdrawClaim };
