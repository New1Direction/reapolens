// Pure selection engine for the Combinator. Ranks candidate repo combinations by
// adjacency (do they sit in the same / neighbouring capability layers — coherent) times
// disjointness (do they play different roles — novel). No DB, no AI. rows are
// { repoId, name, capabilities: string[], eli5? }.
// Implemented in Blood: core/combinator.blood.
import { call } from './core/bridge.js';

/**
 * Score one combo. wildness in [0,1] decays adjacency's weight (1 = ignore adjacency).
 * The `spread` factor rewards combos that span more distinct capability layers — this
 * gives the ranking resolution instead of saturating at 1.0 when repos carry one tag each.
 */
export function scoreCombo(combo, wildness = 0) {
  return call('combinator.scoreCombo', combo, wildness);
}

/**
 * Greedy diversity-aware top-K (MMR-style). Picks the highest-scoring candidate, then for
 * each subsequent pick discounts candidates that reuse repos already chosen — so the
 * surfaced set spans different repos instead of repeating one "hub". The `seed` (present in
 * every candidate in repo-anchored mode) is excluded from the reuse penalty. Deterministic:
 * ties resolve to the higher-ranked (earlier) candidate.
 */
export function diversifyTopK(ranked, { seed = null, topK = 6, penalty = 0.7 } = {}) {
  return call('combinator.diversifyTopK', ranked, { seed, topK, penalty }).map((i) => ranked[i]);
}

/**
 * Rank candidate combos. With `seed`, every candidate contains the seed repo (and the
 * seed fills one of the `sizes` slots). Returns the top-K
 * [{ repoIds, rows, score, adjacency, disjointness }], best first, deterministically.
 */
export function combineCandidates(rows, { seed = null, sizes = [2, 3], wildness = 0, topK = 6 } = {}) {
  return call('combinator.combineCandidates', rows, { seed, sizes, wildness, topK }).map(
    ({ idx, repoIds, ...scores }) => ({ repoIds, rows: idx.map((i) => rows[i]), ...scores })
  );
}
