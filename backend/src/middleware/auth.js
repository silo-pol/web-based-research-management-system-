const jwt = require('jsonwebtoken');
const prisma = require('../config/database');

const JWT_SECRET = process.env.JWT_SECRET || 'researchhub-secret-change-in-production';

/**
 * Verifies the Bearer token in the Authorization header.
 * Attaches req.user = { id, role, name, email } on success.
 */
async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ ok: false, error: 'No authentication token provided.', code: 'UNAUTHORIZED' });
  }

  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    // Re-validate user is still active
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, name: true, email: true, role: true, status: true },
    });
    if (!user || user.status !== 'Active') {
      return res.status(401).json({ ok: false, error: 'Account not found or inactive.', code: 'UNAUTHORIZED' });
    }
    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ ok: false, error: 'Session expired. Please sign in again.', code: 'TOKEN_EXPIRED' });
    }
    return res.status(401).json({ ok: false, error: 'Invalid authentication token.', code: 'INVALID_TOKEN' });
  }
}

/**
 * Role-based access control. Pass one or more allowed roles.
 * Usage: authorize('admin', 'sysadmin')
 */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ ok: false, error: 'Authentication required.', code: 'UNAUTHORIZED' });
    }
    if (roles.length && !roles.includes(req.user.role)) {
      return res.status(403).json({ ok: false, error: "You don't have permission to perform this action.", code: 'FORBIDDEN' });
    }
    next();
  };
}

function signToken(userId) {
  return jwt.sign({ sub: userId }, JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

module.exports = { authenticate, authorize, signToken };
