// OpenRouter's public catalog is the source of truth for pricing and endpoint
// capabilities. RepoLens scans require a text-only model that can honor JSON mode.
// Implemented in Blood: core/providers.blood.
import { call } from './core/bridge.js';

export function isFreeStructuredOpenRouterTextModel(raw) {
  return call('openrouter-catalog.isFreeStructuredOpenRouterTextModel', raw);
}
