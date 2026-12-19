const prisma = require('../config/database');
const { success, error, notFound } = require('../utils/response');
const { createNotification, createAuditLog } = require('../utils/notifications');
const { mapProposal, mapFeedback, toPrismaProposalStatus } = require('../utils/mappers');

function hasProposalAccess(project, user) {
  if (!project || !user) return false;
  if (['admin', 'sysadmin'].includes(user.role)) return true;
  if (user.role === 'student') {
    return project.ownerId === user.id || (project.memberIds || []).includes(user.id);
  }
  if (user.role === 'advisor') return project.advisorId === user.id;
  if (user.role === 'examiner') return project.examinerId === user.id;
  return false;
}

async function listProposals(req, res, next) {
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

    if (req.query.projectId) where.projectId = req.query.projectId;
    if (req.query.status) {
      const mapped = toPrismaProposalStatus(req.query.status);
      if (mapped) where.status = mapped;
    }

    const proposals = await prisma.proposal.findMany({
      where,
      include: {
        submittedBy: { select: { id: true, name: true, email: true, role: true } },
        reviewedBy: { select: { id: true, name: true, email: true, role: true } },
        project: true,
        document: true,
      },
      orderBy: [{ submittedDate: 'desc' }, { version: 'desc' }],
    });

    return success(res, proposals.map(mapProposal));
  } catch (err) {
    next(err);
  }
}

async function getProposal(req, res, next) {
  try {
    const { id } = req.params;
    const proposal = await prisma.proposal.findUnique({
      where: { id },
      include: {
        submittedBy: { select: { id: true, name: true, email: true, role: true } },
        reviewedBy: { select: { id: true, name: true, email: true, role: true } },
        project: true,
        document: true,
        feedback: {
          include: { user: { select: { id: true, name: true, email: true, role: true } } },
          orderBy: { createdDate: 'desc' },
        },
      },
    });

    if (!proposal) return notFound(res, 'Proposal not found.');
    if (!hasProposalAccess(proposal.project, req.user)) {
      return error(res, "You don't have permission to access this proposal.", 'FORBIDDEN', 403);
    }

    return success(res, mapProposal(proposal));
  } catch (err) {
    next(err);
  }
}

async function submitProposal(req, res, next) {
  try {
    const {
      projectId,
      title,
      summary,
      objectives,
      methodology,
      scope,
      timeline,
      documentId = null,
    } = req.body;
    const actorId = req.user.id;

    if (!projectId) {
      return error(res, 'projectId is required.', 'VALIDATION_ERROR');
    }

    const requiredFields = { title, summary, objectives, methodology, scope, timeline };
    for (const [k, v] of Object.entries(requiredFields)) {
      if (!String(v || '').trim()) {
        return error(res, `Proposal ${k} is required.`, 'VALIDATION_ERROR');
      }
    }

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (
      !project
      || (project.ownerId !== actorId && !(project.memberIds || []).includes(actorId))
    ) {
      return error(res, 'Project not found or access denied.', 'FORBIDDEN', 403);
    }

    if (!project.advisorId) {
      return error(res, 'An approved title and assigned advisor are required.', 'PROPOSAL_GATE');
    }

    if (project.phase === 'Senior_II') {
      const seniorOne = project.parentPhaseId
        ? await prisma.project.findUnique({ where: { id: project.parentPhaseId } })
        : null;
      const students = [...new Set([project.ownerId, ...(project.memberIds || [])])];
      const submittedAssessments = seniorOne
        ? await prisma.evaluation.findMany({ where: { projectId: seniorOne.id, status: 'Submitted' } })
        : [];
      const bothGradesSubmitted = ['advisor', 'examiner'].every((role) =>
        submittedAssessments.some((a) => a.evaluatorRole === role),
      );
      const published = seniorOne
        ? await prisma.publishedResult.findMany({ where: { projectId: seniorOne.id } })
        : [];
      const resultsPublishedForEveryone = Boolean(
        seniorOne && students.every((sid) => published.some((r) => r.studentId === sid)),
      );

      if (
        !seniorOne
        || seniorOne.phase !== 'Senior_I'
        || seniorOne.status !== 'Completed'
        || seniorOne.progress !== 100
        || !bothGradesSubmitted
        || !resultsPublishedForEveryone
      ) {
        return error(
          res,
          'Senior I must be 100% complete, and both advisor and examiner grades must be submitted and published for every group member before Senior II can start.',
          'SENIOR_I_COMPLETION_REQUIRED',
        );
      }
    }

    if (!['Draft', 'Approved', 'Proposed', 'In_Progress'].includes(project.status)) {
      return error(res, 'This phase is not accepting a proposal.', 'NOT_SUBMITTABLE');
    }

    const previous = await prisma.proposal.findFirst({
      where: { projectId: project.id },
      orderBy: { version: 'desc' },
    });

    if (previous && !['Revision_Required', 'Rejected'].includes(previous.status)) {
      return error(
        res,
        'This project already has an active or approved proposal.',
        'PROPOSAL_EXISTS',
      );
    }

    const now = new Date();
    const proposal = await prisma.$transaction(async (tx) => {
      const created = await tx.proposal.create({
        data: {
          projectId: project.id,
          version: (previous?.version || 0) + 1,
          title: String(title).trim(),
          summary: String(summary).trim(),
          objectives: String(objectives).trim(),
          methodology: String(methodology).trim(),
          scope: String(scope).trim(),
          timeline: String(timeline).trim(),
          status: 'Submitted',
          submittedById: actorId,
          submittedDate: now,
          documentId: documentId || null,
        },
        include: {
          submittedBy: { select: { id: true, name: true, email: true, role: true } },
          project: true,
        },
      });

      await tx.project.update({
        where: { id: project.id },
        data: { status: 'Proposed' },
      });

      await createNotification(
        tx,
        project.advisorId,
        'review',
        `A new proposal (v${created.version}) for “${project.title}” is ready for review.`,
        `/app/review-proposal/${created.id}`,
        project.id,
      );

      await createAuditLog(
        tx,
        actorId,
        'Proposal',
        created.id,
        'SUBMIT',
        `Submitted proposal v${created.version}`,
      );

      return created;
    });

    return success(res, mapProposal(proposal), 201);
  } catch (err) {
    next(err);
  }
}

async function reviewProposal(req, res, next) {
  try {
    const { id } = req.params;
    const { decision: rawDecision, comment } = req.body;
    const reviewerId = req.user.id;

    if (!String(comment || '').trim()) {
      return error(res, 'Feedback is required before submitting a decision.', 'COMMENT_REQUIRED');
    }

    const decision = toPrismaProposalStatus(rawDecision);
    if (!['Approved', 'Revision_Required', 'Rejected'].includes(decision)) {
      return error(res, 'Choose a valid review decision (Approved, Revision Required, or Rejected).', 'INVALID_DECISION');
    }

    const proposal = await prisma.proposal.findUnique({
      where: { id },
      include: { project: true },
    });

    if (
      !proposal
      || !proposal.project
      || proposal.project.advisorId !== reviewerId
      || !['Submitted', 'Under_Review'].includes(proposal.status)
    ) {
      return error(res, 'This proposal is not available for review.', 'NOT_REVIEWABLE');
    }

    const now = new Date();
    const displayDecision =
      decision === 'Revision_Required' ? 'Revision Required' : decision;

    const result = await prisma.$transaction(async (tx) => {
      const updatedProposal = await tx.proposal.update({
        where: { id },
        data: {
          status: decision,
          reviewedById: reviewerId,
          reviewedDate: now,
        },
        include: {
          submittedBy: { select: { id: true, name: true, email: true, role: true } },
          reviewedBy: { select: { id: true, name: true, email: true, role: true } },
          project: true,
        },
      });

      const feedback = await tx.feedback.create({
        data: {
          proposalId: proposal.id,
          projectId: proposal.projectId,
          userId: reviewerId,
          parentId: null,
          decision,
          superseded: false,
          content: comment.trim(),
          createdDate: now,
        },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      });

      if (decision === 'Approved') {
        await tx.project.update({
          where: { id: proposal.projectId },
          data: { status: 'In_Progress' },
        });
      }

      const notifType =
        decision === 'Approved'
          ? 'approval'
          : decision === 'Rejected'
            ? 'rejection'
            : 'revision';

      const studentIds = [...new Set([proposal.project.ownerId, ...(proposal.project.memberIds || [])])];
      for (const studentId of studentIds) {
        await createNotification(
          tx,
          studentId,
          notifType,
          `Proposal v${proposal.version}: ${displayDecision}. ${comment.trim()}`,
          `/app/projects/${proposal.projectId}`,
          proposal.projectId,
        );
      }

      const auditAction =
        decision === 'Approved' ? 'APPROVE' : decision === 'Rejected' ? 'REJECT' : 'REVISE';

      await createAuditLog(
        tx,
        reviewerId,
        'Proposal',
        proposal.id,
        auditAction,
        `${displayDecision} proposal v${proposal.version}`,
        'Submitted',
        displayDecision,
      );

      return { proposal: updatedProposal, feedback };
    });

    return success(res, {
      proposal: mapProposal(result.proposal),
      feedback: mapFeedback(result.feedback),
    });
  } catch (err) {
    next(err);
  }
}

async function getProposalFeedback(req, res, next) {
  try {
    const { id } = req.params;
    const proposal = await prisma.proposal.findUnique({
      where: { id },
      include: { project: true },
    });

    if (!proposal) return notFound(res, 'Proposal not found.');
    if (!hasProposalAccess(proposal.project, req.user)) {
      return error(res, "You don't have permission to access this feedback.", 'FORBIDDEN', 403);
    }

    const feedback = await prisma.feedback.findMany({
      where: { proposalId: id },
      include: {
        user: { select: { id: true, name: true, email: true, role: true, avatarColor: true } },
      },
      orderBy: { createdDate: 'asc' },
    });

    return success(res, feedback.map(mapFeedback));
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listProposals,
  getProposal,
  submitProposal,
  reviewProposal,
  getProposalFeedback,
};
