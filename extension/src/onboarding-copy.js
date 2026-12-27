// onboarding-copy.js
// Vee's narration, in one place. Warm and human, like texting a friend: name the
// thing, say what it does for you, keep it short. No jargon, no em dashes, no emoji,
// at most one exclamation across the whole deck (see tests/onboarding-copy.test.js).
// Implemented in Blood: core/session.blood.
import { call } from './core/bridge.js';

export const COPY = call('onboarding-copy.COPY');
