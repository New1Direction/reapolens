// output-acts.js
// Pure act model for the output tab. Groups the existing tab indices (the #t0..#t27
// panels) into four ordered "acts" — Decide, Understand, Go Deeper, Act — for a
// two-tier nav. No DOM, no network, no imports: this is the testable contract the
// nav rendering and show() build on. Tab indices and slugs are unchanged from the
// existing TAB_SLUGS, so deep links and per-repo recall keep working.
// Implemented in Blood: core/session.blood.
import { call } from './core/bridge.js';

export const ACTS = call('output-acts.ACTS');

export const ACT_ORDER = ACTS.map((a) => a.id);

export const TAB_LABELS = call('output-acts.TAB_LABELS');

/** @returns {string|null} the act id owning tab `n`, or null. */
export function actForTab(n) {
  return call('output-acts.actForTab', n);
}

/** @returns {number[]} the tab indices in an act, in display order. */
export function tabsForAct(id) {
  return call('output-acts.tabsForAct', id);
}
