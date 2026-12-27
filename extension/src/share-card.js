// Encode/decode shareable verdict card payloads for the URL fragment.
// No DOM, no chrome APIs, unit-testable.
// Implemented in Blood: core/exporter.blood.
import { call } from './core/bridge.js';

/**
 * Encode an analysis object into a URL-safe base64 fragment.
 * Only the fields needed for a readable card are included.
 */
export function encodeShareCard(data) {
  return btoa(call('share-card.payload', data));
}

/**
 * Decode a fragment (with or without leading '#') back into a card payload.
 * Returns null if the fragment is invalid, missing, or has wrong version.
 */
export function decodeShareCard(hash) {
  if (!hash) return null;
  try {
    return call('share-card.card', atob(hash.replace(/^#/, '')));
  } catch {
    return null; // not base64
  }
}
