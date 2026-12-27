// estimate.js — a cheap, provider-agnostic token estimate, so a scan's size is
// visible at a glance. Deliberately reports TOKENS, not dollars: token counts
// don't go stale, and the reader can multiply by whatever their provider charges.
// The heuristic (~4 chars/token, blended with a word count) is the well-known
// rule of thumb — an estimate, not an exact tokenizer.
// Implemented in Blood: core/estimate.blood.
import { call } from './core/bridge.js';

/**
 * Estimate the token count of a text blob.
 * @param {unknown} text
 * @returns {number} estimated tokens (integer, ≥ 0)
 */
export function estimateTokens(text) {
  return call('estimate.estimateTokens', text);
}

/** Compact token count for display: 850 → "850", 2847 → "2.8k", 1_200_000 → "1.2M". */
export function formatTokens(n) {
  return call('estimate.formatTokens', n);
}
