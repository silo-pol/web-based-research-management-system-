import { MAX_FILE_SIZE_BYTES } from '@/data/constants';
import { formatFileSize } from '@/lib/format';

/* ------------------------------------------------------------------ */
/* Password policy (BR-UM-002)                                         */
/* ------------------------------------------------------------------ */

/** Ordered list of password rules; each `test` is a pure predicate. */
export const PASSWORD_RULES = Object.freeze([
  { id: 'length', label: 'At least 8 characters', test: (value) => value.length >= 8 },
  { id: 'upper', label: 'One uppercase letter', test: (value) => /[A-Z]/.test(value) },
  { id: 'lower', label: 'One lowercase letter', test: (value) => /[a-z]/.test(value) },
  { id: 'number', label: 'One number', test: (value) => /\d/.test(value) },
  { id: 'special', label: 'One special character', test: (value) => /[^A-Za-z0-9\s]/.test(value) },
]);

/**
 * Evaluate every rule against a password.
 * @param {string} password
 * @returns {{ id: string, label: string, passed: boolean }[]}
 */
export function getPasswordChecks(password = '') {
  return PASSWORD_RULES.map(({ id, label, test }) => ({ id, label, passed: test(password) }));
}

/** @returns {boolean} true when the password satisfies every rule. */
export function isPasswordValid(password = '') {
  return getPasswordChecks(password).every((check) => check.passed);
}

const STRENGTH_LABELS = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'];
// Maps "rules passed" (0-5) onto the 4-segment strength meter.
const SEGMENTS_BY_PASSED = [0, 1, 1, 2, 3, 4];

/**
 * Strength for the 4-segment meter.
 * @param {string} password
 * @returns {{ segments: number, label: string, passed: number }}
 */
export function getPasswordStrength(password = '') {
  const passed = getPasswordChecks(password).filter((check) => check.passed).length;
  const segments = SEGMENTS_BY_PASSED[passed];
  return { segments, label: STRENGTH_LABELS[segments], passed };
}

/* ------------------------------------------------------------------ */
/* Email (BR-UM-001)                                                   */
/* ------------------------------------------------------------------ */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INSTITUTIONAL_EMAIL_PATTERN = /^[^\s@]+@([a-z0-9-]+\.)*smu\.edu\.et$/i;

/** @returns {boolean} true for a syntactically valid email address. */
export function isValidEmail(email = '') {
  return EMAIL_PATTERN.test(email.trim());
}

/** @returns {boolean} true for an institutional address, e.g. name@student.smu.edu.et. */
export function isInstitutionalEmail(email = '') {
  return INSTITUTIONAL_EMAIL_PATTERN.test(email.trim());
}

/* ------------------------------------------------------------------ */
/* File upload (section 3.5 / 3.8.9)                                   */
/* ------------------------------------------------------------------ */

/**
 * Lower-case extension of a file name, without the dot ("Report.PDF" -> "pdf").
 * @param {string} fileName
 * @returns {string}
 */
export function getFileExtension(fileName = '') {
  const index = fileName.lastIndexOf('.');
  return index === -1 ? '' : fileName.slice(index + 1).toLowerCase();
}

/**
 * Validate a file against an extension allow-list and a size limit.
 *
 * @param {{ name: string, size: number }|null|undefined} file
 * @param {readonly string[]} allowedExtensions lower-case, without dots
 * @param {number} [maxBytes=MAX_FILE_SIZE_BYTES]
 * @returns {string|null} an error message, or null when the file is acceptable
 */
export function validateUpload(file, allowedExtensions, maxBytes = MAX_FILE_SIZE_BYTES) {
  if (!file) return 'Please choose a file to upload.';

  const extension = getFileExtension(file.name);
  if (!allowedExtensions.includes(extension)) {
    const accepted = allowedExtensions.map((ext) => ext.toUpperCase()).join(', ');
    return `Unsupported file format. Accepted formats: ${accepted}.`;
  }

  if (file.size > maxBytes) {
    return `File is too large. The maximum size is ${formatFileSize(maxBytes)}.`;
  }

  if (file.size === 0) return 'The selected file is empty.';

  return null;
}
