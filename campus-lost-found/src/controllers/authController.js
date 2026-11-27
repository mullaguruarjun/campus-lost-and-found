const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../utils/token');

/** POST /api/auth/register */
const register = asyncHandler(async (req, res) => {
  const { name, email, password, studentId = '' } = req.body;

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw ApiError.conflict('EMAIL_TAKEN', 'An account with that email already exists. Try signing in.');
  }

  const user = await User.create({ name, email, password, studentId });
  const token = signToken(user);

  res.status(201).json({
    success: true,
    data: { user: user.toPublic(), token },
    message: 'Account created. Welcome aboard.',
  });
});

/** POST /api/auth/login */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  const valid = user ? await user.comparePassword(password) : false;

  // Same message for unknown email and wrong password: no account enumeration.
  if (!user || !valid) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  if (!user.isActive) {
    throw ApiError.forbidden('This account has been deactivated. Contact the campus office.');
  }

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  res.json({
    success: true,
    data: { user: user.toPublic(), token: signToken(user) },
    message: `Signed in as ${user.name}.`,
  });
});

/** GET /api/auth/me */
const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user.toPublic() } });
});

/** PATCH /api/auth/me */
const updateMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');

  if (req.body.name !== undefined) user.name = req.body.name;
  if (req.body.studentId !== undefined) user.studentId = req.body.studentId;
  if (req.body.phone !== undefined) user.phone = req.body.phone;

  if (req.body.password) {
    if (!req.body.currentPassword) {
      throw ApiError.badRequest('Please correct the highlighted fields.', [
        { field: 'currentPassword', message: 'Enter your current password to change it.' },
      ]);
    }
    const ok = await user.comparePassword(req.body.currentPassword);
    if (!ok) {
      throw ApiError.badRequest('Please correct the highlighted fields.', [
        { field: 'currentPassword', message: 'Current password is incorrect.' },
      ]);
    }
    user.password = req.body.password;
  }

  await user.save();
  res.json({ success: true, data: { user: user.toPublic() }, message: 'Profile updated.' });
});

/**
 * POST /api/auth/logout
 * JWTs are stateless, so the server only acknowledges. The client drops the token.
 */
const logout = asyncHandler(async (req, res) => {
  res.json({ success: true, data: {}, message: 'Signed out.' });
});

module.exports = { register, login, me, updateMe, logout };
