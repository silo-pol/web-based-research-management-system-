const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

const HONORIFICS = new Set(['dr', 'mr', 'ms', 'mrs', 'prof', 'eng']);

/**
 * Coerce a Date / ISO string / timestamp into a valid Date, or null.
 * @param {Date|string|number|null|undefined} value
 * @returns {Date|null}
 */
function toDate(value) {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** @returns {string} e.g. "Apr 14, 2026", or an em dash when the value is invalid. */
export function formatDate(value) {
  const date = toDate(value);
  return date ? DATE_FORMATTER.format(date) : '\u2014';
}

/** @returns {string} e.g. "Apr 14, 2026, 9:30 AM", or an em dash when invalid. */
export function formatDateTime(value) {
  const date = toDate(value);
  return date ? DATE_TIME_FORMATTER.format(date) : '\u2014';
}

/**
 * Compact relative time: "just now", "5m ago", "3h ago", "2d ago", "in 4h".
 * Falls back to an absolute date after one week.
 *
 * @param {Date|string|number} value
 * @param {number} [now=Date.now()]
 * @returns {string}
 */
export function timeAgo(value, now = Date.now()) {
  const date = toDate(value);
  if (!date) return '\u2014';

  const diff = now - date.getTime();
  const abs = Math.abs(diff);
  if (abs < MINUTE) return 'just now';

  let text;
  if (abs < HOUR) text = `${Math.floor(abs / MINUTE)}m`;
  else if (abs < DAY) text = `${Math.floor(abs / HOUR)}h`;
  else if (abs < 7 * DAY) text = `${Math.floor(abs / DAY)}d`;
  else return formatDate(date);

  return diff < 0 ? `in ${text}` : `${text} ago`;
}

/**
 * Whole days from `now` until `value` (rounded up). Negative when overdue.
 * Returns null for an invalid date.
 *
 * @param {Date|string|number} value
 * @param {number} [now=Date.now()]
 * @returns {number|null}
 */
export function daysUntil(value, now = Date.now()) {
  const date = toDate(value);
  if (!date) return null;
  return Math.ceil((date.getTime() - now) / DAY);
}

/**
 * Group label for chronological lists: "Today", "Yesterday" or a formatted date.
 * @param {Date|string|number} value
 * @param {Date} [now=new Date()]
 * @returns {string}
 */
export function dateGroupLabel(value, now = new Date()) {
  const date = toDate(value);
  if (!date) return 'Unknown date';

  const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dayDiff = Math.round((startOf(now) - startOf(date)) / DAY);

  if (dayDiff === 0) return 'Today';
  if (dayDiff === 1) return 'Yesterday';
  return formatDate(date);
}

/**
 * Human readable file size (binary units).
 * @param {number} bytes
 * @returns {string} e.g. "1.4 MB"
 */
export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '\u2014';
  if (bytes < 1024) return `${bytes} B`;

  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIndex]}`;
}

/**
 * Up to two initials from a display name, ignoring honorifics ("Dr. Meron Haile" -> "MH").
 * @param {string} name
 * @returns {string}
 */
export function initials(name) {
  const words = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter((word) => word && !HONORIFICS.has(word.replace(/\./g, '').toLowerCase()));

  if (words.length === 0) return '?';
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return `${first}${last}`.toUpperCase();
}

/**
 * Generate a short unique id with a readable prefix, e.g. uid('prj') -> "prj-3f9a1c2e".
 * @param {string} [prefix='id']
 * @returns {string}
 */
export function uid(prefix = 'id') {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 8)
      : Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  return `${prefix}-${random}`;
}
