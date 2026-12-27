// Synthesis step for the Combinator: given 2–3 repos, invent ONE fused project and
// self-score it. Pure string/parse functions (mirrors synergies.js / versus.js).
// Implemented in Blood: core/lenses.blood.
import { call } from './core/bridge.js';

export function buildCombinatorPrompt(repos) {
  return call('combinator-prompt.buildCombinatorPrompt', repos);
}

export function parseCombinator(rawText, inputRepoIds = []) {
  return call('combinator-prompt.parseCombinator', rawText, inputRepoIds);
}
