const path = require('path');
const ApiError = require('../utils/ApiError');

function notFound(req, res, next) {
  if (req.originalUrl.startsWith('/api')) {
    return next(ApiError.notFound(`No API route matches ${req.method} ${req.originalUrl}`));
  }
  return res.status(404).sendFile(path.join(__dirname, '..', '..', 'public', '404.html'));
}

/* eslint-disable no-unused-vars */
function errorHandler(error, req, res, next) {
  let statusCode = error.statusCode || 500;
  let code = error.code || 'INTERNAL_ERROR';
  let message = error.message || 'Something went wrong on our side.';
  let details = error.details || [];

  if (error.name === 'ValidationError' && error.errors) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Please correct the highlighted fields.';
    details = Object.values(error.errors).map((entry) => ({
      field: entry.path,
      message: entry.message,
    }));
  } else if (error.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = `"${error.value}" is not a valid identifier.`;
  } else if (error.code === 11000) {
    statusCode = 409;
    const field = Object.keys(error.keyValue || error.keyPattern || {})[0] || 'field';
    code = 'DUPLICATE';
    message =
      field === 'email'
        ? 'An account with that email already exists.'
        : 'That record already exists.';
    details = [{ field, message }];
  }

  if (statusCode >= 500 && code !== 'DB_UNAVAILABLE') {
    console.error('[error]', req.method, req.originalUrl, '-', error.stack || error.message);
  }

  res.status(statusCode).json({
    success: false,
    error: { code, message, details },
    requestId: req.requestId,
  });
}

module.exports = { notFound, errorHandler };
