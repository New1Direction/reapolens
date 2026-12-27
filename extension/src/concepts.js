// concepts.js
// Pure concept model for the Knowledge Graph. Indexes deep-dive atoms across the
// library and links repos by shared concepts. No DOM/network/AI — the embedding
// VECTORS are produced in background.js (when the provider supports it); this
// module only does the math/matching, so it stays fully unit-testable.
// Implemented in Blood: core/learning.blood.
import { call } from './core/bridge.js';

const list = (records) => Object.values(records || {});

export const EMBED_THRESHOLD = 0.82;

/** Canonical lexical key for an atom (lowercase, strip punctuation, drop stopwords). */
export function normalizeConcept(atom) {
  return call('concepts.normalizeConcept', atom);
}

/** Cosine similarity of two equal-length numeric vectors; 0 for empty/mismatched. */
export function cosineSimilarity(a, b) {
  return call('concepts.cosineSimilarity', a, b);
}

/** Lexical concept → repos index. */
export function conceptIndex(records) {
  return call('concepts.conceptIndex', list(records));
}

/** Lexical matcher: link repos sharing >=1 normalized concept key. */
export function lexicalMatcher(records) {
  return call('concepts.lexicalMatcher', list(records));
}

/** Best cross-repo atom-pair match by cosine; { score, label } if >= threshold, else null. */
export function bestEmbeddingMatch(recA, recB, threshold = EMBED_THRESHOLD) {
  return call('concepts.bestEmbeddingMatch', recA, recB, threshold);
}

/**
 * Link repos by shared concepts. Per-pair hybrid: when BOTH repos have vectors,
 * use the embedding matcher; otherwise lexical for that pair.
 * @returns {{a:string,b:string,shared:string[],score:number}[]}
 */
export function deriveConceptLinks(records, { threshold = EMBED_THRESHOLD } = {}) {
  return call('concepts.deriveConceptLinks', list(records), threshold);
}
