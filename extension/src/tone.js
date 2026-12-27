// Tone — the voice the AI writes the analysis in. A global setting (chosen in
// Options) injected as a preamble into every analysis prompt: the main scan and
// all four lenses. Affects prose wording only; the JSON the prompts request is
// unchanged. Implemented in Blood: core/tone.blood.
import { call } from './core/bridge.js';

export const DEFAULT_TONE = call('tone.DEFAULT_TONE');

export const TONES = call('tone.TONES');

export function isTone(key) {
  return call('tone.isTone', key);
}

/** Preamble injected ahead of an analysis prompt to set the writing voice. */
export function tonePreamble(toneKey) {
  return call('tone.tonePreamble', toneKey);
}

/** Prepend the tone preamble to a built prompt. */
export function withTone(toneKey, prompt) {
  return call('tone.withTone', toneKey, prompt);
}
