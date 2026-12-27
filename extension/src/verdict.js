// Synthesizes a one-glance "verdict" from an existing analysis. Pure + deterministic so the
// fit chip works on every already-analyzed repo with no AI call. Used by the Verdict landing.
// Implemented in Blood: core/verdict.blood.
import { call } from './core/bridge.js';

/** The first sentence of a blob (for the one-line "what it is"); '' when empty. */
export function firstSentence(text) {
  return call('verdict.firstSentence', text);
}

/**
 * Derive a fit verdict from health score, red-flag count, and pros/cons balance.
 * @returns {{ level: 'strong'|'solid'|'care'|'risky', label: string, why: string }}
 */
export function deriveFit(d) {
  const { health, red_flags, pros, cons } = d || {};
  return call('verdict.deriveFit', { health, red_flags, pros, cons });
}

/** A plain-text verdict summary for the clipboard — title, meta, what-it-is, pros/cons, flags. */
export function verdictCopyText(d) {
  return call('verdict.verdictCopyText', d);
}
