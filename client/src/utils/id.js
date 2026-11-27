/**
 * Identifier generation. `crypto.randomUUID` is available in every modern browser
 * and in Node 19+, with a timestamped fallback for insecure contexts.
 *
 * @module utils/id
 */

let sequence = 0;

/** @param {string} [prefix] @returns {string} */
export function newId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  sequence += 1;
  return `${prefix}_${Date.now().toString(36)}_${sequence.toString(36)}`;
}

/**
 * Collision-safe name for a duplicated item, e.g. "Person A" -> "Person A (2)".
 * @param {string} base
 * @param {string[]} existing
 * @returns {string}
 */
export function uniqueName(base, existing) {
  const taken = new Set(existing);
  if (!taken.has(base)) return base;
  let counter = 2;
  while (taken.has(`${base} (${counter})`)) counter += 1;
  return `${base} (${counter})`;
}
