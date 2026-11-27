const mongoose = require('mongoose');
const ApiError = require('../utils/ApiError');

/**
 * requireDb — mounted after the validators so a malformed request still gets its
 * 400 even when the database is down. Anything that needs MongoDB answers 503
 * with an actionable message instead of hanging on a buffered query.
 */
module.exports = function requireDb(req, res, next) {
  if (mongoose.connection.readyState === 1) return next();
  return next(
    ApiError.unavailable(
      'The database is not connected. Start MongoDB (or fix MONGO_URI) and try again.'
    )
  );
};
