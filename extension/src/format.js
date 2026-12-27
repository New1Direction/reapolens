// Pure presentation helpers. Implemented in Blood: core/format.blood.
import { call } from './core/bridge.js';

/** HTML-escape a value for safe insertion via innerHTML. */
export function esc(str) {
  return call('format.esc', str);
}

/**
 * Render text that may contain multiple paragraphs (blank-line separated) as
 * real <p> blocks instead of one collapsed wall of text. Single newlines within
 * a paragraph become <br>.
 */
export function paras(text, cls) {
  return call('format.paras', text, cls);
}

/** Compact, accurate star count: 850 → "850", 1234 → "1.2k", 15000 → "15k", 1.2M. */
export function formatStars(n) {
  return call('format.formatStars', n);
}
