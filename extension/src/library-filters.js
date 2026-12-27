// library-filters.js — the single source of truth for *which* library rows are
// visible, and in what order. Both the live render() and the export path
// (getVisibleRows) call this, so they can't drift apart. Pure: pass the rows,
// the filter state, and the lookup maps that live in the library module.
// Implemented in Blood: core/library.blood.
import { call } from './core/bridge.js';

/**
 * Filter + sort the library rows for display/export.
 * @param {Array} allRows every library row
 * @param {{ query?: string, sort?: string, collection?: string, decision?: string, lang?: string, mastery?: string, review?: boolean }} state
 * @param {{ decisionMap?: Map, evalMap?: Map, rubric?: Array, collections?: Array, nlFilter?: object, now?: number }} ctx
 * @returns {Array} the visible rows, ordered
 */
export function applyFilters(allRows, state, ctx = {}) {
  const { decisionMap, evalMap, rubric, collections, nlFilter, now = Date.now() } = ctx;
  const table = (map) => map && Object.fromEntries(map);
  const idx = call('library-filters.applyFilters', allRows, state, {
    decisions: table(decisionMap),
    evals: table(evalMap),
    rubric,
    collections,
    nlFilter,
    now,
  });
  return idx.map((i) => allRows[i]);
}
