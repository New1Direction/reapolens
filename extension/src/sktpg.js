// SKTPG — "Skate Where The Puck Is Going." A one-tap directional-intelligence
// skill (github.com/New1Direction/SKTPG) run on the repo: base-rate anchoring,
// weak-signal detection, hype-vs-motion, bottleneck shift, 6–18mo forecast,
// pre-mortem, tracking signals, a 0–100 score, and a final thesis. One AI call.
// On by default (see SKTPG_DEFAULT_ENABLED); reuses Deep Dive's JSON extractor.
// Implemented in Blood: core/frameworks.blood.
import { call } from './core/bridge.js';

export const SKTPG_DEFAULT_ENABLED = call('sktpg.SKTPG_DEFAULT_ENABLED');

export const SKTPG_BANDS = call('sktpg.SKTPG_BANDS');

export function buildSktpgPrompt(repoData, source) {
  return call('sktpg.buildSktpgPrompt', repoData, source);
}

export function parseSktpg(rawText) {
  return call('sktpg.parseSktpg', rawText);
}
