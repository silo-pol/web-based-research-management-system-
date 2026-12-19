import clsx from 'clsx';

/**
 * Conditionally join class names.
 * Thin wrapper around clsx so the rest of the codebase depends on one helper.
 *
 * @param {...import('clsx').ClassValue} inputs
 * @returns {string}
 */
export function cn(...inputs) {
  return clsx(inputs);
}
