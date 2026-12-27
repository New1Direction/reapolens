// snapshots.js — pure helpers for the Scan Ledger: turn a repo payload into a
// trimmed snapshot, maintain a capped per-repo history, and derive a trend +
// sparkline. No DOM, no chrome, no IndexedDB — fully unit-testable.
// Implemented in Blood: core/learning.blood.
import { call } from './core/bridge.js';

export const SNAPSHOT_CAP = 30;

/**
 * Trim a repo payload to a Snapshot. `ts` is injectable for deterministic tests;
 * it defaults to the payload's saved_at, then now.
 * No `version` field: the persisted repo payload never carries one in-app, so it
 * was always null — omitted rather than stored. Old snaps that still have it read
 * back fine (snapshotTrend ignores the field).
 * @returns {{ ts:string, health:number|null, fit:string, stars:number, flags:string[] }}
 */
export function toSnapshot(payload, ts) {
  const { health, red_flags, pros, cons, stars, saved_at } = payload || { health: payload };
  return call(
    'snapshots.toSnapshot',
    { health, red_flags, pros, cons, stars, saved_at },
    ts,
    new Date().toISOString()
  );
}

/** Append a snapshot immutably, keeping only the most recent `cap`. */
export function appendSnapshot(snaps, snap, cap = SNAPSHOT_CAP) {
  return call('snapshots.appendSnapshot', snaps, snap, cap);
}

/**
 * Derive a trend from a snapshot list (oldest→newest). Returns null if <2 points.
 * @returns {null | { count, series, first, latest, healthDelta, fitFrom, fitTo,
 *   fitDirection, flagsResolved, flagsNew, daysSpan }}
 */
export function snapshotTrend(snaps) {
  return call('snapshots.snapshotTrend', snaps);
}

/**
 * Build an inline-SVG sparkline string from a trend series. Plots `metric`
 * (default 'health'), skipping null points. Returns null if <2 plottable points.
 */
export function sparkline(series, opts = {}) {
  return call('snapshots.sparkline', series, opts);
}
