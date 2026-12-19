const prisma = require('../config/database');
const { jaccardSimilarity, getTitleVerdict, normalizeText } = require('./similarityService');
const { mapProjectStatus, mapTitleStatus } = require('../utils/mappers');

const DUPLICATE_THRESHOLD = 50;

function extractProposalBody(abstractText, proposal) {
  const p = proposal && typeof proposal === 'object' ? proposal : {};
  return [abstractText, p.summary, p.objectives, p.methodology, p.scope]
    .filter((v) => typeof v === 'string' && v.trim())
    .join(' ');
}

function scoreCandidate(option, candidate) {
  const cleanTitle = String(option.title || '').trim();
  const candTitle = String(candidate.title || '').trim();
  const exactTitle = Boolean(
    normalizeText(cleanTitle)
      && normalizeText(candTitle)
      && normalizeText(cleanTitle) === normalizeText(candTitle),
  );

  const titleSimilarity = exactTitle
    ? 100
    : jaccardSimilarity(cleanTitle, candTitle, { removeStopWords: true });

  const submittedProposalText = extractProposalBody(option.abstract, option.proposal);
  const candidateProposalText = candidate.proposalText || '';
  const proposalSimilarity = submittedProposalText && candidateProposalText
    ? jaccardSimilarity(submittedProposalText, candidateProposalText, { removeStopWords: true })
    : 0;

  const submittedObjScope = [option.proposal?.objectives, option.proposal?.scope]
    .filter(Boolean)
    .join(' ');
  const candidateObjScope = candidate.objectivesScopeText || '';
  const objectivesScopeSimilarity = submittedObjScope && candidateObjScope
    ? jaccardSimilarity(submittedObjScope, candidateObjScope, { removeStopWords: true })
    : 0;

  const weighted = submittedProposalText && candidateProposalText
    ? Math.round(titleSimilarity * 0.65 + proposalSimilarity * 0.35)
    : titleSimilarity;

  const similarity = exactTitle
    ? 100
    : Math.min(
        100,
        Math.max(titleSimilarity, weighted, proposalSimilarity >= 65 ? proposalSimilarity : 0),
      );

  return {
    exactTitle,
    titleSimilarity,
    proposalSimilarity,
    objectivesScopeSimilarity,
    similarity,
  };
}

/**
 * Evaluates a submitted title/proposal option against existing projects and
 * non-rejected title submissions in the database.
 */
async function evaluateInternalOptionOriginality(
  option,
  {
    excludeTitleIds = [],
    excludeSubmissionId = null,
    excludeProjectId = null,
    excludeSeniorProjectId = null,
  } = {},
) {
  const [projects, titles, historicalProjects] = await Promise.all([
    prisma.project.findMany({
      where: {
        status: { not: 'Closed' },
      },
      select: {
        id: true,
        seniorProjectId: true,
        phase: true,
        titleId: true,
        title: true,
        description: true,
        status: true,
        department: true,
        createdAt: true,
        proposals: {
          orderBy: { version: 'desc' },
          take: 1,
          select: { summary: true, objectives: true, methodology: true, scope: true },
        },
      },
    }),
    prisma.title.findMany({
      where: {
        status: { in: ['Approved', 'Pending', 'Revision_Required'] },
      },
      select: {
        id: true,
        submissionId: true,
        projectId: true,
        title: true,
        abstract: true,
        proposal: true,
        status: true,
        submittedDate: true,
      },
    }),
    prisma.historicalProject.findMany({
      select: {
        id: true,
        title: true,
        department: true,
        year: true,
        description: true,
      },
    }),
  ]);

  const excludedTitleSet = new Set(excludeTitleIds.filter(Boolean));
  const candidates = [];
  const seenProjectGroup = new Set();

  // Prefer Senior_I / non-Draft phase per seniorProjectId to avoid duplicate phase hits
  const sortedProjects = [...projects].sort((a, b) => {
    const scorePhase = (p) => (p.phase === 'Senior_I' ? 0 : 1) + (p.status === 'Draft' ? 2 : 0);
    return scorePhase(a) - scorePhase(b);
  });

  for (const project of sortedProjects) {
    if (excludeProjectId && project.id === excludeProjectId) continue;
    if (excludeSeniorProjectId && project.seniorProjectId === excludeSeniorProjectId) continue;
    if (project.status === 'Draft' && !project.proposals?.length) continue;

    const groupKey = project.seniorProjectId || project.id;
    if (seenProjectGroup.has(groupKey)) continue;
    seenProjectGroup.add(groupKey);

    const latestProposal = project.proposals?.[0] || null;
    candidates.push({
      id: project.id,
      title: project.title,
      status: mapProjectStatus(project.status),
      department: project.department || '',
      year: project.createdAt ? new Date(project.createdAt).getFullYear() : null,
      source: 'internal',
      sourceType: 'project',
      proposalText: extractProposalBody(project.description, latestProposal),
      objectivesScopeText: [latestProposal?.objectives, latestProposal?.scope]
        .filter(Boolean)
        .join(' '),
    });
  }

  const coveredProjectTitleIds = new Set(
    sortedProjects
      .filter((p) => !(excludeSeniorProjectId && p.seniorProjectId === excludeSeniorProjectId))
      .map((p) => p.titleId)
      .filter(Boolean),
  );

  for (const item of titles) {
    if (excludedTitleSet.has(item.id)) continue;
    if (excludeSubmissionId && item.submissionId === excludeSubmissionId) continue;
    if (excludeProjectId && item.projectId === excludeProjectId) continue;
    if (coveredProjectTitleIds.has(item.id)) continue;

    candidates.push({
      id: item.id,
      title: item.title,
      status: mapTitleStatus(item.status),
      department: '',
      year: item.submittedDate ? new Date(item.submittedDate).getFullYear() : null,
      source: 'internal',
      sourceType: 'title',
      proposalText: extractProposalBody(item.abstract, item.proposal),
      objectivesScopeText: [item.proposal?.objectives, item.proposal?.scope]
        .filter(Boolean)
        .join(' '),
    });
  }

  for (const hist of historicalProjects) {
    candidates.push({
      id: hist.id,
      title: hist.title,
      status: 'Archived',
      department: hist.department || '',
      year: hist.year ?? null,
      source: 'internal',
      sourceType: 'historical',
      proposalText: hist.description || '',
      objectivesScopeText: '',
    });
  }

  const matches = [];
  for (const candidate of candidates) {
    const scores = scoreCandidate(option, candidate);
    if (scores.similarity >= 20 || scores.exactTitle) {
      matches.push({
        title: candidate.title,
        similarity: scores.similarity,
        titleSimilarity: scores.titleSimilarity,
        proposalSimilarity: scores.proposalSimilarity,
        objectivesScopeSimilarity: scores.objectivesScopeSimilarity,
        exactTitle: scores.exactTitle,
        status: candidate.status,
        department: candidate.department,
        year: candidate.year,
        source: candidate.source,
        sourceType: candidate.sourceType,
      });
    }
  }

  matches.sort((a, b) => b.similarity - a.similarity);
  const topMatches = matches.slice(0, 5);
  const top = topMatches[0] || null;
  const overallSimilarity = top ? top.similarity : 0;
  const isDuplicate = Boolean(
    top && (
      top.exactTitle
      || top.titleSimilarity >= DUPLICATE_THRESHOLD
      || top.proposalSimilarity >= DUPLICATE_THRESHOLD
      || top.similarity >= DUPLICATE_THRESHOLD
    ),
  );

  const verdict = isDuplicate
    ? (overallSimilarity >= 75
      ? 'Possible Duplicate – Advisor Review Required'
      : 'High Similarity – Review Recommended')
    : getTitleVerdict(overallSimilarity);

  const explanation = isDuplicate
    ? `Already exists or closely matches "${top.title}" (${top.status}${top.year ? `, ${top.year}` : ''}, ${overallSimilarity}% match).`
    : 'Brand new title and proposal — no matching existing project or prior submission found.';

  return {
    status: 'completed',
    overallSimilarity,
    isDuplicate,
    verdict,
    explanation,
    internalMatches: topMatches,
  };
}

module.exports = {
  evaluateInternalOptionOriginality,
};
