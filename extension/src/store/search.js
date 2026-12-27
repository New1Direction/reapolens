// Pure client-side ranker — the replacement for VelesDB's /search/text. No DOM, no I/O.
// Scores saved repo payloads against a query string and returns the best matches.
//
// Uses BM25 (Lucene's non-negative idf variant) with light field weighting, so a
// rare, distinctive term (e.g. "raytracer") outweighs a common one (e.g. "tool"),
// and a hit in a high-signal field (category/capabilities) outweighs a passing
// mention buried in the eli5. This is what powers "Similar repos" and the
// Synergies candidate seeding, where candidate quality drives real AI cost.
// Implemented in Blood: core/store.blood.
import { call } from '../core/bridge.js';

/** Lowercase, split on non-word chars (keeping +#. for things like c++ / c# / node.js), drop stopwords. */
export function tokens(s) {
  return call('store/search.tokens', s);
}

/**
 * Rank repo payloads by BM25 relevance to `query`. Returns the matching payloads,
 * best first. Stable across ties (input order is preserved). Queries are usually
 * "<language> <category>".
 */
export function rankRepos(rows, query, { excludeId = null, topK = 3 } = {}) {
  const docs = rows.map(
    (r) =>
      r && {
        category: r.category,
        capabilities: r.capabilities,
        tags: r.tags,
        language: r.language,
        repoId: r.repoId,
        eli5: r.eli5,
      }
  );
  return call('store/search.rankRepos', docs, query, { excludeId, topK }).map((i) => rows[i]);
}
