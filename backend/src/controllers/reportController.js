const { v4: uuidv4 } = require('uuid');
const prisma = require('../config/database');
const { success, error } = require('../utils/response');
const { createAuditLog } = require('../utils/notifications');
const { mapProjectStatus, mapProjectPhase, mapTitleStatus, mapProposalStatus } = require('../utils/mappers');
const { gradeForMark } = require('../utils/assessmentCriteria');

async function getOverview(req, res, next) {
  try {
    const [
      usersByRole,
      usersByStatus,
      projectsByStatus,
      projectsByPhase,
      titlesByStatus,
      proposalsByStatus,
      totalReports,
      lateReports,
      submittedEvaluations,
      publishedResults,
    ] = await Promise.all([
      prisma.user.groupBy({ by: ['role'], _count: { id: true } }),
      prisma.user.groupBy({ by: ['status'], _count: { id: true } }),
      prisma.project.groupBy({ by: ['status'], _count: { id: true } }),
      prisma.project.groupBy({ by: ['phase'], _count: { id: true } }),
      prisma.title.groupBy({ by: ['status'], _count: { id: true } }),
      prisma.proposal.groupBy({ by: ['status'], _count: { id: true } }),
      prisma.progressReport.count(),
      prisma.progressReport.count({ where: { late: true } }),
      prisma.evaluation.count({ where: { status: 'Submitted' } }),
      prisma.publishedResult.count(),
    ]);

    return success(res, {
      users: {
        total: usersByRole.reduce((s, r) => s + r._count.id, 0),
        byRole: Object.fromEntries(usersByRole.map((r) => [r.role, r._count.id])),
        byStatus: Object.fromEntries(usersByStatus.map((r) => [r.status, r._count.id])),
      },
      projects: {
        total: projectsByStatus.reduce((s, r) => s + r._count.id, 0),
        byStatus: Object.fromEntries(projectsByStatus.map((r) => [mapProjectStatus(r.status), r._count.id])),
        byPhase: Object.fromEntries(projectsByPhase.map((r) => [mapProjectPhase(r.phase), r._count.id])),
      },
      titles: {
        total: titlesByStatus.reduce((s, r) => s + r._count.id, 0),
        byStatus: Object.fromEntries(titlesByStatus.map((r) => [mapTitleStatus(r.status), r._count.id])),
      },
      proposals: {
        total: proposalsByStatus.reduce((s, r) => s + r._count.id, 0),
        byStatus: Object.fromEntries(proposalsByStatus.map((r) => [mapProposalStatus(r.status), r._count.id])),
      },
      progressReports: {
        total: totalReports,
        late: lateReports,
      },
      evaluations: {
        submitted: submittedEvaluations,
        publishedResults,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getProjectsReport(req, res, next) {
  try {
    const projects = await prisma.project.findMany({
      include: {
        owner: { select: { id: true, name: true, email: true, department: true } },
        advisor: { select: { id: true, name: true, email: true } },
        examiner: { select: { id: true, name: true, email: true } },
        _count: {
          select: {
            proposals: true,
            progressReports: true,
            documents: true,
            evaluations: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const byDepartment = {};
    const byStatus = {};
    let progressSum = 0;

    const items = projects.map((p) => {
      const status = mapProjectStatus(p.status);
      const phase = mapProjectPhase(p.phase);
      const dept = p.department || 'Unassigned';
      byDepartment[dept] = (byDepartment[dept] || 0) + 1;
      byStatus[status] = (byStatus[status] || 0) + 1;
      progressSum += p.progress || 0;

      return {
        id: p.id,
        seniorProjectId: p.seniorProjectId,
        title: p.title,
        phase,
        status,
        department: p.department,
        progress: p.progress,
        finalScore: p.finalScore,
        owner: p.owner,
        advisor: p.advisor,
        examiner: p.examiner,
        memberCount: 1 + (p.memberIds?.length || 0),
        counts: p._count,
        createdAt: p.createdAt,
      };
    });

    return success(res, {
      total: projects.length,
      averageProgress: projects.length ? Math.round((progressSum / projects.length) * 100) / 100 : 0,
      byDepartment,
      byStatus,
      projects: items,
    });
  } catch (err) {
    next(err);
  }
}

async function getAdvisorsReport(req, res, next) {
  try {
    const advisors = await prisma.user.findMany({
      where: { role: 'advisor', status: { not: 'Deleted' } },
      select: {
        id: true,
        name: true,
        email: true,
        department: true,
        status: true,
        capacity: true,
        expertise: true,
        advisedProjects: {
          select: {
            id: true,
            title: true,
            status: true,
            phase: true,
            progress: true,
            proposals: { where: { status: { in: ['Submitted', 'Under_Review'] } }, select: { id: true } },
            progressReports: { where: { status: 'Submitted' }, select: { id: true } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const inactiveStatuses = new Set(['Completed', 'Closed']);

    const workload = advisors.map((sup) => {
      const activeProjects = sup.advisedProjects.filter((p) => !inactiveStatuses.has(p.status));
      const pendingProposalReviews = sup.advisedProjects.reduce(
        (sum, p) => sum + p.proposals.length,
        0,
      );
      const pendingProgressReviews = sup.advisedProjects.reduce(
        (sum, p) => sum + p.progressReports.length,
        0,
      );

      return {
        id: sup.id,
        name: sup.name,
        email: sup.email,
        department: sup.department,
        status: sup.status,
        capacity: sup.capacity,
        expertise: sup.expertise,
        totalAssigned: sup.advisedProjects.length,
        activeAssigned: activeProjects.length,
        utilizationPercent:
          sup.capacity && sup.capacity > 0
            ? Math.round((activeProjects.length / sup.capacity) * 100)
            : null,
        pendingProposalReviews,
        pendingProgressReviews,
      };
    });

    return success(res, workload);
  } catch (err) {
    next(err);
  }
}

async function getStudentsReport(req, res, next) {
  try {
    const students = await prisma.user.findMany({
      where: { role: 'student', status: { not: 'Deleted' } },
      select: {
        id: true,
        name: true,
        email: true,
        idNumber: true,
        department: true,
        status: true,
        publishedResults: {
          select: {
            projectId: true,
            advisorMark: true,
            examinerMark: true,
            finalMark: true,
            grade: true,
            publishedAt: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const projects = await prisma.project.findMany({
      select: {
        id: true,
        title: true,
        phase: true,
        status: true,
        progress: true,
        ownerId: true,
        memberIds: true,
        nextReportDue: true,
        _count: { select: { progressReports: true } },
      },
    });

    const lateReports = await prisma.progressReport.groupBy({
      by: ['submittedById'],
      where: { late: true },
      _count: { id: true },
    });
    const lateMap = Object.fromEntries(lateReports.map((r) => [r.submittedById, r._count.id]));

    const summary = students.map((student) => {
      const studentProjects = projects.filter(
        (p) => p.ownerId === student.id || (p.memberIds || []).includes(student.id),
      );
      return {
        id: student.id,
        name: student.name,
        email: student.email,
        idNumber: student.idNumber,
        department: student.department,
        status: student.status,
        lateSubmissions: lateMap[student.id] || 0,
        projects: studentProjects.map((p) => ({
          id: p.id,
          title: p.title,
          phase: mapProjectPhase(p.phase),
          status: mapProjectStatus(p.status),
          progress: p.progress,
          nextReportDue: p.nextReportDue,
          reportCount: p._count.progressReports,
        })),
        publishedResults: student.publishedResults.map((r) => ({ ...r, grade: r.grade || gradeForMark(r.finalMark) })),
      };
    });

    return success(res, summary);
  } catch (err) {
    next(err);
  }
}

async function recordReportActivity(req, res, next) {
  try {
    const { action, detail = '' } = req.body || {};
    if (!['CREATE', 'EXPORT'].includes(action)) {
      return error(res, 'Unsupported report activity.', 'INVALID_ACTION');
    }
    const reportId = `report-${uuidv4()}`;
    await createAuditLog(
      prisma,
      req.user.id,
      'Report',
      reportId,
      action,
      String(detail || '').trim(),
    );
    return success(res, reportId, 201);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getOverview,
  getProjectsReport,
  getAdvisorsReport,
  getStudentsReport,
  recordReportActivity,
};
