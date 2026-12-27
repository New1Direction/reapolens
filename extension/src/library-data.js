// Pure helpers for the Library Home triage grid: turn a saved analysis payload into a row,
// and sort/filter rows. No DOM, no chrome — unit-tested.
// Implemented in Blood: core/library.blood.
import { call } from './core/bridge.js';

/** The fields of a saved analysis that a row is made from; the rest can be large and stays here. */
function rowFields(payload) {
  const p = payload || {};
  return {
    repoId: p.repoId,
    platform: p.platform,
    health: p.health,
    red_flags: p.red_flags,
    pros: p.pros,
    cons: p.cons,
    prevFitLevel: p.prevFitLevel,
    stars: p.stars,
    category: p.category,
    capabilities: p.capabilities,
    languages: p.languages,
    description: p.description,
    eli5: p.eli5,
    saved_at: p.saved_at,
    cachedAt: p.cachedAt,
    __demo__: p.__demo__,
  };
}

/** A saved analysis payload → a compact library row (fit chip, health, category, caps, langs).
 * Accepts both store payloads (saved_at) and local-cache analyses (cachedAt, unix ms). */
export function libraryRow(payload) {
  return call('library-data.libraryRow', rowFields(payload));
}

/** The rows of many payloads, in one call to the core. */
export function libraryRows(payloads) {
  return call('library-data.libraryRows', payloads.map(rowFields));
}

/** Blood returns row indexes; hand back the caller's own objects. */
const pick = (rows, idx) => idx.map((i) => rows[i]);

/** The columns sorting reads; the text columns stay on this side. */
const sortKeys = ({ repoId, name, health, stars, savedAt, fit }) => ({
  repoId,
  name,
  health,
  stars,
  savedAt,
  fit,
});

/**
 * Compact "scanned N ago" label from an ISO timestamp. `now` is injectable for
 * deterministic tests. Returns '' for missing/unparseable input; future stamps
 * (clock skew) clamp to "just now" rather than showing a negative age.
 */
export function relativeTime(iso, now = Date.now()) {
  return call('library-data.relativeTime', iso, now);
}

/** Return a NEW sorted array. by: 'fit' (default) | 'health' | 'name' | 'recent' | 'stars'. */
export function sortRows(rows, by) {
  return pick(rows, call('library-data.sortRows', rows.map(sortKeys), by));
}

export function filterRows(rows, { query = '', capability = '' } = {}) {
  return pick(rows, call('library-data.filterRows', rows, { query, capability }));
}

export function libraryStats(rows) {
  return call('library-data.libraryStats', rows);
}

/** Sorted unique capabilities across all rows (for the filter chips). */
export function allCapabilities(rows) {
  return call('library-data.allCapabilities', rows);
}

/** Where this repo lives, by platform; bare names fall back to a GitHub search. */
export function sourceUrl(platform, repoId) {
  return call('library-data.sourceUrl', platform, repoId);
}

/** Union two row lists by repoId — primary rows win, secondary fills the gaps.
 * Returns a NEW array; neither input is mutated. */
export function mergeRows(primary, secondary) {
  const ids = (rows) => rows.map((r) => r.repoId);
  return [...primary, ...pick(secondary, call('library-data.mergeRows', ids(primary), ids(secondary)))];
}

/** Markdown-safe repo link using the platform-aware source URL. */
export function repoMarkdownLink(row) {
  return call('library-data.repoMarkdownLink', { repoId: row?.repoId, platform: row?.platform });
}
