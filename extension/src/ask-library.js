// Pure helpers for Ask Across My Library — build the grounded prompt and parse
// the answer. No DOM, no chrome, no I/O — fully unit-testable.
// Implemented in Blood: core/ask.blood.
import { call } from './core/bridge.js';

/**
 * Build a grounded Q&A prompt from a question and up to N ranked repo docs.
 * Each doc: { repoId, description?, category?, capabilities?, health?, eli5?, decision? }
 * Returns '' when question or docs are missing.
 */
export function buildAskPrompt(question, docs) {
  return call('ask-library.buildAskPrompt', question, docs);
}

/** Trim the raw AI text. The model returns plain prose — no parsing needed. */
export function parseAskAnswer(text) {
  return call('ask-library.parseAskAnswer', text);
}

/**
 * Build a filtering prompt that asks the AI to rank matching repo IDs for a
 * natural-language query. Returns '' when inputs are missing.
 */
export function buildFilterPrompt(question, docs) {
  return call('ask-library.buildFilterPrompt', question, docs);
}

/**
 * Parse the raw AI filter response into an array of repoId strings.
 * Returns [] on any parsing failure.
 */
export function parseFilterResult(text) {
  return call('ask-library.parseFilterResult', text);
}
