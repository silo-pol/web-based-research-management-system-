import { TITLE_STATUS } from '@/data/constants';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'being',
  'that', 'this', 'these', 'those', 'it', 'its', 'into', 'via', 'using', 'based',
]);

const DUPLICATE_THRESHOLD = 50;

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text) {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  const words = normalized.split(' ').filter((w) => w.length > 1);
  const filtered = words.filter((w) => !STOP_WORDS.has(w));
  return filtered.length > 0 ? filtered : words;
}

function jaccardSimilarity(textA, textB) {
  const setA = new Set(tokenize(textA));
  const setB = new Set(tokenize(textB));
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : Math.round((intersection / union) * 100);
}

function proposalText(abstractText, proposal) {
  const p = proposal && typeof proposal === 'object' ? proposal : {};
  return [abstractText, p.summary, p.objectives, p.methodology, p.scope]
    .filter((v) => typeof v === 'string' && v.trim())
    .join(' ');
}

function scoreMatch(titleItem, candidate) {
  const cleanTitle = String(titleItem.title || '').trim();
  const candTitle = String(candidate.title || '').trim();
  const exactTitle = Boolean(
    normalizeText(cleanTitle)
      && normalizeText(candTitle)
      && normalizeText(cleanTitle) === normalizeText(candTitle),
  );

  const titleSimilarity = exactTitle ? 100 : jaccardSimilarity(cleanTitle, candTitle);
  const subBody = proposalText(titleItem.abstract, titleItem.proposal);
  const candBody = candidate.proposalText || '';
  const proposalSimilarity = subBody && candBody ? jaccardSimilarity(subBody, candBody) : 0;

  const subObjScope = [titleItem.proposal?.objectives, titleItem.proposal?.scope].filter(Boolean).join(' ');
  const candObjScope = candidate.objectivesScopeText || '';
  const objectivesScopeSimilarity = subObjScope && candObjScope ? jaccardSimilarity(subObjScope, candObjScope) : 0;

  const weighted = subBody && candBody
    ? Math.round(titleSimilarity * 0.65 + proposalSimilarity * 0.35)
    : titleSimilarity;

  const similarity = exactTitle
    ? 100
    : Math.min(100, Math.max(titleSimilarity, weighted, proposalSimilarity >= 65 ? proposalSimilarity : 0));

  return {
    exactTitle,
    titleSimilarity,
    proposalSimilarity,
    objectivesScopeSimilarity,
    similarity,
  };
}

/**
 * Evaluates a submitted title option for a department administrator against
 * existing projects, proposals, prior non-rejected titles, historical projects,
 * and persisted backend TitleCheck results.
 */
export function assessTitleOriginality(
  titleItem,
  { projects = [], proposals = [], titles = [], historicalProjects = [] } = {},
) {
  const currentProject = titleItem.projectId
    ? projects.find((p) => p.id === titleItem.projectId)
    : null;
  const excludeSeniorId = currentProject?.seniorProjectId || null;

  const latestProposalByProject = new Map();
  for (const prop of proposals) {
    const existing = latestProposalByProject.get(prop.projectId);
    if (!existing || (prop.version ?? 0) > (existing.version ?? 0)) {
      latestProposalByProject.set(prop.projectId, prop);
    }
  }

  const candidates = [];
  const seenSeniorProjects = new Set();

  const sortedProjects = [...projects].sort((a, b) => {
    const score = (p) => (p.phase === 'Senior I' ? 0 : 1) + (p.status === 'Draft' ? 2 : 0);
    return score(a) - score(b);
  });

  for (const project of sortedProjects) {
    if (titleItem.projectId && project.id === titleItem.projectId) continue;
    if (excludeSeniorId && project.seniorProjectId === excludeSeniorId) continue;
    if (project.status === 'Closed') continue;

    const latestProp = latestProposalByProject.get(project.id);
    if (project.status === 'Draft' && !latestProp) continue;

    const groupKey = project.seniorProjectId || project.id;
    if (seenSeniorProjects.has(groupKey)) continue;
    seenSeniorProjects.add(groupKey);

    candidates.push({
      title: project.title,
      status: project.status,
      year: project.createdAt ? new Date(project.createdAt).getFullYear() : null,
      sourceLabel: 'Existing project',
      proposalText: proposalText(project.description, latestProp),
      objectivesScopeText: [latestProp?.objectives, latestProp?.scope].filter(Boolean).join(' '),
    });
  }

  const coveredTitleIds = new Set(
    sortedProjects
      .filter((p) => !(excludeSeniorId && p.seniorProjectId === excludeSeniorId))
      .map((p) => p.titleId)
      .filter(Boolean),
  );

  for (const other of titles) {
    if (other.id === titleItem.id) continue;
    if (titleItem.submissionId && other.submissionId === titleItem.submissionId) continue;
    if (titleItem.projectId && other.projectId === titleItem.projectId) continue;
    if (other.status === TITLE_STATUS.REJECTED) continue;
    if (coveredTitleIds.has(other.id)) continue;

    candidates.push({
      title: other.title,
      status: other.status,
      year: other.submittedDate ? new Date(other.submittedDate).getFullYear() : null,
      sourceLabel: 'Submitted title',
      proposalText: proposalText(other.abstract, other.proposal),
      objectivesScopeText: [other.proposal?.objectives, other.proposal?.scope].filter(Boolean).join(' '),
    });
  }

  for (const hist of historicalProjects) {
    candidates.push({
      title: hist.title,
      status: 'Archived',
      year: hist.year ?? null,
      sourceLabel: 'Past project archive',
      proposalText: hist.description || '',
      objectivesScopeText: '',
    });
  }

  const matchMap = new Map();
  const addMatch = (m) => {
    const key = `${normalizeText(m.title)}|${m.sourceLabel}`;
    const prev = matchMap.get(key);
    if (!prev || m.similarity > prev.similarity) {
      matchMap.set(key, m);
    }
  };

  for (const candidate of candidates) {
    const scores = scoreMatch(titleItem, candidate);
    if (scores.similarity >= 20 || scores.exactTitle) {
      addMatch({
        title: candidate.title,
        status: candidate.status,
        year: candidate.year,
        sourceLabel: candidate.sourceLabel,
        ...scores,
      });
    }
  }

  const completedChecks = (titleItem.titleChecks ?? []).filter((c) => c.status === 'completed');
  const latestBackendCheck = completedChecks.at(-1) ?? null;
  for (const backendMatch of latestBackendCheck?.internalMatches ?? []) {
    if ((backendMatch.similarity ?? 0) >= 20 || backendMatch.exactTitle) {
      addMatch({
        title: backendMatch.title,
        status: backendMatch.status || 'Existing',
        year: backendMatch.year || null,
        sourceLabel: backendMatch.sourceType === 'title'
          ? 'Submitted title'
          : backendMatch.sourceType === 'historical'
            ? 'Past project archive'
            : 'Existing project',
        exactTitle: Boolean(backendMatch.exactTitle),
        titleSimilarity: backendMatch.titleSimilarity ?? backendMatch.similarity ?? 0,
        proposalSimilarity: backendMatch.proposalSimilarity ?? 0,
        objectivesScopeSimilarity: backendMatch.objectivesScopeSimilarity ?? 0,
        similarity: backendMatch.similarity ?? 0,
      });
    }
  }

  const matches = Array.from(matchMap.values()).sort((a, b) => b.similarity - a.similarity);
  const top = matches[0] ?? null;
  const computedMax = top?.similarity ?? 0;
  const backendMax = latestBackendCheck?.overallSimilarity ?? 0;
  const overallSimilarity = Math.max(computedMax, backendMax);

  const isDuplicate = Boolean(
    (top && (
      top.exactTitle
      || top.titleSimilarity >= DUPLICATE_THRESHOLD
      || top.proposalSimilarity >= DUPLICATE_THRESHOLD
      || top.similarity >= DUPLICATE_THRESHOLD
    ))
    || backendMax >= DUPLICATE_THRESHOLD,
  );

  let message;
  if (isDuplicate && top) {
    if (top.exactTitle) {
      message = `This exact title already exists in the system ("${top.title}" · ${top.status}${top.year ? `, ${top.year}` : ''}).`;
    } else if (top.objectivesScopeSimilarity >= DUPLICATE_THRESHOLD || top.proposalSimilarity >= DUPLICATE_THRESHOLD) {
      message = `Both the title and proposal objectives/scope closely match existing research ("${top.title}" · ${top.status}).`;
    } else {
      message = `This title is very similar to existing research ("${top.title}" · ${top.status}) and appears to have already been done.`;
    }
  } else if (isDuplicate) {
    message = 'This title or proposal matches existing work in the research repository.';
  } else {
    message = 'This is a brand new title and proposal — no existing project or prior submission matches its title, objectives, or scope.';
  }

  return {
    isDuplicate,
    overallSimilarity,
    message,
    matches: matches.filter((m) => isDuplicate || m.similarity >= 25).slice(0, 3),
  };
}
