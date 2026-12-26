const prisma = require('../config/database');
const { success, error } = require('../utils/response');
const { createAuditLog } = require('../utils/notifications');

const DEFAULT_DEPARTMENTS = [
  'Computer Science',
  'Information Systems',
  'Information Technology',
  'Software Engineering',
];

async function ensureSettingsAndDepartments() {
  const settings = await prisma.systemSettings.upsert({
    where: { id: 'singleton' },
    create: { id: 'singleton' },
    update: {},
  });

  let departments = await prisma.department.findMany({ orderBy: { name: 'asc' } });
  if (!departments.length) {
    await prisma.department.createMany({
      data: DEFAULT_DEPARTMENTS.map((name) => ({ name })),
      skipDuplicates: true,
    });
    departments = await prisma.department.findMany({ orderBy: { name: 'asc' } });
  }

  return {
    ...settings,
    gradingWeights: {
      advisor: settings.advisorWeight,
      examiner: settings.examinerWeight,
    },
    departments: departments.map((d) => d.name),
  };
}

async function getSettings(req, res, next) {
  try {
    const payload = await ensureSettingsAndDepartments();
    return success(res, payload);
  } catch (err) {
    next(err);
  }
}

async function updateSettings(req, res, next) {
  try {
    const body = req.body || {};
    const current = await ensureSettingsAndDepartments();

    const scalarFields = [
      'passwordMinLength',
      'sessionTimeoutMinutes',
      'maxLoginAttempts',
      'loginLockMinutes',
      'backupSchedule',
      'backupTime',
      'backupRetentionDays',
      'maxFileSizeMb',
      'allowedFileTypes',
      'smtpHost',
      'smtpPort',
      'smtpSecure',
      'emailNotifications',
      'deadlineReminders',
      'escalationAfterDays',
    ];

    const data = {};
    for (const field of scalarFields) {
      if (body[field] !== undefined) {
        data[field] = body[field];
      }
    }

    // Handle grading weights either via gradingWeights object or advisorWeight/examinerWeight
    const hasWeightsUpdate =
      body.gradingWeights !== undefined
      || body.advisorWeight !== undefined
      || body.examinerWeight !== undefined;

    if (hasWeightsUpdate) {
      const supW = Number(
        body.gradingWeights?.advisor ?? body.advisorWeight ?? current.advisorWeight,
      );
      const exW = Number(
        body.gradingWeights?.examiner ?? body.examinerWeight ?? current.examinerWeight,
      );

      // Official St. Mary's forms fix the split at advisor 50 + examiner 50
      // (OF/SMU/013 and OF/UGP/014), so the weights are no longer editable.
      if (supW !== 50 || exW !== 50) {
        return error(
          res,
          "Grading weights are fixed by the official St. Mary's assessment forms: advisor 50 and examiner 50.",
          'INVALID_GRADING_WEIGHTS',
        );
      }

      const weightsChanged = supW !== current.advisorWeight || exW !== current.examinerWeight;
      if (weightsChanged) {
        const evals = await prisma.evaluation.findMany({
          select: { projectId: true, evaluatorRole: true, status: true },
        });
        const hasIncomplete = evals.some(
          (ev) =>
            ev.status !== 'Submitted'
            || !evals.some(
              (other) =>
                other.projectId === ev.projectId
                && other.evaluatorRole !== ev.evaluatorRole
                && other.status === 'Submitted',
            ),
        );
        if (hasIncomplete) {
          return error(
            res,
            'Grading weights cannot change while a phase has an incomplete evaluator assessment.',
            'GRADING_WEIGHTS_LOCKED',
          );
        }
      }

      data.advisorWeight = supW;
      data.examinerWeight = exW;
    }

    let nextDepartments = null;
    if (Array.isArray(body.departments)) {
      nextDepartments = Array.from(
        new Set(body.departments.map((d) => String(d || '').trim()).filter(Boolean)),
      );
      if (!nextDepartments.length) {
        return error(res, 'Department list cannot be empty.', 'INVALID_DEPARTMENTS');
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.systemSettings.upsert({
        where: { id: 'singleton' },
        create: { id: 'singleton', ...data },
        update: data,
      });

      if (nextDepartments) {
        const existingDepts = await tx.department.findMany();
        const existingNames = existingDepts.map((d) => d.name);
        const toAdd = nextDepartments.filter((name) => !existingNames.includes(name));
        const toRemove = existingNames.filter((name) => !nextDepartments.includes(name));

        if (toAdd.length) {
          await tx.department.createMany({
            data: toAdd.map((name) => ({ name })),
            skipDuplicates: true,
          });
        }

        if (toRemove.length) {
          await tx.department.deleteMany({ where: { name: { in: toRemove } } });
          await tx.user.updateMany({
            where: { department: { in: toRemove } },
            data: { department: nextDepartments[0] },
          });
        }
      }

      await createAuditLog(
        tx,
        req.user.id,
        'Settings',
        'system',
        'UPDATE',
        'Updated system settings',
        current,
        body,
      );
    });

    const updated = await ensureSettingsAndDepartments();
    return success(res, updated);
  } catch (err) {
    next(err);
  }
}

module.exports = { getSettings, updateSettings };
