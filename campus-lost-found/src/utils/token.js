const jwt = require('jsonwebtoken');

/**
 * The token carries only the id and role. Everything else is read fresh from the
 * database on each request, so a revoked account stops working immediately.
 */
function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set in .env');

  return jwt.sign(
    { id: String(user._id), role: user.role },
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

module.exports = { signToken };
