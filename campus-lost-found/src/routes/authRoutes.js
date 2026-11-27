const express = require('express');
const rateLimit = require('express-rate-limit');
const { register, login, me, updateMe, logout } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { validateRegister, validateLogin, validateProfileUpdate } = require('../middleware/validate');
const requireDb = require('../middleware/requireDb');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

/** Brute-force protection: 20 auth attempts per IP per 15 minutes. */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many attempts. Please wait a few minutes and try again.',
      details: [],
    },
  },
});

router.post('/register', authLimiter, validateRegister, requireDb, asyncHandler(register));
router.post('/login', authLimiter, validateLogin, requireDb, asyncHandler(login));
router.get('/me', protect, asyncHandler(me));
router.patch('/me', protect, validateProfileUpdate, asyncHandler(updateMe));
router.post('/logout', protect, asyncHandler(logout));

module.exports = router;
