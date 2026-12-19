/**
 * Standardized API response helpers.
 * All responses follow the shape: { ok, data } or { ok, error, code }
 */

function success(res, data, status = 200) {
  return res.status(status).json({ ok: true, data });
}

function error(res, message, code = 'BAD_REQUEST', status = 400) {
  return res.status(status).json({ ok: false, error: message, code });
}

function notFound(res, msg = 'Resource not found') {
  return res.status(404).json({ ok: false, error: msg, code: 'NOT_FOUND' });
}

module.exports = { success, error, notFound };
