// Controlled capability vocabulary for the Combinator. Tags are grouped into layers:
// the LAYER drives "adjacency" (do two repos sit in the same / a neighbouring space),
// the TAG drives "disjointness" (do they play different roles). Pure, dependency-free.
// Implemented in Blood: core/taxonomy.blood.
import { call } from './core/bridge.js';

export const TAXONOMY = call('taxonomy.TAXONOMY');

export const ALL_TAGS = new Set(call('taxonomy.ALL_TAGS'));

export function layerOf(tag) {
  return call('taxonomy.layerOf', tag);
}

export function isValidTag(tag) {
  return call('taxonomy.isValidTag', tag);
}

export function layersAdjacent(a, b) {
  return call('taxonomy.layersAdjacent', a, b);
}

// Validate an AI-produced capabilities array: known tags only, lowercased, deduped, capped.
export function normalizeCapabilities(raw, max = 5) {
  return call('taxonomy.normalizeCapabilities', raw, max);
}

export function deriveCapabilities(meta = {}, max = 5) {
  return call('taxonomy.deriveCapabilities', meta, max);
}
