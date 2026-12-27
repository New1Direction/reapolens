// Heuristics lens — prioritization rules of thumb for deciding what's even worth
// solving. Pick one and run it: Pareto (80/20) or the Eisenhower Matrix. One
// focused AI call per framework. Reuses Deep Dive's JSON extractor.
// Implemented in Blood: core/lenses.blood.
import { call } from './core/bridge.js';

export const HEURISTICS_FRAMEWORKS = call('heuristics.HEURISTICS_FRAMEWORKS');

export function isHeuristicFramework(key) {
  return call('heuristics.isHeuristicFramework', key);
}

export function buildHeuristicsPrompt(framework, repoData, source) {
  return call('heuristics.buildHeuristicsPrompt', framework, repoData, source);
}

export function parseHeuristics(framework, rawText) {
  return call('heuristics.parseHeuristics', framework, rawText);
}
