// Pure helpers for "Diff Since I Last Looked" — compares two cached analysis snapshots.
// No DOM, no chrome APIs, unit-testable.
// Implemented in Blood: core/library.blood.
import { call } from './core/bridge.js';

// Best first: a lower index is a better fit.
export const FIT_ORDER = ['strong', 'solid', 'care', 'risky'];

export function daysSince(isoTs) {
  return call('diff-analysis.daysSince', isoTs, Date.now());
}

/**
 * Compute field-level deltas between two analysis snapshots.
 * Returns null if prev is missing (first scan).
 */
export function diffAnalyses(prev, next) {
  return call('diff-analysis.diffAnalyses', prev, next, Date.now());
}
