// Pure helpers for Ask This Repo — build a grounded per-repo Q&A prompt from
// the current analysis payload and parse the answer. No DOM, no chrome.
// Implemented in Blood: core/ask.blood.
import { call } from './core/bridge.js';

/**
 * Build a grounded Q&A prompt using the analysis data for one repo.
 * Returns '' when question or repoId are missing.
 * @param {string} question
 * @param {object} analysis
 * @param {Array<{question:string,answer:string}>} [history]
 */
export function buildAskRepoPrompt(question, analysis, history = []) {
  return call('ask-repo.buildAskRepoPrompt', question, analysis, history);
}

/** Trim raw AI text — the model returns plain prose. */
export function parseAskRepoAnswer(text) {
  return call('ask-repo.parseAskRepoAnswer', text);
}
