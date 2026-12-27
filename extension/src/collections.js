// collections.js — pure, immutable helpers for Library Collections ("Boards").
// A collection groups repos the user is evaluating together ("Our 2026 stack",
// "Eval: vector DBs"). No IndexedDB, no chrome, no DOM — the IO glue lives in
// store.js and the UI in library.js. id + timestamps are injected so this module
// is deterministic and fully unit-testable (mirrors backup.js's `exportedAt`).
//
// Shape: { id, name, color, repoIds: string[], createdAt, updatedAt }
// Implemented in Blood: core/library.blood.
import { call } from './core/bridge.js';

export const COLLECTION_COLORS = call('collections.COLLECTION_COLORS');

/** A color for the Nth collection, cycling the palette. */
export function nextColor(existingCount) {
  return call('collections.nextColor', existingCount);
}

/** Build a new, empty collection. id/color/now are injected by the caller. */
export function makeCollection(name, opts = {}) {
  return call('collections.makeCollection', name, opts);
}

/**
 * Validate a proposed collection name against the existing set (case-insensitive,
 * non-empty, bounded). Returns { ok, error }.
 */
export function validateCollectionName(name, existing = []) {
  return call('collections.validateCollectionName', name, existing);
}

/** Rename a collection (immutable, trims, bumps updatedAt). */
export function renameCollection(col, name, opts = {}) {
  return call('collections.renameCollection', col, name, opts);
}

/** Does this collection hold the repo? */
export function collectionContains(col, repoId) {
  return call('collections.collectionContains', col, repoId);
}

/** Add a repo (immutable; a no-op returning the same ref if already present). */
export function addRepoToCollection(col, repoId, { now } = {}) {
  return call('collections.addRepoToCollection', col, repoId, { now }) ?? col;
}

/** Remove a repo (immutable; a no-op returning the same ref if absent). */
export function removeRepoFromCollection(col, repoId, { now } = {}) {
  return call('collections.removeRepoFromCollection', col, repoId, { now }) ?? col;
}

/** Toggle a repo's membership. */
export function toggleRepoInCollection(col, repoId, opts = {}) {
  return call('collections.toggleRepoInCollection', col, repoId, opts);
}

/** Collections ordered by name (drops falsy entries), without mutating input. */
export function sortedCollections(cols) {
  // User-typed names in any script: the browser's locale rules decide the order.
  return [...(cols || [])].filter(Boolean).sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

/** Every collection that holds the given repo. */
export function repoCollections(cols, repoId) {
  return call('collections.repoCollections', cols, repoId).map((i) => cols[i]);
}
