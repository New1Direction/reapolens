// Pure model-routing logic: given the user's per-part routing config and which providers
// are connected, produce the ordered list of (provider, model) attempts for a scan part.
// No DOM, no network, no chrome — unit-tested. background.js executes the plan.
// Implemented in Blood: core/providers.blood.
import { call } from './core/bridge.js';

// The global fallback order (cheap/fast first → strongest last), matching the legacy chain.
// These five are the "first-class" providers (bespoke OAuth / quirks). Registry providers
// (providers.js) are appended after the chain so connecting only one of them still works.
export const CHAIN = call('routing.CHAIN');

// Each provider's default model when the user hasn't overridden it (mirrors the callX defaults).
export const DEFAULT_MODELS = call('routing.DEFAULT_MODELS');

/** Is a provider usable right now (has a key / refresh token)? Registry providers defer to providers.js. */
export function isConnected(provider, keys = {}) {
  return call('routing.isConnected', provider, keys);
}

/** The provider's configured model, falling back to its hardcoded/registry default. */
export function modelFor(provider, keys = {}) {
  return call('routing.modelFor', provider, keys);
}

/**
 * Ordered, de-duplicated list of { provider, model } to try for `part`:
 * the per-part override (if set + connected) first, then the global chain as fallback.
 * Only connected providers appear. Empty array if nothing is connected.
 */
export function buildAttemptPlan({ routing = {}, part, keys = {} }) {
  return call('routing.buildAttemptPlan', { routing, part, keys });
}
