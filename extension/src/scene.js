// Pure scene model for the interactive canvas. No DOM, no network.
// Implemented in Blood: core/canvas.blood.
import { call } from './core/bridge.js';

const nowIso = () => new Date().toISOString();

/** djb2 string hash → positive integer. Deterministic; mirrors store.hashRepoId. */
export function hashId(str) {
  return call('scene.hashId', String(str));
}

/** Build an empty scene for a scope. id derives from scope + repoId. */
export function createScene({ scope, repoId = null, title = '' }) {
  return call('scene.createScene', { scope, repoId, title }, nowIso());
}

/** Immutable: return a copy of `scene` with node `id` moved to (x,y). */
export function withNodePos(scene, id, x, y) {
  return call('scene.withNodePos', scene, id, x, y, nowIso());
}

/** Validate referential integrity. Returns { ok, errors }. */
export function validateScene(scene) {
  return call('scene.validateScene', scene);
}
