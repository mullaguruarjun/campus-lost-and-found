const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * protect() - Verify login token and load user from MongoDB.
 */
const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (!token || scheme.toLowerCase() !== 'bearer') {
    throw ApiError.unauthorized('Sign in to continue.');
  }

  let payload;

  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    const message =
      error.name === 'TokenExpiredError'
        ? 'Your session has expired. Please sign in again.'
        : 'Your session is not valid. Please sign in again.';

    throw new ApiError(401, 'INVALID_TOKEN', message);
  }

  const user = await User.findById(payload.id);

  if (!user || !user.isActive) {
    throw ApiError.unauthorized(
      'This account is no longer active.'
    );
  }

  req.user = user;

  return next();
});

/**
 * adminOnly() - Allow only administrator accounts.
 */
function adminOnly(req, res, next) {
  if (!req.user) {
    return next(ApiError.unauthorized());
  }

  console.log('Admin authentication check:');
  console.log('Email:', req.user.email);
  console.log('Role:', req.user.role);

  if (req.user.role !== 'admin') {
    return next(
      ApiError.forbidden(
        'Administrator access required. Your current role is: ' +
        req.user.role
      )
    );
  }

  return next();
}

/**
 * optionalAuth() - Allow public routes with optional login.
 */
const optionalAuth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (!token || scheme.toLowerCase() !== 'bearer') {
    return next();
  }

  try {
    const payload = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    const user = await User.findById(payload.id);

    if (user && user.isActive) {
      req.user = user;
    }
  } catch (error) {
    // Ignore invalid tokens on public routes.
  }

  return next();
});

module.exports = {
  protect,
  adminOnly,
  optionalAuth
};