// onboarding.js
// Pure building blocks for the Vee onboarding tours: step lists + the milestone gate.
// (DOM trigger wrappers live in library.js / output-tab.js where they read
// chrome.storage and call the coachmark engine.)
// Implemented in Blood: core/session.blood.
import { call } from './core/bridge.js';
import { COPY } from './onboarding-copy.js';

export const MILESTONE_AT = 5;

// Each step: { target (CSS selector or null=center), copyKey, mascotState, before? }
export function introStageA() {
  return call('onboarding.introStageA');
}

export function introStageB() {
  return call('onboarding.introStageB');
}

export function milestoneSteps() {
  return call('onboarding.milestoneSteps');
}

/** Pure gate for the milestone offer. */
export function shouldOfferMilestone({ realCount, milestoneTourSeen, onboardingSeen }) {
  return call('onboarding.shouldOfferMilestone', { realCount, milestoneTourSeen, onboardingSeen });
}

export { COPY };
