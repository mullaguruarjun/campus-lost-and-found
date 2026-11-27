/**
 * sanitize — removes MongoDB operator keys ($gt, $ne, $where …) and dotted paths
 * from every request body/query/params. Blocks operator-injection before any
 * query is built.
 */
function clean(value) {
  if (Array.isArray(value)) return value.map(clean);

  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const output = {};
    for (const [key, raw] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.')) continue;
      output[key] = clean(raw);
    }
    return output;
  }

  return value;
}

module.exports = function sanitize(req, res, next) {
  if (req.body && typeof req.body === 'object') req.body = clean(req.body);
  if (req.params && typeof req.params === 'object') req.params = clean(req.params);
  if (req.query && typeof req.query === 'object') {
    // Express 5 exposes req.query as a getter; assigning is still safe on Express 4.
    const cleanedQuery = clean(req.query);
    Object.keys(req.query).forEach((key) => delete req.query[key]);
    Object.assign(req.query, cleanedQuery);
  }
  return next();
};
