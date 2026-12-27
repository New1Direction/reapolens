// Systems lens — view the repo as a system in motion. Pick one process/dynamics
// framework and run it: Theory of Constraints, Feedback Loops, PDCA, or DMAIC.
// One focused AI call per framework. Reuses Deep Dive's source fetch + JSON
// extractor.
// Implemented in Blood: core/frameworks.blood.
import { call } from './core/bridge.js';

export const SYSTEMS_FRAMEWORKS = call('systems.SYSTEMS_FRAMEWORKS');

export function isFramework(key) {
  return call('systems.isFramework', key);
}

export function buildSystemsPrompt(framework, repoData, source) {
  return call('systems.buildSystemsPrompt', framework, repoData, source);
}

export function parseSystems(framework, rawText) {
  return call('systems.parseSystems', framework, rawText);
}
