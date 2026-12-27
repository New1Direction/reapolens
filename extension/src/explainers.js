// Static "when to use / when to skip" guidance for each on-demand scan/lens,
// keyed by the data-tab id on its button. Pure data + lookup — no DOM.
// Implemented in Blood: core/lens_views.blood.
import { call } from './core/bridge.js';

export const SCAN_EXPLAINERS = call('explainers.SCAN_EXPLAINERS');

export function explainerFor(tabId) {
  return call('explainers.explainerFor', tabId);
}
