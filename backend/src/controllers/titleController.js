const { v4: uuidv4 } = require('uuid');
const prisma = require('../config/database');
const { success, error, notFound } = require('../utils/response');
const { createNotification, createAuditLog } = require('../utils/notifications');
const { mapTitle, mapProject, toPrismaTitleStatus } = require('../utils/mappers');
const { evaluateInternalOptionOriginality } = require('../services/titleOriginalityService');

const DEFAULT_PROJECT_DURATION_DAYS = 112;
const PROPOSAL_FIELDS = ['summary', 'objectives', 'methodology', 'scope', 'timeline'];

async function listTitles(req, res, next) {
  try {
    const where = {};
    if (req.user.role === 'student') {
      where.OR = [
        { submittedById: req.user.id },
        { memberIds: { has: req.user.id } },
      ];
    } else if (req.user.role === 'advisor') {
      where.project = { advisorId: req.user.id };
    } else if (req.user.role === 'examiner') {
      where.project = { examinerId: req.user.id };
    }

    if (req.query.status) {
      const mapped = toPrismaTitleStatus(req.query.status);
      if (mapped) where.status = mapped;
    }

    const titles = await prisma.title.findMany({
      where,
      include: {
        submittedBy: { select: { id: true, name: true, email: true, role: true, department: true } },
        reviewedBy: { select: { id: true, name: true, email: true, role: true } },
        titleChecks: true,
      },
      orderBy: { submittedDate: 'desc' },
    });

    return success(res, titles.map(mapTitle));
  } catch (err) {
    next(err);
  }
}

async function submitTitle(req, res, next) {
  try {
    const { revisionTitleId, memberIds = [], options = [] } = req.body;
    const actorId = req.user.id;

    let revision = null;
    if (revisionTitleId) {
      revision = await prisma.title.findUnique({ where: { id: revisionTitleId } });
      if (
        !revision
        || revision.status !== 'Revision_Required'
        || (revision.submittedById !== actorId && !(revision.memberIds || []).includes(actorId))
      ) {
        return error(res, 'This title is not awaiting a revision from your group.', 'REVISION_NOT_AVAILABLE');
      }
    }

    const groupIds = revision
      ? [...new Set([revision.submittedById, ...(revision.memberIds || [])])]
      : [...new Set([actorId, ...(Array.isArray(memberIds) ? memberIds : [])])];

    const activeStudents = await prisma.user.findMany({
      where: { id: { in: groupIds }, role: 'student', status: 'Active' },
      select: { id: true },
    });
    if (activeStudents.length !== groupIds.length) {
      return error(res, 'Every group member must be an active student.', 'INVALID_GROUP');
    }

    if (!revision && groupIds.length < 2) {
      return error(
        res,
        'A group must include a group leader and at least one other active student.',
        'MINIMUM_GROUP_SIZE',
      );
    }

    if (!Array.isArray(options) || (!revision && options.length < 3) || (revision && options.length !== 1)) {
      return error(
        res,
        revision
          ? 'Submit one revised title and proposal.'
          : 'Submit at least three title and proposal options.',
        'MINIMUM_OPTIONS',
      );
    }

    for (let i = 0; i < options.length; i += 1) {
      const option = options[i] || {};
      const proposal = option.proposal || {};
      if (
        !String(option.title || '').trim()
        || !String(option.abstract || '').trim()
        || PROPOSAL_FIELDS.some((field) => !String(proposal[field] || '').trim())
      ) {
        return error(
          res,
          `Complete the title, abstract, and every proposal field for option ${i + 1}.`,
          'INCOMPLETE_OPTION',
        );
      }
    }

    const pendingExisting = await prisma.title.findFirst({
      where: {
        status: 'Pending',
        OR: [{ submittedById: actorId }, { memberIds: { has: actorId } }],
      },
    });
    if (pendingExisting) {
      return error(
        res,
        'Your group already has a title and proposal packet awaiting review.',
        'DUPLICATE_PENDING_TITLE',
      );
    }

    const admins = await prisma.user.findMany({
      where: { role: 'admin', status: 'Active' },
      select: { id: true },
    });

    const submittedDate = new Date();

    if (revision) {
      const option = options[0];
      let excludeSeniorProjectId = null;
      if (revision.projectId) {
        const revProj = await prisma.project.findUnique({
          where: { id: revision.projectId },
          select: { seniorProjectId: true },
        });
        excludeSeniorProjectId = revProj?.seniorProjectId || null;
      }
      const checkResult = await evaluateInternalOptionOriginality(option, {
        excludeTitleIds: [revision.id],
        excludeSubmissionId: revision.submissionId || null,
        excludeProjectId: revision.projectId || null,
        excludeSeniorProjectId,
      });

      const nextHistory = [
        ...(revision.revisionHistory || []),
        {
          title: revision.title,
          abstract: revision.abstract,
          proposal: revision.proposal,
          submittedDate: revision.submittedDate,
          reviewedDate: revision.reviewedDate,
          adjustmentNote: revision.adjustmentNote,
        },
      ];

      const updated = await prisma.$transaction(async (tx) => {
        const updatedTitle = await tx.title.update({
          where: { id: revision.id },
          data: {
            title: option.title.trim(),
            abstract: option.abstract.trim(),
            proposal: option.proposal,
            status: 'Pending',
            submittedDate,
            reviewedDate: null,
            reviewedById: null,
            rejectionReason: null,
            adjustmentNote: null,
            revisionNumber: (revision.revisionNumber || 1) + 1,
            revisionHistory: nextHistory,
          },
        });

        const savedCheck = await tx.titleCheck.create({
          data: {
            titleId: updatedTitle.id,
            studentId: actorId,
            inputTitle: updatedTitle.title,
            status: checkResult.status,
            overallSimilarity: checkResult.overallSimilarity,
            verdict: checkResult.verdict,
            explanation: checkResult.explanation,
            internalMatches: checkResult.internalMatches,
          },
        });

        if (revision.projectId) {
          await tx.project.update({
            where: { id: revision.projectId },
            data: {
              title: updatedTitle.title,
              description: updatedTitle.abstract,
              adjustmentNote: null,
            },
          });
        }

        for (const admin of admins) {
          await createNotification(
            tx,
            admin.id,
            'review',
            `A revised title and proposal from ${req.user.name} is awaiting review.`,
            '/app/title-reviews',
            revision.projectId || null,
          );
        }

        await createAuditLog(
          tx,
          actorId,
          'Title',
          updatedTitle.id,
          'REVISE',
          `Resubmitted title and proposal revision ${updatedTitle.revisionNumber}`,
        );

        return { ...updatedTitle, titleChecks: [savedCheck] };
      });

      return success(res, mapTitle(updated), 200);
    }

    const submissionId = `title-submission-${uuidv4()}`;
    const otherMembers = groupIds.filter((id) => id !== actorId);

    const checkResults = await Promise.all(
      options.map((option) => evaluateInternalOptionOriginality(option)),
    );

    const createdTitles = await prisma.$transaction(async (tx) => {
      const created = [];
      for (let i = 0; i < options.length; i += 1) {
        const option = options[i];
        const checkResult = checkResults[i];
        const t = await tx.title.create({
          data: {
            submissionId,
            optionNumber: i + 1,
            projectId: null,
            submittedById: actorId,
            memberIds: otherMembers,
            title: option.title.trim(),
            abstract: option.abstract.trim(),
            proposal: option.proposal,
            status: 'Pending',
            submittedDate,
            revisionNumber: 1,
          },
        });

        const savedCheck = await tx.titleCheck.create({
          data: {
            titleId: t.id,
            studentId: actorId,
            inputTitle: t.title,
            status: checkResult.status,
            overallSimilarity: checkResult.overallSimilarity,
            verdict: checkResult.verdict,
            explanation: checkResult.explanation,
            internalMatches: checkResult.internalMatches,
          },
        });

        created.push({ ...t, titleChecks: [savedCheck] });
      }

      for (const admin of admins) {
        await createNotification(
          tx,
          admin.id,
          'review',
          `A group submitted ${created.length} title and proposal options for review.`,
          '/app/title-reviews',
        );
      }

      await createAuditLog(
        tx,
        actorId,
        'Title',
        submissionId,
        'SUBMIT',
        `Submitted ${created.length} title and proposal options`,
      );

      return created;
    });

    return success(res, createdTitles.map(mapTitle), 201);
  } catch (err) {
    next(err);
  }
}

async function reviewTitle(req, res, next) {
  try {
    const { id } = req.params;
    const { decision: rawDecision, reason = '', selectedTitleId = null } = req.body;
    const reviewerId = req.user.id;

    const title = await prisma.title.findUnique({ where: { id } });
    if (!title) return notFound(res, 'Title not found.');
    if (title.status !== 'Pending') {
      return error(res, 'This title and proposal packet is no longer awaiting review.', 'NOT_REVIEWABLE');
    }

    const decision = toPrismaTitleStatus(rawDecision);
    if (!['Approved', 'Rejected', 'Revision_Required'].includes(decision)) {
      return error(res, 'Choose a valid review decision.', 'INVALID_DECISION');
    }

    if ((decision === 'Rejected' || decision === 'Revision_Required') && !String(reason || '').trim()) {
      return error(res, 'A written reason or adjustment is required.', 'COMMENT_REQUIRED');
    }

    const packet = title.submissionId
      ? await prisma.title.findMany({
          where: { submissionId: title.submissionId, status: 'Pending' },
          orderBy: { optionNumber: 'asc' },
        })
      : [title];

    if (title.submissionId && !title.projectId && packet.length < 3) {
      return error(
        res,
        'A new group submission must contain at least three title and proposal options.',
        'MINIMUM_OPTIONS',
      );
    }

    const resolvedSelectedId = selectedTitleId || (packet.length === 1 ? packet[0].id : null);
    const selected = decision === 'Rejected'
      ? null
      : packet.find((item) => item.id === resolvedSelectedId);

    if (decision !== 'Rejected' && !selected) {
      return error(
        res,
        'Select one title and proposal option to approve or request adjustments for.',
        'OPTION_REQUIRED',
      );
    }

    const PROPOSAL_FIELDS_CHECK = ['summary', 'objectives', 'methodology', 'scope', 'timeline'];
    if (decision === 'Approved' && PROPOSAL_FIELDS_CHECK.some((f) => !String(selected.proposal?.[f] || '').trim())) {
      return error(
        res,
        'The selected option needs a complete proposal before it can be approved.',
        'INCOMPLETE_PROPOSAL',
      );
    }

    const now = new Date();
    const startDateStr = now.toISOString().slice(0, 10);
    const endDateStr = new Date(now.getTime() + DEFAULT_PROJECT_DURATION_DAYS * 86400000)
      .toISOString()
      .slice(0, 10);
    const studentIds = [...new Set([title.submittedById, ...(title.memberIds || [])])];

    const result = await prisma.$transaction(async (tx) => {
      // Update all titles in the packet
      for (const item of packet) {
        const isSelected = selected && item.id === selected.id;
        await tx.title.update({
          where: { id: item.id },
          data: {
            status: isSelected ? decision : 'Rejected',
            reviewedById: reviewerId,
            reviewedDate: now,
            rejectionReason:
              isSelected && decision === 'Rejected'
                ? reason.trim()
                : !isSelected
                  ? 'Another title and proposal option was selected.'
                  : null,
            adjustmentNote: isSelected && decision === 'Revision_Required' ? reason.trim() : null,
          },
        });
      }

      if (decision === 'Rejected') {
        const affectedProjectIds = [...new Set(packet.map((item) => item.projectId).filter(Boolean))];
        if (affectedProjectIds.length) {
          await tx.project.updateMany({
            where: {
              status: 'Draft',
              OR: [
                { id: { in: affectedProjectIds } },
                { parentPhaseId: { in: affectedProjectIds } },
              ],
            },
            data: { status: 'Closed' },
          });
        }
      }

      let primaryProject = selected?.projectId
        ? await tx.project.findUnique({ where: { id: selected.projectId } })
        : null;

      if (selected && decision !== 'Rejected') {
        if (!primaryProject) {
          const submitter = await tx.user.findUnique({
            where: { id: selected.submittedById },
            select: { department: true },
          });
          const seniorProjectId = `senior-project-${uuidv4()}`;

          primaryProject = await tx.project.create({
            data: {
              seniorProjectId,
              phase: 'Senior_I',
              titleId: selected.id,
              title: selected.title,
              description: selected.abstract,
              status: decision === 'Approved' ? 'Approved' : 'Draft',
              department: submitter?.department || '',
              ownerId: selected.submittedById,
              leadId: selected.submittedById,
              memberIds: [...(selected.memberIds || [])],
              approvedDate: decision === 'Approved' ? now : null,
              startDate: decision === 'Approved' ? startDateStr : null,
              endDate: decision === 'Approved' ? endDateStr : null,
              adjustmentNote: decision === 'Revision_Required' ? reason.trim() : null,
            },
          });

          await tx.project.create({
            data: {
              seniorProjectId,
              phase: 'Senior_II',
              parentPhaseId: primaryProject.id,
              titleId: selected.id,
              title: selected.title,
              description: selected.abstract,
              status: 'Draft',
              department: submitter?.department || '',
              ownerId: selected.submittedById,
              leadId: selected.submittedById,
              memberIds: [...(selected.memberIds || [])],
              adjustmentNote: decision === 'Revision_Required' ? reason.trim() : null,
            },
          });

          await tx.title.update({
            where: { id: selected.id },
            data: { projectId: primaryProject.id },
          });
        } else {
          const phases = primaryProject.seniorProjectId
            ? await tx.project.findMany({ where: { seniorProjectId: primaryProject.seniorProjectId } })
            : [primaryProject];

          for (const phase of phases) {
            let seniorOneReadyForSeniorTwo = true;
            if (phase.phase === 'Senior_II') {
              const seniorOne = phase.parentPhaseId
                ? await tx.project.findUnique({ where: { id: phase.parentPhaseId } })
                : null;
              const seniorOneAssessments = seniorOne
                ? await tx.evaluation.findMany({
                    where: { projectId: seniorOne.id, status: 'Submitted' },
                  })
                : [];
              const published = seniorOne
                ? await tx.publishedResult.findMany({ where: { projectId: seniorOne.id } })
                : [];
              seniorOneReadyForSeniorTwo = Boolean(
                seniorOne
                  && seniorOne.status === 'Completed'
                  && seniorOne.progress === 100
                  && ['advisor', 'examiner'].every((r) =>
                    seniorOneAssessments.some((a) => a.evaluatorRole === r),
                  )
                  && studentIds.every((sid) => published.some((resItem) => resItem.studentId === sid)),
              );
            }

            const phaseApproved = decision === 'Approved' && seniorOneReadyForSeniorTwo;
            const nextStatus = phaseApproved
              ? phase.advisorId
                ? 'In_Progress'
                : 'Approved'
              : 'Draft';

            await tx.project.update({
              where: { id: phase.id },
              data: {
                title: selected.title,
                description: selected.abstract,
                status: nextStatus,
                adjustmentNote: decision === 'Revision_Required' ? reason.trim() : null,
                adjustmentsForwardedAt:
                  decision === 'Revision_Required' ? null : phase.adjustmentsForwardedAt,
                approvedDate: phaseApproved ? now : null,
                startDate: phaseApproved ? startDateStr : null,
                endDate: phaseApproved ? endDateStr : null,
              },
            });
          }

          primaryProject = await tx.project.findUnique({ where: { id: primaryProject.id } });
        }

        // Create proposal records for every phase under seniorProjectId
        const allPhases = primaryProject.seniorProjectId
          ? await tx.project.findMany({ where: { seniorProjectId: primaryProject.seniorProjectId } })
          : [primaryProject];

        for (const phase of allPhases) {
          const prevProposals = await tx.proposal.findMany({
            where: { projectId: phase.id },
            select: { id: true, version: true, status: true },
          });

          const revisionIds = prevProposals
            .filter((p) => p.status === 'Revision_Required')
            .map((p) => p.id);
          if (revisionIds.length) {
            await tx.proposal.updateMany({
              where: { id: { in: revisionIds } },
              data: { reviewedDate: now },
            });
          }

          const nextVersion = Math.max(0, ...prevProposals.map((p) => p.version)) + 1;
          await tx.proposal.create({
            data: {
              projectId: phase.id,
              version: nextVersion,
              title: selected.title,
              summary: String(selected.proposal?.summary || '').trim(),
              objectives: String(selected.proposal?.objectives || '').trim(),
              methodology: String(selected.proposal?.methodology || '').trim(),
              scope: String(selected.proposal?.scope || '').trim(),
              timeline: String(selected.proposal?.timeline || '').trim(),
              status: decision === 'Approved' ? 'Approved' : 'Revision_Required',
              submittedById: selected.submittedById,
              submittedDate: now,
              reviewedById: reviewerId,
              reviewedDate: now,
            },
          });
        }
      }

      const notifType =
        decision === 'Approved'
          ? 'approval'
          : decision === 'Revision_Required'
            ? 'revision'
            : 'rejection';
      const notifMsg =
        decision === 'Approved'
          ? `Your title and proposal “${selected.title}” were approved for Senior I and Senior II.`
          : decision === 'Revision_Required'
            ? `Adjustments are required for “${selected.title}”: ${reason.trim()}`
            : `All title and proposal options were rejected: ${reason.trim()}`;

      for (const studentId of studentIds) {
        await createNotification(
          tx,
          studentId,
          notifType,
          notifMsg,
          primaryProject ? `/app/projects/${primaryProject.id}` : '/app/submit-title',
          primaryProject?.id || null,
        );
      }

      if (primaryProject?.advisorId && decision === 'Revision_Required') {
        await createNotification(
          tx,
          primaryProject.advisorId,
          'revision',
          `Title and proposal adjustments are required for “${primaryProject.title}”: ${reason.trim()}`,
          '/app/assigned-projects',
          primaryProject.id,
        );
      }

      const auditAction =
        decision === 'Approved' ? 'APPROVE' : decision === 'Rejected' ? 'REJECT' : 'REVISE';

      await createAuditLog(
        tx,
        reviewerId,
        'Title',
        selected?.id || title.submissionId || title.id,
        auditAction,
        `${rawDecision} group title and proposal packet`,
        'Pending',
        rawDecision,
      );

      const refreshedTitle = await tx.title.findUnique({
        where: { id: (selected || title).id },
        include: { titleChecks: true },
      });

      return { title: refreshedTitle, project: primaryProject };
    });

    return success(res, {
      title: mapTitle(result.title),
      project: result.project ? mapProject(result.project) : null,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { listTitles, submitTitle, reviewTitle };
