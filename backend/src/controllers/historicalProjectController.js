const fs = require('fs');
const path = require('path');
const prisma = require('../config/database');
const { success, error, notFound } = require('../utils/response');
const { createAuditLog } = require('../utils/notifications');
const { UPLOAD_DIR } = require('../middleware/upload');

function safeUnlink(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore cleanup error
  }
}

async function getDepartmentSet() {
  const depts = await prisma.department.findMany({ select: { name: true } });
  return new Set(depts.map((d) => d.name));
}

async function listHistoricalProjects(req, res, next) {
  try {
    const items = await prisma.historicalProject.findMany({
      orderBy: [{ year: 'desc' }, { title: 'asc' }],
    });
    return success(res, items);
  } catch (err) {
    next(err);
  }
}

async function saveHistoricalProject(req, res, next) {
  try {
    const body = req.body || {};
    const targetId = req.params.id || body.id || null;
    const title = String(body.title || '').trim();
    const department = String(body.department || '').trim();
    const year = Number(body.year);
    const description = String(body.description || '').trim();
    const currentYear = new Date().getFullYear();

    if (!title) return error(res, 'Project title is required.', 'REQUIRED');
    const validDepartments = await getDepartmentSet();
    if (!validDepartments.has(department)) {
      return error(res, 'Choose a department in the current department catalog.', 'INVALID_DEPARTMENT');
    }
    if (!Number.isInteger(year) || year < 1900 || year > currentYear) {
      return error(res, `Enter a completion year from 1900 to ${currentYear}.`, 'INVALID_YEAR');
    }

    let existing = null;
    if (targetId) {
      existing = await prisma.historicalProject.findUnique({ where: { id: targetId } });
      if (!existing) return notFound(res, 'Archived project not found.');
    }

    const candidates = await prisma.historicalProject.findMany({
      where: { year },
      select: { id: true, department: true, title: true },
    });
    const duplicate = candidates.find(
      (item) =>
        item.id !== existing?.id
        && item.department.toLowerCase() === department.toLowerCase()
        && item.title.trim().toLowerCase() === title.toLowerCase(),
    );
    if (duplicate) {
      return error(res, 'This project is already listed for that department and year.', 'DUPLICATE_PROJECT');
    }

    const nextDoc = body.finalDocumentation !== undefined
      ? body.finalDocumentation
      : (existing?.finalDocumentation ?? undefined);

    const record = await prisma.$transaction(async (tx) => {
      const saved = existing
        ? await tx.historicalProject.update({
            where: { id: existing.id },
            data: {
              title,
              department,
              year,
              description,
              ...(nextDoc !== undefined ? { finalDocumentation: nextDoc } : {}),
              updatedById: req.user.id,
            },
          })
        : await tx.historicalProject.create({
            data: {
              title,
              department,
              year,
              description,
              ...(nextDoc !== undefined ? { finalDocumentation: nextDoc } : {}),
              updatedById: req.user.id,
            },
          });

      await createAuditLog(
        tx,
        req.user.id,
        'Project',
        saved.id,
        existing ? 'UPDATE' : 'CREATE',
        `${existing ? 'Updated' : 'Added'} archived project: ${saved.title}`,
      );

      return saved;
    });

    return success(res, record, existing ? 200 : 201);
  } catch (err) {
    next(err);
  }
}

async function importHistoricalProjects(req, res, next) {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (!rows.length) {
      return error(res, 'Provide at least one project row to import.', 'VALIDATION_ERROR');
    }

    const [validDepartments, existingProjects] = await Promise.all([
      getDepartmentSet(),
      prisma.historicalProject.findMany({
        select: { department: true, year: true, title: true },
      }),
    ]);

    const existingKeys = new Set(
      existingProjects.map(
        (item) => `${item.department.toLowerCase()}|${item.year}|${item.title.trim().toLowerCase()}`,
      ),
    );
    const importedKeys = new Set();
    const currentYear = new Date().getFullYear();

    const toCreate = [];
    const errors = [];

    for (const entry of rows) {
      const rowNumber = entry?.rowNumber;
      const payload = entry?.project || {};
      const title = String(payload.title || '').trim();
      const department = String(payload.department || '').trim();
      const year = Number(payload.year);
      const description = String(payload.description || '').trim();
      const key = `${department.toLowerCase()}|${year}|${title.toLowerCase()}`;
      const rowErrors = [];

      if (!title) rowErrors.push('Project title is required.');
      if (!validDepartments.has(department)) {
        rowErrors.push(`Department "${department || 'blank'}" is not in the current department catalog.`);
      }
      if (!Number.isInteger(year) || year < 1900 || year > currentYear) {
        rowErrors.push(`Year must be from 1900 to ${currentYear}.`);
      }
      if (importedKeys.has(key) || existingKeys.has(key)) {
        rowErrors.push('This project is already listed for that department and year.');
      }

      if (rowErrors.length) {
        errors.push({ rowNumber, message: rowErrors.join(' ') });
      } else {
        importedKeys.add(key);
        toCreate.push({ title, department, year, description });
      }
    }

    if (!toCreate.length) {
      return res.status(400).json({
        ok: false,
        error: 'No archived projects were imported. Correct the listed rows and try again.',
        code: 'IMPORT_FAILED',
        created: [],
        errors,
      });
    }

    const created = await prisma.$transaction(async (tx) => {
      const savedList = [];
      for (const item of toCreate) {
        const record = await tx.historicalProject.create({
          data: {
            ...item,
            updatedById: req.user.id,
          },
        });
        savedList.push(record);
        await createAuditLog(
          tx,
          req.user.id,
          'Project',
          record.id,
          'CREATE',
          `Imported archived project: ${record.title}`,
        );
      }
      return savedList;
    });

    return success(res, { created, errors }, 201);
  } catch (err) {
    next(err);
  }
}

async function uploadHistoricalDocument(req, res, next) {
  try {
    const { id } = req.params;
    if (!req.file) {
      return error(res, 'A file is required.', 'VALIDATION_ERROR');
    }

    const existing = await prisma.historicalProject.findUnique({ where: { id } });
    if (!existing) {
      safeUnlink(req.file.path);
      return notFound(res, 'Archived project not found.');
    }

    const relativePath = path.relative(path.resolve(UPLOAD_DIR), req.file.path).replace(/\\/g, '/');
    const docMeta = {
      name: req.file.originalname,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      path: relativePath,
    };

    const prevPath = existing.finalDocumentation?.path
      ? path.resolve(UPLOAD_DIR, existing.finalDocumentation.path)
      : null;

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.historicalProject.update({
        where: { id },
        data: {
          finalDocumentation: docMeta,
          updatedById: req.user.id,
        },
      });
      await createAuditLog(
        tx,
        req.user.id,
        'Project',
        saved.id,
        'UPLOAD',
        `Uploaded final documentation for archived project: ${saved.title}`,
      );
      return saved;
    });

    if (prevPath && prevPath !== req.file.path) {
      safeUnlink(prevPath);
    }

    return success(res, updated);
  } catch (err) {
    if (req.file?.path) safeUnlink(req.file.path);
    next(err);
  }
}

async function downloadHistoricalDocument(req, res, next) {
  try {
    const { id } = req.params;
    const project = await prisma.historicalProject.findUnique({ where: { id } });
    if (!project || !project.finalDocumentation?.path) {
      return notFound(res, 'Documentation file not found.');
    }

    const absPath = path.resolve(UPLOAD_DIR, project.finalDocumentation.path);
    if (!absPath.startsWith(path.resolve(UPLOAD_DIR)) || !fs.existsSync(absPath)) {
      return notFound(res, 'Documentation file is missing on server disk.');
    }

    const filename = project.finalDocumentation.name || 'documentation.pdf';
    const mimeType = project.finalDocumentation.mimeType || 'application/octet-stream';
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(filename)}"`);
    return res.sendFile(absPath);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listHistoricalProjects,
  saveHistoricalProject,
  importHistoricalProjects,
  uploadHistoricalDocument,
  downloadHistoricalDocument,
};
