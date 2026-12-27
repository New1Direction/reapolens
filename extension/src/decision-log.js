// Decision Log — pure functions for recording and validating adoption decisions.
// No DOM, no storage: the persistence glue lives in store.js. Fully testable.
// Implemented in Blood: core/library.blood.
import { call } from './core/bridge.js';

export const DECISIONS = call('decision-log.DECISIONS');

export const DECISION_META = call('decision-log.DECISION_META');

/**
 * Build a decision record. Returns a new immutable object — never mutates input.
 * @param {{ repoId: string, decision: string, note?: string, timestamp?: string }} opts
 */
export function buildDecision({ repoId, decision, note = '', timestamp }) {
  return call('decision-log.buildDecision', { repoId, decision, note, timestamp }, new Date().toISOString());
}

/**
 * Validate and normalize a raw decision object from storage or import.
 * Returns the normalized record or null if it is irreparably invalid.
 */
export function normalizeDecision(raw) {
  return call('decision-log.normalizeDecision', raw, new Date().toISOString());
}

/** True if the record has the minimum required fields. */
export function isValidDecision(raw) {
  return normalizeDecision(raw) !== null;
}
