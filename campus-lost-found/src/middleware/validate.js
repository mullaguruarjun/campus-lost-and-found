const mongoose = require('mongoose');
const ApiError = require('../utils/ApiError');
const { CATEGORIES, LOCATIONS, STATUSES } = require('../models/Item');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CATEGORY_VALUES = CATEGORIES.map((c) => c.value);
const LOCATION_VALUES = LOCATIONS.map((l) => l.value);

/** Collects field errors, then throws one 400 with the whole list. */
function check(details) {
  if (details.length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please correct the highlighted fields.', details);
  }
}

function isBlank(value) {
  return value === undefined || value === null || String(value).trim() === '';
}

function str(body, field) {
  return typeof body[field] === 'string' ? body[field].trim() : body[field];
}

function validateRegister(req, res, next) {
  const details = [];
  const name = str(req.body, 'name');
  const email = str(req.body, 'email');
  const password = str(req.body, 'password');

  if (isBlank(name)) details.push({ field: 'name', message: 'Name is required.' });
  else if (name.length < 2) details.push({ field: 'name', message: 'Name must be at least 2 characters.' });
  else if (name.length > 60) details.push({ field: 'name', message: 'Name must be 60 characters or fewer.' });

  if (isBlank(email)) details.push({ field: 'email', message: 'Email is required.' });
  else if (!EMAIL_RE.test(email)) details.push({ field: 'email', message: 'Enter a valid email address.' });

  if (isBlank(password)) details.push({ field: 'password', message: 'Password is required.' });
  else if (password.length < 8) details.push({ field: 'password', message: 'Password must be at least 8 characters.' });
  else if (password.length > 72) details.push({ field: 'password', message: 'Password must be 72 characters or fewer.' });

  try {
    check(details);
  } catch (error) {
    return next(error);
  }
  req.body = { ...req.body, name, email, password };
  return next();
}

function validateLogin(req, res, next) {
  const details = [];
  const email = str(req.body, 'email');
  const password = str(req.body, 'password');

  if (isBlank(email)) details.push({ field: 'email', message: 'Email is required.' });
  else if (!EMAIL_RE.test(email)) details.push({ field: 'email', message: 'Enter a valid email address.' });
  if (isBlank(password)) details.push({ field: 'password', message: 'Password is required.' });

  try {
    check(details);
  } catch (error) {
    return next(error);
  }
  req.body = { ...req.body, email, password };
  return next();
}

function validateProfileUpdate(req, res, next) {
  const details = [];
  if (req.body.name !== undefined) {
    const name = str(req.body, 'name');
    if (isBlank(name) || String(name).length < 2) {
      details.push({ field: 'name', message: 'Name must be at least 2 characters.' });
    }
  }
  if (req.body.password !== undefined && String(req.body.password).length < 8) {
    details.push({ field: 'password', message: 'Password must be at least 8 characters.' });
  }
  try {
    check(details);
  } catch (error) {
    return next(error);
  }
  return next();
}

function validateItemPayload(body, { partial = false } = {}) {
  const details = [];
  const has = (field) => body[field] !== undefined;

  if (!partial || has('type')) {
    const type = str(body, 'type');
    if (!['lost', 'found'].includes(type)) {
      details.push({ field: 'type', message: 'Choose whether the item was lost or found.' });
    }
  }

  if (!partial || has('title')) {
    const title = str(body, 'title');
    if (isBlank(title)) details.push({ field: 'title', message: 'A short title is required.' });
    else if (String(title).length < 3) details.push({ field: 'title', message: 'Title must be at least 3 characters.' });
    else if (String(title).length > 90) details.push({ field: 'title', message: 'Title must be 90 characters or fewer.' });
  }

  if (!partial || has('description')) {
    const description = str(body, 'description');
    if (isBlank(description)) details.push({ field: 'description', message: 'A description is required.' });
    else if (String(description).length < 20) {
      details.push({ field: 'description', message: 'Description must be at least 20 characters.' });
    } else if (String(description).length > 1000) {
      details.push({ field: 'description', message: 'Description must be 1000 characters or fewer.' });
    }
  }

  if (!partial || has('category')) {
    if (!CATEGORY_VALUES.includes(str(body, 'category'))) {
      details.push({ field: 'category', message: 'Choose a category from the list.' });
    }
  }

  if (!partial || has('location')) {
    if (!LOCATION_VALUES.includes(str(body, 'location'))) {
      details.push({ field: 'location', message: 'Choose a campus location from the list.' });
    }
  }

  if (!partial || has('eventDate')) {
    const raw = body.eventDate;
    const date = new Date(raw);
    if (isBlank(raw) || Number.isNaN(date.getTime())) {
      details.push({ field: 'eventDate', message: 'Choose the date the item was lost or found.' });
    } else if (date.getTime() > Date.now() + 86400000) {
      details.push({ field: 'eventDate', message: 'The date cannot be in the future.' });
    } else if (date.getFullYear() < 2000) {
      details.push({ field: 'eventDate', message: 'Choose a date from this century.' });
    }
  }

  if (has('privateDetails') && String(body.privateDetails).length > 500) {
    details.push({ field: 'privateDetails', message: 'Private details must be 500 characters or fewer.' });
  }

  if (has('contactPreference') && !['in-app', 'email'].includes(body.contactPreference)) {
    details.push({ field: 'contactPreference', message: 'Choose a contact preference.' });
  }

  if (has('accuracyConfirmed') && String(body.accuracyConfirmed) !== 'true') {
    details.push({ field: 'accuracyConfirmed', message: 'Confirm that the report is accurate.' });
  }

  return details;
}

function validateItemCreate(req, res, next) {
  const details = validateItemPayload(req.body);
  try {
    check(details);
  } catch (error) {
    return next(error);
  }
  return next();
}

function validateItemUpdate(req, res, next) {
  const details = validateItemPayload(req.body, { partial: true });
  try {
    check(details);
  } catch (error) {
    return next(error);
  }
  return next();
}

function validateStatus(req, res, next) {
  const status = str(req.body, 'status');
  if (!STATUSES.includes(status)) {
    return next(
      ApiError.badRequest('Please correct the highlighted fields.', [
        { field: 'status', message: 'Choose a valid status.' },
      ])
    );
  }
  return next();
}

function validateClaim(req, res, next) {
  const details = [];
  const message = str(req.body, 'message');
  if (isBlank(message)) details.push({ field: 'message', message: 'Tell the reporter why this is your item.' });
  else if (String(message).length < 20) details.push({ field: 'message', message: 'Message must be at least 20 characters.' });
  else if (String(message).length > 600) details.push({ field: 'message', message: 'Message must be 600 characters or fewer.' });

  try {
    check(details);
  } catch (error) {
    return next(error);
  }
  return next();
}

function validateDecision(req, res, next) {
  const action = str(req.body, 'action');
  if (!['approve', 'reject'].includes(action)) {
    return next(
      ApiError.badRequest('Please correct the highlighted fields.', [
        { field: 'action', message: 'Choose approve or reject.' },
      ])
    );
  }
  return next();
}

/** Rejects a malformed :id before it reaches MongoDB (CastError avoided). */
function validateObjectId(param = 'id') {
  return (req, res, next) => {
    const value = req.params[param];
    if (!mongoose.Types.ObjectId.isValid(value)) {
      return next(ApiError.badRequest('Please correct the highlighted fields.', [
        { field: param, message: `"${value}" is not a valid identifier.` },
      ]));
    }
    return next();
  };
}

module.exports = {
  validateRegister,
  validateLogin,
  validateProfileUpdate,
  validateItemCreate,
  validateItemUpdate,
  validateStatus,
  validateClaim,
  validateDecision,
  validateObjectId,
  CATEGORY_VALUES,
  LOCATION_VALUES,
};
