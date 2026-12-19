const axios = require('axios');
const logger = require('../../utils/logger');
const { jaccardSimilarity } = require('../../services/similarityService');

const OPENALEX_BASE_URL = 'https://api.openalex.org';

/**
 * Reconstructs plain text from OpenAlex's abstract_inverted_index map.
 */
function reconstructAbstract(invertedIndex) {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const words = [];
  for (const [token, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      words[pos] = token;
    }
  }
  return words.filter(Boolean).join(' ').trim();
}

/**
 * Searches OpenAlex works using /works?search= and normalizes results.
 * Gracefully returns [] on network/API errors.
 * @param {string} query
 * @param {number} [limit=10]
 * @returns {Promise<Array<{title: string, doi: string, url: string, year: number|null, authors: string[], abstract: string, similarity: number}>>}
 */
async function searchWorks(query, limit = 10) {
  if (!query || !String(query).trim()) return [];

  try {
    const email = (process.env.OPENALEX_EMAIL || '').trim();
    const params = {
      search: String(query).trim(),
      per_page: limit,
    };
    if (email) {
      params.mailto = email;
    }

    const headers = {
      'User-Agent': email
        ? `ResearchHub/1.0 (mailto:${email})`
        : 'ResearchHub/1.0',
    };

    const res = await axios.get(`${OPENALEX_BASE_URL}/works`, {
      params,
      headers,
      timeout: 10000,
    });

    const results = Array.isArray(res.data?.results) ? res.data.results : [];
    return results.map((work) => {
      const title = work.title || work.display_name || 'Untitled';
      const doi = work.doi || '';
      const url = work.primary_location?.landing_page_url || doi || work.id || '';
      const year = work.publication_year || null;
      const authors = Array.isArray(work.authorships)
        ? work.authorships
            .map((a) => a.author?.display_name)
            .filter(Boolean)
        : [];
      const abstract = reconstructAbstract(work.abstract_inverted_index);
      const similarity = jaccardSimilarity(query, `${title} ${abstract}`, {
        removeStopWords: true,
      });

      return {
        title,
        doi,
        url,
        year,
        authors,
        abstract,
        similarity,
      };
    });
  } catch (err) {
    logger.warn(`OpenAlex searchWorks failed: ${err.message}`);
    return [];
  }
}

module.exports = {
  searchWorks,
  reconstructAbstract,
};
