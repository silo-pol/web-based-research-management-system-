const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const prisma = require('../config/database');
const { UPLOAD_DIR } = require('../middleware/upload');
const ollamaClient = require('../integrations/ai/ollamaClient');
const openAlexClient = require('../integrations/academic-search/openAlexClient');
const { jaccardSimilarity, extractChunks } = require('../services/similarityService');
const { success, error, notFound } = require('../utils/response');
const { createAuditLog } = require('../utils/notifications');
const logger = require('../utils/logger');

const VALID_DECISIONS = ['cleared', 'flagged', 'escalated'];

function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (err) {
    logger.warn(`Failed to delete temp file ${filePath}: ${err.message}`);
  }
}

async function extractTextFromBuffer(buffer, mimeType, filename = '') {
  const ext = path.extname(filename).toLowerCase();

  if (mimeType === 'application/pdf' || ext === '.pdf') {
    const data = await pdfParse(buffer);
    return (data.text || '').trim();
  }

  if (
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    ext === '.docx'
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return (result.value || '').trim();
  }

  if (mimeType === 'text/plain' || ext === '.txt') {
    return buffer.toString('utf-8').trim();
  }

  const err = new Error(
    `Unsupported file format (${ext || mimeType}) for plagiarism text extraction. Please upload PDF, DOCX, or TXT.`,
  );
  err.status = 400;
  err.code = 'UNSUPPORTED_FORMAT';
  throw err;
}

function canReviewProjectPlagiarism(user, project) {
  if (!user || !project) return false;
  if (user.role === 'admin' || user.role === 'sysadmin') return true;
  if (user.role === 'advisor' && project.advisorId === user.id) return true;
  if (user.role === 'examiner' && project.examinerId === user.id) return true;
  return false;
}

/**
 * POST /api/plagiarism/analyze
 * Authorized: advisor, examiner (assigned), admin, sysadmin
 */
async function analyze(req, res, next) {
  let report = null;
  try {
    const { projectId, documentId } = req.body || {};

    if (!projectId) {
      if (req.file?.path) safeUnlink(req.file.path);
      return error(res, 'projectId is required.', 'VALIDATION_ERROR', 400);
    }

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      if (req.file?.path) safeUnlink(req.file.path);
      return notFound(res, 'Project not found.');
    }

    if (!canReviewProjectPlagiarism(req.user, project)) {
      if (req.file?.path) safeUnlink(req.file.path);
      return error(
        res,
        'You are not authorized to run plagiarism analysis on this project.',
        'FORBIDDEN',
        403,
      );
    }

    let fileBuffer = null;
    let fileMime = '';
    let fileName = '';
    let linkedDocumentId = documentId || null;

    if (req.file) {
      fileBuffer = await fs.promises.readFile(req.file.path);
      fileMime = req.file.mimetype;
      fileName = req.file.originalname;
    } else if (documentId) {
      const doc = await prisma.document.findUnique({ where: { id: documentId } });
      if (!doc || doc.projectId !== projectId) {
        return notFound(res, 'Referenced document not found for this project.');
      }
      const cleaned = doc.path.replace(/^uploads[\\/]/i, '');
      const docPath = path.resolve(UPLOAD_DIR, cleaned);
      if (!fs.existsSync(docPath)) {
        return notFound(res, 'Document file not found on storage.');
      }
      fileBuffer = await fs.promises.readFile(docPath);
      fileMime = doc.mimeType;
      fileName = doc.name;
    } else {
      return error(res, 'A file or documentId is required for analysis.', 'VALIDATION_ERROR', 400);
    }

    const extractedText = await extractTextFromBuffer(fileBuffer, fileMime, fileName);
    if (!extractedText) {
      return error(
        res,
        'No readable text could be extracted from the uploaded file.',
        'EMPTY_DOCUMENT',
        400,
      );
    }

    // 3. Create PlagiarismReport record (status=processing)
    report = await prisma.plagiarismReport.create({
      data: {
        projectId,
        documentId: linkedDocumentId,
        requestedById: req.user.id,
        status: 'processing',
        documentText: extractedText,
      },
    });

    const chunks = extractChunks(extractedText, 400, 80, 25);
    const matchesToCreate = [];

    // 4a. Compare against internal projects (title, abstract, description, proposal fields)
    const otherProjects = await prisma.project.findMany({
      where: { id: { not: projectId } },
      include: {
        proposals: {
          orderBy: { version: 'desc' },
          take: 1,
        },
        titles: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    for (const other of otherProjects) {
      const latestProp = other.proposals?.[0];
      const latestTitle = other.titles?.[0];
      const sourceText = [
        other.title,
        other.description,
        latestTitle?.abstract,
        latestProp?.summary,
        latestProp?.objectives,
        latestProp?.methodology,
        latestProp?.scope,
        latestProp?.timeline,
      ]
        .filter(Boolean)
        .join('\n');

      if (!sourceText.trim()) continue;

      let bestChunk = null;
      let bestSim = 0;

      for (const chunk of chunks) {
        const sim = jaccardSimilarity(chunk.text, sourceText, { removeStopWords: true });
        if (sim > bestSim) {
          bestSim = sim;
          bestChunk = chunk;
        }
      }

      if (bestChunk && bestSim >= 15) {
        matchesToCreate.push({
          reportId: report.id,
          sourceTitle: `Internal Project: ${other.title}`,
          sourceUrl: `/projects/${other.id}`,
          sourceType: 'internal',
          similarity: bestSim,
          matchedPassage: bestChunk.text,
          sourcePassage: sourceText.slice(0, 500),
          startPosition: bestChunk.startPosition,
          endPosition: bestChunk.endPosition,
        });
      }
    }

    // 4b. Compare against academic sources via OpenAlex using sample chunks
    const queryChunks = [];
    if (chunks.length > 0) {
      const indices = [...new Set([0, Math.floor(chunks.length / 2), chunks.length - 1])];
      for (const idx of indices) {
        const words = chunks[idx].text.split(/\s+/).slice(0, 12).join(' ');
        if (words.trim()) queryChunks.push({ chunk: chunks[idx], query: words });
      }
    }

    const seenAcademicUrls = new Set();
    const academicResponses = await Promise.allSettled(
      queryChunks.map(({ query }) => openAlexClient.searchWorks(query, 5)),
    );

    academicResponses.forEach((result, idx) => {
      if (result.status !== 'fulfilled') return;
      const sourceChunk = queryChunks[idx].chunk;
      for (const work of result.value) {
        const dedupKey = work.url || work.title;
        if (seenAcademicUrls.has(dedupKey)) continue;

        const workText = `${work.title} ${work.abstract || ''}`.trim();
        let bestChunk = sourceChunk;
        let bestSim = jaccardSimilarity(sourceChunk.text, workText, { removeStopWords: true });

        for (const c of chunks) {
          const sim = jaccardSimilarity(c.text, workText, { removeStopWords: true });
          if (sim > bestSim) {
            bestSim = sim;
            bestChunk = c;
          }
        }

        if (bestSim >= 15) {
          seenAcademicUrls.add(dedupKey);
          matchesToCreate.push({
            reportId: report.id,
            sourceTitle: work.title,
            sourceUrl: work.url || '',
            sourceType: 'academic',
            similarity: bestSim,
            matchedPassage: bestChunk.text,
            sourcePassage: (work.abstract || work.title).slice(0, 500),
            startPosition: bestChunk.startPosition,
            endPosition: bestChunk.endPosition,
          });
        }
      }
    });

    // Sort matches descending and cap at top 20
    matchesToCreate.sort((a, b) => b.similarity - a.similarity);
    const finalMatches = matchesToCreate.slice(0, 20);

    // Overall similarity estimate
    const maxSim = finalMatches[0]?.similarity || 0;
    const avgTop =
      finalMatches.length > 0
        ? finalMatches.slice(0, 5).reduce((sum, m) => sum + m.similarity, 0) /
          Math.min(5, finalMatches.length)
        : 0;
    const overallSimilarity = Math.min(100, Math.round(maxSim * 0.6 + avgTop * 0.4));

    // 5. Use Ollama for semantic passage analysis and notes (graceful fallback if down)
    let analysisNotes = '';
    let limitations =
      'Academic comparison covers OpenAlex metadata/abstracts and internal ResearchHub submissions; paywalled full texts are not indexed.';

    try {
      const prompt = [
        {
          role: 'system',
          content:
            'You are an academic integrity analyst. Review the extracted document excerpt and candidate matches, ' +
            'then provide a concise, objective summary of overlap findings and recommendations for human review.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            projectTitle: project.title,
            overallSimilarity,
            matchCount: finalMatches.length,
            topMatches: finalMatches.slice(0, 5).map((m) => ({
              sourceTitle: m.sourceTitle,
              sourceType: m.sourceType,
              similarity: m.similarity,
              matchedPassage: m.matchedPassage.slice(0, 200),
            })),
            excerpt: extractedText.slice(0, 1200),
          }),
        },
      ];
      analysisNotes = await ollamaClient.chat(prompt);
    } catch (aiErr) {
      logger.warn(`Plagiarism AI analysis unavailable: ${aiErr.message}`);
      analysisNotes =
        finalMatches.length > 0
          ? `AI analysis unavailable. Found ${finalMatches.length} potential overlap(s) via keyword matching against internal projects and OpenAlex works (highest similarity: ${maxSim}%).`
          : 'AI analysis unavailable. No significant keyword overlaps were detected against internal projects or OpenAlex works.';
      limitations += ' Local LLM (Ollama) was unavailable during this run.';
    }

    // 6. Save matches and update PlagiarismReport
    if (finalMatches.length > 0) {
      await prisma.plagiarismMatch.createMany({ data: finalMatches });
    }

    const updatedReport = await prisma.plagiarismReport.update({
      where: { id: report.id },
      data: {
        status: 'completed',
        overallSimilarity,
        matchCount: finalMatches.length,
        analysisNotes,
        limitations,
      },
      include: {
        matches: { orderBy: { similarity: 'desc' } },
        requestedBy: { select: { id: true, name: true, email: true, role: true } },
        reviewedBy: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    await createAuditLog(
      prisma,
      req.user.id,
      'Report',
      updatedReport.id,
      'CREATE',
      `Plagiarism analysis completed for project "${project.title}" (${overallSimilarity}% similarity, ${finalMatches.length} matches)`,
    );

    return success(res, updatedReport, 201);
  } catch (err) {
    if (req.file?.path) safeUnlink(req.file.path);
    if (report?.id) {
      await prisma.plagiarismReport
        .update({
          where: { id: report.id },
          data: { status: 'failed', analysisNotes: err.message },
        })
        .catch(() => {});
    }
    next(err);
  }
}

/**
 * GET /api/plagiarism/reports/:id
 * Access: requester or project advisor/examiner/admin
 */
async function getReport(req, res, next) {
  try {
    const report = await prisma.plagiarismReport.findUnique({
      where: { id: req.params.id },
      include: {
        project: true,
        matches: { orderBy: { similarity: 'desc' } },
        requestedBy: { select: { id: true, name: true, email: true, role: true } },
        reviewedBy: { select: { id: true, name: true, email: true, role: true } },
        document: { select: { id: true, name: true, documentType: true, uploadedDate: true } },
      },
    });

    if (!report) {
      return notFound(res, 'Plagiarism report not found.');
    }

    const isRequester = report.requestedById === req.user.id;
    if (!isRequester && !canReviewProjectPlagiarism(req.user, report.project)) {
      return error(res, 'You do not have access to this plagiarism report.', 'FORBIDDEN', 403);
    }

    return success(res, report);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/plagiarism/project/:projectId
 */
async function listByProject(req, res, next) {
  try {
    const { projectId } = req.params;
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return notFound(res, 'Project not found.');
    }

    const isReviewerOrAdmin = canReviewProjectPlagiarism(req.user, project);
    const where = isReviewerOrAdmin
      ? { projectId }
      : { projectId, requestedById: req.user.id };

    if (!isReviewerOrAdmin) {
      // Ensure non-reviewers are at least project participants
      const isParticipant =
        project.ownerId === req.user.id ||
        project.leadId === req.user.id ||
        (project.memberIds || []).includes(req.user.id);
      if (!isParticipant) {
        return error(res, 'You do not have access to plagiarism reports for this project.', 'FORBIDDEN', 403);
      }
    }

    const reports = await prisma.plagiarismReport.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        matches: { orderBy: { similarity: 'desc' } },
        requestedBy: { select: { id: true, name: true, email: true, role: true } },
        reviewedBy: { select: { id: true, name: true, email: true, role: true } },
        document: { select: { id: true, name: true, documentType: true } },
      },
    });

    return success(res, reports);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/plagiarism/reports/:id/review
 * Advisor/examiner only
 */
async function reviewReport(req, res, next) {
  try {
    const { comment = '', decision } = req.body || {};
    if (!decision || !VALID_DECISIONS.includes(decision)) {
      return error(
        res,
        `decision must be one of: ${VALID_DECISIONS.join(', ')}.`,
        'VALIDATION_ERROR',
        400,
      );
    }

    const report = await prisma.plagiarismReport.findUnique({
      where: { id: req.params.id },
      include: { project: true },
    });
    if (!report) {
      return notFound(res, 'Plagiarism report not found.');
    }

    const isAssignedAdvisor =
      req.user.role === 'advisor' && report.project.advisorId === req.user.id;
    const isAssignedExaminer =
      req.user.role === 'examiner' && report.project.examinerId === req.user.id;

    if (!isAssignedAdvisor && !isAssignedExaminer) {
      return error(
        res,
        'Only the assigned advisor or examiner can review this plagiarism report.',
        'FORBIDDEN',
        403,
      );
    }

    const updated = await prisma.plagiarismReport.update({
      where: { id: report.id },
      data: {
        reviewerComment: String(comment || ''),
        reviewerDecision: decision,
        reviewedAt: new Date(),
        reviewedById: req.user.id,
      },
      include: {
        matches: { orderBy: { similarity: 'desc' } },
        requestedBy: { select: { id: true, name: true, email: true, role: true } },
        reviewedBy: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    await createAuditLog(
      prisma,
      req.user.id,
      'Report',
      report.id,
      'EVALUATE',
      `Plagiarism report marked as "${decision}"`,
    );

    return success(res, updated);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  analyze,
  getReport,
  listByProject,
  reviewReport,
};
