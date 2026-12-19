const logger = require('../utils/logger');

function errorHandler(err, req, res, next) {
  const status = err.status || err.statusCode || 500;
  const message = err.message || 'Internal server error';

  logger.error(`${req.method} ${req.path} → ${status}: ${message}`);
  if (err.stack && process.env.NODE_ENV === 'development') {
    logger.debug(err.stack);
  }

  // Prisma-specific errors
  if (err.code === 'P2002') {
    return res.status(409).json({
      ok: false,
      error: 'A record with this information already exists.',
      code: 'DUPLICATE_ENTRY',
    });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({ ok: false, error: 'Record not found.', code: 'NOT_FOUND' });
  }

  res.status(status).json({
    ok: false,
    error: process.env.NODE_ENV === 'production' && status === 500 ? 'Internal server error' : message,
    code: err.code || 'SERVER_ERROR',
  });
}

module.exports = { errorHandler };
