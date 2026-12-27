// Implemented in Blood: core/scan.blood.
import { call } from './core/bridge.js';

/**
 * Clean an untrusted README before embedding it in the model prompt. Structural
 * delimiting in buildPrompt is the primary guard; this strips control characters
 * and defangs the most blatant "instructions to the model" so they read as inert
 * text rather than directives.
 * @param {unknown} text
 * @returns {string}
 */
export function sanitizeReadme(text) {
  return call('prompt.sanitizeReadme', text);
}

export function buildPrompt(repoData) {
  return call('prompt.buildPrompt', repoData);
}
