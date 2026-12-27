/** PKCE helpers shared by Anthropic and OpenRouter OAuth flows. */
// Implemented in Blood: core/store.blood.
import { call } from './core/bridge.js';

export function base64url(buf) {
  return call('oauth-pkce.base64url', [...buf]);
}

export async function createPkcePair() {
  const verifierArr = new Uint8Array(32);
  crypto.getRandomValues(verifierArr);
  const verifier = base64url(verifierArr);

  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64url(new Uint8Array(digest));

  const stateArr = new Uint8Array(16);
  crypto.getRandomValues(stateArr);
  const state = base64url(stateArr);

  return { verifier, challenge, state };
}
