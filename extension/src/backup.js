// backup.js — pure transforms for exporting / importing a RepoLens library as a
// single portable JSON file. No IndexedDB, no chrome, no DOM: the IO glue lives
// in store.js / cache.js / the UI. This module only shapes and validates the
// envelope, so it is fully unit-testable and forward-compatible.
//
// The envelope is the natural completion of "your data, your machine": the whole
// library — analyzed repos, the semantic graph (nodes + edges) and the local
// scan cache — round-trips through one human-readable JSON file.
// Implemented in Blood: core/backup.blood.
import { call } from './core/bridge.js';

export const BACKUP_FORMAT = call('backup.BACKUP_FORMAT');

export const BACKUP_VERSION = call('backup.BACKUP_VERSION');

// Upper bounds on how much a single import may write, so a hostile or corrupt
// file can't pin the IndexedDB write lock or blow the storage quota. Anything
// past these is dropped with a surfaced warning (never silently).
export const MAX_ROWS = call('backup.MAX_ROWS');

// String caps stop a hostile backup from smuggling a tiny row count with huge
// values (e.g. a 1 MB repoId / note) that would pin the IDB lock or blow quota.
export const MAX_STRING_LENGTHS = call('backup.MAX_STRING_LENGTHS');

/**
 * Assemble a versioned backup envelope from already-gathered store rows.
 * `exportedAt` is injectable so the result is deterministic in tests.
 * @param {{ repos?: object[], nodes?: object[], edges?: object[], cache?: object[], exportedAt?: string }} [parts]
 * @returns {object}
 */
export function buildBackup({ exportedAt, ...parts } = {}) {
  return call('backup.buildBackup', parts, exportedAt || new Date().toISOString());
}

/**
 * Validate and normalize a parsed backup object. Never throws — returns
 * `{ ok, errors, value }` where `value` is always a safe normalized shape with
 * malformed rows dropped, so a partially-corrupt file still imports its good
 * rows once the caller decides to proceed.
 * @param {unknown} obj
 * @returns {{ ok: boolean, errors: string[], value: { repos: object[], nodes: object[], edges: object[], cache: object[] } }}
 */
export function validateBackup(obj) {
  return call('backup.validateBackup', obj);
}

/**
 * Count the importable rows in a parsed backup (recomputed from the actual rows,
 * not the file's self-reported `counts`, which are untrusted).
 * @param {unknown} obj
 * @returns {{ repos: number, nodes: number, edges: number, cache: number }}
 */
export function summarizeBackup(obj) {
  return call('backup.summarizeBackup', obj);
}

/**
 * A stable, filesystem-safe filename for a backup, dated YYYY-MM-DD.
 * @param {string} [isoDate] ISO timestamp; defaults to now.
 * @returns {string}
 */
export function backupFilename(isoDate) {
  return call('backup.backupFilename', isoDate || new Date().toISOString());
}
