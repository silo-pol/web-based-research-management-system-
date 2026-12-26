const prisma = require('../config/database');
const { success, error, notFound } = require('../utils/response');
const { createNotification, createAuditLog } = require('../utils/notifications');

/**
 * Department reports: a direct communication channel between advisors /
 * examiners and department administrators. Students have no access.
 *
 * - advisor/examiner: create a report, list and read their own, reply.
 * - admin/sysadmin:   list all (filterable), read, reply, change status.
 */

const CATEGORIES = [
  'assessment_issue',
  'student_group_issue',
  'schedule_defense',
  'document_problem',
  'other',
];
const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const STATUSES = ['open', 'in_progress', 'resolved'];
const SENDER_ROLES = ['advisor', 'examiner'];
const ADMIN_ROLES = ['admin', 'sysadmin'];

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  department: true,
  idNumber: true,
  avatarColor: true,
};

const REPORT_INCLUDE = {
  sender: { select: USER_SELECT },
  project: {
    select: {
      id: true,
      title: true,
      phase: true,
      status: true,
      department: true,
      advisorId: true,
      examinerId: true,
    },
  },
  replies: {
    orderBy: { createdAt: 'asc' },
    include: { author: { select: USER_SELECT } },
  },
};

const cleanText = (value, max) => String(value || '').trim().slice(0, max);
const isAdmin = (user) => ADMIN_ROLES.includes(user.role);

async function findAccessibleReport(req, id) {
  const report = await prisma.departmentReport.findUnique({
    where: { id },
    include: REPORT_INCLUDE,
  });
  if (!report) return { report: null, status: 404 };
  if (!isAdmin(req.user) && report.senderId !== req.user.id) {
    return { report: null, status: 403 };
  }
  return { report, status: 200 };
}

async function listDepartmentReports(req, res, next) {
  try {
    if (!isAdmin(req.user) && !SENDER_ROLES.includes(req.user.role)) {
      return error(res, "You don't have permission to view department reports.", 'FORBIDDEN', 403);
    }

    const where = {};
    if (!isAdmin(req.user)) where.senderId = req.user.id;

    const { status, category, priority } = req.query || {};
    if (status && STATUSES.includes(status)) where.status = status;
    if (category && CATEGORIES.includes(category)) where.category = category;
    if (priority && PRIORITIES.includes(priority)) where.priority = priority;

    const reports = await prisma.departmentReport.findMany({
      where,
      include: REPORT_INCLUDE,
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
    });

    return success(res, reports);
  } catch (err) {
    next(err);
  }
}

async function getDepartmentReport(req, res, next) {
  try {
    const { report, status } = await findAccessibleReport(req, req.params.id);
    if (!report) {
      return status === 404
        ? notFound(res, 'Department report not found.')
        : error(res, "You don't have permission to view this report.", 'FORBIDDEN', 403);
    }
    return success(res, report);
  } catch (err) {
    next(err);
  }
}

async function createDepartmentReport(req, res, next) {
  try {
    if (!SENDER_ROLES.includes(req.user.role)) {
      return error(
        res,
        'Only advisors and examiners can send reports to the department.',
        'FORBIDDEN',
        403,
      );
    }

    const subject = cleanText(req.body?.subject, 160);
    const message = cleanText(req.body?.message, 5000);
    const category = CATEGORIES.includes(req.body?.category) ? req.body.category : 'other';
    const priority = PRIORITIES.includes(req.body?.priority) ? req.body.priority : 'normal';
    const projectId = req.body?.projectId ? String(req.body.projectId) : null;

    if (!subject) return error(res, 'A subject is required.', 'VALIDATION_ERROR');
    if (!message) return error(res, 'A message is required.', 'VALIDATION_ERROR');

    if (projectId) {
      const project = await prisma.project.findUnique({ where: { id: projectId } });
      if (!project) return notFound(res, 'Related project not found.');
      const assigned =
        (req.user.role === 'advisor' && project.advisorId === req.user.id)
        || (req.user.role === 'examiner' && project.examinerId === req.user.id);
      if (!assigned) {
        return error(
          res,
          'You can only attach a project assigned to you.',
          'FORBIDDEN',
          403,
        );
      }
    }

    const report = await prisma.$transaction(async (tx) => {
      const created = await tx.departmentReport.create({
        data: {
          senderId: req.user.id,
          senderRole: req.user.role,
          subject,
          category,
          priority,
          projectId,
          message,
          status: 'open',
        },
        include: REPORT_INCLUDE,
      });

      const admins = await tx.user.findMany({
        where: { role: 'admin', status: 'Active' },
        select: { id: true },
      });
      for (const admin of admins) {
        await createNotification(
          tx,
          admin.id,
          'department_report',
          `${req.user.name} (${req.user.role}) sent a department report: “${subject}”.`,
          '/app/department-reports',
          projectId,
        );
      }

      await createAuditLog(
        tx,
        req.user.id,
        'DepartmentReport',
        created.id,
        'CREATE',
        `Sent department report (${category}, ${priority}): ${subject}`,
      );

      return created;
    });

    return success(res, report, 201);
  } catch (err) {
    next(err);
  }
}

async function replyToDepartmentReport(req, res, next) {
  try {
    const body = cleanText(req.body?.body, 5000);
    if (!body) return error(res, 'A reply message is required.', 'VALIDATION_ERROR');

    const { report, status } = await findAccessibleReport(req, req.params.id);
    if (!report) {
      return status === 404
        ? notFound(res, 'Department report not found.')
        : error(res, "You don't have permission to reply to this report.", 'FORBIDDEN', 403);
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.departmentReportReply.create({
        data: { reportId: report.id, authorId: req.user.id, body },
      });

      // An admin reply moves an untouched report into progress.
      const nextStatus =
        isAdmin(req.user) && report.status === 'open' ? 'in_progress' : report.status;

      const saved = await tx.departmentReport.update({
        where: { id: report.id },
        data: { status: nextStatus },
        include: REPORT_INCLUDE,
      });

      if (isAdmin(req.user)) {
        await createNotification(
          tx,
          report.senderId,
          'department_report',
          `Department admin replied to your report: “${report.subject}”.`,
          '/app/department-reports',
          report.projectId,
        );
      } else {
        const admins = await tx.user.findMany({
          where: { role: 'admin', status: 'Active' },
          select: { id: true },
        });
        for (const admin of admins) {
          await createNotification(
            tx,
            admin.id,
            'department_report',
            `${req.user.name} replied on department report: “${report.subject}”.`,
            '/app/department-reports',
            report.projectId,
          );
        }
      }

      await createAuditLog(
        tx,
        req.user.id,
        'DepartmentReport',
        report.id,
        'UPDATE',
        `Replied to department report: ${report.subject}`,
      );

      return saved;
    });

    return success(res, updated);
  } catch (err) {
    next(err);
  }
}

async function updateDepartmentReportStatus(req, res, next) {
  try {
    if (!isAdmin(req.user)) {
      return error(
        res,
        'Only department administrators can change a report status.',
        'FORBIDDEN',
        403,
      );
    }

    const status = req.body?.status;
    if (!STATUSES.includes(status)) {
      return error(res, 'Choose a valid report status.', 'VALIDATION_ERROR');
    }

    const existing = await prisma.departmentReport.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) return notFound(res, 'Department report not found.');

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.departmentReport.update({
        where: { id: existing.id },
        data: {
          status,
          resolvedAt: status === 'resolved' ? new Date() : null,
        },
        include: REPORT_INCLUDE,
      });

      await createNotification(
        tx,
        existing.senderId,
        'department_report',
        `Your department report “${existing.subject}” is now ${status.replace('_', ' ')}.`,
        '/app/department-reports',
        existing.projectId,
      );

      await createAuditLog(
        tx,
        req.user.id,
        'DepartmentReport',
        existing.id,
        'UPDATE',
        `Marked department report ${status}: ${existing.subject}`,
      );

      return saved;
    });

    return success(res, updated);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listDepartmentReports,
  getDepartmentReport,
  createDepartmentReport,
  replyToDepartmentReport,
  updateDepartmentReportStatus,
};
