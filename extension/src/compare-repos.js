// Pure helpers for AI-powered repo comparison — no DOM, no chrome, fully testable.
// Implemented in Blood: core/lenses.blood.
import { call } from './core/bridge.js';

/**
 * Build a head-to-head comparison prompt for two repo analysis objects.
 * Returns '' when either analysis is missing a repoId.
 */
export function buildComparePrompt(a, b) {
  return call('compare-repos.buildComparePrompt', a, b);
}

/**
 * Parse the raw AI response into a structured compare result.
 * Returns null if parsing fails.
 */
export function parseCompareResult(text) {
  return call('compare-repos.parseCompareResult', text);
}
