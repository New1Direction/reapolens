// Pure helpers for Tech-Stack Builder — fuse 2-6 repos into an architecture diagram.
// No DOM, no chrome APIs, unit-testable.
// Implemented in Blood: core/lenses.blood.
import { call } from './core/bridge.js';

export const STACK_LAYERS = call('stack-prompt.STACK_LAYERS');

/**
 * Build the prompt for Tech-Stack Builder.
 * repos: [{ repoId, eli5, capabilities, category, language }]
 */
export function buildStackPrompt(repos) {
  return call('stack-prompt.buildStackPrompt', repos);
}

/**
 * Parse the AI response into a structured stack result.
 */
export function parseStack(rawText) {
  return call('stack-prompt.parseStack', rawText);
}
