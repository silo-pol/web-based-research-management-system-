const axios = require('axios');
const logger = require('../../utils/logger');

const CROSSREF_BASE_URL = 'https://api.crossref.org';

function stripXmlTags(text) {
  if (!text || typeof text !== 'string') return '';
  return text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractYear(item) {
  const dateParts =
    item?.published?.['date-parts']?.[0] ||
    item?.['published-print']?.['date-parts']?.[0] ||
    item?.['published-online']?.['date-parts']?.[0] ||
    item?.created?.['date-parts']?.[0];

  return Array.isArray(dateParts) && dateParts[0] ? Number(dateParts[0]) : null;
}

/**
 * Searches Crossref works using /works?query= and normalizes results.
 * Gracefully returns [] on network/API errors.
 * @param {string} query
 * @param {number} [limit=10]
 * @returns {Promise<Array<{title: string, doi: string, url: string, year: number|null, authors: string[], abstract: string}>>}
 */
async function searchWorks(query, limit = 10) {
  if (!query || !String(query).trim()) return [];

  try {
    const email = (process.env.CROSSREF_EMAIL || '').trim();
    const params = {
      query: String(query).trim(),
      rows: limit,
    };
    if (email) {
      params.mailto = email;
    }

    const headers = {
      'User-Agent': email
        ? `ResearchHub/1.0 (mailto:${email})`
        : 'ResearchHub/1.0',
    };

    const res = await axios.get(`${CROSSREF_BASE_URL}/works`, {
      params,
      headers,
      timeout: 10000,
    });

    const items = Array.isArray(res.data?.message?.items) ? res.data.message.items : [];
    return items.map((item) => {
      const title = Array.isArray(item.title) && item.title[0] ? item.title[0] : 'Untitled';
      const doi = item.DOI || '';
      const url = item.URL || (doi ? `https://doi.org/${doi}` : '');
      const year = extractYear(item);
      const authors = Array.isArray(item.author)
        ? item.author
            .map((a) => [a.given, a.family].filter(Boolean).join(' ') || a.name || '')
            .filter(Boolean)
        : [];
      const abstract = stripXmlTags(item.abstract || '');

      return {
        title,
        doi,
        url,
        year,
        authors,
        abstract,
      };
    });
  } catch (err) {
    logger.warn(`Crossref searchWorks failed: ${err.message}`);
    return [];
  }
}

module.exports = {
  searchWorks,
};
