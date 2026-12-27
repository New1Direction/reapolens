// mastery.js
// Pure model for the Knowledge Game's mastery signal. No DOM, no network, no IDB —
// just scoring/leveling/aggregation, so it is fully unit-testable. The signal is
// earned (self-graded) from the deep-dive's self-test questions; store.js persists
// the already-computed record per repo.
// Implemented in Blood: core/learning.blood.
import { call } from './core/bridge.js';

export const MASTERY_LEVELS = { NEW: 'new', EXPLORED: 'explored', UNDERSTOOD: 'understood' };

export const UNDERSTOOD_THRESHOLD = 2 / 3;

/** Display label for a level; unknown → 'New'. */
export function levelLabel(level) {
  return call('mastery.levelLabel', level);
}

/** Numeric rank for ordering (new < explored < understood). */
export function levelRank(level) {
  return call('mastery.levelRank', level);
}

/**
 * Score a self-graded understanding check.
 * @param {{q:string,a:string}[]} questions
 * @param {('gotIt'|'shaky'|'missed')[]} ratings  aligned to questions
 * @returns {{level:string,score:number,gotIt:number,shaky:number,missed:number,total:number,glows:string[],grows:string[]}}
 */
export function deriveCheckResult(questions, ratings) {
  return call('mastery.deriveCheckResult', questions, ratings);
}

/**
 * Coverage counts across a map of mastery records (repoId → record).
 * @returns {{total:number,understood:number,explored:number,new:number}}
 */
export function aggregateMastery(records) {
  return call(
    'mastery.aggregateMastery',
    Object.values(records || {}).map((rec) => rec?.level)
  );
}
