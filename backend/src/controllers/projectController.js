const prisma = require('../config/database');
const { success, error, notFound } = require('../utils/response');
const { createNotification, createAuditLog } = require('../utils/notifications');
const {
  mapProject,
  mapProposal,
  mapDocument,
  mapProgressReport,
  toPrismaProjectStatus,
  toPrismaProjectPhase,
  safeUser,
} = require('../utils/mappers');

const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  department: true,
  idNumber: true,
  avatarColor: true,
  expertise: true,
  capacity: true,
  status: true,
};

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

async function listProjects(req, res, next) {
  try {
    const { status, phase, department, search } = req.query;
    const where = {};

    if (req.user.role === 'student') {
      where.OR = [{ ownerId: req.user.id }, { memberIds: { has: req.user.id } }];
    } else if (req.user.role === 'advisor') {
      where.advisorId = req.user.id;
    } else if (req.user.role === 'examiner') {
      where.examinerId = req.user.id;
    }

    if (status) {
      const mapped = toPrismaProjectStatus(status);
      if (mapped) where.status = mapped;
    }
    if (phase) {
      const mapped = toPrismaProjectPhase(phase);
      if (mapped) where.phase = mapped;
    }
    if (department) where.department = department;
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.AND = [
        {
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const projects = await prisma.project.findMany({
      where,
      include: {
        owner: { select: USER_PUBLIC_SELECT },
        advisor: { select: USER_PUBLIC_SELECT },
        examiner: { select: USER_PUBLIC_SELECT },
      },
      orderBy: { createdAt: 'desc' },
    });

    const allMemberIds = [...new Set(projects.flatMap((p) => p.memberIds || []))];
    const memberUsers = allMemberIds.length
      ? await prisma.user.findMany({
          where: { id: { in: allMemberIds } },
          select: USER_PUBLIC_SELECT,
        })
      : [];
    const memberMap = new Map(memberUsers.map((u) => [u.id, u]));

    return success(
      res,
      projects.map((p) => {
        const mapped = mapProject(p);
        mapped.members = (p.memberIds || []).map((id) => memberMap.get(id)).filter(Boolean);
        return mapped;
      }),
    );
  } catch (err) {
    next(err);
  }
}

async function getProject(req, res, next) {
  try {
    const { id } = req.params;
    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        owner: { select: USER_PUBLIC_SELECT },
        advisor: { select: USER_PUBLIC_SELECT },
        examiner: { select: USER_PUBLIC_SELECT },
        proposals: { orderBy: { version: 'desc' } },
        progressReports: { orderBy: { reportDate: 'desc' } },
        documents: { orderBy: { uploadedDate: 'desc' } },
        publishedResults: true,
      },
    });

    if (!project) return notFound(res, 'Project not found.');
    if (!hasProjectAccess(project, req.user)) {
      return error(res, "You don't have permission to access this project.", 'FORBIDDEN', 403);
    }

    const memberUsers = project.memberIds?.length
      ? await prisma.user.findMany({
          where: { id: { in: project.memberIds } },
          select: USER_PUBLIC_SELECT,
        })
      : [];

    const mapped = mapProject(project);
    mapped.members = memberUsers;
    if (project.proposals) mapped.proposals = project.proposals.map(mapProposal);
    if (project.progressReports) mapped.progressReports = project.progressReports.map(mapProgressReport);
    if (project.documents) mapped.documents = project.documents.map(mapDocument);

    return success(res, mapped);
  } catch (err) {
    next(err);
  }
}

async function assignAdvisor(req, res, next) {
  try {
    const { id } = req.params;
    const { advisorId } = req.body;
    if (!advisorId) {
      return error(res, 'advisorId is required.', 'VALIDATION_ERROR');
    }

    const [project, advisor] = await Promise.all([
      prisma.project.findUnique({ where: { id } }),
      prisma.user.findFirst({ where: { id: advisorId, role: 'advisor', status: 'Active' } }),
    ]);

    if (!project || !advisor) {
      return notFound(res, 'Project or active advisor not found.');
    }

    const previousId = project.advisorId;
    const nextStatus = project.status === 'Approved' ? 'In_Progress' : project.status;
    const historyEntry = {
      advisorId,
      previousAdvisorId: previousId,
      assignedBy: req.user.id,
      assignedAt: new Date().toISOString(),
    };

    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.project.update({
        where: { id },
        data: {
          advisorId,
          status: nextStatus,
          advisorHistory: [...(project.advisorHistory || []), historyEntry],
        },
        include: {
          owner: { select: USER_PUBLIC_SELECT },
          advisor: { select: USER_PUBLIC_SELECT },
          examiner: { select: USER_PUBLIC_SELECT },
        },
      });

      const adjustmentSuffix = project.adjustmentNote
        ? ` Required adjustments: ${project.adjustmentNote}`
        : '';

      await createNotification(
        tx,
        project.ownerId,
        'assignment',
        `Advisor ${advisor.name} was assigned to your project.${adjustmentSuffix}`,
        `/app/projects/${project.id}`,
        project.id,
      );

      for (const memberId of project.memberIds || []) {
        await createNotification(
          tx,
          memberId,
          'assignment',
          `Advisor ${advisor.name} was assigned to your group.${adjustmentSuffix}`,
          `/app/projects/${project.id}`,
          project.id,
        );
      }

      await createNotification(
        tx,
        advisorId,
        project.adjustmentNote ? 'revision' : 'assignment',
        `You were assigned to “${project.title}”.${
          project.adjustmentNote
            ? ` Required title and proposal adjustments to communicate to the group: ${project.adjustmentNote}`
            : ''
        }`,
        '/app/assigned-projects',
        project.id,
      );

      await createAuditLog(
        tx,
        req.user.id,
        'Project',
        project.id,
        'ASSIGN',
        `Assigned ${advisor.name}`,
        previousId,
        advisorId,
      );

      return p;
    });

    return success(res, mapProject(updated));
  } catch (err) {
    next(err);
  }
}

async function assignExaminer(req, res, next) {
  try {
    const { id } = req.params;
    const { examinerId } = req.body;
    if (!examinerId) {
      return error(res, 'examinerId is required.', 'VALIDATION_ERROR');
    }

    const [project, examiner] = await Promise.all([
      prisma.project.findUnique({ where: { id } }),
      prisma.user.findFirst({ where: { id: examinerId, role: 'examiner', status: 'Active' } }),
    ]);

    if (!project || !examiner) {
      return notFound(res, 'Project or active examiner not found.');
    }

    const previousId = project.examinerId;

    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.project.update({
        where: { id },
        data: { examinerId },
        include: {
          owner: { select: USER_PUBLIC_SELECT },
          advisor: { select: USER_PUBLIC_SELECT },
          examiner: { select: USER_PUBLIC_SELECT },
        },
      });

      await createNotification(
        tx,
        examinerId,
        'assignment',
        `You were assigned to evaluate “${project.title}”.`,
        `/app/evaluations/${project.id}`,
        project.id,
      );

      await createAuditLog(
        tx,
        req.user.id,
        'Project',
        project.id,
        'ASSIGN',
        `Assigned ${examiner.name} as examiner`,
        previousId,
        examinerId,
      );

      return p;
    });

    return success(res, mapProject(updated));
  } catch (err) {
    next(err);
  }
}

async function finalSubmit(req, res, next) {
  try {
    const { id } = req.params;
    const { documentId } = req.body;

    const project = await prisma.project.findUnique({ where: { id } });
    if (!project || (project.ownerId !== req.user.id && !(project.memberIds || []).includes(req.user.id))) {
      return error(res, 'Project not found or access denied.', 'FORBIDDEN', 403);
    }

    if (project.status !== 'In_Progress') {
      return error(res, 'Only active projects can submit a final report.', 'NOT_SUBMITTABLE');
    }
    if (!project.examinerId) {
      return error(res, 'An examiner must be assigned before final submission.', 'EXAMINER_REQUIRED');
    }

    const groupIds = [project.ownerId, ...(project.memberIds || [])];
    const doc = documentId
      ? await prisma.document.findFirst({
          where: {
            id: documentId,
            projectId: project.id,
            documentType: 'Final Thesis',
            uploadedById: { in: groupIds },
          },
        })
      : null;

    if (!doc) {
      return error(res, 'Upload a final report for this project before submitting.', 'DOCUMENT_REQUIRED');
    }

    const previousStatus = project.status;

    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.project.update({
        where: { id },
        data: {
          status: 'Final_Submitted',
          progress: 100,
        },
        include: {
          owner: { select: USER_PUBLIC_SELECT },
          advisor: { select: USER_PUBLIC_SELECT },
          examiner: { select: USER_PUBLIC_SELECT },
        },
      });

      await createNotification(
        tx,
        project.examinerId,
        'evaluation',
        `A final report for “${project.title}” is ready for evaluation.`,
        `/app/evaluations/${project.id}`,
        project.id,
      );

      if (project.advisorId) {
        await createNotification(
          tx,
          project.advisorId,
          'review',
          `The final report for “${project.title}” was submitted.`,
          `/app/projects/${project.id}`,
          project.id,
        );
      }

      await createAuditLog(
        tx,
        req.user.id,
        'Project',
        project.id,
        'SUBMIT',
        'Submitted final project report',
        previousStatus,
        'Final_Submitted',
      );

      return p;
    });

    return success(res, mapProject(updated));
  } catch (err) {
    next(err);
  }
}

async function updateGroup(req, res, next) {
  try {
    const { id } = req.params;
    const { memberIds } = req.body;

    if (!Array.isArray(memberIds)) {
      return error(res, 'memberIds must be an array.', 'VALIDATION_ERROR');
    }

    const project = await prisma.project.findUnique({ where: { id } });
    if (!project || (project.ownerId !== req.user.id && project.leadId !== req.user.id)) {
      return error(res, 'Only the group leader can manage this group.', 'FORBIDDEN', 403);
    }

    const candidateIds = [...new Set(memberIds)].filter((mid) => mid && mid !== project.ownerId);
    const activeStudents = candidateIds.length
      ? await prisma.user.findMany({
          where: { id: { in: candidateIds }, role: 'student', status: 'Active' },
          select: { id: true },
        })
      : [];
    const validMembers = activeStudents.map((s) => s.id);
    const previous = [...(project.memberIds || [])];

    const updated = await prisma.$transaction(async (tx) => {
      if (project.seniorProjectId) {
        await tx.project.updateMany({
          where: { seniorProjectId: project.seniorProjectId },
          data: { memberIds: validMembers },
        });
      } else {
        await tx.project.update({
          where: { id: project.id },
          data: { memberIds: validMembers },
        });
      }

      const refreshed = await tx.project.findUnique({
        where: { id: project.id },
        include: {
          owner: { select: USER_PUBLIC_SELECT },
          advisor: { select: USER_PUBLIC_SELECT },
          examiner: { select: USER_PUBLIC_SELECT },
        },
      });

      await createAuditLog(
        tx,
        req.user.id,
        'Project',
        project.seniorProjectId || project.id,
        'UPDATE',
        'Updated group members across Senior I and Senior II',
        previous,
        validMembers,
      );

      return refreshed;
    });

    return success(res, mapProject(updated));
  } catch (err) {
    next(err);
  }
}

async function forwardAdjustments(req, res, next) {
  try {
    const { id } = req.params;
    const project = await prisma.project.findFirst({
      where: { id, advisorId: req.user.id },
    });

    if (!project || !project.adjustmentNote) {
      return error(
        res,
        'No title adjustments are awaiting communication for this assigned project.',
        'NO_ADJUSTMENTS',
      );
    }

    const message = `Your title and proposal need adjustments: ${project.adjustmentNote}`;
    const studentIds = [...new Set([project.ownerId, ...(project.memberIds || [])])];

    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.project.update({
        where: { id: project.id },
        data: { adjustmentsForwardedAt: new Date() },
        include: {
          owner: { select: USER_PUBLIC_SELECT },
          advisor: { select: USER_PUBLIC_SELECT },
          examiner: { select: USER_PUBLIC_SELECT },
        },
      });

      for (const studentId of studentIds) {
        await createNotification(tx, studentId, 'revision', message, '/app/submit-title', project.id);
      }

      await createAuditLog(
        tx,
        req.user.id,
        'Project',
        project.id,
        'REVISE',
        'Forwarded administrator title and proposal adjustments to the group',
      );

      return p;
    });

    return success(res, mapProject(updated));
  } catch (err) {
    next(err);
  }
}

async function getProjectStats(req, res, next) {
  try {
    const { id } = req.params;
    const project = await prisma.project.findUnique({ where: { id } });
    if (!project) return notFound(res, 'Project not found.');
    if (!hasProjectAccess(project, req.user)) {
      return error(res, "You don't have permission to access this project.", 'FORBIDDEN', 403);
    }

    const [
      proposalsCount,
      approvedProposals,
      reportsCount,
      approvedReports,
      lateReports,
      documentsCount,
      meetingsCount,
      attendedMeetings,
      evaluationsCount,
      submittedEvaluations,
    ] = await Promise.all([
      prisma.proposal.count({ where: { projectId: id } }),
      prisma.proposal.count({ where: { projectId: id, status: 'Approved' } }),
      prisma.progressReport.count({ where: { projectId: id } }),
      prisma.progressReport.count({ where: { projectId: id, status: 'Approved' } }),
      prisma.progressReport.count({ where: { projectId: id, late: true } }),
      prisma.document.count({ where: { projectId: id } }),
      prisma.meetingAttendance.count({ where: { projectId: id } }),
      prisma.meetingAttendance.count({ where: { projectId: id, attendance: 'Attended' } }),
      prisma.evaluation.count({ where: { projectId: id } }),
      prisma.evaluation.count({ where: { projectId: id, status: 'Submitted' } }),
    ]);

    return success(res, {
      projectId: project.id,
      progress: project.progress,
      status: mapProject(project).status,
      phase: mapProject(project).phase,
      nextReportDue: project.nextReportDue,
      proposals: { total: proposalsCount, approved: approvedProposals },
      progressReports: { total: reportsCount, approved: approvedReports, late: lateReports },
      documents: { total: documentsCount },
      meetings: { total: meetingsCount, attended: attendedMeetings },
      evaluations: { total: evaluationsCount, submitted: submittedEvaluations },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listProjects,
  getProject,
  assignAdvisor,
  assignExaminer,
  finalSubmit,
  updateGroup,
  forwardAdjustments,
  getProjectStats,
};
