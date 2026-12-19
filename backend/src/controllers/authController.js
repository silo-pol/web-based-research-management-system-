const bcrypt = require('bcryptjs');
const prisma = require('../config/database');
const { signToken } = require('../middleware/auth');
const { success, error } = require('../utils/response');
const { createAuditLog } = require('../utils/notifications');
const { safeUser } = require('../utils/mappers');

const USER_SELECT = {
  id: true, name: true, email: true, role: true, department: true,
  idNumber: true, phone: true, status: true, avatarColor: true,
  expertise: true, capacity: true, preferences: true, lastLogin: true, createdAt: true,
};

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return error(res, 'Email and password are required.', 'VALIDATION_ERROR');
    }

    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
    if (!user) {
      return error(res, 'Invalid email or password.', 'INVALID_CREDENTIALS', 401);
    }

    if (user.status !== 'Active') {
      return error(res, 'Your account is inactive. Please contact an administrator.', 'ACCOUNT_INACTIVE', 403);
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return error(res, 'Invalid email or password.', 'INVALID_CREDENTIALS', 401);
    }

    // Update lastLogin
    await prisma.user.update({ where: { id: user.id }, data: { lastLogin: new Date() } });

    const token = signToken(user.id);

    await createAuditLog(prisma, user.id, 'Session', user.id, 'LOGIN', 'User logged in');

    const { password: _pw, ...safeUserData } = user;
    safeUserData.lastLogin = new Date();

    return success(res, { user: safeUserData, token });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    await createAuditLog(prisma, req.user.id, 'Session', req.user.id, 'LOGOUT', 'User logged out');
    return success(res, { message: 'Logged out successfully.' });
  } catch (err) {
    next(err);
  }
}

async function me(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: USER_SELECT,
    });
    if (!user) return error(res, 'User not found.', 'NOT_FOUND', 404);
    return success(res, user);
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return error(res, 'Current and new passwords are required.', 'VALIDATION_ERROR');
    }
    if (newPassword.length < 6) {
      return error(res, 'New password must be at least 6 characters.', 'VALIDATION_ERROR');
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) {
      return error(res, 'Current password is incorrect.', 'INVALID_CREDENTIALS', 401);
    }

    const hashed = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({ where: { id: req.user.id }, data: { password: hashed } });

    await createAuditLog(prisma, req.user.id, 'User', req.user.id, 'UPDATE', 'Password changed');

    return success(res, { message: 'Password changed successfully.' });
  } catch (err) {
    next(err);
  }
}

module.exports = { login, logout, me, changePassword };
