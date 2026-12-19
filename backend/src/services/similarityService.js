/**
 * Text tokenization, Jaccard similarity, and chunking utilities
 * for internal title/proposal similarity and plagiarism matching.
 */

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'being',
  'that', 'this', 'these', 'those', 'it', 'its', 'into', 'via', 'using', 'based',
]);

/**
 * Splits text into normalized keyword tokens.
 */
function tokenize(text, { removeStopWords = false } = {}) {
  if (!text || typeof text !== 'string') return [];
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1);

  if (!removeStopWords) return words;
  const filtered = words.filter((w) => !STOP_WORDS.has(w));
  return filtered.length > 0 ? filtered : words;
}

/**
 * Computes Jaccard similarity percentage (0-100) between two strings:
 * intersection.length / union.length * 100
 */
function jaccardSimilarity(textA, textB, options = {}) {
  const setA = new Set(tokenize(textA, options));
  const setB = new Set(tokenize(textB, options));
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersectionCount = 0;
  for (const token of setA) {
    if (setB.has(token)) intersectionCount += 1;
  }

  const unionCount = new Set([...setA, ...setB]).size;
  if (unionCount === 0) return 0;

  return Math.round((intersectionCount / unionCount) * 100);
}

/**
 * Maps an overall similarity score (0-100) to the TitleCheck verdict string.
 */
function getTitleVerdict(similarity) {
  if (similarity >= 75) return 'Possible Duplicate – Advisor Review Required';
  if (similarity >= 50) return 'High Similarity – Review Recommended';
  if (similarity >= 25) return 'Similar Research Found';
  return 'Potentially Original';
}

/**
 * Splits a long document into overlapping sentence/passage chunks with character offsets.
 */
function extractChunks(text, chunkSize = 400, overlap = 80, maxChunks = 30) {
  if (!text || typeof text !== 'string') return [];
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const chunks = [];
  let start = 0;
  while (start < normalized.length && chunks.length < maxChunks) {
    const end = Math.min(start + chunkSize, normalized.length);
    const passage = normalized.slice(start, end).trim();
    if (passage.length >= 30) {
      chunks.push({ text: passage, startPosition: start, endPosition: end });
    }
    if (end >= normalized.length) break;
    start += Math.max(1, chunkSize - overlap);
  }
  return chunks;
}

function normalizeText(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

module.exports = {
  tokenize,
  jaccardSimilarity,
  getTitleVerdict,
  extractChunks,
  normalizeText,
};
