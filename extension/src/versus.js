// Versus — head-to-head comparison of two repos. Side A is the scanned repo;
// side B is a competitor (typed, or picked from your library). One AI
// call produces a decision-oriented comparison. Reuses Deep Dive's extractor.
// Implemented in Blood: core/lenses.blood.
import { call } from './core/bridge.js';

export function buildVersusPrompt(a, b) {
  return call('versus.buildVersusPrompt', a, b);
}

export function parseVersus(rawText) {
  return call('versus.parseVersus', rawText);
}
