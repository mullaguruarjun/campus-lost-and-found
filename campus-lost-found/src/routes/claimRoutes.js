const express = require('express');
const {
  myClaims,
  receivedClaims,
  getClaim,
  decideClaim,
  withdrawClaim,
} = require('../controllers/claimController');
const { protect } = require('../middleware/auth');
const { validateDecision, validateObjectId } = require('../middleware/validate');
const requireDb = require('../middleware/requireDb');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get('/mine', protect, asyncHandler(myClaims));
router.get('/received', protect, asyncHandler(receivedClaims));
router.get('/:id', protect, validateObjectId('id'), requireDb, asyncHandler(getClaim));
router.patch('/:id', protect, validateObjectId('id'), validateDecision, requireDb, asyncHandler(decideClaim));
router.delete('/:id', protect, validateObjectId('id'), requireDb, asyncHandler(withdrawClaim));

module.exports = router;
