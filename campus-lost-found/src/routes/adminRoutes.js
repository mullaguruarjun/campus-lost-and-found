
const express = require('express');

const {
  stats,
  listAllItems,
  moderateItem,
  listAllClaims,
  listUsers,
  setUserRole,
  adminDeleteItem,
} = require('../controllers/adminController');

const { protect, adminOnly } = require('../middleware/auth');
const { validateObjectId } = require('../middleware/validate');
const requireDb = require('../middleware/requireDb');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

// All admin routes require a valid admin login
router.use(protect, adminOnly, requireDb);

// Admin dashboard
router.get('/dashboard', asyncHandler(stats));

// Original statistics route
router.get('/stats', asyncHandler(stats));

// Manage items
router.get('/items', asyncHandler(listAllItems));
router.patch('/items/:id', validateObjectId('id'), asyncHandler(moderateItem));
router.delete('/items/:id', validateObjectId('id'), asyncHandler(adminDeleteItem));

// Manage claims
router.get('/claims', asyncHandler(listAllClaims));

// Manage users
router.get('/users', asyncHandler(listUsers));
router.patch('/users/:id/role', validateObjectId('id'), asyncHandler(setUserRole));

module.exports = router;
