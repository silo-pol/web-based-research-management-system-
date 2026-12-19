/**
 * Resolve after `ms` milliseconds.
 * @param {number} ms
 * @returns {Promise<void>}
 */
export function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Simulate backend latency so flows feel real (execution.md section 10).
 * Resolves after a random delay between `min` and `max` milliseconds.
 *
 * @param {number} [min=300]
 * @param {number} [max=600]
 * @returns {Promise<void>}
 */
export function simulateLatency(min = 300, max = 600) {
  return sleep(min + Math.random() * (max - min));
}
