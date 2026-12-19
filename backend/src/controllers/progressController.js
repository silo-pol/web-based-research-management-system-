const prisma = require('../config/database');
const { success, error, notFound } = require('../utils/response');
const { createNotification, createAuditLog } = require('../utils/notifications');
const { mapProgressReport, toPrismaProgressStatus } = require('../utils/mappers');

const MILESTONES = [
  { id: 'requirements', label: 'Requirement Analysis', progress: 15 },
  { id: 'design', label: 'System Design', progress: 35 },
  { id: 'development', label: 'Development', progress: 60 },
  { id: 'testing', label: 'Testing', progress: 80 },
  { id: 'documentation', label: 'Documentation & Deployment', progress: 95 },
];

const REPORT_INTERVAL_DAYS = 14;

function hasProjectAccess(project, user) {
  if (!project || !user) return false;
  if (['admin', 'sysadmin'].includes(user.role)) return true;
  if (user.role === 'student') {
    return project.ownerId === user.id || (project.memberIds || []).includes(user.id);
  }
  if (user.role === 'advisor') return project.advisorId === user.id;
  if (user.role === 'examiner') return project.examinerId === user.id;
  return false;
}

async function listProgressReports(req, res, next) {
  try {
    const where = {};
    if (req.user.role === 'student') {
      where.project = {
        OR: [{ ownerId: req.user.id }, { memberIds: { has: req.user.id } }],
      };
    } else if (req.user.role === 'advisor') {
      where.project = { advisorId: req.user.id };
    } else if (req.user.role === 'examiner') {
      where.project = { examinerId: req.user.id };
    }

    if (req.query.status) {
      const mapped = toPrismaProgressStatus(req.query.status);
      if (mapped) where.status = mapped;
    }

    const reports = await prisma.progressReport.findMany({
      where,
      include: {
        submittedBy: { select: { id: true, name: true, email: true, role: true } },
        reviewedBy: { select: { id: true, name: true, email: true, role: true } },
        project: true,
        document: true,
      },
      orderBy: { reportDate: 'desc' },
    });

    return success(res, reports.map(mapProgressReport));
  } catch (err) {
    next(err);
  }
}

async function getProjectProgressReports(req, res, next) {
  try {
    const { projectId } = req.params;
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) return notFound(res, 'Project not found.');
    if (!hasProjectAccess(project, req.user)) {
      return error(res, "You don't have permission to access this project's reports.", 'FORBIDDEN', 403);
    }

    const reports = await prisma.progressReport.findMany({
      where: { projectId },
      include: {
        submittedBy: { select: { id: true, name: true, email: true, role: true } },
        reviewedBy: { select: { id: true, name: true, email: true, role: true } },
        document: true,
      },
      orderBy: { reportDate: 'desc' },
    });

    return success(res, reports.map(mapProgressReport));
  } catch (err) {
    next(err);
  }
}

async function getProgressReport(req, res, next) {
  try {
    const { id } = req.params;
    const report = await prisma.progressReport.findUnique({
      where: { id },
      include: {
        submittedBy: { select: { id: true, name: true, email: true, role: true } },
        reviewedBy: { select: { id: true, name: true, email: true, role: true } },
        project: true,
        document: true,
      },
    });

    if (!report) return notFound(res, 'Progress report not found.');
    if (!hasProjectAccess(report.project, req.user)) {
      return error(res, "You don't have permission to view this progress report.", 'FORBIDDEN', 403);
    }

    return success(res, mapProgressReport(report));
  } catch (err) {
    next(err);
  }
}

async function submitProgressReport(req, res, next) {
  try {
    const {
      projectId,
      milestone,
      content,
      challenges = '',
      nextSteps = '',
      documentId = null,
    } = req.body;
    const actorId = req.user.id;

    if (!projectId) {
      return error(res, 'projectId is required.', 'VALIDATION_ERROR');
    }
    if (!String(content || '').trim()) {
      return error(res, 'Enter a progress update before submitting.', 'VALIDATION_ERROR');
    }
    if (!String(milestone || '').trim()) {
      return error(res, 'Milestone is required.', 'VALIDATION_ERROR');
    }

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (
      !project
      || (project.ownerId !== actorId && !(project.memberIds || []).includes(actorId))
    ) {
      return error(res, 'Project not found or access denied.', 'FORBIDDEN', 403);
    }

    const latestProposal = await prisma.proposal.findFirst({
      where: { projectId: project.id },
      orderBy: { version: 'desc' },
    });

    if (
      !latestProposal
      || latestProposal.status !== 'Approved'
      || !['Approved', 'In_Progress'].includes(project.status)
      || !project.advisorId
    ) {
      return error(
        res,
        'An approved title and proposal and an assigned advisor are required before submitting progress.',
        'PROPOSAL_GATE',
      );
    }

    const now = new Date();
    const isLate = Boolean(project.nextReportDue && new Date(project.nextReportDue) < now);
    const milestoneMatch = MILESTONES.find((m) => m.label === milestone || m.id === milestone);
    const nextProgress = milestoneMatch
      ? Math.max(project.progress || 0, milestoneMatch.progress)
      : project.progress || 0;
    const nextDue = new Date(now.getTime() + REPORT_INTERVAL_DAYS * 86400000);

    const report = await prisma.$transaction(async (tx) => {
      const created = await tx.progressReport.create({
        data: {
          projectId: project.id,
          proposalId: latestProposal.id,
          milestone: milestoneMatch ? milestoneMatch.label : String(milestone).trim(),
          content: String(content).trim(),
          challenges: String(challenges || '').trim(),
          nextSteps: String(nextSteps || '').trim(),
          submittedById: actorId,
          reportDate: now,
          status: 'Submitted',
          late: isLate,
          documentId: documentId || null,
        },
        include: {
          submittedBy: { select: { id: true, name: true, email: true, role: true } },
          project: true,
          document: true,
        },
      });

      await tx.project.update({
        where: { id: project.id },
        data: {
          progress: nextProgress,
          nextReportDue: nextDue,
        },
      });

      await createNotification(
        tx,
        project.advisorId,
        'review',
        `A progress report for “${project.title}” is ready for review.`,
        '/app/progress-reviews',
        project.id,
      );

      await createAuditLog(
        tx,
        actorId,
        'ProgressReport',
        created.id,
        'SUBMIT',
        `Submitted progress report: ${created.milestone}`,
      );

      return created;
    });

    return success(res, mapProgressReport(report), 201);
  } catch (err) {
    next(err);
  }
}

async function reviewProgressReport(req, res, next) {
  try {
    const { id } = req.params;
    const { decision: rawDecision, note } = req.body;
    const reviewerId = req.user.id;

    const report = await prisma.progressReport.findUnique({
      where: { id },
      include: { project: true },
    });

    if (
      !report
      || !report.project
      || report.project.advisorId !== reviewerId
      || report.status !== 'Submitted'
    ) {
      return error(res, 'This report is not available for review.', 'NOT_REVIEWABLE');
    }

    if (!String(note || '').trim()) {
      return error(res, 'Provide feedback before reviewing a progress report.', 'COMMENT_REQUIRED');
    }

    const decision = toPrismaProgressStatus(rawDecision);
    if (!['Approved', 'Reviewed', 'Rejected'].includes(decision)) {
      return error(res, 'Choose a valid progress review decision (Approved, Reviewed, or Rejected).', 'INVALID_DECISION');
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.progressReport.update({
        where: { id },
        data: {
          status: decision,
          reviewedById: reviewerId,
          reviewedDate: now,
          reviewNote: String(note).trim(),
        },
        include: {
          submittedBy: { select: { id: true, name: true, email: true, role: true } },
          reviewedBy: { select: { id: true, name: true, email: true, role: true } },
          project: true,
          document: true,
        },
      });

      await createNotification(
        tx,
        report.submittedById,
        decision === 'Approved' ? 'approval' : 'revision',
        `Your progress report was marked ${decision}.${saved.reviewNote ? ` ${saved.reviewNote}` : ''}`,
        `/app/projects/${report.projectId}`,
        report.projectId,
      );

      await createAuditLog(
        tx,
        reviewerId,
        'ProgressReport',
        report.id,
        decision === 'Approved' ? 'APPROVE' : 'UPDATE',
        `Marked progress report ${decision}`,
        'Submitted',
        decision,
      );

      return saved;
    });

    return success(res, mapProgressReport(updated));
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listProgressReports,
  getProjectProgressReports,
  getProgressReport,
  submitProgressReport,
  reviewProgressReport,
};
