const prisma = require('../config/database');
const ollamaClient = require('../integrations/ai/ollamaClient');
const openAlexClient = require('../integrations/academic-search/openAlexClient');
const crossrefClient = require('../integrations/academic-search/crossrefClient');
const { jaccardSimilarity, getTitleVerdict } = require('../services/similarityService');
const { mapProjectStatus } = require('../utils/mappers');
const { success, error, notFound } = require('../utils/response');
const logger = require('../utils/logger');

/**
 * Extracts and parses the first JSON object or array from an LLM response string.
 */
function parseLlmJson(text) {
  if (!text || typeof text !== 'string') return null;
  const cleaned = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    if (objMatch) {
      try {
        return JSON.parse(objMatch[0]);
      } catch {
        // fall through
      }
    }
    const arrMatch = cleaned.match(/\[[\s\S]*\]/);
    if (arrMatch) {
      try {
        return JSON.parse(arrMatch[0]);
      } catch {
        // fall through
      }
    }
    return null;
  }
}

/**
 * Computes internal project matches using keyword Jaccard similarity
 * and optional PostgreSQL pg_trgm similarity if the extension is enabled.
 */
async function findInternalProjectMatches(titleText, abstractText, excludeProjectId = null) {
  const projects = await prisma.project.findMany({
    where: excludeProjectId ? { id: { not: excludeProjectId } } : undefined,
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
      createdAt: true,
      proposals: {
        select: { summary: true, objectives: true },
        orderBy: { version: 'desc' },
        take: 1,
      },
    },
  });

  // Optional pg_trgm lookup (ignored silently if extension is unavailable)
  const trgmScores = new Map();
  try {
    const rows = await prisma.$queryRaw`
      SELECT id, similarity(title, ${titleText}) AS sim
      FROM projects
      WHERE similarity(title, ${titleText}) > 0.15
      ORDER BY sim DESC
      LIMIT 10
    `;
    if (Array.isArray(rows)) {
      for (const row of rows) {
        trgmScores.set(row.id, Math.round(Number(row.sim) * 100));
      }
    }
  } catch {
    // pg_trgm extension not installed; rely on JS Jaccard matching
  }

  const matches = [];
  for (const project of projects) {
    const titleSim = jaccardSimilarity(titleText, project.title);
    const proposalText = [
      project.description || '',
      project.proposals?.[0]?.summary || '',
      project.proposals?.[0]?.objectives || '',
    ]
      .filter(Boolean)
      .join(' ');

    const abstractSim =
      abstractText && proposalText
        ? jaccardSimilarity(abstractText, proposalText, { removeStopWords: true })
        : 0;

    const combinedJaccard = abstractText && proposalText
      ? Math.round(titleSim * 0.7 + abstractSim * 0.3)
      : titleSim;

    const trgmScore = trgmScores.get(project.id) || 0;
    const similarity = Math.min(100, Math.max(combinedJaccard, trgmScore));

    if (similarity >= 10) {
      matches.push({
        title: project.title,
        similarity,
        status: mapProjectStatus(project.status),
        year: project.createdAt ? new Date(project.createdAt).getFullYear() : null,
        description: project.description || '',
        source: 'internal',
      });
    }
  }

  return matches.sort((a, b) => b.similarity - a.similarity).slice(0, 8);
}

/**
 * POST /api/ai/check-title
 */
async function checkTitle(req, res, next) {
  try {
    let { titleId, titleText, abstractText } = req.body || {};

    let titleRecord = null;
    if (titleId) {
      titleRecord = await prisma.title.findUnique({ where: { id: titleId } });
      if (titleRecord) {
        if (!titleText) titleText = titleRecord.title;
        if (!abstractText) abstractText = titleRecord.abstract;
      }
    }

    if (!titleText || !String(titleText).trim()) {
      return error(res, 'titleText is required.', 'VALIDATION_ERROR', 400);
    }

    const cleanTitle = String(titleText).trim();
    const cleanAbstract = abstractText ? String(abstractText).trim() : '';

    // 1. Internal DB matches
    const internalMatches = await findInternalProjectMatches(
      cleanTitle,
      cleanAbstract,
      titleRecord?.projectId || null,
    );

    // 2 & 3. OpenAlex + Crossref academic matches in parallel
    const [openAlexRes, crossrefRes] = await Promise.allSettled([
      openAlexClient.searchWorks(cleanTitle, 5),
      crossrefClient.searchWorks(cleanTitle, 5),
    ]);

    const openAlexWorks =
      openAlexRes.status === 'fulfilled'
        ? openAlexRes.value.map((w) => ({
            title: w.title,
            similarity:
              typeof w.similarity === 'number'
                ? w.similarity
                : jaccardSimilarity(cleanTitle, `${w.title} ${w.abstract || ''}`, { removeStopWords: true }),
            url: w.url,
            authors: w.authors,
            year: w.year,
            source: 'OpenAlex',
          }))
        : [];

    const crossrefWorks =
      crossrefRes.status === 'fulfilled'
        ? crossrefRes.value.map((w) => ({
            title: w.title,
            similarity: jaccardSimilarity(cleanTitle, `${w.title} ${w.abstract || ''}`, {
              removeStopWords: true,
            }),
            url: w.url,
            authors: w.authors,
            year: w.year,
            source: 'Crossref',
          }))
        : [];

    const academicMatches = [...openAlexWorks, ...crossrefWorks]
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 10);

    // Compute baseline lexical similarity
    const maxInternal = internalMatches[0]?.similarity || 0;
    const maxAcademic = academicMatches[0]?.similarity || 0;
    const lexicalMax = Math.max(maxInternal, maxAcademic);

    // 4. Ollama semantic similarity assessment
    let overallSimilarity = lexicalMax;
    let explanation = '';
    let suggestions = [];

    const ollamaPrompt = [
      {
        role: 'system',
        content:
          'You are an academic research originality evaluator. Respond ONLY with valid JSON containing: ' +
          '{"semanticSimilarity": number (0-100), "explanation": string, "suggestions": string[]}.',
      },
      {
        role: 'user',
        content: JSON.stringify({
          proposedTitle: cleanTitle,
          proposedAbstract: cleanAbstract,
          topInternalMatches: internalMatches.slice(0, 5),
          topAcademicMatches: academicMatches.slice(0, 5),
        }),
      },
    ];

    try {
      const llmReply = await ollamaClient.chat(ollamaPrompt);
      const parsed = parseLlmJson(llmReply);
      if (parsed && typeof parsed === 'object') {
        const aiSim = Number(parsed.semanticSimilarity);
        if (!Number.isNaN(aiSim) && aiSim >= 0 && aiSim <= 100) {
          overallSimilarity = Math.round(Math.max(lexicalMax, (lexicalMax + aiSim) / 2));
        }
        explanation = typeof parsed.explanation === 'string' && parsed.explanation.trim()
          ? parsed.explanation.trim()
          : llmReply;
        if (Array.isArray(parsed.suggestions)) {
          suggestions = parsed.suggestions.map((s) => String(s)).filter(Boolean).slice(0, 5);
        }
      } else {
        explanation = llmReply;
      }
    } catch (aiErr) {
      logger.warn(`Title check falling back without AI: ${aiErr.message}`);
      explanation =
        'AI analysis unavailable. Similarity score and matches are based on keyword matching against internal projects and external academic databases.';
      suggestions = [];
    }

    const verdict = getTitleVerdict(overallSimilarity);

    // 5. Persist TitleCheck record if linked to a valid Title in DB
    let checkId = null;
    if (titleRecord) {
      const saved = await prisma.titleCheck.create({
        data: {
          titleId: titleRecord.id,
          studentId: req.user.id,
          inputTitle: cleanTitle,
          status: 'completed',
          overallSimilarity,
          verdict,
          explanation,
          academicMatches,
          internalMatches,
          suggestions,
        },
      });
      checkId = saved.id;
    }

    return success(res, {
      checkId,
      verdict,
      overallSimilarity,
      explanation,
      internalMatches,
      academicMatches,
      suggestions,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/ai/suggest-titles
 */
async function suggestTitles(req, res, next) {
  try {
    const { currentTitle, reason = '', context = '' } = req.body || {};
    if (!currentTitle || !String(currentTitle).trim()) {
      return error(res, 'currentTitle is required.', 'VALIDATION_ERROR', 400);
    }

    const existingProjects = await prisma.project.findMany({
      select: { id: true, title: true },
    });

    const prompt = [
      {
        role: 'system',
        content:
          `${ollamaClient.RESEARCH_ASSISTANT_SYSTEM_PROMPT}\n` +
          'Generate 3 to 5 distinct, original academic research title alternatives. ' +
          'Respond ONLY with valid JSON array: [{"title": "...", "rationale": "..."}].',
      },
      {
        role: 'user',
        content: `Current title: ${String(currentTitle).trim()}\nReason for change: ${reason}\nContext: ${context}`,
      },
    ];

    let rawSuggestions = [];
    try {
      const llmReply = await ollamaClient.chat(prompt);
      const parsed = parseLlmJson(llmReply);
      const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.suggestions) ? parsed.suggestions : null;

      if (arr) {
        rawSuggestions = arr
          .map((item) =>
            typeof item === 'string'
              ? { title: item, rationale: '' }
              : { title: String(item.title || '').trim(), rationale: String(item.rationale || '').trim() },
          )
          .filter((item) => item.title)
          .slice(0, 5);
      }
    } catch (aiErr) {
      logger.warn(`suggestTitles AI unavailable: ${aiErr.message}`);
      return success(res, {
        suggestions: [],
        aiAvailable: false,
        message: 'AI analysis unavailable. Please check Ollama configuration.',
      });
    }

    const suggestions = rawSuggestions.map((s) => {
      let maxSimilarity = 0;
      for (const proj of existingProjects) {
        const sim = jaccardSimilarity(s.title, proj.title);
        if (sim > maxSimilarity) maxSimilarity = sim;
      }
      return {
        title: s.title,
        rationale: s.rationale,
        similarity: maxSimilarity,
        noveltyScore: Math.max(0, 100 - maxSimilarity),
      };
    });

    return success(res, {
      suggestions,
      aiAvailable: true,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/ai/chat
 */
async function chat(req, res, next) {
  try {
    const { message, conversationId, projectId, context } = req.body || {};
    if (!message || !String(message).trim()) {
      return error(res, 'message is required.', 'VALIDATION_ERROR', 400);
    }

    const userText = String(message).trim();
    let conversation = null;

    if (conversationId) {
      conversation = await prisma.aiConversation.findUnique({
        where: { id: conversationId },
        include: {
          messages: {
            orderBy: { createdAt: 'asc' },
            take: 20,
          },
        },
      });
      if (!conversation) {
        return notFound(res, 'Conversation not found.');
      }
      const isAdmin = req.user.role === 'admin' || req.user.role === 'sysadmin';
      if (conversation.studentId !== req.user.id && !isAdmin) {
        return error(res, 'You do not have access to this conversation.', 'FORBIDDEN', 403);
      }
    } else {
      conversation = await prisma.aiConversation.create({
        data: {
          studentId: req.user.id,
          projectId: projectId || null,
          title: userText.slice(0, 80),
        },
        include: { messages: true },
      });
    }

    await prisma.aiMessage.create({
      data: {
        conversationId: conversation.id,
        role: 'user',
        content: userText,
      },
    });

    let systemPrompt = ollamaClient.RESEARCH_ASSISTANT_SYSTEM_PROMPT;
    if (projectId || conversation.projectId) {
      const proj = await prisma.project.findUnique({
        where: { id: projectId || conversation.projectId },
        select: { title: true, description: true, phase: true },
      });
      if (proj) {
        systemPrompt += `\n\nStudent's current project: "${proj.title}". Description: ${proj.description}`;
      }
    }
    if (context) {
      systemPrompt += `\n\nAdditional context: ${typeof context === 'string' ? context : JSON.stringify(context)}`;
    }

    const historyMessages = (conversation.messages || []).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const ollamaMessages = [
      { role: 'system', content: systemPrompt },
      ...historyMessages,
      { role: 'user', content: userText },
    ];

    let assistantContent;
    let aiAvailable = true;
    try {
      assistantContent = await ollamaClient.chat(ollamaMessages);
    } catch (aiErr) {
      logger.warn(`AI chat unavailable: ${aiErr.message}`);
      aiAvailable = false;
      assistantContent = 'AI assistant is currently unavailable. Please check Ollama configuration.';
    }

    const assistantMessage = await prisma.aiMessage.create({
      data: {
        conversationId: conversation.id,
        role: 'assistant',
        content: assistantContent,
      },
    });

    await prisma.aiConversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
    });

    return success(res, {
      conversationId: conversation.id,
      message: {
        id: assistantMessage.id,
        role: 'assistant',
        content: assistantMessage.content,
        createdAt: assistantMessage.createdAt,
      },
      aiAvailable,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/ai/chat/:conversationId
 */
async function getConversation(req, res, next) {
  try {
    const conversation = await prisma.aiConversation.findUnique({
      where: { id: req.params.conversationId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!conversation) {
      return notFound(res, 'Conversation not found.');
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'sysadmin';
    if (conversation.studentId !== req.user.id && !isAdmin) {
      return error(res, 'You do not have access to this conversation.', 'FORBIDDEN', 403);
    }

    return success(res, conversation);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/ai/conversations
 */
async function listConversations(req, res, next) {
  try {
    const conversations = await prisma.aiConversation.findMany({
      where: { studentId: req.user.id },
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { messages: true } },
      },
    });

    return success(res, conversations);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  checkTitle,
  suggestTitles,
  chat,
  getConversation,
  listConversations,
};
