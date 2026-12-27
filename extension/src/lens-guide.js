// Authored "How to use it" + "Common misconceptions" copy per framework / single-shot
// lens. Static — mirrors explainers.js. Rendered as a collapsible strip above each
// lens result. Keyed by the framework key (Systems/Ideate/Prioritize) or lens key
// (deepdive/sktpg).
// Implemented in Blood: core/frameworks.blood.
import { call } from './core/bridge.js';

export const LENS_GUIDE = call('lens-guide.LENS_GUIDE');

export function guideFor(key) {
  return LENS_GUIDE[key] || null;
}
