/**
 * asyncHandler — removes every try/catch from the controllers.
 * Any rejected promise is forwarded to Express' error pipeline.
 */
module.exports = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};
