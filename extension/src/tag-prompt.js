// A focused prompt that (re)tags a saved repo with capabilities from the controlled
// taxonomy — used by the in-extension library backfill. Pure build + parse.
// Implemented in Blood: core/lenses.blood.
import { call } from './core/bridge.js';

export function buildTagPrompt(meta) {
  return call('tag-prompt.buildTagPrompt', meta);
}

export function parseTags(rawText) {
  return call('tag-prompt.parseTags', rawText);
}
