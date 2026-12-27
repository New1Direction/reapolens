// Pure helpers for "Fits MY Stack?" — library-grounded one-call AI lens.
// No DOM, no chrome APIs, unit-testable.
// Implemented in Blood: core/lenses.blood.
import { call } from './core/bridge.js';

export const FITS_VERDICTS = call('fits-stack.FITS_VERDICTS');

/**
 * Build the prompt asking whether the repo slots into the user's existing stack.
 * nearestRepos: [{ repoId, eli5, capabilities }] — top matches from the library.
 */
export function buildFitsStackPrompt(repoData, nearestRepos) {
  return call('fits-stack.buildFitsStackPrompt', repoData, nearestRepos);
}

/**
 * Parse the AI response into a structured result.
 * Falls back to a 'new-paradigm' verdict if parsing fails.
 */
export function parseFitsStack(rawText) {
  return call('fits-stack.parseFitsStack', rawText);
}
