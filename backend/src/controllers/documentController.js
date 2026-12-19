const fs = require('fs');
const path = require('path');
const prisma = require('../config/database');
const { UPLOAD_DIR } = require('../middleware/upload');
const { success, error, notFound } = require('../utils/response');
const { createNotification, createAuditLog } = require('../utils/notifications');
const { canAccessProject, getProjectParticipantIds } = require('../services/projectAccessService');
const { emitToUser } = require('../sockets');
const logger = require('../utils/logger');

function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    logger.warn(`Failed to remove file ${filePath}: ${err.message}`);
  }
}

function formatDocument(doc) {
  if (!doc) return doc;
  return {
    id: doc.id,
    projectId: doc.projectId,
    uploadedBy: doc.uploadedById,
    uploadedById: doc.uploadedById,
    name: doc.name,
    documentType: doc.documentType,
    mimeType: doc.mimeType,
    fileSize: doc.fileSize,
    uploadedDate: doc.uploadedDate,
    description: doc.description,
    path: doc.path,
    createdAt: doc.createdAt,
  };
}

function resolveDocumentPath(storedPath) {
  if (!storedPath) return null;
  const cleaned = storedPath.replace(/^uploads[\\/]/i, '');
  const baseDir = path.resolve(UPLOAD_DIR);
  const resolved = path.resolve(baseDir, cleaned);
  if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
    return null;
  }
  return resolved;
}

/**
 * POST /api/documents/upload
 */
async function upload(req, res, next) {
  try {
    if (!req.file) {
      return error(res, 'A file is required.', 'VALIDATION_ERROR', 400);
    }

    const { projectId, documentType = 'Proposal', description = '' } = req.body;
    if (!projectId) {
      safeUnlink(req.file.path);
      return error(res, 'projectId is required.', 'VALIDATION_ERROR', 400);
    }

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      safeUnlink(req.file.path);
      return notFound(res, 'Project not found.');
    }

    if (!canAccessProject(req.user, project)) {
      safeUnlink(req.file.path);
      return error(res, 'You do not have access to this project.', 'FORBIDDEN', 403);
    }

    // Validate against SystemSettings if configured
    const settings = await prisma.systemSettings.findUnique({ where: { id: 'singleton' } });
    if (settings) {
      const ext = path.extname(req.file.originalname).replace('.', '').toLowerCase();
      if (
        Array.isArray(settings.allowedFileTypes) &&
        settings.allowedFileTypes.length > 0 &&
        ext &&
        !settings.allowedFileTypes.map((t) => t.toLowerCase()).includes(ext)
      ) {
        safeUnlink(req.file.path);
        return error(
          res,
          `File extension ".${ext}" is not permitted by system settings.`,
          'INVALID_FILE_TYPE',
          400,
        );
      }

      const maxBytes = (settings.maxFileSizeMb || 50) * 1024 * 1024;
      if (req.file.size > maxBytes) {
        safeUnlink(req.file.path);
        return error(
          res,
          `File exceeds maximum allowed size of ${settings.maxFileSizeMb} MB.`,
          'FILE_TOO_LARGE',
          413,
        );
      }
    }

    const relativePath = path.relative(path.resolve(UPLOAD_DIR), req.file.path).replace(/\\/g, '/');

    const doc = await prisma.document.create({
      data: {
        projectId,
        uploadedById: req.user.id,
        name: req.file.originalname,
        documentType: String(documentType || 'Proposal').trim(),
        mimeType: req.file.mimetype,
        fileSize: req.file.size,
        description: String(description || ''),
        path: relativePath,
      },
    });

    await createAuditLog(
      prisma,
      req.user.id,
      'Document',
      doc.id,
      'UPLOAD',
      `Uploaded ${doc.documentType}: ${doc.name}`,
    );

    const participantIds = getProjectParticipantIds(project, req.user.id);
    await Promise.all(
      participantIds.map(async (uid) => {
        const notif = await createNotification(
          prisma,
          uid,
          'system',
          `${req.user.name} uploaded "${doc.name}" (${doc.documentType}) to ${project.title}.`,
          `/projects/${project.id}`,
          project.id,
        );
        if (notif) {
          emitToUser(uid, 'notification', { notification: notif });
        }
      }),
    );

    return success(res, formatDocument(doc), 201);
  } catch (err) {
    if (req.file?.path) safeUnlink(req.file.path);
    next(err);
  }
}

/**
 * GET /api/documents/:id
 */
async function getById(req, res, next) {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      include: { project: true },
    });

    if (!doc) {
      return notFound(res, 'Document not found.');
    }
    if (!canAccessProject(req.user, doc.project)) {
      return error(res, 'You do not have access to this document.', 'FORBIDDEN', 403);
    }

    return success(res, formatDocument(doc));
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/documents/:id/download
 */
async function download(req, res, next) {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      include: { project: true },
    });

    if (!doc) {
      return notFound(res, 'Document not found.');
    }
    if (!canAccessProject(req.user, doc.project)) {
      return error(res, 'You do not have access to this document.', 'FORBIDDEN', 403);
    }

    const filePath = resolveDocumentPath(doc.path);
    if (!filePath || !fs.existsSync(filePath)) {
      return notFound(res, 'Document file is missing from storage.');
    }

    return res.download(filePath, doc.name);
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/documents/:id
 */
async function remove(req, res, next) {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      include: { project: true },
    });

    if (!doc) {
      return notFound(res, 'Document not found.');
    }

    const isOwner = doc.uploadedById === req.user.id;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'sysadmin';
    if (!isOwner && !isAdmin) {
      return error(res, 'Only the uploader or an administrator can delete this document.', 'FORBIDDEN', 403);
    }

    const filePath = resolveDocumentPath(doc.path);
    safeUnlink(filePath);

    await prisma.document.delete({ where: { id: doc.id } });

    await createAuditLog(
      prisma,
      req.user.id,
      'Document',
      doc.id,
      'DELETE',
      `Deleted document: ${doc.name}`,
      { id: doc.id, name: doc.name, projectId: doc.projectId },
    );

    return success(res, { id: doc.id, deleted: true });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/documents
 */
async function list(req, res, next) {
  try {
    const where = {};
    if (req.user.role === 'student') {
      where.project = {
        OR: [
          { ownerId: req.user.id },
          { leadId: req.user.id },
          { memberIds: { has: req.user.id } },
        ],
      };
    } else if (req.user.role === 'advisor') {
      where.project = { advisorId: req.user.id };
    } else if (req.user.role === 'examiner') {
      where.project = { examinerId: req.user.id };
    }

    if (req.query.projectId) {
      where.projectId = String(req.query.projectId);
    }

    const take = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), 1000);
    const docs = await prisma.document.findMany({
      where,
      orderBy: { uploadedDate: 'desc' },
      take,
    });

    return success(res, docs.map(formatDocument));
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/documents/project/:projectId
 */
async function listByProject(req, res, next) {
  try {
    const { projectId } = req.params;
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return notFound(res, 'Project not found.');
    }
    if (!canAccessProject(req.user, project)) {
      return error(res, 'You do not have access to this project.', 'FORBIDDEN', 403);
    }

    const docs = await prisma.document.findMany({
      where: { projectId },
      orderBy: { uploadedDate: 'desc' },
    });

    return success(res, docs.map(formatDocument));
  } catch (err) {
    next(err);
  }
}

module.exports = {
  upload,
  list,
  getById,
  download,
  remove,
  listByProject,
};
