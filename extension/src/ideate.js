// Ideate lens — creative generation. Pick one ideation framework and run it to
// invent new features or bypass a constraint: TRIZ, SCAMPER, Lateral Thinking,
// or Morphological Analysis. One focused AI call per framework. Reuses Deep
// Dive's JSON extractor.
// Implemented in Blood: core/frameworks.blood.
import { call } from './core/bridge.js';

export const IDEATE_FRAMEWORKS = call('ideate.IDEATE_FRAMEWORKS');

export function isIdeateFramework(key) {
  return call('ideate.isIdeateFramework', key);
}

export function buildIdeatePrompt(framework, repoData, source) {
  return call('ideate.buildIdeatePrompt', framework, repoData, source);
}

export function parseIdeate(framework, rawText) {
  return call('ideate.parseIdeate', framework, rawText);
}
