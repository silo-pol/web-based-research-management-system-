const prisma = require('../config/database');
const { success, error, notFound } = require('../utils/response');
const { createNotification, createAuditLog } = require('../utils/notifications');
const { mapProjectPhase } = require('../utils/mappers');

const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  department: true,
  avatarColor: true,
};

async function listEvaluations(req, res, next) {
  try {
    const where = {};
    if (req.user.role === 'advisor' || req.user.role === 'examiner') {
      where.evaluatorId = req.user.id;
    } else if (req.user.role === 'student') {
      where.project = {
        OR: [{ ownerId: req.user.id }, { memberIds: { has: req.user.id } }],
      };
    }

    const evaluations = await prisma.evaluation.findMany({
      where,
      include: {
        evaluator: { select: USER_PUBLIC_SELECT },
        project: {
          select: {
            id: true,
            title: true,
            phase: true,
            status: true,
            department: true,
            ownerId: true,
            memberIds: true,
            advisorId: true,
            examinerId: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const mapped = evaluations.map((ev) => ({
      ...ev,
      project: ev.project ? { ...ev.project, phase: mapProjectPhase(ev.project.phase) } : undefined,
    }));

    return success(res, mapped);
  } catch (err) {
    next(err);
  }
}

async function getProjectEvaluations(req, res, next) {
  try {
    const { projectId } = req.params;
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) return notFound(res, 'Project not found.');

    const isAdmin = ['admin', 'sysadmin'].includes(req.user.role);
    const isAdvisor = req.user.role === 'advisor' && project.advisorId === req.user.id;
    const isExaminer = req.user.role === 'examiner' && project.examinerId === req.user.id;
    const isStudent =
      req.user.role === 'student'
      && (project.ownerId === req.user.id || (project.memberIds || []).includes(req.user.id));

    if (!isAdmin && !isAdvisor && !isExaminer && !isStudent) {
      return error(res, "You don't have permission to view these evaluations.", 'FORBIDDEN', 403);
    }

    const [evaluations, publishedResults] = await Promise.all([
      prisma.evaluation.findMany({
        where: isAdvisor || isExaminer ? { projectId, evaluatorId: req.user.id } : { projectId },
        include: { evaluator: { select: USER_PUBLIC_SELECT } },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.publishedResult.findMany({
        where: isStudent ? { projectId, studentId: req.user.id } : { projectId },
        include: { student: { select: USER_PUBLIC_SELECT } },
      }),
    ]);

    return success(res, {
      projectId,
      evaluations: isStudent ? [] : evaluations,
      publishedResults,
    });
  } catch (err) {
    next(err);
  }
}

async function saveAssessment(req, res, next) {
  try {
    const {
      projectId,
      rubric = [],
      studentAssessments = {},
      comments = '',
      submit = false,
    } = req.body;
    const evaluatorId = req.user.id;
    const expectedRole = req.user.role;

    if (!projectId) {
      return error(res, 'projectId is required.', 'VALIDATION_ERROR');
    }

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    const assigned =
      project
      && ((expectedRole === 'advisor' && project.advisorId === evaluatorId)
        || (expectedRole === 'examiner' && project.examinerId === evaluatorId));

    if (!assigned || project.status !== 'Final_Submitted') {
      return error(
        res,
        'Only the assigned advisor or examiner can assess a submitted project phase.',
        'NOT_EVALUATABLE',
      );
    }

    const existing = await prisma.evaluation.findUnique({
      where: { projectId_evaluatorId: { projectId: project.id, evaluatorId } },
    });

    if (existing?.status === 'Submitted') {
      return error(res, 'Submitted assessments are locked and cannot be overwritten.', 'ASSESSMENT_LOCKED');
    }

    const settings = await prisma.systemSettings.findUnique({ where: { id: 'singleton' } });
    const allocation =
      expectedRole === 'advisor'
        ? Number(settings?.advisorWeight ?? 50)
        : Number(settings?.examinerWeight ?? 50);

    if (!Number.isFinite(allocation) || allocation <= 0) {
      return error(
        res,
        'The grading allocation is invalid. Ask an administrator to review grading weights.',
        'INVALID_WEIGHT',
      );
    }

    if (
      !Array.isArray(rubric)
      || !rubric.length
      || rubric.some(
        (c) =>
          !c?.id
          || !String(c.label || '').trim()
          || !Number.isFinite(Number(c.maxMark))
          || Number(c.maxMark) <= 0,
      )
    ) {
      return error(res, 'Add valid assessment criteria and maximum marks before saving.', 'INVALID_RUBRIC');
    }

    if (new Set(rubric.map((c) => c.id)).size !== rubric.length) {
      return error(res, 'Assessment criteria must have unique identifiers.', 'INVALID_RUBRIC');
    }

    const rubricMaximum =
      Math.round(rubric.reduce((sum, c) => sum + Number(c.maxMark), 0) * 100) / 100;
    if (submit && rubricMaximum !== allocation) {
      return error(
        res,
        `Your criteria must total exactly ${allocation} marks before submission.`,
        'RUBRIC_TOTAL_MISMATCH',
      );
    }

    const students = [...new Set([project.ownerId, ...(project.memberIds || [])])];
    const sanitizedAssessments = {};

    for (const studentId of students) {
      const current = studentAssessments?.[studentId] || {};
      const marks = {};
      for (const criterion of rubric) {
        const rawMark = current.marks?.[criterion.id];
        if (rawMark === '' || rawMark === null || rawMark === undefined) {
          if (submit) {
            return error(res, 'Enter a mark for every criterion for each student.', 'INCOMPLETE_ASSESSMENT');
          }
          marks[criterion.id] = '';
          continue;
        }
        const mark = Number(rawMark);
        if (!Number.isFinite(mark) || mark < 0 || mark > Number(criterion.maxMark)) {
          return error(
            res,
            `Marks must be between 0 and ${criterion.maxMark} for "${criterion.label}".`,
            'INVALID_MARK',
          );
        }
        marks[criterion.id] = mark;
      }
      sanitizedAssessments[studentId] = {
        marks,
        feedback: String(current.feedback || '').trim(),
      };
    }

    const cleanRubric = rubric.map((c) => ({
      id: c.id,
      label: String(c.label).trim(),
      description: String(c.description || '').trim(),
      maxMark: Number(c.maxMark),
    }));

    const now = new Date();
    const phaseLabel = mapProjectPhase(project.phase);

    const saved = await prisma.$transaction(async (tx) => {
      const assessment = await tx.evaluation.upsert({
        where: { projectId_evaluatorId: { projectId: project.id, evaluatorId } },
        create: {
          projectId: project.id,
          evaluatorId,
          evaluatorRole: expectedRole,
          allocation,
          status: submit ? 'Submitted' : 'Draft',
          rubric: cleanRubric,
          studentAssessments: sanitizedAssessments,
          submittedAt: submit ? now : null,
          comments: String(comments || '').trim(),
        },
        update: {
          allocation,
          status: submit ? 'Submitted' : 'Draft',
          rubric: cleanRubric,
          studentAssessments: sanitizedAssessments,
          submittedAt: submit ? now : existing?.submittedAt || null,
          comments: String(comments || '').trim(),
        },
        include: { evaluator: { select: USER_PUBLIC_SELECT } },
      });

      await createAuditLog(
        tx,
        evaluatorId,
        'Evaluation',
        assessment.id,
        submit ? 'EVALUATE' : 'UPDATE',
        `${submit ? 'Submitted' : 'Saved draft'} ${expectedRole} assessments for ${students.length} student(s) in ${phaseLabel}`,
      );

      if (submit) {
        const admins = await tx.user.findMany({
          where: { role: 'admin', status: 'Active' },
          select: { id: true },
        });

        for (const admin of admins) {
          await createNotification(
            tx,
            admin.id,
            'evaluation',
            `${req.user.name} submitted ${expectedRole} grades for ${phaseLabel}: “${project.title}”.`,
            '/app/reports',
            project.id,
          );
        }

        const counterpart = await tx.evaluation.findFirst({
          where: {
            projectId: project.id,
            evaluatorRole: { not: expectedRole },
            status: 'Submitted',
          },
        });

        if (counterpart) {
          for (const admin of admins) {
            await createNotification(
              tx,
              admin.id,
              'evaluation',
              `Both advisor and examiner grades are submitted for ${phaseLabel}: “${project.title}”. Results are ready to publish.`,
              '/app/reports',
              project.id,
            );
          }
        }
      }

      return assessment;
    });

    return success(res, saved, existing ? 200 : 201);
  } catch (err) {
    next(err);
  }
}

async function publishResults(req, res, next) {
  try {
    const { projectId } = req.params;
    const { overallFeedback = '' } = req.body || {};

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) return notFound(res, 'Project not found.');

    const submittedEvaluations = await prisma.evaluation.findMany({
      where: { projectId, status: 'Submitted' },
    });

    const advisorAssessment = submittedEvaluations.find((e) => e.evaluatorRole === 'advisor');
    const examinerAssessment = submittedEvaluations.find((e) => e.evaluatorRole === 'examiner');

    if (!advisorAssessment || !examinerAssessment) {
      return error(
        res,
        'Both advisor and examiner assessments must be submitted before publishing results.',
        'ASSESSMENTS_INCOMPLETE',
      );
    }

    const students = [...new Set([project.ownerId, ...(project.memberIds || [])])];
    const now = new Date();
    const phaseLabel = mapProjectPhase(project.phase);

    const calcMark = (assessment, studentId) => {
      const studentEntry = assessment.studentAssessments?.[studentId] || {};
      const total = (assessment.rubric || []).reduce(
        (sum, criterion) => sum + Number(studentEntry.marks?.[criterion.id] ?? 0),
        0,
      );
      return Math.round(total * 100) / 100;
    };

    const published = await prisma.$transaction(async (tx) => {
      const results = [];
      for (const studentId of students) {
        const advisorMark = calcMark(advisorAssessment, studentId);
        const examinerMark = calcMark(examinerAssessment, studentId);
        const finalMark = Math.round((advisorMark + examinerMark) * 100) / 100;

        const record = await tx.publishedResult.upsert({
          where: { projectId_studentId: { projectId: project.id, studentId } },
          create: {
            projectId: project.id,
            studentId,
            advisorMark,
            examinerMark,
            finalMark,
            advisorFeedback: advisorAssessment.studentAssessments?.[studentId]?.feedback || '',
            examinerFeedback: examinerAssessment.studentAssessments?.[studentId]?.feedback || '',
            overallFeedback:
              String(overallFeedback || '').trim()
              || 'This numerical result combines the independently submitted advisor and examiner assessments.',
            publishedAt: now,
          },
          update: {
            advisorMark,
            examinerMark,
            finalMark,
            advisorFeedback: advisorAssessment.studentAssessments?.[studentId]?.feedback || '',
            examinerFeedback: examinerAssessment.studentAssessments?.[studentId]?.feedback || '',
            overallFeedback:
              String(overallFeedback || '').trim()
              || 'This numerical result combines the independently submitted advisor and examiner assessments.',
            publishedAt: now,
          },
        });
        results.push(record);
      }

      const ownerResult = results.find((r) => r.studentId === project.ownerId);

      await tx.project.update({
        where: { id: project.id },
        data: {
          status: 'Completed',
          completionDate: now,
          finalScore: ownerResult ? ownerResult.finalMark : null,
        },
      });

      // Unlock Senior II if Senior I is 100% complete and all results published
      if (project.phase === 'Senior_I') {
        const seniorTwo = await tx.project.findFirst({
          where: { parentPhaseId: project.id, phase: 'Senior_II' },
        });
        if (seniorTwo && seniorTwo.status === 'Draft' && project.progress === 100) {
          await tx.project.update({
            where: { id: seniorTwo.id },
            data: {
              status: seniorTwo.advisorId ? 'In_Progress' : 'Approved',
              approvedDate: now,
              startDate: now.toISOString().slice(0, 10),
            },
          });
        }
      }

      for (const r of results) {
        await createNotification(
          tx,
          r.studentId,
          'evaluation',
          `Both assessments are complete. Your ${phaseLabel} result is published: ${r.finalMark}/100.`,
          `/app/projects/${project.id}`,
          project.id,
        );
      }

      await createAuditLog(
        tx,
        req.user.id,
        'Evaluation',
        project.id,
        'APPROVE',
        `Published final results for ${phaseLabel}: “${project.title}”`,
      );

      return results;
    });

    return success(res, published);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listEvaluations,
  getProjectEvaluations,
  saveAssessment,
  publishResults,
};
