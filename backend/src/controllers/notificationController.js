const prisma = require('../config/database');
const { success, error, notFound } = require('../utils/response');

async function listNotifications(req, res, next) {
  try {
    const where = { userId: req.user.id };
    if (req.query.unread === 'true') {
      where.isRead = false;
    }

    const notifications = await prisma.notification.findMany({
      where,
      orderBy: { sentDate: 'desc' },
    });

    return success(res, notifications);
  } catch (err) {
    next(err);
  }
}

async function markNotificationRead(req, res, next) {
  try {
    const { id } = req.params;
    const existing = await prisma.notification.findUnique({ where: { id } });
    if (!existing) return notFound(res, 'Notification not found.');
    if (existing.userId !== req.user.id) {
      return error(res, "You don't have permission to modify this notification.", 'FORBIDDEN', 403);
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });

    return success(res, updated);
  } catch (err) {
    next(err);
  }
}

async function markAllNotificationsRead(req, res, next) {
  try {
    const result = await prisma.notification.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true },
    });

    return success(res, { updatedCount: result.count });
  } catch (err) {
    next(err);
  }
}

async function deleteNotification(req, res, next) {
  try {
    const { id } = req.params;
    const existing = await prisma.notification.findUnique({ where: { id } });
    if (!existing) return notFound(res, 'Notification not found.');
    if (existing.userId !== req.user.id) {
      return error(res, "You don't have permission to delete this notification.", 'FORBIDDEN', 403);
    }

    await prisma.notification.delete({ where: { id } });
    return success(res, { id, deleted: true });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
};
