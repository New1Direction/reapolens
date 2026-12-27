// Per-framework run state for a multi-framework lens (Systems / Ideate / Prioritize / Kill).
// Pure + immutable: every function returns a new object and never mutates its input.
// Shape: { active: '<framework key>', runs: { [framework]: { status, result, error } } }
// Implemented in Blood: core/frameworks.blood.
import { call } from './core/bridge.js';

export function emptyLens() {
  return call('lens-runs.emptyLens');
}

export function withRun(lens, framework, patch) {
  return call('lens-runs.withRun', lens, framework, patch);
}

export function setActive(lens, framework) {
  return call('lens-runs.setActive', lens, framework);
}

export function runOf(lens, framework) {
  return call('lens-runs.runOf', lens, framework);
}

export function ranFrameworks(lens) {
  return call('lens-runs.ranFrameworks', lens);
}
