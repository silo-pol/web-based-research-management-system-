/**
 * Helpers for creating notifications and audit logs.
 */

async function createNotification(prisma, userId, type, message, link = '', projectId = null) {
  try {
    return await prisma.notification.create({
      data: {
        userId,
        type,
        message,
        link,
        projectId,
      },
    });
  } catch (err) {
    // Non-fatal – log but don't throw
    console.error('[createNotification] Error:', err.message);
  }
}

async function createAuditLog(
  prisma,
  userId,
  entityType,
  entityId,
  action,
  detail = '',
  oldValue = null,
  newValue = null,
) {
  try {
    return await prisma.auditLog.create({
      data: {
        userId,
        entityType,
        entityId,
        action,
        detail,
        oldValue: oldValue !== null ? JSON.stringify(oldValue) : null,
        newValue: newValue !== null ? JSON.stringify(newValue) : null,
      },
    });
  } catch (err) {
    console.error('[createAuditLog] Error:', err.message);
  }
}

module.exports = { createNotification, createAuditLog };
