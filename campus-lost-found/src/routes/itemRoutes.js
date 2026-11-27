const express = require('express');
const {
  listItems,
  getItem,
  createItem,
  updateItem,
  updateStatus,
  deleteItem,
  myItems,
  getMeta,
} = require('../controllers/itemController');
const { createClaim } = require('../controllers/claimController');
const { protect, optionalAuth } = require('../middleware/auth');
const {
  validateItemCreate,
  validateItemUpdate,
  validateStatus,
  validateClaim,
  validateObjectId,
} = require('../middleware/validate');
const { handleUpload } = require('../middleware/upload');
const requireDb = require('../middleware/requireDb');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

/** Literal paths are declared before "/:id" so they are never swallowed by it. */
router.get('/meta', getMeta);
router.get('/', requireDb, asyncHandler(listItems));
router.get('/user/mine', protect, asyncHandler(myItems));

router.get('/:id', validateObjectId('id'), requireDb, optionalAuth, asyncHandler(getItem));

router.post(
  '/',
  protect,
  handleUpload,
  validateItemCreate,
  requireDb,
  asyncHandler(createItem)
);

router.patch('/:id', protect, validateObjectId('id'), validateItemUpdate, requireDb, asyncHandler(updateItem));
router.patch('/:id/status', protect, validateObjectId('id'), validateStatus, requireDb, asyncHandler(updateStatus));
router.delete('/:id', protect, validateObjectId('id'), requireDb, asyncHandler(deleteItem));

/** Nested: a claim always belongs to an item. */
router.post(
  '/:id/claims',
  protect,
  validateObjectId('id'),
  validateClaim,
  requireDb,
  asyncHandler(createClaim)
);

module.exports = router;
