// Single source of truth for the per-part model pickers: the scan parts that can be routed,
// and the provider × model catalog (with one ★ recommended model per provider). Pure data.
// Implemented in Blood: core/providers.blood.
import { call } from './core/bridge.js';

export const PARTS = call('models.PARTS');

// provider id → { label, models: [{ value, label, recommended? }] }
// `value` is the raw model id sent to the provider. Exactly one model per provider is recommended.
export const CATALOG = call('models.CATALOG');

// Ids that settings from older versions may still hold → the ids providers accept now.
export const MODEL_ALIASES = call('models.MODEL_ALIASES');

export function canonicalModel(provider, model) {
  return call('models.canonicalModel', provider, model);
}
