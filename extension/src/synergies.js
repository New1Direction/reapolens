// Synergies — complementary repos that work WELL TOGETHER with the scanned one
// (not alternatives — things you'd use alongside it). Grounded in the user's
// library: candidate repos are pulled from the library, then one AI call
// identifies the real pairings and suggests a few notable complements.
// Implemented in Blood: core/lenses.blood.
import { call } from './core/bridge.js';

export function buildSynergiesPrompt(repoData, candidates) {
  return call('synergies.buildSynergiesPrompt', repoData, candidates);
}

export function parseSynergies(rawText) {
  return call('synergies.parseSynergies', rawText);
}
